import React from 'react';
import {Music, Volume2, VolumeX, Trash2} from 'lucide-react';
import {fmt} from './editing.js';

export default function Mixer({audio, onAudio, onMusicFile, duration}){
  const slider=(label,key,min,max,step,unit='')=><label className="mix-row">
    <small>{label}</small>
    <input type="range" min={min} max={max} step={step} value={audio[key]} onChange={e=>onAudio({[key]:Number(e.target.value)})}/>
    <b>{audio[key]}{unit}</b>
  </label>;
  return <div className="mixer">
    <div className="section-head"><div><small>AUDIO TIMELINE & MIXER</small><h3>Tracks at levels</h3></div>
      <label className="tool-button"><Music size={14}/> Load music<input type="file" accept=".mp3,.wav,.m4a,.aac,.ogg,.flac,audio/*" onChange={e=>{const f=e.target.files?.[0]; if(f) onMusicFile(f); e.target.value='';}}/></label>
    </div>
    <div className="mix-track">
      <span className="mix-name"><Volume2 size={14}/> A1 · Original</span>
      <label className="burn-toggle"><input type="checkbox" checked={!!audio.muteOriginal} onChange={e=>onAudio({muteOriginal:e.target.checked})}/> Mute</label>
      <div className={`meter ${audio.muteOriginal?'off':''}`}><i style={{width:'78%'}}/></div>
    </div>
    <div className="mix-track">
      <span className="mix-name"><Music size={14}/> A2 · {audio.musicId?(audio.musicName||'Music'):'no music bed'}</span>
      {audio.musicId&&<button className="icon-button" title="Remove music" onClick={()=>onAudio({musicId:null,musicName:'',musicDuration:0})}><Trash2 size={14}/></button>}
      <div className={`meter music ${audio.musicId?'':'off'}`}><i style={{width:`${Math.round((audio.musicVolume||0)*100)}%`}}/></div>
    </div>
    {audio.musicId&&<div className="mix-controls">
      {slider('Music volume','musicVolume',0,1,0.05)}
      {slider('Fade in','fadeIn',0,3,0.1,'s')}
      {slider('Fade out','fadeOut',0,3,0.1,'s')}
      {slider('Start at','musicStart',0,Math.max(0,duration-1),0.1,'s')}
      <small className="muted">Music loops to fill the edit · {fmt(audio.musicDuration||0)} source</small>
    </div>}
    {!audio.musicId&&<p className="muted">Load a music bed para sa A2 track — ang Audio Bot ang awtomatikong mag-mi-mix nito.</p>}
  </div>;
}
