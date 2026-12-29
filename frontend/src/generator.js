function hash(s){let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;}
function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}

export function promptScene(prompt){
  const p=String(prompt).toLowerCase();
  const pal=/sunset|dusk|gabi|sun/.test(p)?['#2b1055','#7597de','#ff6b6b','#ffd93d']
    :/ocean|dagat|sea|water|alon/.test(p)?['#03045e','#0077b6','#00b4d8','#90e0ef']
    :/forest|gubat|tree|nature|bundok/.test(p)?['#081c15','#1b4332','#2d6a4f','#95d5b2']
    :/space|star|galaxy|kalawakan/.test(p)?['#03071e','#370617','#6a040f','#ffba08']
    :/city|lungsod|urban|neon/.test(p)?['#10002b','#240046','#3c096c','#e0aaff']
    :['#0d1b2a','#1b263b','#415a77','#e0e1dd'];
  const els={
    stars:/space|star|night|gabi|galaxy/.test(p),
    waves:/ocean|dagat|sea|wave|alon|water/.test(p),
    mountains:/mountain|bundok|forest|gubat|nature/.test(p),
    city:/city|lungsod|urban|neon/.test(p),
    sun:/sunset|sun|araw|dusk/.test(p),
    rain:/rain|ulan|storm|bagyo/.test(p),
  };
  const motion=/zoom/.test(p)?'zoom':/pan|left|right/.test(p)?'pan':/spin|rotate|ikot/.test(p)?'spin':'drift';
  return {pal,els,motion,seed:hash(p||'mharvs')};
}

function draw(ctx,scene,t,dur,w,h,stars,parts){
  const {pal,els,motion}=scene;
  ctx.save();
  ctx.clearRect(0,0,w,h);
  const g=ctx.createLinearGradient(0,0,0,h);
  g.addColorStop(0,pal[0]);g.addColorStop(1,pal[1]);
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  if(motion==='zoom'){const s=1+0.25*(t/dur);ctx.translate(w/2,h/2);ctx.scale(s,s);ctx.translate(-w/2,-h/2);}
  if(motion==='pan'){ctx.translate(-w*0.15*(t/dur),0);}
  if(motion==='spin'){ctx.translate(w/2,h/2);ctx.rotate(0.15*Math.sin(t));ctx.translate(-w/2,-h/2);}
  if(els.sun){
    ctx.fillStyle=pal[3];ctx.beginPath();ctx.arc(w*0.7,h*0.32+Math.sin(t*0.5)*6,h*0.12,0,7);ctx.fill();
    ctx.fillStyle=pal[2]+'55';ctx.beginPath();ctx.arc(w*0.7,h*0.32,h*0.2,0,7);ctx.fill();
  }
  if(els.stars){
    for(const [sx,sy,ph] of stars){
      ctx.fillStyle=`rgba(255,255,255,${0.35+0.6*Math.abs(Math.sin(t*2+ph*9))})`;
      ctx.fillRect(sx*w,sy*h*0.7,2,2);
    }
  }
  if(els.mountains){
    ctx.fillStyle=pal[2];
    ctx.beginPath();ctx.moveTo(0,h);
    for(let i=0;i<=6;i++){ctx.lineTo(w*i/6,h*(0.55+0.18*Math.sin(i*2.1+scene.seed%7)));}
    ctx.lineTo(w,h);ctx.closePath();ctx.fill();
    ctx.fillStyle=pal[1];
    ctx.beginPath();ctx.moveTo(0,h);
    for(let i=0;i<=5;i++){ctx.lineTo(w*i/5,h*(0.72+0.12*Math.cos(i*1.7+scene.seed%5)));}
    ctx.lineTo(w,h);ctx.closePath();ctx.fill();
  }
  if(els.city){
    for(let i=0;i<10;i++){
      const bw=w/12,bh=h*(0.25+((scene.seed>>i)%40)/100);
      ctx.fillStyle=pal[2];ctx.fillRect(i*bw*1.2,h-bh,bw,bh);
      ctx.fillStyle=pal[3];
      for(let wy=0;wy<4;wy++)for(let wx=0;wx<2;wx++){
        if(((scene.seed>>(i+wy+wx))&1)&&Math.sin(t*3+i+wy)>-0.6) ctx.fillRect(i*bw*1.2+4+wx*10,h-bh+6+wy*12,4,6);
      }
    }
  }
  if(els.waves){
    for(let l=0;l<3;l++){
      ctx.strokeStyle=pal[2+l%2];ctx.lineWidth=2;ctx.beginPath();
      for(let x=0;x<=w;x+=6){ctx.lineTo(x,h*0.72+l*14+Math.sin(x*0.03+t*(1.5+l*0.4))*8);}
      ctx.stroke();
    }
  }
  if(els.rain){
    ctx.strokeStyle='rgba(200,220,255,0.5)';ctx.lineWidth=1;
    for(const [rx,ry,sp] of parts){
      const y=((ry+t*sp*0.6)%1)*h;
      ctx.beginPath();ctx.moveTo(rx*w,y);ctx.lineTo(rx*w-3,y+10);ctx.stroke();
    }
  }
  for(const [px,py,sp,sz] of parts){
    const x=((px+t*0.03*sp)%1)*w, y=((py+t*0.02*sp)%1)*h;
    ctx.fillStyle=pal[3]+'88';ctx.beginPath();ctx.arc(x,y,1+sz*2,0,7);ctx.fill();
  }
  ctx.restore();
}

function sceneAssets(scene){
  const rnd=mulberry(scene.seed);
  return {
    stars:Array.from({length:80},()=>[rnd(),rnd(),rnd()]),
    parts:Array.from({length:60},()=>[rnd(),rnd(),rnd(),rnd()]),
  };
}

export async function generateAnimation(prompt,{duration=6,width=640,height=360,onProgress}={}){
  const scene=promptScene(prompt);
  const {stars,parts}=sceneAssets(scene);
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');
  const stream=canvas.captureStream(24);
  const rec=new MediaRecorder(stream,{mimeType:'video/webm'});
  const chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  const stopped=new Promise(res=>{rec.onstop=res;});
  rec.start(250);
  const t0=performance.now();
  await new Promise(res=>{
    function frame(){
      const t=(performance.now()-t0)/1000;
      if(t>=duration){res();return;}
      draw(ctx,scene,t,duration,width,height,stars,parts);
      onProgress?.(Math.min(1,t/duration));
      requestAnimationFrame(frame);
    }
    frame();
  });
  rec.stop();await stopped;
  return new File([new Blob(chunks,{type:'video/webm'})],`generated-${Date.now()}.webm`,{type:'video/webm'});
}

export async function generatePicture(prompt,{width=1280,height=720}={}){
  const scene=promptScene(prompt);
  const {stars,parts}=sceneAssets(scene);
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  draw(canvas.getContext('2d'),scene,2.5,6,width,height,stars,parts);
  const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
  return new File([blob],`generated-${Date.now()}.png`,{type:'image/png'});
}
