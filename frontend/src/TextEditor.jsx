import React from 'react';
import {Type, Plus, Trash2} from 'lucide-react';
import {FONTS, POSITIONS} from './effects.js';
import {fmt} from './editing.js';

export default function TextEditor({titles, onTitles, selected, onSelect, duration}){
  const sel=titles.find(t=>t.id===selected);
  function patch(id,p){onTitles(titles.map(t=>t.id===id?{...t,...p}:t));}
  function add(){
    const t={id:'t'+Math.random().toString(36).slice(2,8),text:'New title',start:0,end:Math.min(3,duration||3),font:'DM Sans',size:44,color:'#ffffff',pos:'bottom'};
    onTitles([...titles,t]); onSelect(t.id);
  }
  return <div className="texted">
    <div className="section-head"><div><small>TEXT / TITLES</small><h3>Fonts, colors at timing</h3></div>
      <button className="tool-button" onClick={add}><Plus size={14}/> Add title</button>
    </div>
    {titles.length===0&&<p className="muted">Walang titles — ang Text Bot ay awtomatikong maglalagay ng opening at end card mula sa transcript.</p>}
    <div className="title-list">
      {titles.map(t=><button key={t.id} className={`title-row ${selected===t.id?'sel':''}`} onClick={()=>onSelect(t.id)}>
        <Type size={13}/><b>{t.text.slice(0,26)}</b><small>{fmt(t.start)}–{fmt(t.end)} · {t.font}</small>
        <i className="swatch" style={{background:t.color}}/>
      </button>)}
    </div>
    {sel&&<div className="title-form">
      <input className="tf-text" value={sel.text} onChange={e=>patch(sel.id,{text:e.target.value})}/>
      <div className="tf-grid">
        <label>Font<select value={sel.font} onChange={e=>patch(sel.id,{font:e.target.value})}>{FONTS.map(f=><option key={f} value={f}>{f}</option>)}</select></label>
        <label>Color<input type="color" value={sel.color} onChange={e=>patch(sel.id,{color:e.target.value})}/></label>
        <label>Size<input type="number" min="16" max="96" value={sel.size} onChange={e=>patch(sel.id,{size:Number(e.target.value)})}/></label>
        <label>Position<select value={sel.pos} onChange={e=>patch(sel.id,{pos:e.target.value})}>{Object.entries(POSITIONS).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}</select></label>
        <label>IN<input type="number" min="0" step="0.1" value={sel.start} onChange={e=>patch(sel.id,{start:Number(e.target.value)})}/></label>
        <label>OUT<input type="number" min="0" step="0.1" value={sel.end} onChange={e=>patch(sel.id,{end:Number(e.target.value)})}/></label>
      </div>
      <button className="tool-button tf-del" onClick={()=>{onTitles(titles.filter(t=>t.id!==sel.id)); onSelect(null);}}><Trash2 size={13}/> Delete title</button>
    </div>}
  </div>;
}
