import React from 'react';

const ROLE_COLORS={editor:'#60a5fa',transitions:'#a78bfa',audio:'#34d399',text:'#fbbf24',animation:'#f472b6',generator:'#22d3ee',renderer:'#fb7185',poster:'#38bdf8'};
function shade(hex,f){
  const n=parseInt(hex.slice(1),16);
  const r=Math.round(((n>>16)&255)*f),g=Math.round(((n>>8)&255)*f),b=Math.round((n&255)*f);
  return `rgb(${r},${g},${b})`;
}
const iso=(x,y,z)=>[(x-y)*34.64,(x+y)*20-z*34];
const pts=list=>list.map(p=>p.join(',')).join(' ');

function Box({x,y,z,w,d,h,c,cls}){
  const top=pts([iso(x,y,z+h),iso(x+w,y,z+h),iso(x+w,y+d,z+h),iso(x,y+d,z+h)]);
  const front=pts([iso(x,y+d,z+h),iso(x+w,y+d,z+h),iso(x+w,y+d,z),iso(x,y+d,z)]);
  const right=pts([iso(x+w,y,z+h),iso(x+w,y+d,z+h),iso(x+w,y+d,z),iso(x+w,y,z)]);
  return <g className={cls}>
    <polygon points={right} fill={shade(c,0.55)}/>
    <polygon points={front} fill={shade(c,0.78)}/>
    <polygon points={top} fill={c}/>
  </g>;
}
function FaceRect({x,y,z0,z1,x1,fill,cls}){
  return <polygon className={cls} points={pts([iso(x,y,z1),iso(x1,y,z1),iso(x1,y,z0),iso(x,y,z0)])} fill={fill}/>;
}
function SideRect({x,y0,y1,z0,z1,fill,cls}){
  return <polygon className={cls} points={pts([iso(x,y0,z1),iso(x,y1,z1),iso(x,y1,z0),iso(x,y0,z0)])} fill={fill}/>;
}
function WallText({x,z,children,size=10,fill='#a78bfa',cls,anchor='start',spacing=2}){
  const [sx,sy]=iso(x,0,z);
  return <text className={cls} transform={`translate(${sx} ${sy}) rotate(30)`} fontSize={size} fill={fill} fontFamily="DM Mono, monospace" letterSpacing={spacing} textAnchor={anchor}>{children}</text>;
}
function DeskText({x,y,z,children,size=6,fill='#10131c',anchor='middle'}){
  const [sx,sy]=iso(x,y,z);
  return <text transform={`translate(${sx} ${sy}) rotate(30)`} fontSize={size} fill={fill} fontFamily="DM Mono, monospace" textAnchor={anchor} letterSpacing="1">{children}</text>;
}

export default function Office({bots, review}){
  const desks=bots.map((b,i)=>{
    const col=i%3, row=Math.floor(i/3);
    return {b,dx:1.6+col*3.4,dy:2.2+row*3.2,color:ROLE_COLORS[b.role]||'#94a3b8'};
  });
  const courierPath=`M ${iso(1,8.6,0).join(' ')} L ${iso(11,8.6,0).join(' ')} L ${iso(11,1.2,0).join(' ')} L ${iso(1,1.2,0).join(' ')} Z`;
  return <section className="office">
    <div className="office-head">
      <small>VIRTUAL WORKPLACE · 3D FLOOR</small>
      <span className="muted">{bots.length} workers on the floor</span>
      {review&&<span className="review-chip">REVIEW WAITING</span>}
    </div>
    <svg className="office-svg" viewBox="-340 -60 800 510" role="img" aria-label="Isometric virtual workplace">
      <Box x={0} y={0} z={-0.25} w={12} d={9} h={0.25} c="#181c28"/>
      <Box x={0} y={-0.25} z={0} w={12} d={0.25} h={3.6} c="#232838"/>
      <Box x={-0.25} y={0} z={0} w={0.25} d={9} h={3.6} c="#1e2339"/>
      {[1.2,4.2,7.2,10.2].map(wx=><FaceRect key={wx} x={wx} y={0} z0={1.3} z1={2.3} x1={wx+1.8} fill="#2b3f66" cls="window"/>)}
      {[1.5,4.5,7].map(wy=><SideRect key={wy} x={0} y0={wy} y1={wy+1.8} z0={1.3} z1={2.3} fill="#26365a" cls="window"/>)}
      {/* LED banner sa likod ng mga bot */}
      <FaceRect x={2.6} y={0} z0={2.62} z1={3.3} x1={9.4} fill="#0b0d12" cls="led-banner"/>
      <FaceRect x={2.7} y={0} z0={2.68} z1={2.72} x1={9.3} fill="#a78bfa" cls="led-strip"/>
      <FaceRect x={2.7} y={0} z0={3.2} z1={3.24} x1={9.3} fill="#a78bfa" cls="led-strip"/>
      <WallText x={6} z={2.86} size={11} fill="#cfc4f7" cls="led-text" anchor="middle" spacing={3}>MHARVIN VIRTUAL STUDIO</WallText>
      <g opacity="0.22"><Box x={0} y={4.5} z={0} w={12} d={0.08} h={2.4} c="#8b7cf6"/></g>
      <Box x={9.5} y={7} z={0} w={2.1} d={0.9} h={0.5} c="#2f4f3f"/>
      <Box x={9.5} y={7.8} z={0.5} w={2.1} d={0.2} h={0.5} c="#3a6350"/>
      {[[0.7,7.6],[11.2,1.1],[6,8.4]].map(([px,py],i)=><g key={i}>
        <Box x={px} y={py} z={0} w={0.4} d={0.4} h={0.35} c="#4a3628"/>
        <circle cx={iso(px+0.2,py+0.2,0.75)[0]} cy={iso(px+0.2,py+0.2,0.75)[1]} r={13} fill="#2d6a4f"/>
        <circle cx={iso(px+0.2,py+0.2,0.95)[0]-4} cy={iso(px+0.2,py+0.2,0.95)[1]-4} r={8} fill="#40916c"/>
      </g>)}
      {desks.map(({b,dx,dy,color},i)=>{
        const bx=dx+0.65, by=dy-0.8;
        const headTop=iso(bx+0.25,by+0.2,1.15);
        const lampTop=iso(dx+1.55,dy+0.2,1.2);
        return <g key={b.id} className={`desk-g ${b.status}`}>
          <Box x={dx} y={dy} z={0} w={1.8} d={0.9} h={0.75} c="#3a3f52"/>
          {/* computer */}
          <Box x={dx+0.55} y={dy+0.12} z={0.75} w={0.75} d={0.12} h={0.55} c="#252a35"/>
          <FaceRect x={dx+0.6} y={dy+0.24} z0={0.85} z1={1.25} x1={dx+1.25} fill={b.status==='working'?'#a78bfa':b.status==='error'?'#7b3742':'#39435c'} cls="screen"/>
          <Box x={dx+0.7} y={dy+0.45} z={0.75} w={0.45} d={0.2} h={0.03} c="#2a303c"/>
          {/* lamp */}
          <Box x={dx+1.52} y={dy+0.16} z={0.75} w={0.06} d={0.06} h={0.4} c="#4a5164"/>
          <circle cx={lampTop[0]} cy={lampTop[1]} r={9} fill="#ffd93d" opacity="0.18" cls="lamp-glow"/>
          <circle cx={lampTop[0]} cy={lampTop[1]} r={4.5} fill="#ffd93d" cls="lamp-bulb"/>
          {/* role plate sa harap ng lamesa */}
          <Box x={dx+0.3} y={dy+0.9} z={0.28} w={1.2} d={0.06} h={0.3} c={shade(color,0.9)}/>
          <DeskText x={dx+0.9} y={dy+0.97} z={0.36} size={6.5} fill="#10131c">{(b.role||'bot').toUpperCase()}</DeskText>
          <g className="botcube">
            <Box x={bx} y={by} z={0} w={0.5} d={0.4} h={0.5} c={shade(color,0.7)}/>
            <Box x={bx-0.05} y={by-0.05} z={0.5} w={0.6} d={0.5} h={0.55} c={color}/>
            <FaceRect x={bx+0.05} y={by+0.45} z0={0.72} z1={0.86} x1={bx+0.15} fill="#10131c"/>
            <FaceRect x={bx+0.3} y={by+0.45} z0={0.72} z1={0.86} x1={bx+0.4} fill="#10131c"/>
          </g>
          {b.status==='done'&&<g><circle cx={headTop[0]} cy={headTop[1]-10} r={7} fill="#221c36" stroke="#a78bfa"/><text x={headTop[0]} y={headTop[1]-7} textAnchor="middle" fontSize="8" fill="#a78bfa">✓</text></g>}
          {b.status==='error'&&<g><circle cx={headTop[0]} cy={headTop[1]-10} r={7} fill="#351d22" stroke="#ffadb4"/><text x={headTop[0]} y={headTop[1]-7} textAnchor="middle" fontSize="8" fill="#ffadb4">!</text></g>}
          <text x={iso(dx+0.9,dy+1.35,0)[0]} y={iso(dx+0.9,dy+1.35,0)[1]+8} textAnchor="middle" fontSize="7.5" fill="#8993a5" fontFamily="DM Mono, monospace">{b.name}</text>
        </g>;
      })}
      <g className="courier-g">
        <Box x={-0.2} y={-0.2} z={0} w={0.4} d={0.4} h={0.45} c="#38bdf8"/>
        <animateMotion dur="18s" repeatCount="indefinite" path={courierPath}/>
      </g>
    </svg>
  </section>;
}
