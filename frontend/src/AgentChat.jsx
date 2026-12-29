import React, {useEffect, useRef, useState} from 'react';
import {Bot, X, SendHorizontal, Check, LoaderCircle, AlertTriangle, Download} from 'lucide-react';
import {QUICK_ACTIONS} from './agent.js';

export default function AgentChat({open, onClose, messages, onSend, busy}){
  const [text,setText]=useState('');
  const listRef=useRef(null);
  useEffect(()=>{ if(listRef.current) listRef.current.scrollTop=listRef.current.scrollHeight; },[messages,open]);
  if(!open) return null;
  function submit(e){
    e.preventDefault();
    if(!text.trim()||busy) return;
    onSend(text); setText('');
  }
  return <aside className="agent-panel">
    <div className="agent-head">
      <div className="agent-id"><div className="agent-logo"><Bot size={17}/></div><div><b>Studio Agent</b><small><i/> ONLINE · LOCAL</small></div></div>
      <button className="icon-button" onClick={onClose} title="Close agent"><X size={16}/></button>
    </div>
    <div className="agent-messages" ref={listRef}>
      {messages.map(m=>{
        if(m.role==='step') return <div key={m.id} className={`agent-step ${m.status}`}>
          {m.status==='running'?<LoaderCircle size={13} className="spin"/>:m.status==='done'?<Check size={13}/>:<AlertTriangle size={13}/>}
          <span>{m.label}{m.detail?<small>{m.detail}</small>:null}</span>
        </div>;
        return <div key={m.id} className={`bubble ${m.role}`}>
          {m.text}
          {m.href&&<a href={m.href} download><Download size={13}/> Download video</a>}
        </div>;
      })}
      {busy&&<div className="agent-step running"><LoaderCircle size={13} className="spin"/><span>Working…</span></div>}
    </div>
    <div className="agent-chips">
      {QUICK_ACTIONS.map(q=><button key={q.label} disabled={busy} onClick={()=>onSend(q.command)}>{q.label}</button>)}
    </div>
    <form className="agent-input" onSubmit={submit}>
      <input value={text} onChange={e=>setText(e.target.value)} placeholder="Tell the agent what to do… (English / Tagalog)" disabled={busy}/>
      <button type="submit" disabled={busy||!text.trim()} title="Send"><SendHorizontal size={16}/></button>
    </form>
  </aside>;
}
