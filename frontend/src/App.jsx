import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Upload, Scissors, Captions, WandSparkles, Download, Film, LoaderCircle, Trash2, Bot, FileText, Eraser, Users, Play, Pause, Plus} from 'lucide-react';
import ProTimeline from './ProTimeline.jsx';
import AgentChat from './AgentChat.jsx';
import Workers from './Workers.jsx';
import Office from './Office.jsx';
import MediaBin from './MediaBin.jsx';
import Mixer from './Mixer.jsx';
import TextEditor from './TextEditor.jsx';
import SilencePanel from './SilencePanel.jsx';
import GeneratePanel from './GeneratePanel.jsx';
import Workflow from './Workflow.jsx';
import {interpret, GREETING} from './agent.js';
import {fmt, subtractRanges, splitAt, remapCues, compressMaps} from './editing.js';
import {renderCaptionPNG, renderTextPNG} from './captions.js';
import {generateAnimation} from './generator.js';
import {ROLES, loadBots, saveBots, loadPref, savePref} from './workers.js';
import {API, POSITIONS} from './effects.js';

const DEFAULT_AUDIO={musicId:null,musicName:'',musicDuration:0,musicVolume:0.35,muteOriginal:false,fadeIn:1,fadeOut:1.5,musicStart:0};
const DEFAULT_PARAMS={threshold_db:-35,min_silence:0.45,padding:0.18,min_keep:0.12};

export default function App(){
  const [file,setFile]=useState(null), [fileId,setFileId]=useState(null), [duration,setDuration]=useState(0);
  const [analysis,setAnalysis]=useState(null), [segments,setSegments]=useState([]);
  const [busy,setBusy]=useState(''), [error,setError]=useState(''), [result,setResult]=useState(null);
  const [drag,setDrag]=useState(false);
  const [currentTime,setCurrentTime]=useState(0);
  const [burn,setBurn]=useState(false);
  const [agentOpen,setAgentOpen]=useState(false);
  const [messages,setMessages]=useState([]);
  const [agentBusy,setAgentBusy]=useState(false);
  const [view,setView]=useState('editing');
  const [bots,setBots]=useState(loadBots);
  const [autoPipeline,setAutoPipeline]=useState(()=>loadPref('dropcut.autoPipeline',true));
  const [autoPost,setAutoPost]=useState(()=>loadPref('dropcut.autoPost',false));
  const [autoApprove,setAutoApprove]=useState(()=>loadPref('dropcut.autoApprove',false));
  const [connections,setConnections]=useState([]);
  const [jobs,setJobs]=useState([]);
  const [media,setMedia]=useState([]);
  const [trans,setTrans]=useState([]);
  const [titles,setTitles]=useState([]);
  const [selectedTitle,setSelectedTitle]=useState(null);
  const [selectedSegment,setSelectedSegment]=useState(null);
  const [insp,setInsp]=useState('silence');
  const [overlays,setOverlays]=useState([]);
  const [crf,setCrf]=useState(20);
  const [res,setRes]=useState(0);
  const [aspect,setAspect]=useState('source');
  const histRef=useRef({past:[],future:[],last:null});
  const [audio,setAudio]=useState(DEFAULT_AUDIO);
  const [review,setReview]=useState(null);
  const [peaks,setPeaks]=useState(null);
  const [params,setParams]=useState(DEFAULT_PARAMS);
  const [preset,setPreset]=useState('balanced');
  const [autoDelete,setAutoDelete]=useState(()=>loadPref('mharvs.autoDelete',true));
  const [ripple,setRipple]=useState(()=>loadPref('mharvs.ripple',true));
  const [generatePrompt,setGeneratePrompt]=useState('');
  const [speed,setSpeed]=useState(1);
  const [playing,setPlaying]=useState(false);
  const videoRef=useRef(null);
  const seeded=useRef(false);
  const analysisCacheRef=useRef({});
  const reviewCtxRef=useRef(null);
  const peaksCacheRef=useRef({});
  const stateRef=useRef({});
  stateRef.current={fileId,analysis,segments,duration,burn,result,jobs,connections,autoPost,autoPipeline,autoApprove,trans,titles,audio,params,autoDelete,ripple,prompt:generatePrompt,overlays,crf,res,aspect};
  const botsRef=useRef(bots); botsRef.current=bots;
  const workingRef=useRef(new Set());
  const total=useMemo(()=>segments.reduce((n,s)=>n+Math.max(0,s.end-s.start),0),[segments]);
  useEffect(()=>{saveBots(bots);},[bots]);
  useEffect(()=>{savePref('dropcut.autoPipeline',autoPipeline);},[autoPipeline]);
  useEffect(()=>{savePref('dropcut.autoPost',autoPost);},[autoPost]);
  useEffect(()=>{savePref('dropcut.autoApprove',autoApprove);},[autoApprove]);
  useEffect(()=>{savePref('mharvs.autoDelete',autoDelete);},[autoDelete]);
  useEffect(()=>{savePref('mharvs.ripple',ripple);},[ripple]);
  useEffect(()=>{
    if(!fileId){setPeaks(null);return;}
    if(peaksCacheRef.current[fileId]){setPeaks(peaksCacheRef.current[fileId]);return;}
    let dead=false;
    (async()=>{
      try{
        const buf=await fetch(`${API}/api/media/${fileId}`).then(r=>r.arrayBuffer());
        const AC=window.AudioContext||window.webkitAudioContext;
        const ac=new AC();
        const audioBuf=await ac.decodeAudioData(buf);
        const data=audioBuf.getChannelData(0);
        const N=240, bucket=Math.floor(data.length/N)||1;
        const out=[];
        for(let i=0;i<N;i++){
          let m=0;
          for(let j=i*bucket;j<(i+1)*bucket;j+=32){const v=Math.abs(data[j]||0);if(v>m)m=v;}
          out.push(m);
        }
        ac.close();
        if(!dead){peaksCacheRef.current[fileId]=out;setPeaks(out);}
      }catch{if(!dead)setPeaks(null);}
    })();
    return ()=>{dead=true;};
  },[fileId]);
  useEffect(()=>{
    setTrans(old=>{
      const want=Math.max(0,segments.length-1);
      if(old.length===want) return old;
      const next=old.slice(0,want);
      while(next.length<want) next.push({type:'fade',duration:0.5});
      return next;
    });
  },[segments.length]);
  async function refreshSocial(){
    try{
      const [c,p]=await Promise.all([fetch(API+'/api/connections').then(r=>r.json()),fetch(API+'/api/posts').then(r=>r.json())]);
      setConnections(Array.isArray(c)?c:[]); setJobs(Array.isArray(p)?p:[]);
    }catch{}
  }
  useEffect(()=>{refreshSocial();},[]);
  useEffect(()=>{if(view!=='editing') refreshSocial();},[view]);
  async function request(path, options={}){
    const r=await fetch(API+path,options);
    const data=await r.json().catch(()=>({detail:'Unexpected server response'}));
    if(!r.ok) throw new Error(data.detail||'Request failed');
    return data;
  }
  function botPatch(id,patch){setBots(old=>old.map(b=>b.id===id?{...b,...patch}:b));}
  function botLog(id,line){setBots(old=>old.map(b=>b.id===id?{...b,log:[...(b.log||[]),line].slice(-25)}:b));}
  async function runWorker(botId,action,ctx=stateRef.current){
    const bot=botsRef.current.find(b=>b.id===botId);
    if(!bot) throw new Error('Bot not found');
    if(workingRef.current.has(botId)) throw new Error(`${bot.name} is busy`);
    const label=ROLES[bot.role]?.actions.find(a=>a.id===action)?.label||action;
    botPatch(botId,{status:'working',task:label});
    botLog(botId,'→ '+label);
    if(action==='autoTransitions') botLog(botId,`👁 ${Math.max(0,ctx.segments.length-1)} junctions detected`);
    if(action==='autoMix') botLog(botId,ctx.audio?.musicId?'👁 music bed detected':'👁 no music bed');
    if(action==='autoTitles') botLog(botId,ctx.analysis?.transcript?.length?`👁 ${ctx.analysis.transcript.length} speech sections detected`:'👁 no speech yet');
    if(['zoomin','zoomout','pan','kenburns'].includes(action)) botLog(botId,ctx.fileId?'👁 source clip detected':'👁 no source clip');
    if(action==='generate') botLog(botId,ctx.prompt?`👁 prompt: "${ctx.prompt.slice(0,40)}"`:'👁 no prompt yet');
    workingRef.current.add(botId);
    try{
      const s=ctx;
      let detail='', patch={};
      if(action==='analyze'){
        if(!s.fileId) throw new Error('Upload a video first');
        const d=await doAnalyze(s.fileId,s.params);
        detail=`${d.keep_segments.length} segments · ${d.fillers?.length||0} fillers`;
        patch={analysis:d,segments:s.autoDelete?d.keep_segments:[{start:0,end:d.duration}]};
      }else if(action==='fillers'){
        const r=applyFillers(s.segments,s.analysis);
        detail=r.count?`${r.count} fillers removed`:'no fillers found';
        patch={segments:r.segs};
      }else if(action==='autoTransitions'){
        const n=s.segments.length-1;
        if(n<=0){detail='single clip — no junctions';}
        else{
          const next=Array.from({length:n},(_,i)=>{
            const gap=s.segments[i+1].start-s.segments[i].end;
            return {type:gap>0.8?'fadeblack':'fade',duration:0.4};
          });
          setTrans(next); patch={trans:next};
          detail=`${n} junctions → crossfade/dip-to-black`;
        }
      }else if(action==='autoMix'){
        if(s.audio?.musicId){
          const next={...s.audio,musicVolume:0.3,fadeIn:1,fadeOut:1.5,musicStart:0};
          setAudio(next); patch={audio:next};
          detail='music at 30% + fades';
        }else detail='no music bed — skip';
      }else if(action==='autoTitles'){
        const tr=s.analysis?.transcript||[];
        if(!tr.length){detail='no speech — skip';}
        else{
          const tot=s.segments.reduce((n,x)=>n+(x.end-x.start),0);
          const open={id:'t'+Math.random().toString(36).slice(2,8),text:tr[0].text.slice(0,48),start:0,end:+Math.min(3,tot*0.25).toFixed(2),font:'DM Sans',size:44,color:'#b7f36b',pos:'top'};
          const close={id:'t'+Math.random().toString(36).slice(2,8),text:tr[tr.length-1].text.slice(0,48),start:+Math.max(0,tot-2.5).toFixed(2),end:+tot.toFixed(2),font:'DM Sans',size:36,color:'#ffffff',pos:'bottom'};
          const next=[open,close];
          setTitles(next); setSelectedTitle(open.id); patch={titles:next};
          detail='opening + end card added';
        }
      }else if(action==='zoomin'||action==='zoomout'||action==='pan'||action==='kenburns'){
        if(!s.fileId) throw new Error('Upload a video first');
        const mode={zoomin:'zoomin',zoomout:'zoomout',pan:'panright',kenburns:'kenburns'}[action];
        const d=await request('/api/animate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({source_id:s.fileId,kind:'video',mode,duration:5})});
        setMedia(old=>[...old,{fileId:d.file_id,name:`${mode}-clip.mp4`,duration:d.duration,size:0}]);
        detail=`${mode} clip added to bin`;
      }else if(action==='generate'){
        if(!s.prompt?.trim()) throw new Error('Type a prompt in the Generate panel first');
        const file=await generateAnimation(s.prompt,{duration:6});
        await uploadMany([file]);
        detail='generated clip uploaded + pipeline started';
      }else if(action==='render'||action==='renderCaptions'){
        if(!s.fileId) throw new Error('Upload a video first');
        const withCaptions=action==='renderCaptions'?true:s.burn;
        const d=await doRender(s.segments,withCaptions,s.analysis?.transcript||[],s.fileId,{trans:s.trans,titles:s.titles,audio:s.audio},s.overlays,s.crf,s.res,s.aspect);
        detail='MP4 ready'+(withCaptions?' + captions':'');
        patch={result:API+d.download_url};
      }else if(action==='prepare'){
        const rid=(s.result||'').split('/api/download/')[1];
        if(!rid) throw new Error('No render yet — run the renderer first');
        const caption=(s.analysis?.transcript||[]).map(t=>t.text).join(' ');
        const job=await request('/api/queue',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({render_id:rid,caption})});
        await refreshSocial();
        detail=`job ${job.id} queued`;
        if(stateRef.current.autoPost&&stateRef.current.connections.length){
          const posted=await postNow(job.id,stateRef.current.connections[0].id);
          detail=`job ${job.id} ${posted.status}`;
        }
      }else if(action==='post'){
        const job=[...stateRef.current.jobs].reverse().find(j=>j.status==='queued'||j.status==='failed');
        if(!job) throw new Error('No queued post');
        const conn=stateRef.current.connections[0];
        if(!conn) throw new Error('Add a connection in the Poster Desk first');
        const posted=await postNow(job.id,conn.id);
        detail=`${posted.status}${posted.detail?': '+posted.detail.slice(0,80):''}`;
        if(posted.status==='failed') throw new Error(posted.detail||'Post failed');
      }
      botPatch(botId,{status:'done'});
      botLog(botId,'✓ '+detail);
      return {detail,patch};
    }catch(e){
      botPatch(botId,{status:'error'});
      botLog(botId,'✗ '+e.message);
      throw e;
    }finally{
      workingRef.current.delete(botId);
    }
  }
  async function finishPipeline(ctx){
    const rn=botsRef.current.find(b=>b.role==='renderer'), ps=botsRef.current.find(b=>b.role==='poster');
    if(rn) Object.assign(ctx,(await runWorker(rn.id,ctx.burn?'renderCaptions':'render',ctx)).patch);
    if(ps) await runWorker(ps.id,'prepare',ctx);
    setReview(null); reviewCtxRef.current=null;
  }
  async function pipeline(initial={}){
    const ctx={...stateRef.current,...initial};
    const byRole=r=>botsRef.current.find(b=>b.role===r);
    const ed=byRole('editor');
    if(ed){
      Object.assign(ctx,(await runWorker(ed.id,'analyze',ctx)).patch);
      Object.assign(ctx,(await runWorker(ed.id,'fillers',ctx)).patch);
    }
    for(const role of ['transitions','audio','text']){
      const b=byRole(role);
      if(b) Object.assign(ctx,(await runWorker(b.id,ROLES[role].actions[0].id,ctx)).patch);
    }
    if(stateRef.current.autoApprove) await finishPipeline(ctx);
    else{
      reviewCtxRef.current=ctx;
      setReview({summary:`${ctx.segments.length} clips · ${(ctx.titles||[]).length} titles · ${(ctx.trans||[]).filter(t=>t.type!=='cut').length} transitions · ${ctx.audio?.musicId?'music bed':'no music'}`});
    }
  }
  async function uploadMany(files){
    const vids=(files||[]).filter(f=>f&&(f.type.startsWith('video/')||/\.(mp4|mov|m4v|webm|mkv)$/i.test(f.name||'')));
    if(!vids.length) return;
    setBusy(`Uploading ${vids.length} video${vids.length>1?'s':''}…`);setError('');
    const added=[];
    for(const f of vids){
      try{
        const body=new FormData();body.append('file',f);
        const d=await request('/api/upload',{method:'POST',body});
        added.push({fileId:d.file_id,name:f.name,duration:d.duration,size:f.size});
      }catch(e){setError(e.message);}
    }
    setBusy('');
    if(!added.length) return;
    setMedia(old=>[...old,...added]);
    const first=added[0];
    setFile({name:first.name,size:first.size});setFileId(first.fileId);setDuration(first.duration);setCurrentTime(0);
    setAnalysis(null);setSegments([]);setResult(null);setReview(null);
    if(stateRef.current.autoPipeline) pipeline({fileId:first.fileId,duration:first.duration,analysis:null,segments:[],result:null,trans:[]}).catch(()=>{});
  }
  function selectMedia(id){
    if(id===fileId) return;
    if(fileId) analysisCacheRef.current[fileId]={analysis,segments};
    const m=media.find(x=>x.fileId===id); if(!m) return;
    const cached=analysisCacheRef.current[id];
    setFileId(id);setFile({name:m.name,size:m.size});setDuration(m.duration);setCurrentTime(0);setResult(null);
    setAnalysis(cached?.analysis||null);setSegments(cached?.segments||[]);
  }
  function removeMedia(id){
    const rest=media.filter(m=>m.fileId!==id);
    setMedia(rest);
    if(id===fileId){
      if(rest.length) selectMedia(rest[0].fileId);
      else{setFileId(null);setFile(null);setDuration(0);setAnalysis(null);setSegments([]);setResult(null);}
    }
  }
  async function onMusicFile(f){
    setBusy('Uploading music…');setError('');
    try{
      const body=new FormData();body.append('file',f);
      const d=await request('/api/audio',{method:'POST',body});
      setAudio(old=>({...old,musicId:d.audio_id,musicName:f.name,musicDuration:d.duration}));
    }catch(e){setError(e.message);}
    finally{setBusy('');}
  }
  async function doAnalyze(fid=stateRef.current.fileId, p=stateRef.current.params){
    const d=await request(`/api/analyze/${fid}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p||DEFAULT_PARAMS)});
    if(!d.silences?.length){
      // Adaptive sensitivity: room tone often sits above -35 dB; retry aggressive once.
      try{
        const d2=await request(`/api/silence/${fid}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({threshold_db:-30,min_silence:0.3,padding:0.1,min_keep:0.08})});
        if(d2.silences?.length){
          d.keep_segments=d2.keep_segments; d.silences=d2.silences;
          setParams({threshold_db:-30,min_silence:0.3,padding:0.1,min_keep:0.08}); setPreset('aggressive');
        }
      }catch{}
    }
    setAnalysis(d);
    setSegments(stateRef.current.autoDelete?d.keep_segments:[{start:0,end:d.duration}]);
    setCurrentTime(0);
    return d;
  }
  async function reanalyzeSilence(p){
    const fid=stateRef.current.fileId; if(!fid) return;
    try{
      const d=await request(`/api/silence/${fid}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)});
      setAnalysis(old=>old?{...old,keep_segments:d.keep_segments,silences:d.silences}:old);
      if(stateRef.current.autoDelete) setSegments(d.keep_segments);
    }catch(e){setError(e.message);}
  }
  function deleteSilence(range){
    setSegments(old=>subtractRanges(old,[range],0));
  }
  function seekDisplay(t){
    const orig=stateRef.current.ripple?compressMaps(stateRef.current.segments).e2o(t):t;
    seek(orig);
  }
  useEffect(()=>{
    const snap={segments,titles,overlays,trans};
    const h=histRef.current;
    if(h.last&&JSON.stringify(h.last)!==JSON.stringify(snap)){
      h.past.push(h.last); if(h.past.length>50) h.past.shift(); h.future=[];
    }
    h.last=snap;
  },[segments,titles,overlays,trans]);
  function undo(){
    const h=histRef.current; if(!h.past.length) return;
    const prev=h.past.pop(); h.future.push(h.last); h.last=prev;
    setSegments(prev.segments);setTitles(prev.titles);setOverlays(prev.overlays);setTrans(prev.trans);
  }
  function redo(){
    const h=histRef.current; if(!h.future.length) return;
    const nxt=h.future.pop(); h.past.push(h.last); h.last=nxt;
    setSegments(nxt.segments);setTitles(nxt.titles);setOverlays(nxt.overlays);setTrans(nxt.trans);
  }
  function addPiP(fid){
    const m=media.find(x=>x.fileId===fid); if(!m) return;
    const tot=compressMaps(segments).total||duration;
    setOverlays(old=>[...old,{id:'pip'+Math.random().toString(36).slice(2,8),fileId:fid,name:m.name,start:0,end:Math.min(4,tot),scale:0.35,opacity:1,fx:0.62,fy:0.62,fx1:0.62,fy1:0.62}]);
    setInsp('pip');
  }
  useEffect(()=>{
    function onKey(e){
      const tag=(e.target.tagName||'').toLowerCase();
      if(tag==='input'||tag==='textarea'||tag==='select') return;
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault(); e.shiftKey?redo():undo(); return;}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault(); redo(); return;}
      if(e.key===' '){e.preventDefault(); togglePlay(); return;}
      if(e.key.toLowerCase()==='s'){setSegments(old=>splitAt(old,currentTime)); return;}
      if(e.key==='Delete'||e.key==='Backspace'){
        if(selectedSegment!=null) setSegments(old=>old.filter((_,j)=>j!==selectedSegment));
        else if(selectedTitle) setTitles(old=>old.filter(t=>t.id!==selectedTitle));
      }
    }
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  },[currentTime,selectedSegment,selectedTitle]);
  function togglePlay(){
    const v=videoRef.current; if(!v) return;
    if(v.paused){v.play();setPlaying(true);}else{v.pause();setPlaying(false);}
  }
  function changeSpeed(s){
    setSpeed(s);
    if(videoRef.current) videoRef.current.playbackRate=s;
  }
  async function onClip(file,err){
    if(err){setError(err);return;}
    if(file) await uploadMany([file]);
  }
  async function onAnimateImage(file){
    setBusy('Animating picture…');setError('');
    try{
      const body=new FormData();body.append('file',file);
      const img=await request('/api/image',{method:'POST',body});
      const d=await request('/api/animate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({source_id:img.image_id,kind:'image',mode:'kenburns',duration:5})});
      setMedia(old=>[...old,{fileId:d.file_id,name:`kenburns-${file.name}`,duration:d.duration,size:0}]);
    }catch(e){setError(e.message);}
    finally{setBusy('');}
  }
  async function analyze(){
    if(!fileId)return;
    setBusy('Detecting silence and transcribing with Whisper…');setError('');setResult(null);
    try{await doAnalyze();}catch(e){setError(e.message);}
    finally{setBusy('');}
  }
  function update(i,key,value){setSegments(old=>old.map((s,j)=>j===i?{...s,[key]:Number(value)}:s));}
  async function doRender(segs=segments, burnArg=burn, transcript=analysis?.transcript||[], fid=stateRef.current.fileId, fx={trans,titles,audio}, ov=stateRef.current.overlays, crfArg=stateRef.current.crf, resArg=stateRef.current.res, aspectArg=stateRef.current.aspect){
    const vw=videoRef.current?.videoWidth||1280, vh=videoRef.current?.videoHeight||720;
    let captions=[];
    if(burnArg){
      const cues=remapCues(transcript,segs);
      if(!cues.length) throw new Error('No speech cues fall inside the kept segments — captions cannot be burned.');
      captions=await Promise.all(cues.map(async c=>({start:c.start,end:c.end,png:await renderCaptionPNG(c,vw,vh)})));
    }
    const titleItems=await Promise.all((fx.titles||[]).filter(t=>t.end>t.start).map(async t=>({
      start:t.start,end:t.end,
      png:await renderTextPNG(t.text,{font:t.font,size:t.size,color:t.color},vw,vh),
      x:POSITIONS[t.pos]?.x||'(W-w)/2',y:POSITIONS[t.pos]?.y||'H-h-40',
    })));
    const au=fx.audio||{};
    const audioPayload=(au.musicId||au.muteOriginal)?{music_id:au.musicId||undefined,music_volume:au.musicVolume,mute_original:!!au.muteOriginal,fade_in:au.fadeIn,fade_out:au.fadeOut,music_start:au.musicStart}:{};
    const d=await request('/api/render',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({file_id:fid,segments:segs,captions,transitions:fx.trans||[],audio:audioPayload,titles:titleItems,overlays:(ov||[]).map(o=>({file_id:o.fileId,start:o.start,end:o.end,scale:o.scale,opacity:o.opacity,fx:o.fx,fy:o.fy,fx1:o.fx1,fy1:o.fy1})),crf:crfArg,height:resArg||0,width:0,aspect:aspectArg||'source'})});
    setResult(API+d.download_url);
    return d;
  }
  async function render(){
    setBusy('Rendering edited MP4…');setError('');setResult(null);
    try{await doRender();}
    catch(e){setError(e.message);}
    finally{setBusy('');}
  }
  function applyFillers(segs=segments, source=analysis){
    const fillers=source?.fillers||[];
    if(!fillers.length) return {count:0, segs};
    const next=subtractRanges(segs,fillers);
    setSegments(next);
    return {count:fillers.length, segs:next};
  }
  async function downloadCaptions(format){
    const r=await fetch(`${API}/api/captions/${stateRef.current.fileId}?format=${format}`);
    if(!r.ok){const d=await r.json().catch(()=>({}));throw new Error(d.detail||'Captions unavailable');}
    const blob=await r.blob();
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`dropcut-captions.${format}`;a.click();URL.revokeObjectURL(a.href);
  }
  async function postNow(jobId,connId){
    const job=await request('/api/post',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({job_id:jobId,connection_id:connId})});
    await refreshSocial();
    return job;
  }
  async function addConnection(payload){
    try{await request('/api/connections',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});await refreshSocial();}
    catch(e){setError(e.message);}
  }
  async function deleteConnection(id){
    try{await request('/api/connections/'+id,{method:'DELETE'});await refreshSocial();}
    catch(e){setError(e.message);}
  }
  function seek(t){setCurrentTime(t);if(videoRef.current)videoRef.current.currentTime=t;}
  function push(msg){setMessages(m=>[...m,{id:Math.random().toString(36).slice(2),...msg}]);}
  function openAgent(){
    setAgentOpen(true);
    if(!seeded.current){seeded.current=true;push({role:'agent',text:GREETING});}
  }
  async function sendToAgent(text){
    if(!text.trim()||agentBusy)return;
    push({role:'user',text});
    const plan=interpret(text,{fileId,analysis,segments,duration,burn});
    push({role:'agent',text:plan.reply});
    if(!plan.steps.length)return;
    setAgentBusy(true);setBusy('Agent working…');setError('');setResult(null);
    let segs=segments, burnNext=burn, analysisNext=analysis, rendered=null, failed=false;
    for(const step of plan.steps){
      const id=Math.random().toString(36).slice(2);
      push({role:'step',id,label:step.label,status:'running'});
      let detail='';
      try{
        if(step.type==='analyze'){
          const d=await doAnalyze(); analysisNext=d; segs=d.keep_segments;
          detail=`${d.keep_segments.length} segments · ${d.transcript.length} speech sections${d.fillers?.length?` · ${d.fillers.length} fillers`:''}`;
        }else if(step.type==='fillers'){
          const r=applyFillers(segs,analysisNext); segs=r.segs;
          detail=r.count?`${r.count} filler words removed`:'No filler words found';
        }else if(step.type==='captionsOn'){
          burnNext=true;setBurn(true);detail='Captions will be burned into the render';
        }else if(step.type==='captionsOff'){
          burnNext=false;setBurn(false);detail='Captions disabled';
        }else if(step.type==='reset'){
          segs=[{start:0,end:duration}];setSegments(segs);detail='Full video restored';
        }else if(step.type==='srt'||step.type==='vtt'){
          await downloadCaptions(step.type);detail=`dropcut-captions.${step.type} saved`;
        }else if(step.type==='render'){
          rendered=await doRender(segs,burnNext,analysisNext?.transcript||[]);detail='MP4 export complete';
        }
        setMessages(m=>m.map(x=>x.id===id?{...x,status:'done',detail}:x));
      }catch(e){
        setMessages(m=>m.map(x=>x.id===id?{...x,status:'error',detail:e.message}:x));
        push({role:'agent',text:`⚠️ ${e.message}`});
        failed=true;break;
      }
    }
    if(!failed) push({role:'agent',text:plan.doneText||'Done!',href:rendered?API+rendered.download_url:null});
    setAgentBusy(false);setBusy('');
  }
  const workersEl=<Workers
      bots={bots}
      onAdd={(name,role)=>setBots(old=>[...old,{id:'bot-'+Math.random().toString(36).slice(2,8),name,role,status:'idle',task:'',log:[]}])}
      onRemove={id=>setBots(old=>old.filter(b=>b.id!==id))}
      onAssign={(id,action)=>runWorker(id,action).catch(()=>{})}
      autoPipeline={autoPipeline} onAutoPipeline={setAutoPipeline}
      autoPost={autoPost} onAutoPost={setAutoPost}
      autoApprove={autoApprove} onAutoApprove={setAutoApprove}
      review={review}
      onApprove={()=>{const ctx=reviewCtxRef.current; if(ctx) finishPipeline(ctx).catch(()=>{});}}
      onCancelReview={()=>{setReview(null);reviewCtxRef.current=null;}}
      connections={connections} onAddConnection={addConnection} onDeleteConnection={deleteConnection}
      jobs={jobs} onPostNow={(jobId,connId)=>postNow(jobId,connId).catch(e=>setError(e.message))}
      onDeleteJob={id=>request('/api/posts/'+id,{method:'DELETE'}).then(refreshSocial).catch(e=>setError(e.message))}
      onClose={()=>setView('editing')}/>;
  return <div className="layout">
    <main className="shell">
    <header><div className="brand"><div className="logo"><Scissors size={22}/></div><div><h1>MHARVS <span>VIRTUAL STUDIO</span></h1><p>LOCAL AI EDITING FLOOR</p></div></div><nav className="view-tabs">{[['editing','Editing'],['workplace','Workplace'],['workflow','Workflow']].map(([k,label])=><button key={k} className={view===k?'on':''} onClick={()=>setView(k)}>{label}</button>)}</nav><div className="header-right"><button className="primary export-btn" disabled={!segments.length||!!busy} onClick={render}><Download size={14}/> Export</button><button className={`agent-toggle ${agentOpen?'on':''}`} onClick={()=>agentOpen?setAgentOpen(false):openAgent()}><Bot size={15}/> AI AGENT</button><div className="status"><i/> LOCAL EDITOR</div></div></header>
    {view==='workplace'&&<Office bots={bots} review={review}/>}
    {view==='editing'&&<>
    <section className="editor-shell">
      <div className="editor-top">
      <div className="editor-left">
      <div className={`dropzone compact ${drag?'drag':''}`} onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);uploadMany(Array.from(e.dataTransfer.files||[]));}}>
        <input id="file" type="file" multiple accept="video/mp4,video/quicktime,video/webm,video/x-matroska" onChange={e=>{uploadMany(Array.from(e.target.files||[])); e.target.value='';}}/>
        <label htmlFor="file"><div className="upload-icon"><Upload size={16}/></div><strong>{file?file.name:'Drop videos / browse'}</strong><span>{file?`${fmt(duration)} · ${(file.size/1024/1024).toFixed(1)} MB`:'multi-select · MP4 MOV WEBM MKV'}</span></label>
      </div>
      <MediaBin compact media={media} activeId={fileId} onSelect={selectMedia} onRemove={removeMedia} onImport={uploadMany}/>
      {fileId&&<div className="video-preview"><video ref={videoRef} controls src={`${API}/api/media/${fileId}`} onTimeUpdate={e=>{
        const t=e.currentTarget.currentTime;
        const segs=stateRef.current.segments;
        if(segs.length&&stateRef.current.autoDelete){
          const inside=segs.some(s=>t>=s.start-0.03&&t<=s.end+0.03);
          if(!inside){
            const next=segs.find(s=>s.start>t);
            if(next){e.currentTarget.currentTime=next.start;setCurrentTime(next.start);return;}
            e.currentTarget.pause();setPlaying(false);setCurrentTime(segs[segs.length-1].end);return;
          }
        }
        setCurrentTime(t);
      }} onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)}/></div>}
      {fileId&&<div className="transport">
        <button className="tool-button" onClick={togglePlay}>{playing?<Pause size={14}/>:<Play size={14}/>}</button>
        {[1,2,4].map(s=><button key={s} className={`speed-btn ${speed===s?'on':''}`} onClick={()=>changeSpeed(s)}>{s}x</button>)}
        <span className="transport-time">{fmt(ripple?compressMaps(segments).o2e(currentTime):currentTime)} / {fmt(ripple?total:duration)}</span>
        <span className="muted">FRAMES {Math.round(currentTime*24)}</span>
      </div>}
      <div className="actions">
        <button className="primary" disabled={!fileId||!!busy} onClick={analyze}>{busy&&!analysis?<LoaderCircle className="spin"/>:<WandSparkles size={17}/>} Analyze with AI</button>
      </div>
      {busy&&<div className="progress"><LoaderCircle className="spin"/>{busy}</div>}
      {error&&<div className="error">{error}</div>}
      </div>
      <div className="editor-right">
        <div className="inspector-tabs">{[['silence','Silence'],['effects','Effects'],['audio','Audio'],['text','Text'],['pip','PiP'],['generate','Generate']].map(([k,l])=><button key={k} className={insp===k?'on':''} onClick={()=>setInsp(k)}>{l}</button>)}</div>
        <div className="inspector-body">
          {insp==='silence'&&(analysis?<SilencePanel analysis={analysis} duration={duration} kept={total} params={params}
            onParams={p=>{setParams(p);setPreset('');reanalyzeSilence(p);}}
            preset={preset} onPreset={setPreset}
            autoDelete={autoDelete} onAutoDelete={v=>{setAutoDelete(v); setSegments(v?analysis.keep_segments:[{start:0,end:duration}]);}}
            ripple={ripple} onRipple={setRipple}
            onDeleteSilence={deleteSilence} onReanalyze={reanalyzeSilence}/>:<p className="muted">Mag-Analyze muna para lumabas ang silence inspector.</p>)}
          {insp==='effects'&&(selectedSegment!=null&&segments[selectedSegment]?<div className="clip-fx">
            <small>CLIP {selectedSegment+1} · EFFECTS + SPEED</small>
            <label className="mix-row"><small>Speed</small><select value={segments[selectedSegment].speed||1} onChange={e=>setSegments(old=>old.map((s,j)=>j===selectedSegment?{...s,speed:Number(e.target.value)}:s))}>{[0.5,1,2,4].map(v=><option key={v} value={v}>{v}x</option>)}</select><b>{segments[selectedSegment].speed||1}x</b></label>
            {[['brightness','Brightness',-1,1,0.05],['contrast','Contrast',0,2,0.05],['saturation','Saturation',0,3,0.05],['blur','Blur',0,10,0.5]].map(([key,label,min,max,step])=>{
              const fx=segments[selectedSegment].fx||{};
              const def=key==='contrast'||key==='saturation'?1:0;
              return <label key={key} className="mix-row"><small>{label}</small>
                <input type="range" min={min} max={max} step={step} value={fx[key]??def} onChange={e=>setSegments(old=>old.map((s,j)=>j===selectedSegment?{...s,fx:{...(s.fx||{}),[key]:Number(e.target.value)}}:s))}/>
                <b>{(fx[key]??def).toFixed(2)}</b></label>;
            })}
            <button className="tool-button" onClick={()=>setSegments(old=>old.map((s,j)=>j===selectedSegment?{...s,fx:{}}:s))}>Reset effects</button>
          </div>:<p className="muted">Click ang clip sa timeline para i-edit ang effects at speed.</p>)}
          {insp==='audio'&&<Mixer audio={audio} onAudio={p=>setAudio(old=>({...old,...p}))} onMusicFile={onMusicFile} duration={duration}/>}
          {insp==='text'&&<TextEditor titles={titles} onTitles={setTitles} selected={selectedTitle} onSelect={setSelectedTitle} duration={duration}/>}
          {insp==='pip'&&<div className="pip-panel">
            <label className="tool-button"><Plus size={14}/> Add PiP clip
              <select value="" onChange={e=>{if(e.target.value) addPiP(e.target.value);}}><option value="">Pumili ng media…</option>{media.map(m=><option key={m.fileId} value={m.fileId}>{m.name}</option>)}</select>
            </label>
            {overlays.length===0&&<p className="muted">Walang overlay — magdagdag ng PiP clip (picture-in-picture) mula sa bin.</p>}
            {overlays.map(o=><div className="pip-item" key={o.id}>
              <b>{o.name}</b>
              {[['scale','Scale',0.1,1,0.05],['opacity','Opacity',0,1,0.05],['fx','From X',0,1,0.02],['fy','From Y',0,1,0.02],['fx1','To X',0,1,0.02],['fy1','To Y',0,1,0.02]].map(([key,label,min,max,step])=><label key={key} className="mix-row"><small>{label}</small><input type="range" min={min} max={max} step={step} value={o[key]} onChange={e=>setOverlays(old=>old.map(x=>x.id===o.id?{...x,[key]:Number(e.target.value)}:x))}/><b>{Number(o[key]).toFixed(2)}</b></label>)}
              <label className="mix-row"><small>IN / OUT</small><input type="number" step="0.1" min="0" value={o.start} onChange={e=>setOverlays(old=>old.map(x=>x.id===o.id?{...x,start:Number(e.target.value)}:x))}/><input type="number" step="0.1" min="0" value={o.end} onChange={e=>setOverlays(old=>old.map(x=>x.id===o.id?{...x,end:Number(e.target.value)}:x))}/></label>
              <button className="tool-button" onClick={()=>setOverlays(old=>old.filter(x=>x.id!==o.id))}><Trash2 size={13}/> Remove</button>
            </div>)}
          </div>}
          {insp==='generate'&&<GeneratePanel prompt={generatePrompt} onPrompt={setGeneratePrompt} onClip={onClip} onAnimateImage={onAnimateImage} busy={!!busy}/>}
        </div>
      </div>
      </div>
      <div className="editor-bottom">
        {analysis?<>
        <div className="stats"><div><small>KEPT DURATION</small><b>{fmt(total)}</b></div><div><small>REMOVED SILENCE</small><b>{fmt(Math.max(0,duration-total))}</b></div><div><small>EDIT SEGMENTS</small><b>{segments.length}</b></div></div>
        <ProTimeline duration={duration} segments={segments} onChange={setSegments} currentTime={currentTime} onSeek={seekDisplay} onSplit={t=>setSegments(old=>splitAt(old,t))} titles={titles} selectedTitle={selectedTitle} onSelectTitle={setSelectedTitle} audio={audio} onAudioPatch={p=>setAudio(old=>({...old,...p}))} onTitleMove={({id,start,end})=>setTitles(old=>old.map(t=>t.id===id?{...t,start:+start.toFixed(2),end:+end.toFixed(2)}:t))} trans={trans} onTransChange={(i,t)=>setTrans(old=>old.map((x,j)=>j===i?t:x))} ripple={ripple} peaks={peaks} silences={analysis?.silences||[]} onSelectSegment={setSelectedSegment} selectedSegment={selectedSegment} overlays={overlays} onOverlaysChange={setOverlays} onUndo={undo} onRedo={redo} canUndo={histRef.current.past.length>0} canRedo={histRef.current.future.length>0}/>
        <div className="segments-row">{segments.map((s,i)=><div className="segment" key={i}><b>Clip {i+1}</b><label>IN <input type="number" min="0" max={s.end} step=".1" value={s.start} onChange={e=>update(i,'start',e.target.value)}/></label><label>OUT <input type="number" min={s.start} max={duration} step=".1" value={s.end} onChange={e=>update(i,'end',e.target.value)}/></label><button className="icon-button" title="Remove segment" onClick={()=>setSegments(old=>old.filter((_,j)=>j!==i))}><Trash2 size={16}/></button></div>)}</div>
        <div className="edit-tools">
          <button className="tool-button" disabled={!analysis.fillers?.length||!!busy} onClick={()=>applyFillers()}><Eraser size={14}/> Remove filler words{analysis.fillers?.length?` (${analysis.fillers.length})`:''}</button>
          <button className="tool-button" disabled={!analysis.transcript?.length||!!busy} onClick={()=>downloadCaptions('srt').catch(e=>setError(e.message))}><FileText size={14}/> SRT</button>
          <button className="tool-button" disabled={!analysis.transcript?.length||!!busy} onClick={()=>downloadCaptions('vtt').catch(e=>setError(e.message))}><FileText size={14}/> VTT</button>
          <label className="burn-toggle"><input type="checkbox" checked={burn} onChange={e=>setBurn(e.target.checked)}/> Burn captions</label>
          <label className="burn-toggle">Quality<select value={crf} onChange={e=>setCrf(Number(e.target.value))}><option value={18}>High</option><option value={20}>Balanced</option><option value={23}>Small</option></select></label>
          <label className="burn-toggle">Resolution<select value={res} onChange={e=>setRes(Number(e.target.value))}><option value={0}>Source</option><option value={360}>360p</option><option value={480}>480p</option><option value={720}>720p</option><option value={1080}>1080p</option><option value={1440}>1440p</option><option value={2160}>4K 2160p</option></select></label>
          <label className="burn-toggle">Aspect<select value={aspect} onChange={e=>setAspect(e.target.value)}><option value="source">Source</option><option value="16:9">16:9</option><option value="9:16">9:16 vertical</option><option value="1:1">1:1 square</option><option value="4:5">4:5</option></select></label>
        </div>
        {analysis.transcript_error&&<p className="notice">Whisper transcript unavailable: {analysis.transcript_error}. Silence editing is still available.</p>}
        {analysis.transcript?.length>0&&<details><summary>View transcript ({analysis.transcript.length} speech sections)</summary><div className="transcript">{analysis.transcript.map((t,i)=><p key={i}><time>{fmt(t.start)}</time>{t.text}</p>)}</div></details>}
        <button className="primary render" disabled={!segments.length||!!busy} onClick={render}><Download size={17}/> Render edited MP4{burn?' + captions':''}</button>
        </>:<p className="muted">Upload at Analyze para lumabas ang malaking working area (timeline, effects, at export).</p>}
        {result&&<div className="success"><div><b>Your first cut is ready.</b><span>MP4 export completed successfully.</span></div><a href={result} download>Download video <Download size={16}/></a></div>}
      </div>
    </section></>}
    {view==='workplace'&&<div className="workplace-grid">{workersEl}</div>}
    {view==='workflow'&&<Workflow bots={bots} media={media} activeId={fileId} onSelectMedia={selectMedia} onImport={uploadMany} onAssign={(id,a)=>runWorker(id,a).catch(()=>{})} jobs={jobs} connections={connections} onPostNow={(j,c)=>postNow(j,c).catch(e=>setError(e.message))} onDeleteJob={id=>request('/api/posts/'+id,{method:'DELETE'}).then(refreshSocial).catch(e=>setError(e.message))} onAddConnection={addConnection} onDeleteConnection={deleteConnection} result={result} onRender={render} onRenderCaptions={()=>{setBurn(true);render();}} review={review} onApprove={()=>{const ctx=reviewCtxRef.current; if(ctx) finishPipeline(ctx).catch(()=>{});}} onCancelReview={()=>{setReview(null);reviewCtxRef.current=null;}} segments={segments} titles={titles} trans={trans} audio={audio}/>}
    <footer>MHARVS VIRTUAL STUDIO <span>•</span> Your footage stays on your computer’s local server.</footer>
    </main>
    <AgentChat open={agentOpen} onClose={()=>setAgentOpen(false)} messages={messages} onSend={sendToAgent} busy={agentBusy}/>
  </div>;
}
