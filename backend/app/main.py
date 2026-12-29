import os, re, uuid, subprocess, json, base64, time, threading
import requests
from pathlib import Path
from typing import List, Optional
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

BASE = Path(__file__).resolve().parent.parent
DATA = BASE / "data"
DATA.mkdir(parents=True, exist_ok=True)
UPLOADS = DATA / "uploads"
OUTPUTS = DATA / "outputs"
TRANSCRIPTS = DATA / "transcripts"
UPLOADS.mkdir(exist_ok=True)
OUTPUTS.mkdir(exist_ok=True)
TRANSCRIPTS.mkdir(exist_ok=True)

FILLER_WORDS = {"um", "uh", "er", "erm", "ah", "hmm", "hm", "mm", "mhm", "uhh", "umm", "kwan", "kwano"}

app = FastAPI(title="Mharvs Virtual Studio API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1|mharvinvirtualstudio\.com|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?",
    allow_credentials=True, allow_methods=["*"], allow_headers=["*"],
)

_whisper_model = None

def run(cmd: list[str]) -> str:
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode:
        raise RuntimeError(p.stderr[-3000:] or "Command failed")
    return p.stdout

def probe_duration(path: Path) -> float:
    out = run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
               "-of", "default=noprint_wrappers=1:nokey=1", str(path)])
    return float(out.strip())

def probe_has_audio(path: Path) -> bool:
    p = subprocess.run(["ffprobe","-v","error","-select_streams","a","-show_entries","stream=codec_type","-of","csv=p=0",str(path)],capture_output=True,text=True)
    return bool(p.stdout.strip())

def probe_dims(path: Path) -> tuple:
    p = subprocess.run(["ffprobe","-v","error","-select_streams","v:0","-show_entries","stream=width,height","-of","csv=p=0",str(path)],capture_output=True,text=True)
    w,h = p.stdout.strip().split(",")[:2]
    return int(w), int(h)

def get_model():
    global _whisper_model
    if _whisper_model is None:
        import whisper
        _whisper_model = whisper.load_model(os.getenv("WHISPER_MODEL", "base"))
    return _whisper_model

def detect_keep_segments(path: Path, duration: float, threshold_db: int=-35,
                          min_silence: float=0.45, padding: float=0.18, min_keep: float=0.12):
    # FFmpeg reports silence start/end timestamps in stderr.
    p = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(path), "-af",
         f"silencedetect=noise={threshold_db}dB:d={min_silence}",
         "-f", "null", "-"],
        capture_output=True, text=True
    )
    log = p.stderr
    starts = [float(x) for x in re.findall(r"silence_start: ([0-9.]+)", log)]
    ends = [float(x) for x in re.findall(r"silence_end: ([0-9.]+)", log)]
    silences=[]
    for i, start in enumerate(starts):
        end = ends[i] if i < len(ends) else duration
        silences.append((max(0.0,start), min(duration,end)))
    keep=[]
    cursor=0.0
    for start,end in silences:
        a=max(0.0, cursor-padding)
        b=min(duration, start+padding)
        if b-a >= min_keep: keep.append({"start": round(a,3), "end": round(b,3)})
        cursor=max(cursor,end)
    if duration-cursor > min_keep:
        keep.append({"start": round(max(0,cursor-padding),3), "end": round(duration,3)})
    # If detector found no silence, keep the entire video.
    if not keep: keep=[{"start":0.0,"end":round(duration,3)}]
    # Merge overlapping/nearby intervals.
    merged=[]
    for seg in keep:
        if merged and seg["start"] <= merged[-1]["end"] + 0.03:
            merged[-1]["end"]=max(merged[-1]["end"],seg["end"])
        else: merged.append(seg)
    return merged, silences

def detect_fillers(words: list[dict]) -> list[dict]:
    out = []
    for i, w in enumerate(words):
        norm = re.sub(r"[^a-z]", "", w["word"].lower())
        if norm in FILLER_WORDS:
            out.append(w)
        elif norm == "you" and i + 1 < len(words) and re.sub(r"[^a-z]", "", words[i + 1]["word"].lower()) == "know":
            out.append({"start": w["start"], "end": words[i + 1]["end"], "word": "you know"})
    return out

def load_transcript(file_id: str) -> dict:
    path = TRANSCRIPTS / f"{file_id}.json"
    if not path.exists():
        raise HTTPException(404, "No transcript yet — run AI analysis first")
    return json.loads(path.read_text())

def ts(t: float, sep: str = ",") -> str:
    h = int(t // 3600); m = int(t % 3600 // 60); s = int(t % 60)
    ms = int(round((t - int(t)) * 1000))
    if ms == 1000: s += 1; ms = 0
    return f"{h:02d}:{m:02d}:{s:02d}{sep}{ms:03d}"

def format_srt(cues: list[dict]) -> str:
    return "\n\n".join(f"{i + 1}\n{ts(c['start'])} --> {ts(c['end'])}\n{c['text']}" for i, c in enumerate(cues)) + "\n"

def format_vtt(cues: list[dict]) -> str:
    return "WEBVTT\n\n" + "\n\n".join(f"{ts(c['start'], '.')} --> {ts(c['end'], '.')}\n{c['text']}" for c in cues) + "\n"

class RenderRequest(BaseModel):
    file_id: str
    segments: List[dict] = Field(min_length=1)
    crf: int = Field(default=20, ge=16, le=30)
    captions: List[dict] = []
    transitions: List[dict] = []
    audio: dict = {}
    titles: List[dict] = []
    overlays: List[dict] = []
    width: int = 0
    height: int = 0
    aspect: str = "source"

@app.get("/api/health")
def health():
    return {"status":"ok", "ffmpeg": shutil_which("ffmpeg"), "ffprobe": shutil_which("ffprobe")}

def shutil_which(name):
    import shutil
    return shutil.which(name)

@app.post("/api/upload")
async def upload_video(file: UploadFile = File(...)):
    ext=Path(file.filename or "").suffix.lower()
    if ext not in {".mp4",".mov",".m4v",".webm",".mkv"}:
        raise HTTPException(400, "Supported formats: MP4, MOV, M4V, WebM, MKV")
    file_id=uuid.uuid4().hex
    dest=UPLOADS / f"{file_id}{ext}"
    size=0
    with dest.open("wb") as f:
        while chunk := await file.read(1024*1024):
            size += len(chunk)
            if size > 2*1024*1024*1024:
                dest.unlink(missing_ok=True)
                raise HTTPException(413, "Maximum upload size is 2 GB")
            f.write(chunk)
    try: duration=probe_duration(dest)
    except Exception as e:
        if ext==".webm":
            # MediaRecorder WebM often lacks a duration header; remux WebM→WebM to recover it.
            fixed=UPLOADS/f"{file_id}_fixed.webm"
            p=subprocess.run(["ffmpeg","-y","-hide_banner","-loglevel","error","-i",str(dest),"-c","copy",str(fixed)],capture_output=True,text=True)
            if p.returncode==0:
                dest.unlink(missing_ok=True); fixed.replace(dest)
                try: duration=probe_duration(dest)
                except Exception as e2:
                    dest.unlink(missing_ok=True)
                    raise HTTPException(400, f"Could not read video: {e2}")
            else:
                dest.unlink(missing_ok=True)
                raise HTTPException(400, f"Could not read video: {e}")
        else:
            dest.unlink(missing_ok=True)
            raise HTTPException(400, f"Could not read video: {e}")
    return {"file_id":file_id, "filename":file.filename, "duration":duration,
            "size_bytes":size, "preview_url":f"/api/media/{file_id}"}

@app.get("/api/media/{file_id}")
def media(file_id: str):
    matches=list(UPLOADS.glob(file_id+".*"))
    if not matches: raise HTTPException(404,"Video not found")
    from fastapi.responses import FileResponse
    return FileResponse(matches[0])

@app.get("/api/captions/{file_id}")
def captions(file_id: str, format: str = "srt"):
    from fastapi.responses import Response
    data=load_transcript(file_id)
    cues=data["transcript"]
    if not cues: raise HTTPException(404,"Transcript is empty — no speech detected")
    if format=="vtt":
        body=format_vtt(cues); media="text/vtt"; ext="vtt"
    else:
        body=format_srt(cues); media="application/x-subrip"; ext="srt"
    return Response(content=body, media_type=media,
        headers={"Content-Disposition":f'attachment; filename="dropcut-captions.{ext}"'})

class AnalyzeRequest(BaseModel):
    threshold_db: int = Field(default=-35, ge=-60, le=-15)
    min_silence: float = Field(default=0.45, ge=0.1, le=3)
    padding: float = Field(default=0.18, ge=0, le=1)
    min_keep: float = Field(default=0.12, ge=0.05, le=2)

@app.post("/api/analyze/{file_id}")
def analyze(file_id: str, req: AnalyzeRequest = AnalyzeRequest()):
    matches=list(UPLOADS.glob(file_id+".*"))
    if not matches: raise HTTPException(404,"Video not found")
    path=matches[0]
    try:
        duration=probe_duration(path)
        segments, silences=detect_keep_segments(path,duration,req.threshold_db,req.min_silence,req.padding,req.min_keep)
        transcript=[]; fillers=[]
        try:
            result=get_model().transcribe(str(path), fp16=False, verbose=False, word_timestamps=True)
            transcript=[{"start":round(s["start"],2),"end":round(s["end"],2),
                         "text":s["text"].strip()} for s in result.get("segments",[])]
            words=[{"start":round(w["start"],2),"end":round(w["end"],2),"word":w["word"].strip()}
                   for s in result.get("segments",[]) for w in s.get("words",[])]
            fillers=detect_fillers(words)
            (TRANSCRIPTS/f"{file_id}.json").write_text(json.dumps(
                {"duration":duration,"transcript":transcript,"fillers":fillers}))
        except Exception as e:
            # Silence editing remains available even if Whisper setup fails.
            transcript_error=str(e)
        else:
            transcript_error=None
        return {"file_id":file_id,"duration":duration,"keep_segments":segments,
                "silences":[{"start":round(a,2),"end":round(b,2)} for a,b in silences],
                "transcript":transcript,"fillers":fillers,"transcript_error":transcript_error}
    except Exception as e:
        raise HTTPException(500,str(e))

@app.post("/api/silence/{file_id}")
def silence_only(file_id: str, req: AnalyzeRequest = AnalyzeRequest()):
    matches=list(UPLOADS.glob(file_id+".*"))
    if not matches: raise HTTPException(404,"Video not found")
    path=matches[0]
    duration=probe_duration(path)
    segments, silences=detect_keep_segments(path,duration,req.threshold_db,req.min_silence,req.padding,req.min_keep)
    return {"file_id":file_id,"duration":duration,"keep_segments":segments,
            "silences":[{"start":round(a,2),"end":round(b,2)} for a,b in silences]}

XFADE_OK = {"fade","fadeblack","wipeleft","wiperight","slideleft","slideright","dissolve","circleopen","circleclose","smoothleft","radial","pixelize"}

@app.post("/api/render")
def render(req: RenderRequest):
    matches=list(UPLOADS.glob(req.file_id+".*"))
    if not matches: raise HTTPException(404,"Video not found")
    src=matches[0]
    duration=probe_duration(src)
    segments=[]
    speeds=[]
    for s in req.segments:
        a=float(s.get("start",-1)); b=float(s.get("end",-1))
        if a < 0 or b <= a or b > duration + 0.1:
            raise HTTPException(400,"Invalid edit segment")
        segments.append((a,min(b,duration)))
        sp=float(s.get("speed",1) or 1)
        speeds.append(sp if sp in (0.5,1,2,4) else 1)
    if not segments: raise HTTPException(400,"No segments to render")
    eff=[(b-a)/sp for (a,b),sp in zip(segments,speeds)]
    n=len(segments)
    trans=[]
    for i in range(n-1):
        t=req.transitions[i] if i<len(req.transitions) else {}
        kind=str(t.get("type","cut")); dur=float(t.get("duration",0.5))
        if kind!="cut":
            if kind not in XFADE_OK: raise HTTPException(400,f"Unknown transition: {kind}")
            dur=min(max(dur,0.1),1.5)
            dur=min(dur,eff[i]*0.5,eff[i+1]*0.5)
            if dur<0.1: kind="cut"
        trans.append((kind,dur))
    # Clips joined by cuts concat into blocks; real transitions xfade between blocks.
    blocks=[[0]]; joins=[]
    for i,(kind,dur) in enumerate(trans):
        if kind=="cut": blocks[-1].append(i+1)
        else: blocks.append([i+1]); joins.append((kind,dur))
    au=req.audio or {}
    mute=bool(au.get("mute_original")) or not probe_has_audio(src)
    music_id=str(au.get("music_id") or "")
    music_path=None
    if music_id:
        mm=list(UPLOADS.glob(f"audio_{music_id}.*"))
        if not mm: raise HTTPException(404,"Music track not found")
        music_path=mm[0]
    out_id=uuid.uuid4().hex
    out=OUTPUTS/f"{out_id}.mp4"
    seg_fx=[(s.get("fx") or {}) for s in req.segments]
    filters=[]
    for i,(a,b) in enumerate(segments):
        fx=seg_fx[i]; sp=speeds[i]
        vchain=f"[0:v]trim=start={a}:end={b},setpts=(PTS-STARTPTS)/{sp},settb=AVTB"
        eq=[]
        br=float(fx.get("brightness",0)); co=float(fx.get("contrast",1)); sa=float(fx.get("saturation",1))
        if br: eq.append(f"brightness={max(-1,min(1,br))}")
        if co!=1: eq.append(f"contrast={max(0,min(2,co))}")
        if sa!=1: eq.append(f"saturation={max(0,min(3,sa))}")
        if eq: vchain+=","+"eq="+":".join(eq)
        bl=float(fx.get("blur",0))
        if bl>0: vchain+=f",gblur=sigma={max(0,min(20,bl))}"
        filters.append(vchain+f"[v{i}]")
        if not mute:
            atempo={0.5:"atempo=0.5",2:"atempo=2",4:"atempo=2,atempo=2"}.get(sp,"")
            filters.append(f"[0:a]atrim=start={a}:end={b},asetpts=(PTS-STARTPTS)/{sp}"+(f",{atempo}" if atempo else "")+f",asettb=AVTB[a{i}]")
    block_durs=[]; vlabels=[]; alabels=[]
    for bi,block in enumerate(blocks):
        block_durs.append(sum(eff[i] for i in block))
        if len(block)==1:
            vlabels.append(f"[v{block[0]}]")
            if not mute: alabels.append(f"[a{block[0]}]")
        else:
            filters.append("".join(f"[v{i}]" for i in block)+f"concat=n={len(block)}:v=1:a=0,settb=AVTB[bv{bi}]")
            vlabels.append(f"[bv{bi}]")
            if not mute:
                filters.append("".join(f"[a{i}]" for i in block)+f"concat=n={len(block)}:v=0:a=1,asettb=AVTB[ba{bi}]")
                alabels.append(f"[ba{bi}]")
    cur_v=vlabels[0]; cur_a=alabels[0] if not mute else None; acc=block_durs[0]
    for j,(kind,dur) in enumerate(joins):
        off=round(acc-dur,3)
        filters.append(f"{cur_v}{vlabels[j+1]}xfade=transition={kind}:duration={dur}:offset={off}[xv{j}]")
        if not mute:
            filters.append(f"{cur_a}{alabels[j+1]}acrossfade=d={dur}:c1=tri:c2=tri[xa{j}]")
            cur_a=f"[xa{j}]"
        cur_v=f"[xv{j}]"; acc=acc+block_durs[j+1]-dur
    total=round(acc,3)
    mv=float(au.get("music_volume",0.35)); fi=float(au.get("fade_in",1.0))
    fo=float(au.get("fade_out",1.5)); mstart=float(au.get("music_start",0.0))
    inputs=["-i",str(src)]; music_index=None
    if music_path:
        music_index=1; inputs+=["-stream_loop","-1","-i",str(music_path)]
    if music_path:
        mchain=f"[{music_index}:a]atrim=start=0:end={round(max(0.1,total-mstart),3)},asetpts=PTS-STARTPTS"
        if fi>0: mchain+=f",afade=t=in:st=0:d={fi}"
        if fo>0: mchain+=f",afade=t=out:st={round(max(0,total-mstart-fo),3)}:d={fo}"
        mchain+=f",volume={mv}"
        if mstart>0: mchain+=f",adelay={int(mstart*1000)}|{int(mstart*1000)}"
        filters.append(mchain+"[mus]")
        if mute: outa="[mus]"
        else:
            filters.append(f"{cur_a}[mus]amix=inputs=2:duration=first:normalize=0[outa]"); outa="[outa]"
    elif mute:
        filters.append(f"anullsrc=r=44100:cl=stereo,atrim=end={total}[outa]"); outa="[outa]"
    else:
        outa=cur_a
    if req.height or req.width or (req.aspect and req.aspect!="source"):
        sw,sh=probe_dims(src)
        ar={"16:9":16/9,"9:16":9/16,"1:1":1.0,"4:5":4/5}.get(req.aspect, sw/sh)
        th=int(round((req.height or sh)/2)*2)
        tw=int(round((req.width or th*ar)/2)*2)
        filters.append(f"{cur_v}scale={tw}:{th}:force_original_aspect_ratio=increase,crop={tw}:{th}[rs0]"); cur_v="[rs0]"
    ov_inputs=[]; ov_count=0
    for ov in req.overlays:
        om=list(UPLOADS.glob(f"{ov.get('file_id','')}.*"))
        om=[m for m in om if not m.name.startswith(("image_","audio_"))]
        if not om: raise HTTPException(404,"Overlay source not found")
        a=float(ov.get("start",0)); b=float(ov.get("end",0))
        if b<=a: raise HTTPException(400,"Invalid overlay range")
        dur=round(b-a,3)
        sc=max(0.1,min(2,float(ov.get("scale",0.35))))
        op=max(0,min(1,float(ov.get("opacity",1))))
        fx0=float(ov.get("fx",0.65)); fy0=float(ov.get("fy",0.65))
        fx1=float(ov.get("fx1",fx0)); fy1=float(ov.get("fy1",fy0))
        idx=1+(1 if music_path else 0)+ov_count
        ov_inputs+=["-i",str(om[0])]
        filters.append(f"[{idx}:v]trim=start=0:end={dur},setpts=PTS-STARTPTS,scale=iw*{sc}:ih*{sc},format=rgba,colorchannelmixer=aa={op}[ovs{ov_count}]")
        xe=f"(W-w)*({fx0}+({fx1}-{fx0})*(t-{a})/{dur})"
        ye=f"(H-h)*({fy0}+({fy1}-{fy0})*(t-{a})/{dur})"
        filters.append(f"{cur_v}[ovs{ov_count}]overlay=x='{xe}':y='{ye}':enable='between(t,{a},{b})'[pip{ov_count}]")
        cur_v=f"[pip{ov_count}]"; ov_count+=1
    map_v=cur_v; extra_inputs=[]; png_paths=[]
    overlay_items=[(c,"(W-w)/2","H-h-30") for c in req.captions]+[(t,str(t.get("x","(W-w)/2")),str(t.get("y","(H-h)/2"))) for t in req.titles]
    if len(overlay_items)>240: raise HTTPException(400,"Too many overlay cues")
    next_index=1+(1 if music_path else 0)+ov_count
    for k,(item,x,y) in enumerate(overlay_items):
        a=float(item.get("start",-1)); b=float(item.get("end",-1))
        if a<0 or b<=a: raise HTTPException(400,"Invalid overlay cue")
        raw=base64.b64decode(str(item.get("png","")).split(",",1)[-1])
        if not raw.startswith(b"\x89PNG\r\n\x1a\n"): raise HTTPException(400,"Invalid overlay image")
        p=OUTPUTS/f"{out_id}_ov{k}.png"; p.write_bytes(raw); png_paths.append(p)
        extra_inputs+=["-loop","1","-i",str(p)]
        filters.append(f"{map_v}[{next_index+k}:v]overlay=x={x}:y={y}:enable='between(t,{a},{b})'[ov{k}]")
        map_v=f"[ov{k}]"
    cmd=["ffmpeg","-y"]+inputs+ov_inputs+extra_inputs+["-filter_complex",";".join(filters),
         "-map",map_v,"-map",outa,"-c:v","libx264","-preset","veryfast",
         "-crf",str(req.crf),"-c:a","aac","-b:a","192k","-movflags","+faststart","-t",str(total)]
    if extra_inputs or music_path or ov_inputs: cmd.append("-shortest")
    cmd.append(str(out))
    try: run(cmd)
    except Exception as e:
        out.unlink(missing_ok=True)
        for p in png_paths: p.unlink(missing_ok=True)
        raise HTTPException(500,f"Render failed: {e}")
    return {"render_id":out_id,"download_url":f"/api/download/{out_id}","filename":"dropcut-edited.mp4","duration":total}

@app.post("/api/audio")
async def upload_audio(file: UploadFile = File(...)):
    ext=Path(file.filename or "").suffix.lower()
    if ext not in {".mp3",".wav",".m4a",".aac",".ogg",".flac"}:
        raise HTTPException(400,"Supported audio: MP3, WAV, M4A, AAC, OGG, FLAC")
    aid=uuid.uuid4().hex
    dest=UPLOADS/f"audio_{aid}{ext}"
    size=0
    with dest.open("wb") as f:
        while chunk := await file.read(1024*1024):
            size+=len(chunk)
            if size > 200*1024*1024:
                dest.unlink(missing_ok=True)
                raise HTTPException(413,"Maximum audio size is 200 MB")
            f.write(chunk)
    try: dur=probe_duration(dest)
    except Exception as e:
        dest.unlink(missing_ok=True)
        raise HTTPException(400,f"Could not read audio: {e}")
    return {"audio_id":aid,"filename":file.filename,"duration":dur,"size_bytes":size}

@app.get("/api/audio/{audio_id}")
def audio_media(audio_id: str):
    matches=list(UPLOADS.glob(f"audio_{audio_id}.*"))
    if not matches: raise HTTPException(404,"Audio not found")
    from fastapi.responses import FileResponse
    return FileResponse(matches[0])

@app.post("/api/image")
async def upload_image(file: UploadFile = File(...)):
    ext=Path(file.filename or "").suffix.lower()
    if ext not in {".png",".jpg",".jpeg",".webp"}:
        raise HTTPException(400,"Supported images: PNG, JPG, WEBP")
    iid=uuid.uuid4().hex
    dest=UPLOADS/f"image_{iid}{ext}"
    size=0
    with dest.open("wb") as f:
        while chunk := await file.read(1024*1024):
            size+=len(chunk)
            if size > 50*1024*1024:
                dest.unlink(missing_ok=True)
                raise HTTPException(413,"Maximum image size is 50 MB")
            f.write(chunk)
    return {"image_id":iid,"filename":file.filename,"size_bytes":size}

@app.get("/api/image/{image_id}")
def image_media(image_id: str):
    matches=list(UPLOADS.glob(f"image_{image_id}.*"))
    if not matches: raise HTTPException(404,"Image not found")
    from fastapi.responses import FileResponse
    return FileResponse(matches[0])

class AnimateRequest(BaseModel):
    source_id: str
    kind: str = "video"
    mode: str = "zoomin"
    duration: float = Field(default=5, ge=1, le=30)
    width: int = Field(default=1280, ge=320, le=1920)
    height: int = Field(default=720, ge=180, le=1080)

ANIMATE_MODES = {"zoomin","zoomout","panleft","panright","kenburns"}

@app.post("/api/animate")
def animate(req: AnimateRequest):
    if req.mode not in ANIMATE_MODES: raise HTTPException(400,f"Unknown mode: {req.mode}")
    if req.kind=="image":
        matches=list(UPLOADS.glob(f"image_{req.source_id}.*"))
    else:
        matches=list(UPLOADS.glob(f"{req.source_id}.*"))
        matches=[m for m in matches if not m.name.startswith(("image_","audio_"))]
    if not matches: raise HTTPException(404,"Source not found")
    src=matches[0]
    frames=max(2,int(req.duration*24))
    cx="iw/2-(iw/zoom/2)"; cy="ih/2-(ih/zoom/2)"
    if req.mode=="zoomin": z="min(zoom+0.0015,1.5)"; x=cx; y=cy
    elif req.mode=="zoomout": z="if(eq(on,1),1.5,max(zoom-0.0015,1))"; x=cx; y=cy
    elif req.mode=="panright": z="1.2"; x=f"(iw-iw/zoom)*on/{frames}"; y=cy
    elif req.mode=="panleft": z="1.2"; x=f"(iw-iw/zoom)*(1-on/{frames})"; y=cy
    else: z="min(zoom+0.0012,1.4)"; x=f"(iw-iw/zoom)*on/{frames}"; y=f"(ih-ih/zoom)*on/{frames}"
    d=frames if req.kind=="image" else 1
    vf=f"zoompan=z='{z}':x='{x}':y='{y}':d={d}:s={req.width}x{req.height}:fps=24,format=yuv420p"
    inputs=["-loop","1","-i",str(src)] if req.kind=="image" else ["-i",str(src)]
    new_id=uuid.uuid4().hex
    out=UPLOADS/f"{new_id}.mp4"
    cmd=["ffmpeg","-y"]+inputs+["-vf",vf,"-t",str(req.duration),
         "-c:v","libx264","-preset","veryfast","-crf","20","-an",str(out)]
    try: run(cmd)
    except Exception as e:
        out.unlink(missing_ok=True)
        raise HTTPException(500,f"Animate failed: {e}")
    return {"file_id":new_id,"duration":req.duration,"mode":req.mode}

@app.get("/api/download/{render_id}")
def download(render_id: str):
    path=OUTPUTS/f"{render_id}.mp4"
    if not path.exists(): raise HTTPException(404,"Rendered video not found")
    from fastapi.responses import FileResponse
    return FileResponse(path, media_type="video/mp4", filename="dropcut-edited.mp4")

# --- Worker connections & social posting ---
CONNECTIONS = DATA / "connections.json"
POSTS = DATA / "posts.json"

REQUIRED_FIELDS = {
    "facebook": ["page_id", "access_token"],
    "youtube": ["access_token"],
    "tiktok": ["access_token"],
    "instagram": ["ig_user_id", "access_token", "public_base_url"],
}

def read_store(path: Path, default):
    return json.loads(path.read_text()) if path.exists() else default

STORE_LOCK = threading.Lock()

def write_store(path: Path, value):
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(value, indent=2))
    os.replace(tmp, path)

class ConnectionRequest(BaseModel):
    platform: str
    label: str = ""
    fields: dict = {}

@app.get("/api/connections")
def list_connections():
    out=[]
    for c in read_store(CONNECTIONS, []):
        masked={k: ("••••"+v[-4:] if ("token" in k or k=="client_secret") and v else v) for k,v in c["fields"].items()}
        out.append({**c, "fields": masked})
    return out

@app.post("/api/connections")
def add_connection(req: ConnectionRequest):
    if req.platform not in REQUIRED_FIELDS:
        raise HTTPException(400, f"Unsupported platform: {req.platform}")
    missing=[f for f in REQUIRED_FIELDS[req.platform] if not str(req.fields.get(f,"")).strip()]
    if missing: raise HTTPException(400, "Missing fields: "+", ".join(missing))
    with STORE_LOCK:
        conns=read_store(CONNECTIONS, [])
        cid=uuid.uuid4().hex[:8]
        conns.append({"id":cid,"platform":req.platform,"label":req.label or req.platform,"fields":req.fields})
        write_store(CONNECTIONS, conns)
    return {"id":cid}

@app.delete("/api/connections/{cid}")
def delete_connection(cid: str):
    with STORE_LOCK:
        write_store(CONNECTIONS, [c for c in read_store(CONNECTIONS, []) if c["id"]!=cid])
    return {"ok":True}

class QueueRequest(BaseModel):
    render_id: str
    caption: str = ""
    title: str = ""

@app.post("/api/queue")
def queue_post(req: QueueRequest):
    if not (OUTPUTS/f"{req.render_id}.mp4").exists(): raise HTTPException(404,"Rendered video not found")
    with STORE_LOCK:
        jobs=read_store(POSTS, [])
        job={"id":uuid.uuid4().hex[:8],"render_id":req.render_id,"caption":req.caption,
             "title":req.title or "DropCut export","status":"queued","detail":"",
             "connection_id":None,"platform":None}
        jobs.append(job); write_store(POSTS, jobs)
    return job

@app.get("/api/posts")
def list_posts():
    return read_store(POSTS, [])

@app.delete("/api/posts/{job_id}")
def delete_post(job_id: str):
    with STORE_LOCK:
        write_store(POSTS, [j for j in read_store(POSTS, []) if j["id"]!=job_id])
    return {"ok":True}

class PostRequest(BaseModel):
    job_id: str
    connection_id: str

@app.post("/api/post")
def post_job(req: PostRequest):
    with STORE_LOCK:
        jobs=read_store(POSTS, [])
        job=next((j for j in jobs if j["id"]==req.job_id), None)
        if not job: raise HTTPException(404,"Job not found")
        conn=next((c for c in read_store(CONNECTIONS, []) if c["id"]==req.connection_id), None)
        if not conn: raise HTTPException(404,"Connection not found")
        path=OUTPUTS/f"{job['render_id']}.mp4"
        if not path.exists(): raise HTTPException(404,"Rendered video not found")
        job.update(status="posting", connection_id=conn["id"], platform=conn["platform"], detail="")
        write_store(POSTS, jobs)
        try:
            job.update(status="published", detail=PUBLISHERS[conn["platform"]](path, conn["fields"], job))
        except Exception as e:
            job.update(status="failed", detail=str(e)[:500])
        write_store(POSTS, jobs)
        return job

def publish_facebook(path: Path, f: dict, job: dict) -> str:
    with path.open("rb") as fh:
        r=requests.post(f"https://graph-video.facebook.com/v21.0/{f['page_id']}/videos",
            data={"access_token":f["access_token"],"description":job["caption"]},
            files={"source":(path.name,fh,"video/mp4")}, timeout=900)
    d=r.json()
    if not r.ok or "id" not in d: raise RuntimeError(d.get("error",{}).get("message", r.text[:300]))
    return f"Facebook video id {d['id']}"

def publish_youtube(path: Path, f: dict, job: dict) -> str:
    meta={"snippet":{"title":job["title"][:100],"description":job["caption"][:5000]},
          "status":{"privacyStatus":"public"}}
    def start(token):
        return requests.post("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
            headers={"Authorization":f"Bearer {token}","Content-Type":"application/json","X-Upload-Content-Type":"video/mp4"},
            data=json.dumps(meta), timeout=60)
    r=start(f["access_token"])
    if r.status_code==401 and f.get("refresh_token") and f.get("client_id") and f.get("client_secret"):
        t=requests.post("https://oauth2.googleapis.com/token",
            data={"client_id":f["client_id"],"client_secret":f["client_secret"],
                  "refresh_token":f["refresh_token"],"grant_type":"refresh_token"}, timeout=60).json()
        if "access_token" not in t: raise RuntimeError(t.get("error_description","token refresh failed"))
        r=start(t["access_token"])
    if not r.ok: raise RuntimeError(r.text[:300])
    loc=r.headers.get("Location")
    if not loc: raise RuntimeError("No resumable session URL returned")
    with path.open("rb") as fh:
        up=requests.put(loc, data=fh, headers={"Content-Type":"video/mp4"}, timeout=1800)
    if not up.ok: raise RuntimeError(up.text[:300])
    return f"YouTube video id {up.json().get('id')}"

def publish_tiktok(path: Path, f: dict, job: dict) -> str:
    size=path.stat().st_size
    r=requests.post("https://open.tiktokapis.com/v2/post/publish/video/init/",
        headers={"Authorization":f"Bearer {f['access_token']}","Content-Type":"application/json"},
        json={"post_info":{"title":(job["caption"] or job["title"])[:2200],"privacy_level":"PUBLIC_TO_EVERYONE",
                          "disable_duet":False,"disable_comment":False,"disable_stitch":False},
              "source_info":{"source":"FILE_UPLOAD","video_size":size,"chunk_size":size,"total_chunk_count":1}},
        timeout=60)
    d=r.json()
    if d.get("error",{}).get("code") not in (None,"ok"): raise RuntimeError(d["error"].get("message", r.text[:300]))
    with path.open("rb") as fh:
        up=requests.put(d["data"]["upload_url"], data=fh,
            headers={"Content-Type":"video/mp4","Content-Range":f"bytes 0-{size-1}/{size}"}, timeout=1800)
    if not up.ok: raise RuntimeError(up.text[:300])
    return f"TikTok publish_id {d['data']['publish_id']}"

def publish_instagram(path: Path, f: dict, job: dict) -> str:
    video_url=f"{f['public_base_url'].rstrip('/')}/{job['render_id']}.mp4"
    d=requests.post(f"https://graph.facebook.com/v21.0/{f['ig_user_id']}/media",
        data={"media_type":"REELS","video_url":video_url,"caption":job["caption"],"access_token":f["access_token"]},
        timeout=120).json()
    if "id" not in d: raise RuntimeError(d.get("error",{}).get("message","container creation failed"))
    container=d["id"]
    for _ in range(36):
        s=requests.get(f"https://graph.facebook.com/v21.0/{container}",
            params={"fields":"status_code","access_token":f["access_token"]}, timeout=60).json()
        if s.get("status_code")=="FINISHED": break
        if s.get("status_code")=="ERROR": raise RuntimeError("Instagram container processing failed")
        time.sleep(5)
    else: raise RuntimeError("Instagram container timed out")
    p=requests.post(f"https://graph.facebook.com/v21.0/{f['ig_user_id']}/media_publish",
        data={"creation_id":container,"access_token":f["access_token"]}, timeout=120).json()
    if "id" not in p: raise RuntimeError(p.get("error",{}).get("message","publish failed"))
    return f"Instagram media id {p['id']}"

PUBLISHERS={"facebook":publish_facebook,"youtube":publish_youtube,"tiktok":publish_tiktok,"instagram":publish_instagram}
