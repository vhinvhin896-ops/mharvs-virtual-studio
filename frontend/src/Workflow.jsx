import React, {useState} from 'react';
import {Film, Scissors, Shuffle, AudioLines, Type, ZoomIn, Sparkles, Clapperboard, Send, X, Play, Download, Plus, Trash2, Link2} from 'lucide-react';
import {ROLES} from './workers.js';
import {fmt} from './editing.js';
import {API} from './effects.js';

const NODE_ICONS={input:Film, editor:Scissors, transitions:Shuffle, audio:AudioLines, text:Type, animation:ZoomIn, generator:Sparkles, renderer:Clapperboard, poster:Send};
const NODE_DESC={
  input:'Input — drop videos',
  editor:'Edits your clips',
  transitions:'Picks the cuts between clips',
  audio:'Mixes the music bed',
  text:'Writes titles & captions',
  animation:'Zoom / pan / Ken Burns',
  generator:'Prompt → picture → video',
  renderer:'Renders the final MP4',
  poster:'Posts to your socials',
};
const LAYOUT={
  input:[0,0], editor:[1,0], transitions:[2,0],
  audio:[2,1], text:[1,1], renderer:[0,1],
  poster:[0,2], generator:[1,2],
};
const LINKS=[['input','editor'],['editor','transitions'],['transitions','audio'],['audio','text'],['text','renderer'],['renderer','poster'],['generator','input']];
const COL_W=300, ROW_H=170, CARD_W=250, CARD_H=104;

function Avatar({color}){
  return <span className="node-avatar" style={{'--av':color}}><i className="av-head"><b/><b/></i><i className="av-legs"><b/><b/></i></span>;
}

export default function Workflow(props){
  const {bots, media, activeId, onSelectMedia, onImport, onAssign, jobs, connections, onPostNow, onDeleteJob, onAddConnection, onDeleteConnection, result, onRender, onRenderCaptions, review, onApprove, onCancelReview, autoApprove, onAutoApprove, segments, titles, trans, audio} = props;
  const [sel,setSel]=useState(null);
  const roleOf=id=>id==='input'?'input':id;
  const botOf=id=>bots.find(b=>b.role===id);
  const nodes=Object.keys(LAYOUT).map(id=>({id,bot:botOf(id)}));
  const center=id=>{const [c,r]=LAYOUT[id];return [c*COL_W+CARD_W/2+20, r*ROW_H+CARD_H/2+34];};
  const selBot=sel&&botOf(sel);
  const logs=bots.flatMap(b=>(b.log||[]).slice(-3).map(l=>({name:b.name,color:roleColor(b.role),line:l}))).slice(-9).reverse();
  function roleColor(role){return {editor:'#60a5fa',transitions:'#a78bfa',audio:'#34d399',text:'#fbbf24',animation:'#f472b6',generator:'#22d3ee',renderer:'#fb7185',poster:'#38bdf8',input:'#94a3b8'}[role]||'#94a3b8';}
  return <section className="workflow">
    <div className="section-head"><div><small>WORKFLOW CANVAS</small><h3>Click a bot to open its panel</h3></div><span className="muted">{bots.length} bots · live pipeline</span></div>
    <div className="wf-grid">
      <div className="wf-canvas">
        <svg className="wf-links" width={COL_W*3+40} height={ROW_H*3+40}>
          {LINKS.map(([a,b],i)=>{
            const [x1,y1]=center(a), [x2,y2]=center(b);
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={a==='generator'?'#22d3ee':'#f5a300'} strokeWidth="1.5" strokeDasharray="5 5" opacity=".65"/>;
          })}
        </svg>
        {nodes.map(({id,bot})=>{
          const [c,r]=LAYOUT[id];
          const Icon=NODE_ICONS[id];
          const status=bot?.status||'idle';
          return <div key={id} className={`wf-node ${status} ${sel===id?'sel':''}`} style={{left:c*COL_W+20, top:r*ROW_H+34}} onClick={()=>setSel(id)}>
            <Avatar color={roleColor(id)}/>
            <div className="wf-card">
              <span className="wf-icon"><Icon size={16}/></span>
              <div className="wf-text">
                <b>{bot?.name|| (id==='input'?'Drop videos':'Bot')}</b>
                <small>{NODE_DESC[id]}</small>
                {id==='input'&&<span className="wf-badges">{media.slice(0,3).map(m=><i key={m.fileId}>{m.name.slice(0,10)}</i>)}</span>}
                {id==='renderer'&&result&&<span className="wf-badges"><i className="ok">MP4 ready</i></span>}
                {id==='poster'&&<span className="wf-badges">{connections.slice(0,4).map(cn=><i key={cn.id}>{cn.platform}</i>)}</span>}
                {id==='editor'&&<span className="wf-badges"><i>{segments.length} clips</i></span>}
                {id==='transitions'&&<span className="wf-badges"><i>{trans.filter(t=>t.type!=='cut').length} transitions</i></span>}
                {id==='text'&&<span className="wf-badges"><i>{titles.length} titles</i></span>}
                {id==='audio'&&<span className="wf-badges"><i>{audio.musicId?'music bed':'no music'}</i></span>}
              </div>
              <span className={`bot-status ${status}`}>{status}</span>
            </div>
          </div>;
        })}
      </div>
      {sel&&<aside className="wf-panel">
        <div className="workers-head">
          <div className="agent-id"><div className="agent-logo" style={{background:roleColor(sel)}}>{React.createElement(NODE_ICONS[sel],{size:16})}</div><div><b>{selBot?.name||(sel==='input'?'Drop videos':'Bot')}</b><small>{NODE_DESC[sel]}</small></div></div>
          <button className="icon-button" onClick={()=>setSel(null)}><X size={16}/></button>
        </div>
        {sel==='input'&&<div className="wf-panel-body">
          <label className="tool-button"><Plus size={14}/> Add videos<input type="file" multiple accept="video/*" onChange={e=>{onImport(Array.from(e.target.files||[])); e.target.value='';}}/></label>
          {media.map(m=><button key={m.fileId} className={`title-row ${m.fileId===activeId?'sel':''}`} onClick={()=>onSelectMedia(m.fileId)}><Film size={13}/><b>{m.name}</b><small>{fmt(m.duration)}</small></button>)}
        </div>}
        {selBot&&<div className="wf-panel-body">
          <div className="bot-actions">{(ROLES[selBot.role]?.actions||[]).map(a=><button key={a.id} disabled={selBot.status==='working'} onClick={()=>onAssign(selBot.id,a.id)}>{a.label}</button>)}</div>
          {sel==='renderer'&&<div className="bot-actions"><button onClick={onRender}>Render now</button><button onClick={onRenderCaptions}>Render + captions</button></div>}
          {sel==='renderer'&&result&&<a className="wf-download" href={result} download><Download size={13}/> Download last MP4</a>}
          {sel==='poster'&&<>
            {connections.map(cn=><div className="conn-row" key={cn.id}><Link2 size={13}/><span><b>{cn.label}</b><small>{cn.platform}</small></span><button className="icon-button" onClick={()=>onDeleteConnection(cn.id)}><Trash2 size={13}/></button></div>)}
            {jobs.slice(-4).reverse().map(j=><div className={`job ${j.status}`} key={j.id}>
              <div className="job-head"><span className={`bot-status ${j.status==='published'?'done':j.status==='failed'?'error':'idle'}`}>{j.status}</span><small>{j.platform||'no connection'}</small><button className="icon-button" onClick={()=>onDeleteJob(j.id)}><Trash2 size={12}/></button></div>
              {(j.status==='queued'||j.status==='failed')&&connections.length>0&&<div className="job-actions"><button onClick={()=>onPostNow(j.id,connections[0].id)}><Send size={12}/> Post now</button></div>}
            </div>)}
          </>}
          <div className="wf-log">{(selBot.log||[]).slice(-8).map((l,i)=><div key={i}>{l}</div>)}</div>
        </div>}
        {review&&<div className="review-card"><b>Review checkpoint</b><p>{review.summary}</p><div className="bot-actions"><button className="approve" onClick={onApprove}>Approve & continue</button><button onClick={onCancelReview}>Cancel</button></div></div>}
      </aside>}
    </div>
    <div className="botlog">
      <div className="section-head"><div><small>BOT LOG</small><h3>Live updates</h3></div></div>
      {logs.length===0&&<p className="muted">Walang activity pa — mag-upload ng video o mag-assign ng task sa canvas.</p>}
      {logs.map((l,i)=><div className="botlog-row" key={i}><Avatar color={l.color}/><div><b>{l.name}</b><p>{l.line}</p></div></div>)}
    </div>
  </section>;
}
