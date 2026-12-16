// Online Duel helpers: replay the other driver from timestamped samples instead of
// guessing from whenever each network packet happened to arrive.
export const DUEL_DELAY_MS=200,DUEL_EXTRAPOLATE_MS=300,DUEL_SAMPLE_LIMIT=40;

// Keep newest-last samples ordered by the sender's race clock; ignore repeats and late packets.
export function addPeerSample(samples,sample){
  const {t,p,line,speed}=sample;
  if(![t,p,line,speed].every(Number.isFinite))return false;
  const last=samples.at(-1);
  if(last&&t<=last.t)return false;
  samples.push({t,p,line,speed});
  if(samples.length>DUEL_SAMPLE_LIMIT)samples.splice(0,samples.length-DUEL_SAMPLE_LIMIT);
  return true;
}

// Position at race time `t` (ms). Interpolates between samples; after the newest one,
// continue briefly at its speed (meters per second, over `length` meters) and then hold.
export function peerPose(samples,t,length){
  if(!samples.length)return null;
  const first=samples[0],last=samples.at(-1);
  if(t<=first.t)return {p:first.p,line:first.line,speed:first.speed};
  if(t>=last.t){
    const seconds=Math.min(t-last.t,DUEL_EXTRAPOLATE_MS)/1000;
    return {p:Math.min(1,last.p+last.speed*seconds/length),line:last.line,speed:last.speed};
  }
  let index=samples.length-2;
  while(index>0&&samples[index].t>t)index--;
  const a=samples[index],b=samples[index+1],f=(t-a.t)/(b.t-a.t);
  return {p:a.p+(b.p-a.p)*f,line:a.line+(b.line-a.line)*f,speed:a.speed+(b.speed-a.speed)*f};
}
