// Shared by players, bots and online captains. Offset is positive to the driver's right.
export const ROAD_LIMIT=18.4,ROAD_MARKERS=[-13.8,-4.6,4.6,13.8];
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

export function steerCar(state,input,speed,dt,limit=ROAD_LIMIT){
  if(speed<=.1)return {x:state.x,vel:0};
  const target=clamp(input,-1,1)*16*clamp(speed/22,0,1);
  let vel=state.vel+(target-state.vel)*(1-Math.exp(-9*dt));
  let x=state.x+vel*dt;
  if(Math.abs(x)>limit){x=clamp(x,-limit,limit);vel=0;}
  return {x,vel};
}

// A rival aims for a racing line, but takes the other side when drafting a car in its way.
export function rivalSteering(state,line,otherOffset,gap){
  if(gap>-7&&gap<35&&Math.abs(line-otherOffset)<5){
    const side=otherOffset>0?-1:1;
    const avoidance=clamp((35-gap)/21,0,1);
    line+=(clamp(otherOffset+side*8,-ROAD_LIMIT,ROAD_LIMIT)-line)*avoidance;
  }
  return clamp((line-state.x)*.4-state.vel*.065,-1,1);
}

// Test the travelled segment against the pad's capture rectangle. This catches passes
// over a pad between frames without collecting one the car only steered toward afterward.
export function crossesPad(before,after,x0,x1,distance,offset,depth=4,width=3.7){
  if(after<=before||before>distance+depth||after<distance-depth)return false;
  const start=clamp((distance-depth-before)/(after-before),0,1);
  const end=clamp((distance+depth-before)/(after-before),0,1);
  const a=x0+(x1-x0)*start,b=x0+(x1-x0)*end;
  return Math.min(a,b)<=offset+width&&Math.max(a,b)>=offset-width;
}

// Each team gets the same pads on mirrored sides. Taking one never deprives the other team.
export function duelPadLayout(placements,team){
  return placements.map(([distance,marker,kind],index)=>[distance,Math.abs(ROAD_MARKERS[index===0?1:marker])*(team===0?-1:1),kind,index]);
}

export const encodeRoadOffset=x=>clamp((x+ROAD_LIMIT)/(2*ROAD_LIMIT),0,1);
export const decodeRoadOffset=value=>(value*2-1)*ROAD_LIMIT;
