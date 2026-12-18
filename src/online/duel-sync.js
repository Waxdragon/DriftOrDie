// Team Duel helpers. One car per team is driven by its captain; every other screen replays
// that car from timestamped samples, and the crew's accelerators decide whether it is powered.
export const DUEL_VERSION=6,DUEL_DELAY_MS=240,DUEL_EXTRAPOLATE_MS=150,DUEL_SAMPLE_LIMIT=40;
export const TEAM_SIZE=3,DUEL_ROAD_LIMIT=18.4,GRID_X=[-4.6,4.6];
export const CAR_LENGTH=6.5,CAR_WIDTH=3.6,SYNC_FILL_SECONDS=3.2,SYNC_DRAIN_SECONDS=6,SYNC_BOOST_MS=2600;
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));

// Every driver on the starting roster holds a pedal, including the captain.
export const carPowered=(pressing,required)=>required>0&&pressing>=required;

// Race distance never wraps on the wire. Track placement, contact, and lap counts still use the loop.
export const completedDuelLaps=(distance,loopLength,laps)=>clamp(Math.floor(distance/loopLength),0,laps);
export function nearbyDuelDistance(distance,reference,loopLength){
  return distance-Math.round((distance-reference)/loopLength)*loopLength;
}

// All hold together to charge Sync Boost. Solo teams have nobody to sync with.
export function stepSync(meter,dt,pressing,size){
  const together=size>1&&pressing===size;
  const next=clamp(meter+(together?dt/SYNC_FILL_SECONDS:-dt/SYNC_DRAIN_SECONDS),0,1);
  return {meter:next>=1?0:next,fired:next>=1};
}

// Free steering: smooth lateral speed, limited to the painted road. Returns the new lateral state.
export function steerCar(state,input,speed,dt,limit=DUEL_ROAD_LIMIT){
  if(speed<=.1)return {x:state.x,vel:0};
  const reach=16*clamp(speed/22,0,1);
  const target=clamp(input,-1,1)*reach;
  let vel=state.vel+(target-state.vel)*(1-Math.exp(-9*dt));
  let x=state.x+vel*dt;
  if(x>limit||x<-limit){x=clamp(x,-limit,limit);vel=0;}
  return {x,vel};
}

// Keep the captain's car out of the other team's car, using the car as it is displayed to them.
function sideClearance(a,b,limit){
  if(Math.abs(a.d-b.d)>=CAR_LENGTH||Math.abs(a.x-b.x)>=CAR_WIDTH)return a.x;
  const dir=a.x===b.x?(a.team===0?-1:1):Math.sign(a.x-b.x);
  const x=b.x+dir*(CAR_WIDTH+.12);
  return Math.abs(x)<=limit?x:b.x-dir*(CAR_WIDTH+.12);
}
export function resolveContact(self,rival,limit=DUEL_ROAD_LIMIT){
  const x=sideClearance(self,rival,limit);
  if(x===self.x)return {...self,bumped:false};
  const stop=rival.d-CAR_LENGTH;
  if(self.d-rival.d<-CAR_WIDTH&&(self.before??-Infinity)<=stop){
    // Stop a following car without sending it backwards when a late sample arrives.
    return {...self,d:stop,speed:Math.min(self.speed,Math.max(rival.speed,0)),bumped:true};
  }
  return {...self,x,vel:self.vel*-.2,speed:self.speed*.985,bumped:true};
}
// Replays combine a local car and buffered remote samples. Keep delayed corrections from
// drawing both shells in the same place without changing either car's racing progress.
export const visibleRivalOffset=(rival,self)=>sideClearance(rival,self,DUEL_ROAD_LIMIT);

// Prefer the lowest-latency recent response for the countdown clock, not whichever just arrived.
export function estimateDuelClock(readings,sent,received,serverNow){
  readings.push({rtt:received-sent,offset:(sent+received)/2-serverNow});
  if(readings.length>12)readings.shift();
  return readings.reduce((a,b)=>a.rtt<b.rtt?a:b).offset;
}

// Keep newest-last samples ordered by the sender's race clock; ignore repeats and late packets.
export function addPeerSample(samples,sample){
  const {t,p,x,speed}=sample,sync=sample.sync??0;
  if(![t,p,x,speed,sync].every(Number.isFinite)||t<0||p<0||p>1||Math.abs(x)>25||speed<0||speed>90)return false;
  const last=samples.at(-1);
  if(last&&(t<=last.t||p<last.p))return false;
  samples.push({t,p,x,speed,sync});
  if(samples.length>DUEL_SAMPLE_LIMIT)samples.splice(0,samples.length-DUEL_SAMPLE_LIMIT);
  return true;
}

// The pose at race clock `t` (ms): interpolated, or briefly extrapolated after the newest sample.
export function peerPose(samples,t,length){
  if(!samples.length)return null;
  const first=samples[0],last=samples.at(-1);
  if(t<=first.t)return {p:first.p,x:first.x,speed:first.speed,sync:first.sync};
  if(t>=last.t){
    const seconds=Math.min(t-last.t,DUEL_EXTRAPOLATE_MS)/1000;
    const p=Math.min(1,last.p+last.speed*seconds/length);
    return {p,x:last.x,speed:p===1||t-last.t>DUEL_EXTRAPOLATE_MS?0:last.speed,sync:last.sync};
  }
  let i=samples.length-1;while(samples[i-1].t>t)i--;
  const a=samples[i-1],b=samples[i],f=(t-a.t)/(b.t-a.t);
  return {p:a.p+(b.p-a.p)*f,x:a.x+(b.x-a.x)*f,speed:a.speed+(b.speed-a.speed)*f,sync:a.sync+(b.sync-a.sync)*f};
}

// A late correction must not send a car backwards or snap it forward or sideways.
export function advanceDuelPose(previous,pose,dt,length){
  const p=Math.max(previous.p,Math.min(pose.p,previous.p+105*dt/length));
  const x=previous.x+clamp(pose.x-previous.x,-32*dt,32*dt);
  return {p,x,speed:dt>0?(p-previous.p)*length/dt:0,sync:pose.sync,vel:dt>0?(x-previous.x)/dt:0};
}
