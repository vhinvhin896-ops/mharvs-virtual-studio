import {fmt} from './editing.js';

export const GREETING = "Hi! I'm your Mharvs Virtual Studio agent. 🎬 Upload a video (or type a prompt sa Generate panel), then tell me what to do — analyze silence, remove filler words, add captions, zoom/pan, and render. You can type in English or Tagalog.";

export const QUICK_ACTIONS = [
  {label:'Analyze video', command:'analyze the video'},
  {label:'Remove fillers', command:'remove filler words'},
  {label:'Captions + render', command:'add captions and render'},
  {label:'Render MP4', command:'render the video'},
  {label:'Reset cuts', command:'reset to full video'},
];

const TL = /\b(ang|ng|mo|ako|gusto|tanggalin|lagyan|alisin|ibalik|tulong|kamusta|kumusta|pwede|paano|gaano|nasaan|buong|walang|wala|isama|gawin|ilagay|maglagay|linisin|tapon)\b/;

export function interpret(raw, ctx){
  const t=' '+raw.toLowerCase().replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ')+' ';
  const tl=TL.test(t);
  const L=(en,tag)=>tl?tag:en;
  const has=re=>re.test(t);

  const greet=/^\s*(hi|hello|hey|kamusta|kumusta|musta|yo)\b/.test(raw.trim().toLowerCase());
  const help=has(/\b(help|tulong|commands|options|what can|ano ang kaya|paano gamitin)\b/);
  const status=has(/\b(status|stats|gaano|how long|nasaan|ilan)\b/);
  const reset=has(/\b(reset|restore|full|original|buong|ibalik)\b/);
  const fillers=has(/\bfillers?\b/)||(has(/\b(um|uh|erm|kwan|kwano)\b/)&&has(/\b(remove|tanggalin|alisin|delete|cut|linisin)\b/));
  const capWord=has(/\b(captions?|subtitles?|srt|vtt)\b/);
  const capOff=capWord&&(/(no|without|walang|wala)\s+(captions?|subtitles?)/.test(t)||/(captions?|subtitles?)\s+(off|alisin|tanggalin|remove)/.test(t)||/(remove|tanggalin|alisin)\s+(ang\s+|the\s+)?(captions?|subtitles?)/.test(t));
  const srt=has(/\bsrt\b/), vtt=has(/\bvtt\b/);
  const capDownload=(srt||vtt)&&has(/\b(download|kuhanin|save|export)\b/);
  const analyze=has(/\b(analyze|analyse|analysis|detect|transcribe|scan|silence|surii|tingnan|linisin)\b/);
  const render=(has(/\b(render|mp4|final|lutuin)\b/)||(has(/\b(export|download|gawin)\b/)&&(!capWord||has(/\bvideo\b/))))&&!capDownload;

  if(help) return {reply:L(
    "Here's what I can do:\n• \"analyze the video\" — silence detection + Whisper transcript\n• \"remove filler words\" — cuts um, uh, kwan…\n• \"add captions\" / \"burn captions\" — subtitles on the render\n• \"download srt\" / \"download vtt\" — caption files\n• \"render the video\" — export the edited MP4\n• \"reset to full video\" — undo all cuts\nCombine them, e.g. \"analyze, remove fillers, then render with captions\".",
    "Ito ang kaya ko:\n• \"analyze the video\" — silence detection + Whisper transcript\n• \"tanggalin ang filler words\" — tinatanggal ang um, uh, kwan…\n• \"lagyan ng captions\" / \"burn captions\" — subtitles sa render\n• \"download srt\" / \"download vtt\" — caption files\n• \"i-render ang video\" — export ng edited MP4\n• \"ibalik ang buong video\" — undo ng lahat ng cuts\nPwedeng pagsamahin, hal. \"analyze, tanggalin ang fillers, tapos render with captions\".") , steps:[]};

  if(status){
    const kept=(ctx.segments||[]).reduce((n,s)=>n+Math.max(0,s.end-s.start),0);
    return {reply: ctx.fileId
      ? L(`Status: video loaded (${fmt(ctx.duration)}), ${ctx.analysis?`${ctx.segments.length} keep segments, ${fmt(kept)} kept`:'not analyzed yet'}, captions ${ctx.burn?'ON':'OFF'}.`,
          `Status: may video (${fmt(ctx.duration)}), ${ctx.analysis?`${ctx.segments.length} keep segments, ${fmt(kept)} ang kept`:'hindi pa na-a-analyze'}, captions ${ctx.burn?'ON':'OFF'}.`)
      : L('No video loaded yet. Drag a file into the drop zone above.','Wala pang video. I-drag ang file sa drop zone sa itaas.'), steps:[]};
  }

  const steps=[];
  if(reset) steps.push({type:'reset',label:L('Reset to full video','Ibalik ang buong video')});
  const needAnalysis=(fillers||capWord||render)&&!ctx.analysis;
  if(analyze||needAnalysis) steps.push({type:'analyze',label:L('Analyze silence + transcribe','I-analyze ang silence at i-transcribe')});
  if(fillers) steps.push({type:'fillers',label:L('Remove filler words','Tanggalin ang filler words')});
  if(capOff) steps.push({type:'captionsOff',label:L('Turn captions off','I-off ang captions')});
  else if(capWord&&!capDownload) steps.push({type:'captionsOn',label:L('Enable burned-in captions','I-on ang captions sa video')});
  if(srt) steps.push({type:'srt',label:L('Download SRT captions','I-download ang SRT')});
  if(vtt) steps.push({type:'vtt',label:L('Download VTT captions','I-download ang VTT')});
  if(render) steps.push({type:'render',label:L('Render edited MP4','I-render ang edited MP4')});

  if(!steps.length){
    if(greet) return {reply:L("Hey! Ready when you are. Upload a video or try \"analyze the video\".","Uy! Ready na ako. Mag-upload ng video o subukan ang \"analyze the video\"."), steps:[]};
    return {reply:L("I didn't catch that. Try \"analyze the video\", \"remove filler words\", \"add captions and render\", or type \"help\".",
      "Hindi ko nakuha. Subukan ang \"analyze the video\", \"tanggalin ang filler words\", \"lagyan ng captions at i-render\", o i-type ang \"tulong\"."), steps:[]};
  }

  if(!ctx.fileId) return {reply:L("Upload a video first — drag it into the drop zone above, then tell me again.",
    "Mag-upload muna ng video — i-drag ito sa drop zone sa itaas, tapos sabihin mo ulit sa akin."), steps:[]};

  const reply=L("Got it! Here's my plan: ","Sige! Ito ang plano ko: ")+steps.map(s=>s.label).join(' → ')+'.';
  const doneText=render
    ? L('Done! Your edited MP4 is ready — download link below.','Tapos na! Ready na ang edited MP4 mo — nasa baba ang download link.')
    : L('All done! Review the timeline above.','Tapos na! Tingnan ang timeline sa itaas.');
  return {reply, steps, doneText};
}
