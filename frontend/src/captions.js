export async function renderTextPNG(text, opts={}, videoWidth=1280, videoHeight=720){
  if(document.fonts?.ready) await document.fonts.ready;
  const w=Math.max(320,videoWidth||1280), h=Math.max(180,videoHeight||720);
  const font=opts.font||'DM Sans';
  const fontSize=Math.round((opts.size||Math.min(42,Math.max(16,h/18)))*(h/720));
  const color=opts.color||'#ffffff';
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  ctx.font=`600 ${fontSize}px '${font}', sans-serif`;
  const maxWidth=w*0.86;
  const words=String(text).split(/\s+/).filter(Boolean);
  const lines=[]; let line='';
  for(const word of words){
    const test=line?line+' '+word:word;
    if(ctx.measureText(test).width>maxWidth&&line){lines.push(line);line=word;}
    else line=test;
    if(lines.length===2) break;
  }
  if(line&&lines.length<2) lines.push(line);
  if(!lines.length) lines.push(' ');
  if(lines.length===2&&words.join(' ')!==lines.join(' ')) lines[1]=lines[1].replace(/\s*\S*$/,'')+'…';
  const padX=Math.round(fontSize*0.7), padY=Math.round(fontSize*0.45);
  const lineH=Math.round(fontSize*1.3);
  const textW=Math.max(...lines.map(l=>ctx.measureText(l).width));
  canvas.width=Math.ceil(textW+padX*2);
  canvas.height=Math.ceil(lines.length*lineH+padY*2);
  ctx.font=`600 ${fontSize}px '${font}', sans-serif`;
  if(opts.bg!==false){
    ctx.fillStyle=opts.bg||'rgba(8,10,14,0.72)';
    ctx.beginPath();
    if(ctx.roundRect){ctx.roundRect(0,0,canvas.width,canvas.height,Math.round(fontSize*0.4));}
    else{ctx.rect(0,0,canvas.width,canvas.height);}
    ctx.fill();
  }
  ctx.fillStyle=color;
  ctx.textBaseline='top';
  lines.forEach((l,i)=>ctx.fillText(l,padX,padY+i*lineH));
  return canvas.toDataURL('image/png');
}

export async function renderCaptionPNG(cue, videoWidth, videoHeight){
  return renderTextPNG(cue.text, {}, videoWidth, videoHeight);
}
