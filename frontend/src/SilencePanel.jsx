import React from 'react';
import {Scissors, Trash2, Zap} from 'lucide-react';
import {fmt} from './editing.js';

const PRESETS={
  conservative:{threshold_db:-40,min_silence:0.6,padding:0.25,min_keep:0.2},
  balanced:{threshold_db:-35,min_silence:0.45,padding:0.18,min_keep:0.12},
  aggressive:{threshold_db:-30,min_silence:0.3,padding:0.1,min_keep:0.08},
};

export default function SilencePanel({analysis, duration, kept, params, onParams, preset, onPreset, autoDelete, onAutoDelete, ripple, onRipple, onDeleteSilence, onReanalyze}){
  const silences=analysis?.silences||[];
  const removed=Math.max(0,duration-kept);
  const pctSaved=duration?Math.round(removed/duration*100):0;
  const slider=(label,key,min,max,step,fmtVal)=><div className="sil-row">
    <div className="sil-label"><small>{label}</small><b>{fmtVal(params[key])}</b></div>
    <input type="range" min={min} max={max} step={step} value={params[key]} onChange={e=>onParams({...params,[key]:Number(e.target.value)})}/>
  </div>;
  return <aside className="silence-panel">
    <div className="section-head"><div><small><Scissors size={11}/> SILENCE</small><h3>Clean up inspector</h3></div></div>
    <div className="sil-saved">
      <div><small>SAVED</small><b>{fmt(removed)}</b></div>
      <span className="sil-pct">{pctSaved}%</span>
      <div className="sil-bar"><i style={{width:`${pctSaved}%`}}/></div>
      <small className="muted">From {fmt(duration)} → {fmt(kept)} ({fmt(removed)} cut)</small>
    </div>
    <div className="sil-presets">
      <small>APPLIES TO ALL CLIPS</small>
      <div>{Object.keys(PRESETS).map(k=><button key={k} className={preset===k?'on':''} onClick={()=>{onPreset(k); onParams(PRESETS[k]); onReanalyze(PRESETS[k]);}}>{k.toUpperCase()}</button>)}</div>
    </div>
    <div className="sil-advanced">
      <small>ADVANCED</small>
      {slider('Silence Threshold','threshold_db',-60,-15,1,v=>`${v} dB`)}
      {slider('Min Duration','min_silence',0.1,1.5,0.05,v=>`${Math.round(v*1000)}ms`)}
      {slider('Min Keep','min_keep',0.05,1,0.05,v=>`${Math.round(v*1000)}ms`)}
      {slider('Padding','padding',0,0.5,0.02,v=>`${Math.round(v*1000)}ms`)}
    </div>
    <label className="pipeline-toggle"><input type="checkbox" checked={autoDelete} onChange={e=>onAutoDelete(e.target.checked)}/> <Zap size={12}/> Auto-delete detected silence</label>
    <label className="pipeline-toggle"><input type="checkbox" checked={ripple} onChange={e=>onRipple(e.target.checked)}/> Ripple compress — isara ang gaps, sumabay ang captions at audio</label>
    <div className="sil-list">
      <small>DETECTED SILENCES ({silences.length}) — manual delete</small>
      {silences.length===0&&<p className="muted">Walang na-detect na silence sa settings na ito.</p>}
      {silences.map((s,i)=><div className="sil-chip" key={i}>
        <span>{fmt(s.start)} – {fmt(s.end)}</span>
        <button className="icon-button" title="Delete this silence" onClick={()=>onDeleteSilence(s)}><Trash2 size={13}/></button>
      </div>)}
    </div>
  </aside>;
}
