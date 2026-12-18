// A 2D radar uses rendered car poses, so its markers match the actual lane, steering and network replay.
const SIZE=256,RADIUS=112,ZOOM=.66;
const angle=(x,y)=>Math.atan2(y,x);
const wrap=(value,length)=>((value%length)+length)%length;

export function createMinimap(button, points, circuit, sectors){
  const canvas=button.querySelector('canvas'),caption=button.querySelector('span');
  const ctx=canvas.getContext('2d');
  if(!ctx){button.hidden=true;return {draw(){},toggle(){},setTrack(){}};}
  canvas.width=canvas.height=SIZE;
  let overview=false,last=-Infinity,lastCaption='';
  let path,stages,segments,center,overviewScale;
  // Everything that depends on the circuit lives here, so the radar can switch tracks.
  function setTrack(trackPoints,trackCircuit,trackSectors){
    points=trackPoints;circuit=trackCircuit;sectors=trackSectors;
    path=new Path2D();
    points.forEach(({x,z},i)=>i?path.lineTo(x,z):path.moveTo(x,z));path.closePath();
    stages=[['Starting Straight','#d6efea',0],...sectors.map(([key,title,color])=>[title,color,circuit.sectors[key]])];
    segments=stages.map(([,color,from],index)=>{
      const to=stages[index+1]?.[2]??circuit.length;
      const stroke=new Path2D();
      const n=Math.ceil((to-from)/6);
      for(let i=0;i<=n;i++){
        const {x,z}=circuit.route.getPoint((from+(to-from)*i/n)/circuit.length);
        if(i)stroke.lineTo(x,z);else stroke.moveTo(x,z);
      }
      return [stroke,color];
    });
    const xs=points.map(p=>p.x),zs=points.map(p=>p.z),lowX=Math.min(...xs),lowZ=Math.min(...zs);
    const w=Math.max(...xs)-lowX,h=Math.max(...zs)-lowZ;
    center={x:lowX+w/2,z:lowZ+h/2};overviewScale=(SIZE-37)/Math.max(w,h);
    last=-Infinity;lastCaption='';
  }
  setTrack(points,circuit,sectors);
  function toggle(){
    overview=!overview;last=-Infinity;
    button.setAttribute('aria-pressed',String(overview));
    button.title=overview?'Show driving radar (M)':'Show full circuit (M)';
  }
  button.addEventListener('click',toggle);

  function draw(now,{player,yaw,rival,rivalColor='#ff786c',playerColor='#eaffac',distance=0}){
    if(now-last<32)return;
    last=now;
    const d=wrap(distance,circuit.length),name=stages.findLast(([, ,start])=>d>=start)[0];
    const label=overview?'FULL CIRCUIT':name.toUpperCase();
    if(lastCaption!==label){lastCaption=label;caption.textContent=label;}
    const origin=overview?center:player,theta=overview?0:yaw,scale=overview?overviewScale:ZOOM;
    const c=Math.cos(theta),s=Math.sin(theta),mid=SIZE/2;
    const screen=({x,z})=>{
      const dx=x-origin.x,dz=z-origin.z;
      return {x:(c*dx-s*dz)*scale,y:(s*dx+c*dz)*scale};
    };
    ctx.clearRect(0,0,SIZE,SIZE);
    ctx.fillStyle='#0a1d2a';ctx.fillRect(0,0,SIZE,SIZE);
    ctx.strokeStyle='#9ad4dc22';ctx.lineWidth=1;
    for(let i=16;i<SIZE;i+=28){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,SIZE);ctx.moveTo(0,i);ctx.lineTo(SIZE,i);ctx.stroke();}
    ctx.save();ctx.translate(mid,mid);
    ctx.save();ctx.rotate(theta);ctx.scale(scale,scale);ctx.translate(-origin.x,-origin.z);
    ctx.lineJoin=ctx.lineCap='round';
    ctx.lineWidth=overview?15:49;ctx.strokeStyle='#142e3d';ctx.stroke(path);
    ctx.lineWidth=overview?3/scale:5.3;
    for(const [stroke,color] of segments){ctx.strokeStyle=color;ctx.stroke(stroke);}
    ctx.restore();

    const start=screen(points[0]);
    if(Math.abs(start.x)<110&&Math.abs(start.y)<110){
      ctx.fillStyle='#071821';ctx.fillRect(start.x-6,start.y-6,12,12);
      for(let i=0;i<3;i++)for(let j=0;j<3;j++)if((i+j)%2===0){
        ctx.fillStyle='#e6eee4';ctx.fillRect(start.x-4.5+i*3,start.y-4.5+j*3,3,3);
      }
    }
    if(rival){
      const {x,y}=screen(rival),r=Math.hypot(x,y);
      ctx.fillStyle=rivalColor;ctx.strokeStyle='#071320';ctx.lineWidth=3;
      if(r>RADIUS&&!overview){
        ctx.save();ctx.rotate(angle(x,y));ctx.translate(RADIUS,0);
        ctx.beginPath();ctx.moveTo(6,0);ctx.lineTo(-5,-5);ctx.lineTo(-5,5);ctx.closePath();ctx.stroke();ctx.fill();ctx.restore();
      }else{ctx.beginPath();ctx.arc(x,y,6.7,0,2*Math.PI);ctx.stroke();ctx.fill();}
    }
    const p=screen(player);
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(overview?-yaw:0);
    ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(8,9);ctx.lineTo(0,5);ctx.lineTo(-8,9);ctx.closePath();
    ctx.fillStyle=playerColor;ctx.strokeStyle='#091821';ctx.lineWidth=3;ctx.stroke();ctx.fill();ctx.restore();
    // A fixed, visible reference to world north even while the radar rotates.
    const northX=Math.sin(theta)*99,northY=-Math.cos(theta)*99;
    ctx.font='800 14px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#071b26';ctx.beginPath();ctx.arc(northX,northY,10,0,2*Math.PI);ctx.fill();
    ctx.fillStyle='#c9e5e9';ctx.fillText('N',northX,northY);
    ctx.restore();
  }
  return {draw,toggle,setTrack};
}