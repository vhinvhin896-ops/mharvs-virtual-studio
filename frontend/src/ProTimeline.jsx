import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Timeline} from '@xzdarcy/react-timeline-editor';
import '@xzdarcy/react-timeline-editor/dist/react-timeline-editor.css';
import {Split, ZoomIn, ZoomOut, Scissors} from 'lucide-react';
import {fmt, compressMaps} from './editing.js';
import {TRANSITIONS} from './effects.js';

const EFFECTS={
  clip:{id:'clip',name:'Clip'},
  title:{id:'title',name:'Title'},
  audio:{id:'audio',name:'Audio'},
  music:{id:'music',name:'Music'},
};

export default function ProTimeline({duration, segments, onChange, currentTime, onSeek, onSplit, titles=[], selectedTitle, onSelectTitle, audio={}, onAudioPatch, onTitleMove, trans=[], onTransChange, ripple=true, peaks=null, silences=[], onSelectSegment, selectedSegment, overlays=[], onOverlaysChange, onUndo, onRedo, canUndo, canRedo}){
  const engineRef=useRef(null);
  const [scaleWidth,setScaleWidth]=useState(100);
  const map=useMemo(()=>compressMaps(segments),[segments]);
  const seq=ripple;
  const dispTotal=seq?map.total:duration;
  const place=(s,i)=>seq?map.o2e(s.start):s.start;
  const toSrc=t=>seq?map.e2o(t):t;
  const toDisp=t=>seq?map.o2e(t):t;
  useEffect(()=>{
    engineRef.current?.setTime(toDisp(currentTime));
  },[currentTime,segments,ripple]);
  const editorData=useMemo(()=>{
    const v1=segments.map((s,i)=>({id:`seg${i}`,start:place(s,i),end:place(s,i)+map.durs[i],effectId:'clip',flexible:true,movable:seq,minStart:0,maxEnd:dispTotal,idx:i,srcStart:s.start,srcEnd:s.end}));
    const v2=overlays.map(o=>({id:o.id,start:o.start,end:o.end,effectId:'pip',flexible:true,movable:true,minStart:0,maxEnd:dispTotal}));
    const t1=titles.map(t=>({id:t.id,start:toDisp(t.start),end:toDisp(t.end),effectId:'title',flexible:true,movable:true,minStart:0,maxEnd:dispTotal}));
    const a1=segments.map((s,i)=>({id:`aud${i}`,start:place(s,i),end:place(s,i)+map.durs[i],effectId:'audio',flexible:false,movable:false,idx:i,srcStart:s.start,srcEnd:s.end}));
    const a2=audio.musicId?[{id:'music',start:audio.musicStart||0,end:Math.min(dispTotal,(audio.musicStart||0)+(audio.musicDuration||dispTotal)),effectId:'music',flexible:false,movable:true,minStart:0,maxEnd:dispTotal}]:[];
    return [
      {id:'v1',actions:v1,rowHeight:40},
      {id:'v2',actions:v2,rowHeight:26},
      {id:'t1',actions:t1,rowHeight:26},
      {id:'a1',actions:a1,rowHeight:30},
      {id:'a2',actions:a2,rowHeight:24},
    ];
  },[segments,titles,audio,overlays,ripple,duration,dispTotal]);
  function originRow(effectId){return effectId==='title'?'t1':effectId==='music'?'a2':effectId==='pip'?'v2':'v1';}
  function handleMove({action,row,start,end}){
    if(row.id==='v1'&&seq){
      const idx=action.idx;
      const rest=segments.filter((_,i)=>i!==idx);
      const center=(start+end)/2;
      let acc=0, insert=rest.length;
      for(let i=0;i<rest.length;i++){
        const d=(rest[i].end-rest[i].start)/(rest[i].speed||1);
        if(center<acc+d/2){insert=i;break;}
        acc+=d;
      }
      const next=[...rest.slice(0,insert),segments[idx],...rest.slice(insert)];
      onChange(next);
    }else if(row.id==='v2'){
      onOverlaysChange?.(overlays.map(o=>o.id===action.id?{...o,start:+start.toFixed(2),end:+end.toFixed(2)}:o));
    }else if(row.id==='t1'){
      onSelectTitle?.(action.id);
      onTitleMove?.({id:action.id,start:toSrc(start),end:toSrc(end)});
    }else if(row.id==='a2'){
      onAudioPatch?.({musicStart:toSrc(start)});
    }
  }
  function handleResize({action,row,start,end,dir}){
    if(row.id==='v1'){
      const i=action.idx; const s=segments[i];
      const p=place(s,i);
      const delta=(dir==='left'?start-p:end-(p+map.durs[i]))*(s.speed||1);
      const next=segments.map((x,j)=>{
        if(j!==i) return x;
        if(dir==='left') return {...x,start:Math.max(0,Math.min(x.end-0.1,x.start+delta))};
        return {...x,end:Math.min(duration,Math.max(x.start+0.1,x.end+delta))};
      });
      onChange(next);
    }else if(row.id==='v2'){
      onOverlaysChange?.(overlays.map(o=>o.id===action.id?{...o,start:+start.toFixed(2),end:+end.toFixed(2)}:o));
    }else if(row.id==='t1'){
      onTitleMove?.({id:action.id,start:toSrc(start),end:toSrc(end)});
    }
  }
  function renderAction(action){
    if(action.effectId==='clip'){
      return <div className={`pro-clip ${selectedSegment===action.idx?'sel':''}`} onClick={()=>onSelectSegment?.(action.idx)}>
        <b>Clip {action.idx+1}</b><small>{fmt(action.srcEnd-action.srcStart)}</small>
      </div>;
    }
    if(action.effectId==='audio'){
      const bars=[];
      if(peaks){
        const N=peaks.length;
        const a=Math.floor(action.srcStart/duration*N), b=Math.ceil(action.srcEnd/duration*N);
        for(let i=a;i<b;i++) bars.push(peaks[i]||0);
      }
      return <div className="pro-audio">{bars.length?<svg viewBox={`0 0 ${bars.length} 20`} preserveAspectRatio="none">{bars.map((v,i)=><rect key={i} x={i} y={10-Math.max(1,v*10)} width={0.8} height={Math.max(2,v*20)} fill="#cfc4f7"/>)}</svg>:<small>A1</small>}</div>;
    }
    if(action.effectId==='pip'){
      const o=overlays.find(x=>x.id===action.id);
      return <div className="pro-pip">{o?.name||'PiP'}</div>;
    }
    if(action.effectId==='title'){
      const t=titles.find(x=>x.id===action.id);
      return <div className={`pro-title ${selectedTitle===action.id?'sel':''}`} onClick={()=>onSelectTitle?.(action.id)}>{t?.text.slice(0,20)||'Title'}</div>;
    }
    return <div className="pro-music">{audio.musicName||'Music'}</div>;
  }
  return <div className="pro-timeline">
    <div className="pro-toolbar">
      <button className="tool-button" disabled={!canUndo} onClick={onUndo} title="Undo (Ctrl+Z)">↶</button>
      <button className="tool-button" disabled={!canRedo} onClick={onRedo} title="Redo (Ctrl+Shift+Z)">↷</button>
      <button className="tool-button" onClick={()=>onSplit(currentTime)}><Split size={13}/> Split</button>
      <button className="tool-button" onClick={()=>setScaleWidth(w=>Math.max(40,w-30))}><ZoomOut size={13}/></button>
      <button className="tool-button" onClick={()=>setScaleWidth(w=>Math.min(260,w+30))}><ZoomIn size={13}/></button>
      <span className="muted">{seq?'Sequence view (ripple compress)':'Source view (gaps visible)'} · drag clips to reorder · drag edges to trim · double-click row to seek</span>
      <span className="transport-time">{fmt(toDisp(currentTime))} / {fmt(dispTotal)}</span>
    </div>
    <Timeline
      ref={engineRef}
      editorData={editorData}
      effects={EFFECTS}
      scale={1}
      scaleSplitCount={10}
      scaleWidth={scaleWidth}
      startLeft={10}
      rowHeight={32}
      gridSnap
      dragLine
      autoScroll
      minScaleCount={20}
      getActionRender={renderAction}
      onActionMoving={({action,row})=>!row||row.id===originRow(action.effectId)}
      onActionMoveEnd={handleMove}
      onActionResizeEnd={handleResize}
      onClickTimeArea={t=>{onSeek(t);}}
      onCursorDrag={t=>onSeek(t)}
      onDoubleClickRow={({time})=>onSeek(time)}
      onClickActionOnly={({action,row})=>{if(row.id==='t1') onSelectTitle?.(action.id); if(row.id==='v1') onSelectSegment?.(action.idx);}}
      style={{height:190,background:'#10141b',borderRadius:10}}
    />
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
