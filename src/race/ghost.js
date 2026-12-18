// One stock sunset lap. Store a small, versioned trace; the old lap stopwatch has no replay data.
export const GHOST_LIMIT=60;
const interval=.1;
const mix=(a,b,f)=>a+(b-a)*f;
const normalized=n=>Number.isFinite(n)&&n>=0&&n<=1;

function validTrace(samples,limit){
  if(!Array.isArray(samples)||samples.length<2||samples.length>limit/interval+2)return false;
  let lastTime=-1,lastProgress=0;
  for(const sample of samples){
    if(!Array.isArray(sample)||sample.length!==3)return false;
    const [time,progress,lane]=sample;
    if(!Number.isFinite(time)||time<0||time>limit||time<=lastTime||!normalized(progress)||progress<lastProgress||!normalized(lane))return false;
    lastTime=time;lastProgress=progress;
  }
  return samples[0][0]===0&&samples[0][1]===0&&lastProgress===1&&samples.at(-2)[1]<1;
}

export function createGhostStore(storage=()=>globalThis.localStorage,{track='west-bay',limit=GHOST_LIMIT}={}){
  const key=`beachside-ghost-${track}-stock-open-road-v1`;
  let best=null;
  try{
    const samples=JSON.parse(storage().getItem(key));
    if(validTrace(samples,limit))best={time:samples.at(-1)[0],samples};
  }catch{}
  return {
    get best(){return best;},
    save(samples){
      if(!validTrace(samples,limit))return false;
      const time=samples.at(-1)[0];
      if(best&&time>=best.time)return false;
      best={time,samples};
      try{storage().setItem(key,JSON.stringify(samples));}catch{}
      return true;
    },
  };
}

export function createGhostRecorder(startLane,limit=GHOST_LIMIT){
  let last=[0,0,startLane],next=1;
  const samples=[last];
  return {samples,capture(time,progress,lane){
    if(time<=last[0]||time>limit||last[1]===1)return;
    // Resample simulation ticks onto the same 10 Hz timeline, plus the exact crossing.
    for(;next*interval<time-1e-7;next++){
      const at=next*interval,f=Math.max(0,(at-last[0])/(time-last[0]));
      samples.push([at,mix(last[1],progress,f),mix(last[2],lane,f)]);
    }
    last=[time,progress,lane];
    if(progress===1)samples.push(last);
  }};
}

export function sampleGhost(run,time){
  const samples=run.samples;
  let lo=0,hi=samples.length-1;
  while(hi-lo>1){
    const mid=(lo+hi)>>1;
    if(samples[mid][0]<=time)lo=mid;else hi=mid;
  }
  const [start,p,lane]=samples[lo],[end,q,line]=samples[hi];
  const f=Math.max(0,Math.min(1,(time-start)/(end-start)));
  return {progress:mix(p,q,f),lane:mix(lane,line,f),pace:(q-p)/(end-start)};
}

export function formatGhostTime(seconds){
  const cs=Math.round(seconds*100),min=Math.floor(cs/6000),sec=Math.floor(cs/100)%60;
  return `${min}:${String(sec).padStart(2,'0')}.${String(cs%100).padStart(2,'0')}`;
}
