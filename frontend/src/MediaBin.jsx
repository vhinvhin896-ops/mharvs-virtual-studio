import React from 'react';
import {Upload, X} from 'lucide-react';
import {fmt} from './editing.js';
import {API} from './effects.js';

export default function MediaBin({media, activeId, onSelect, onRemove, onImport, compact}){
  return <div className={`bin ${compact?'compact':''}`}>
    <div className="section-head"><div><small>MEDIA BIN</small>{!compact&&<h3>Multi-clip import</h3>}</div>
      <label className="tool-button bin-import"><Upload size={14}/> Add videos<input type="file" multiple accept="video/mp4,video/quicktime,video/webm,video/x-matroska" onChange={e=>{onImport(Array.from(e.target.files||[])); e.target.value='';}}/></label>
    </div>
    {media.length===0
      ? <p className="muted bin-empty">Walang laman ang bin — mag-drop ng maraming video o gamitin ang Add videos.</p>
      : <div className="bin-items">
          {media.map(m=><div key={m.fileId} className={`bin-item ${m.fileId===activeId?'active':''}`} onClick={()=>onSelect(m.fileId)} role="button" tabIndex={0}>
            <video src={`${API}/api/media/${m.fileId}#t=0.1`} preload="metadata" muted playsInline/>
            <b>{m.name}</b>
            <small>{fmt(m.duration)} · {(m.size/1024/1024).toFixed(1)} MB</small>
            <span className="bin-x" title="Remove from bin" onClick={e=>{e.stopPropagation();onRemove(m.fileId);}}><X size={12}/></span>
          </div>)}
        </div>}
  </div>;
}
