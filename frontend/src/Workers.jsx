import React, {useState} from 'react';
import {Users, Scissors, Clapperboard, Send, Plus, X, Trash2, Link2, Shuffle, AudioLines, Type, CheckCheck, ZoomIn, Sparkles} from 'lucide-react';
import {ROLES, PLATFORMS} from './workers.js';

const ROLE_ICONS={editor:Scissors, transitions:Shuffle, audio:AudioLines, text:Type, animation:ZoomIn, generator:Sparkles, renderer:Clapperboard, poster:Send};

export default function Workers({bots, onAdd, onRemove, onAssign, autoPipeline, onAutoPipeline, autoPost, onAutoPost, connections, onAddConnection, onDeleteConnection, jobs, onPostNow, onDeleteJob, review, onApprove, onCancelReview, autoApprove, onAutoApprove, onClose}){
  const [newName,setNewName]=useState('');
  const [newRole,setNewRole]=useState('editor');
  const [connPlatform,setConnPlatform]=useState('facebook');
  const [connFields,setConnFields]=useState({});
  const [jobConn,setJobConn]=useState({});
  const missingRequired=PLATFORMS[connPlatform].fields.some(([k,,req])=>req&&!String(connFields[k]||'').trim());
  function submitConn(e){
    e.preventDefault();
    if(missingRequired) return;
    onAddConnection({platform:connPlatform, label:PLATFORMS[connPlatform].label, fields:connFields});
    setConnFields({});
  }
  return <aside className="workers-panel">
    <div className="workers-head">
      <div className="agent-id"><div className="agent-logo"><Users size={16}/></div><div><b>WORKPLACE</b><small>{bots.length} BOTS · LOCAL</small></div></div>
      <button className="icon-button" onClick={onClose} title="Close workplace"><X size={16}/></button>
    </div>
    <label className="pipeline-toggle"><input type="checkbox" checked={autoPipeline} onChange={e=>onAutoPipeline(e.target.checked)}/> Auto pipeline: upload → bots → review → render → post</label>
    <label className="pipeline-toggle"><input type="checkbox" checked={autoApprove} onChange={e=>onAutoApprove(e.target.checked)}/> Auto-approve (skip my review)</label>
    {review&&<div className="review-card">
      <b><CheckCheck size={14}/> Review checkpoint</b>
      <p>{review.summary}</p>
      <small>Check the timeline, titles, transitions at mixer sa workspace, tapos aprubahan para mag-render at mag-queue ang post.</small>
      <div className="bot-actions"><button className="approve" onClick={onApprove}>Approve & continue</button><button onClick={onCancelReview}>Cancel</button></div>
    </div>}
    <div className="bots">
      {bots.map(b=>{
        const Icon=ROLE_ICONS[b.role]||Scissors;
        return <div className={`bot-card ${b.status}`} key={b.id}>
          <div className="bot-head">
            <div className="bot-avatar"><Icon size={15}/></div>
            <div className="bot-id"><b>{b.name}</b><small>{ROLES[b.role]?.label||b.role}{b.task?` · ${b.task}`:''}</small></div>
            <span className={`bot-status ${b.status}`}>{b.status}</span>
            <button className="icon-button" onClick={()=>onRemove(b.id)} title="Remove bot"><Trash2 size={14}/></button>
          </div>
          {b.log?.length>0&&<div className="bot-log">{b.log.slice(-3).map((l,i)=><div key={i}>{l}</div>)}</div>}
          <div className="bot-actions">
            {(ROLES[b.role]?.actions||[]).map(a=><button key={a.id} disabled={b.status==='working'} onClick={()=>onAssign(b.id,a.id)}>{a.label}</button>)}
          </div>
        </div>;
      })}
    </div>
    <form className="bot-add" onSubmit={e=>{e.preventDefault(); if(newName.trim()){onAdd(newName.trim(),newRole); setNewName('');}}}>
      <input placeholder="Name ng bagong bot…" value={newName} onChange={e=>setNewName(e.target.value)}/>
      <select value={newRole} onChange={e=>setNewRole(e.target.value)}>{Object.entries(ROLES).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}</select>
      <button type="submit" disabled={!newName.trim()}><Plus size={14}/> Add bot</button>
    </form>
    <div className="desk">
      <div className="desk-head"><small>POSTER DESK</small><label className="burn-toggle"><input type="checkbox" checked={autoPost} onChange={e=>onAutoPost(e.target.checked)}/> Auto-post</label></div>
      {connections.map(c=><div className="conn-row" key={c.id}>
        <Link2 size={13}/>
        <span><b>{c.label}</b><small>{PLATFORMS[c.platform]?.label||c.platform} · {c.fields.access_token||''}</small></span>
        <button className="icon-button" onClick={()=>onDeleteConnection(c.id)} title="Remove connection"><Trash2 size={13}/></button>
      </div>)}
      <form className="conn-form" onSubmit={submitConn}>
        <select value={connPlatform} onChange={e=>{setConnPlatform(e.target.value); setConnFields({});}}>{Object.entries(PLATFORMS).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}</select>
        {PLATFORMS[connPlatform].fields.map(([key,label,req])=><input key={key} type={key.includes('token')||key==='client_secret'?'password':'text'} placeholder={label+(req?' *':'')} value={connFields[key]||''} onChange={e=>setConnFields(f=>({...f,[key]:e.target.value}))}/>)}
        <button type="submit" disabled={missingRequired}><Plus size={13}/> Save connection</button>
      </form>
      {jobs.length>0&&<div className="queue">
        {jobs.slice().reverse().map(j=>{
          const chip=j.status==='published'?'done':j.status==='failed'?'error':j.status==='posting'?'working':'idle';
          return <div className={`job ${j.status}`} key={j.id}>
            <div className="job-head"><span className={`bot-status ${chip}`}>{j.status}</span><small>{j.platform||'no connection'} · {j.render_id.slice(0,6)}</small><button className="icon-button" onClick={()=>onDeleteJob(j.id)} title="Remove job"><Trash2 size={12}/></button></div>
            <p>{(j.caption||j.title||'').slice(0,90)}</p>
            {j.detail&&<small className="job-detail">{j.detail}</small>}
            {(j.status==='queued'||j.status==='failed')&&(connections.length>0
              ? <div className="job-actions">
                  <select value={jobConn[j.id]||connections[0].id} onChange={e=>setJobConn(m=>({...m,[j.id]:e.target.value}))}>{connections.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select>
                  <button onClick={()=>onPostNow(j.id, jobConn[j.id]||connections[0].id)}><Send size={12}/> Post now</button>
                </div>
              : <small className="job-detail">Add a connection to post.</small>)}
          </div>;
        })}
      </div>}
    </div>
  </aside>;
}
