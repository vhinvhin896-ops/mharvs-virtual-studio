import React, {useState} from 'react';
import {Sparkles, Image as ImageIcon, Film, LoaderCircle} from 'lucide-react';
import {generateAnimation, generatePicture} from './generator.js';

export default function GeneratePanel({prompt, onPrompt, onClip, onAnimateImage, busy}){
  const [duration,setDuration]=useState(6);
  const [progress,setProgress]=useState(0);
  const [working,setWorking]=useState('');
  const [picture,setPicture]=useState(null);
  async function anim(){
    if(!prompt.trim()||working) return;
    setWorking('animation');setProgress(0);
    try{
      const file=await generateAnimation(prompt,{duration,onProgress:setProgress});
      onClip(file);
    }catch(e){onClip(null,e.message);}
    finally{setWorking('');setProgress(0);}
  }
  async function pic(){
    if(!prompt.trim()||working) return;
    setWorking('picture');
    try{
      const file=await generatePicture(prompt);
      const url=URL.createObjectURL(file);
      setPicture({file,url});
    }catch(e){onClip(null,e.message);}
    finally{setWorking('');}
  }
  async function animatePic(){
    if(!picture||working) return;
    setWorking('animate');
    try{ await onAnimateImage(picture.file); }
    finally{setWorking('');}
  }
  return <section className="generate">
    <div className="section-head"><div><small><Sparkles size={11}/> GENERATE</small><h3>Prompt → picture → video</h3></div><span className="muted">local procedural engine · walang cloud</span></div>
    <textarea className="gen-prompt" rows={2} placeholder="Hal. “neon city sa gabi, zoom in” o “ocean waves sunset pan”…" value={prompt} onChange={e=>onPrompt(e.target.value)}/>
    <div className="gen-row">
      <label>Duration<select value={duration} onChange={e=>setDuration(Number(e.target.value))}>{[4,6,8,10].map(d=><option key={d} value={d}>{d}s</option>)}</select></label>
      <button className="primary" disabled={!prompt.trim()||!!working||busy} onClick={anim}>{working==='animation'?<LoaderCircle size={15} className="spin"/>:<Film size={15}/>} Generate animation</button>
      <button className="tool-button" disabled={!prompt.trim()||!!working||busy} onClick={pic}>{working==='picture'?<LoaderCircle size={14} className="spin"/>:<ImageIcon size={14}/>} Generate picture</button>
      {picture&&<button className="tool-button" disabled={!!working||busy} onClick={animatePic}>{working==='animate'?<LoaderCircle size={14} className="spin"/>:<Sparkles size={14}/>} Animate picture (Ken Burns)</button>}
    </div>
    {working==='animation'&&<div className="gen-progress"><i style={{width:`${Math.round(progress*100)}%`}}/></div>}
    {picture&&<div className="gen-preview"><img src={picture.url} alt="Generated picture"/><small className="muted">Generated picture — i-animate para maging video clip sa bin.</small></div>}
  </section>;
}
