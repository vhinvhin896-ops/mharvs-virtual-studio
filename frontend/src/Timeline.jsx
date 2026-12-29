import React, {useMemo, useRef} from 'react';
import {Split} from 'lucide-react';
import {fmt, compressMaps} from './editing.js';
import {TRANSITIONS} from './effects.js';

export default function Timeline({duration, segments, onChange, currentTime, onSeek, onSplit, titles=[], selectedTitle, onSelectTitle, audio={}, trans=[], onTransChange, ripple=false, peaks=null, silences=[]}){
  const trackRef=useRef(null);
  const dragRef=useRef(null);
  const map=useMemo(()=>compressMaps(segments),[segments]);
  if(!duration) return null;
  const dispTotal=ripple?map.total:duration;
  const pct=t=>Math.min(100,Math.max(0,t/dispTotal*100));
  const dPos=t=>ripple?map.o2e(t):t;
  const ePos=t=>ripple?t:map.e2o(t);
  function timeAt(e){
    const r=trackRef.current.getBoundingClientRect();
    return Math.min(dispTotal,Math.max(0,(e.clientX-r.left)/r.width*dispTotal));
  }
  function down(e){
    const h=e.target.closest('[data-edge]');
    e.currentTarget.setPointerCapture(e.pointerId);
    if(h) dragRef.current={type:'edge',i:+h.dataset.i,side:h.dataset.edge};
    else {dragRef.current={type:'playhead'};onSeek(timeAt(e));}
  }
  function move(e){
    const d=dragRef.current; if(!d) return;
    const t=timeAt(e);
    if(d.type==='playhead'){onSeek(t);return;}
    const segs=segments.map(s=>({...s})); const s=segs[d.i];
    const prev=segs[d.i-1], next=segs[d.i+1];
    const tOrig=ripple?map.e2o(t):t;
    if(d.side==='l') s.start=Math.max(prev?prev.end:0,Math.min(tOrig,s.end-0.1));
    else s.end=Math.min(next?next.start:duration,Math.max(tOrig,s.start+0.1));
    onChange(segs.map(x=>({start:+x.start.toFixed(3),end:+x.end.toFixed(3)})));
  }
  function up(){dragRef.current=null;}
  const gaps=[]; let cursor=0;
  for(const s of segments){ if(s.start>cursor+0.01) gaps.push({start:cursor,end:s.start}); cursor=Math.max(cursor,s.end); }
  if(cursor<duration-0.01) gaps.push({start:cursor,end:duration});
  const inGap=t=>gaps.some(g=>t>=g.start&&t<g.end);
  const musicStart=audio.musicStart||0;
  const musicEnd=Math.min(dispTotal,musicStart+(audio.musicDuration||dispTotal));
  const waveBars=(()=>{
    if(!peaks) return null;
    const N=peaks.length;
    const bars=[];
    for(let i=0;i<N;i++){
      const origT=(i+0.5)/N*duration;
      if(ripple&&inGap(origT)) continue;
      bars.push({x:pct(dPos(origT)),h:Math.max(4,peaks[i]*100)});
    }
    return bars;
  })();
  return <div className="timeline-wrap">
    <div className="tl">
      <div className="tl-labels"><span className="ruler-spacer"/><span>V1</span><span>T1</span><span>A1</span><span>A2</span></div>
      <div className="tl-body">
        <div className="ruler">{Array.from({length:7},(_,i)=><span key={i}>{fmt(dispTotal*i/6)}</span>)}</div>
        <div className="track v1" ref={trackRef} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          {!ripple&&gaps.map((g,i)=><div key={`g${i}`} className="gap" style={{left:`${pct(g.start)}%`,width:`${pct(g.end)-pct(g.start)}%`}} title={`Silence: ${fmt(g.start)} – ${fmt(g.end)}`}/>)}
          {segments.map((s,i)=><div key={i} className="clip" style={{left:`${pct(dPos(s.start))}%`,width:`${pct(s.end-s.start)}%`}} title={`${fmt(s.start)} – ${fmt(s.end)}`}>
            <div className="handle l" data-edge="l" data-i={i}/>
            <div className="handle r" data-edge="r" data-i={i}/>
          </div>)}
        </div>
        <div className="track t1">
          {titles.map(t=><div key={t.id} className={`tblock ${selectedTitle===t.id?'sel':''}`} style={{left:`${pct(ePos(t.start))}%`,width:`${Math.max(1,pct(ePos(t.end))-pct(ePos(t.start)))}%`}} title={t.text} onClick={()=>onSelectTitle?.(t.id)}>{t.text.slice(0,16)}</div>)}
        </div>
        <div className={`track a1 ${audio.muteOriginal?'muted':''}`}>
          {!ripple&&silences.map((g,i)=><div key={`s${i}`} className="sil-region" style={{left:`${pct(g.start)}%`,width:`${pct(g.end)-pct(g.start)}%`}}/>)}
          {waveBars
            ? <svg className="wave" viewBox="0 0 100 20" preserveAspectRatio="none">{waveBars.map((b,i)=><rect key={i} x={b.x} y={10-b.h/5} width={Math.max(0.18,100/(peaks.length*1.15))} height={b.h/5} fill="#cfc4f7"/>)}</svg>
            : segments.map((s,i)=><div key={i} className="ablock" style={{left:`${pct(dPos(s.start))}%`,width:`${pct(s.end-s.start)}%`}}/>)}
        </div>
        <div className="track a2">
          {audio.musicId&&musicEnd>musicStart&&<div className="mblock" style={{left:`${pct(musicStart)}%`,width:`${pct(musicEnd)-pct(musicStart)}%`}} title={audio.musicName||'Music'}/>}
        </div>
        <div className="playhead" style={{left:`${pct(dPos(currentTime))}%`}}/>
      </div>
    </div>
    <div className="timeline-tools">
      <button className="text-button split-button" onClick={()=>onSplit(currentTime)}><Split size={13}/> Split at {fmt(currentTime)}</button>
      <span className="muted">{ripple?'Ripple compress ON — gaps closed, captions & audio sumabay':'Drag clip edges to trim · click or drag V1 to scrub · click T1 blocks to edit text'}</span>
    </div>
    {segments.length>1&&<div className="junctions">
      {segments.slice(0,-1).map((s,i)=>{
        const t=trans[i]||{type:'cut',duration:0.5};
        return <label className="junction" key={i}>
          <small>J{i+1}</small>
          <select value={t.type} onChange={e=>onTransChange?.(i,{...t,type:e.target.value})}>{TRANSITIONS.map(tr=><option key={tr.id} value={tr.id}>{tr.label}</option>)}</select>
          <input type="number" step="0.1" min="0.1" max="1.5" value={t.duration} disabled={t.type==='cut'} onChange={e=>onTransChange?.(i,{...t,duration:Number(e.target.value)})}/>
        </label>;
      })}
    </div>}
  </div>;
}
