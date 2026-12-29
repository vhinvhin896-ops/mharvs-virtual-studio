export const fmt = n => { if (!Number.isFinite(n)) return '0:00'; const m=Math.floor(n/60), s=Math.floor(n%60); return `${m}:${String(s).padStart(2,'0')}`; };

export function subtractRanges(segments, ranges, pad=0.05){
  let out=segments.map(s=>({...s}));
  for(const r of ranges){
    const a=r.start-pad, b=r.end+pad;
    const next=[];
    for(const s of out){
      if(b<=s.start||a>=s.end){next.push(s);continue;}
      if(a>s.start) next.push({start:s.start,end:a});
      if(b<s.end) next.push({start:b,end:s.end});
    }
    out=next;
  }
  return out.filter(s=>s.end-s.start>=0.12).map(s=>({start:+s.start.toFixed(3),end:+s.end.toFixed(3)}));
}

export function splitAt(segments,t){
  const out=[];
  for(const s of segments){
    if(t>s.start+0.1&&t<s.end-0.1) out.push({start:s.start,end:+t.toFixed(3)},{start:+t.toFixed(3),end:s.end});
    else out.push(s);
  }
  return out;
}

export function remapCues(cues, segments){
  const segs=[...segments].sort((a,b)=>a.start-b.start);
  const out=[]; let acc=0;
  for(const s of segs){
    const sp=s.speed||1;
    for(const c of cues){
      const a=Math.max(c.start,s.start), b=Math.min(c.end,s.end);
      if(b-a>0.05) out.push({start:+(acc+(a-s.start)/sp).toFixed(2),end:+(acc+(b-s.start)/sp).toFixed(2),text:c.text});
    }
    acc+=(s.end-s.start)/sp;
  }
  return out.sort((x,y)=>x.start-y.start);
}

export function compressMaps(segments){
  const segs=[...segments].sort((a,b)=>a.start-b.start);
  const durs=segs.map(s=>(s.end-s.start)/(s.speed||1));
  const offs=[]; let removed=0, prev=0;
  for(const s of segs){ removed+=Math.max(0,s.start-prev); offs.push(removed); prev=s.end; }
  const total=durs.reduce((a,b)=>a+b,0);
  function o2e(t){
    let acc=0;
    for(let i=0;i<segs.length;i++){
      if(t<=segs[i].end) return Math.min(total,acc+Math.max(0,t-segs[i].start)/(segs[i].speed||1));
      acc+=durs[i];
    }
    return total;
  }
  function e2o(t){
    let acc=0;
    for(let i=0;i<segs.length;i++){
      if(t<=acc+durs[i]) return segs[i].start+(t-acc)*(segs[i].speed||1);
      acc+=durs[i];
    }
    return segs.length?segs[segs.length-1].end:0;
  }
  return {o2e,e2o,total,segs,offs,durs};
}
