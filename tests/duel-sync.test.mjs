import test from 'node:test';
import assert from 'node:assert/strict';
import {CAR_LENGTH,CAR_WIDTH,DUEL_DELAY_MS,DUEL_EXTRAPOLATE_MS,DUEL_ROAD_LIMIT,DUEL_SAMPLE_LIMIT,GRID_X,SYNC_FILL_SECONDS,addPeerSample,advanceDuelPose,carPowered,completedDuelLaps,estimateDuelClock,nearbyDuelDistance,peerPose,resolveContact,steerCar,stepSync,visibleRivalOffset} from '../src/online/duel-sync.js';

const length=1000;

test('only the full crew powers each car, regardless of the other team size',()=>{
  for(const size of [1,2,3]){
    for(let pressing=0;pressing<size;pressing++)assert.equal(carPowered(pressing,size),false);
    assert.equal(carPowered(size,size),true);
  }
  assert.equal(carPowered(0,0),false);
});

test('five-lap progress does not reset, but road contact wraps across any lap',()=>{
  assert.deepEqual([0,999,1000,3100,4999,5000].map(d=>completedDuelLaps(d,length,5)),[0,0,1,3,4,5]);
  assert.equal(nearbyDuelDistance(4999,2,length),-1);
  assert.equal(nearbyDuelDistance(2,4999,length),5002);
  const samples=[{t:0,p:.1998,x:0,speed:20,sync:0},{t:100,p:.2002,x:0,speed:20,sync:0}];
  assert.equal(peerPose(samples,50,5*length).p,.2);
  assert.ok(peerPose(samples,150,5*length).p>.2002);
});

test('Sync Boost needs everybody on teams of two or more and decays when someone lets go',()=>{
  let meter=0,fired=false;
  for(let t=0;t<SYNC_FILL_SECONDS+.1&&!fired;t+=.05)({meter,fired}=stepSync(meter,.05,3,3));
  assert.ok(fired&&meter===0);
  assert.equal(stepSync(.5,1,2,3).meter,.5-1/6);
  assert.equal(stepSync(0,10,1,1).meter,0);
  assert.equal(stepSync(0,1,0,3).meter,0);
});

test('free steering is smooth, speed-aware and bounded by the road',()=>{
  let state={x:GRID_X[0],vel:0};
  for(let i=0;i<30;i++)state=steerCar(state,1,40,1/60);
  assert.ok(state.x>GRID_X[0]+3&&state.vel>6&&state.vel<=16,JSON.stringify(state));
  const slow=steerCar({x:0,vel:0},1,0,1/60),quick=steerCar({x:0,vel:0},1,40,1/60);
  assert.deepEqual(slow,{x:0,vel:0});assert.ok(slow.vel<quick.vel);
  for(let i=0;i<600;i++)state=steerCar(state,1,50,1/60);
  assert.equal(state.x,DUEL_ROAD_LIMIT);
  for(let i=0;i<600;i++)state=steerCar(state,-1,50,1/60);
  assert.equal(state.x,-DUEL_ROAD_LIMIT);
  // Cross the whole road in a couple of seconds, never teleporting.
  state={x:-DUEL_ROAD_LIMIT,vel:0};
  for(let i=0;i<150;i++){const before=state.x;state=steerCar(state,1,45,1/60);assert.ok(state.x-before<=16/60+1e-9);}
  assert.ok(state.x>10);
});

test('cars never overlap: sideswipes slide apart and the rear car holds back',()=>{
  const rival={d:500,x:0,speed:30};
  const apart=resolveContact({d:520,x:5,vel:2,speed:40,team:0},rival);
  assert.equal(apart.bumped,false);
  const side=resolveContact({d:501,x:1,vel:-4,speed:40,team:0},rival);
  assert.ok(side.bumped&&side.x>=CAR_WIDTH&&side.d===501&&side.speed<40);
  const left=resolveContact({d:499,x:-.4,vel:4,speed:40,team:1},rival);
  assert.ok(left.bumped&&left.x<=-CAR_WIDTH);
  const tie=resolveContact({d:500,x:0,vel:0,speed:40,team:1},rival);
  assert.ok(tie.bumped&&tie.x>=CAR_WIDTH);
  const rear=resolveContact({d:496,x:.5,vel:0,speed:45,team:0},rival);
  assert.ok(rear.bumped&&rear.d<=rival.d-CAR_LENGTH&&rear.speed===30);
  const ahead=resolveContact({before:503,d:504,x:.5,vel:0,speed:45,team:0},rival);
  assert.equal(ahead.d,504);assert.ok(ahead.bumped&&ahead.x>=CAR_WIDTH);
  const late=resolveContact({before:495,d:496,x:.5,vel:0,speed:45,team:0},rival);
  assert.ok(late.d>=495&&late.x>=CAR_WIDTH);
  assert.ok(visibleRivalOffset({d:498,x:0,team:0},rival)<=-CAR_WIDTH);
  const wall=resolveContact({d:500,x:DUEL_ROAD_LIMIT-.5,vel:0,speed:40,team:0},{d:500,x:DUEL_ROAD_LIMIT-2.5,speed:30});
  assert.ok(Math.abs(wall.x)<=DUEL_ROAD_LIMIT);
  // Sweep a full lateral crossing: afterwards the two cars never share space.
  for(let x=-18;x<=18;x+=.25)for(let d=490;d<=510;d+=1){
    const out=resolveContact({d,x,vel:0,speed:40,team:0},rival);
    const separated=Math.abs(out.d-rival.d)>=CAR_LENGTH-1e-9||Math.abs(out.x-rival.x)>=CAR_WIDTH-1e-9;
    assert.ok(separated,`overlap at ${x},${d}: ${JSON.stringify(out)}`);
  }
});

test('countdown clock ignores a slow response if a better measurement is still recent',()=>{
  const samples=[];
  assert.equal(estimateDuelClock(samples,100,120,50),60);
  assert.equal(estimateDuelClock(samples,200,500,150),60);
  assert.equal(estimateDuelClock(samples,600,610,540),65);
});

test('orders samples by sender clock and rejects repeats, late packets, and bad values',()=>{
  const samples=[];
  assert.ok(addPeerSample(samples,{t:100,p:.1,x:-4.6,speed:20}));
  assert.ok(addPeerSample(samples,{t:180,p:.12,x:-4,speed:30,sync:.5}));
  assert.ok(!addPeerSample(samples,{t:180,p:.13,x:0,speed:30}));
  assert.ok(!addPeerSample(samples,{t:150,p:.14,x:0,speed:30}));
  assert.ok(!addPeerSample(samples,{t:200,p:NaN,x:0,speed:30}));
  assert.ok(!addPeerSample(samples,{t:200,p:.05,x:0,speed:30}));
  assert.ok(!addPeerSample(samples,{t:200,p:.14,x:60,speed:30}));
  assert.ok(!addPeerSample(samples,{t:200,p:.14,x:0,speed:300}));
  for(let i=0;i<DUEL_SAMPLE_LIMIT+10;i++)addPeerSample(samples,{t:300+i*80,p:.2+i*.001,x:0,speed:30});
  assert.equal(samples.length,DUEL_SAMPLE_LIMIT);
});

test('interpolates position, lateral offset, and speed between samples',()=>{
  const samples=[{t:0,p:.1,x:-4,speed:10,sync:0},{t:100,p:.2,x:4,speed:30,sync:1}];
  assert.deepEqual(peerPose(samples,50,length),{p:.15000000000000002,x:0,speed:20,sync:.5,boost:0,boostEnd:0,pads:0});
  assert.deepEqual(peerPose(samples,-10,length),{p:.1,x:-4,speed:10,sync:0,boost:0,boostEnd:0,pads:0});
  assert.equal(peerPose([],0,length),null);
});

test('extrapolates only briefly after the newest sample and never beyond the finish',()=>{
  const samples=[{t:0,p:.5,x:3,speed:50,sync:0}];
  assert.deepEqual(peerPose(samples,DUEL_EXTRAPOLATE_MS+5000,length),{p:.5+50*DUEL_EXTRAPOLATE_MS/1000/length,x:3,speed:0,sync:0,boost:0,boostEnd:0,pads:0});
  assert.equal(peerPose([{t:0,p:.9999,x:0,speed:90,sync:0}],100,length).p,1);
});

test('a crew sees pickup consumption and boost in the replay; boost expires without another packet',()=>{
  const samples=[];
  addPeerSample(samples,{t:100,p:.01,x:3,speed:18});
  addPeerSample(samples,{t:200,p:.02,x:3,speed:20,boost:.6,boostEnd:1400,pads:1});
  assert.equal(peerPose(samples,150,length).pads,0);
  assert.equal(peerPose(samples,200,length).pads,1);
  assert.equal(peerPose(samples,200,length).boost,.6);
  assert.equal(peerPose(samples,1400,length).boost,0);
  assert.equal(addPeerSample(samples,{t:300,p:.026,x:3,speed:23,pads:32}),false);
});

test('late corrections never move backwards or snap forward or sideways',()=>{
  const old={p:.5,x:2,speed:50,sync:0};
  const late=advanceDuelPose(old,{p:.49,x:2,sync:0},.02,length);
  assert.deepEqual([late.p,late.x,late.speed],[.5,2,0]);
  const newest=advanceDuelPose(late,{p:.8,x:-18,sync:.4},.02,length);
  assert.ok(newest.p>.5&&newest.p<.503);
  assert.ok(newest.x<2&&newest.x>=2-32*.02-1e-9&&newest.vel<0);
  assert.equal(newest.sync,.4);
});

// Meters and seconds throughout. A deterministic stand-in for phones on a jittery connection: the captain reports every
// 80 ms, each packet takes 20-140 ms to arrive, and the clocks disagree by 40 ms.
test('stays within a car length of where the captain really was despite jittery delivery',()=>{
  let seed=7;const random=()=>(seed=(seed*1664525+1013904223)>>>0)/2**32;
  const truth=t=>{ // accelerate, ease off, then swerve across three lanes at 6 s
    const seconds=t/1000,d=seconds<4?6*seconds*seconds:96+48*(seconds-4);
    return {p:d/length,x:seconds<6?-4.6:-4.6+Math.min(1,(seconds-6)/.8)*13.8,speed:seconds<4?12*seconds:48,sync:0};
  };
  const arrivals=[];
  for(let t=0;t<12000;t+=80)arrivals.push({at:t+20+random()*120,sample:{t:t+40,...truth(t)}});
  arrivals.sort((a,b)=>a.at-b.at);
  const samples=[];let next=0,worst=0,total=0,count=0,worstSide=0,shown=null;
  for(let now=1500;now<11500;now+=16.7){
    while(next<arrivals.length&&arrivals[next].at<=now)addPeerSample(samples,arrivals[next++].sample);
    const target=peerPose(samples,now+40-DUEL_DELAY_MS,length),real=truth(now-DUEL_DELAY_MS);
    shown=shown?advanceDuelPose(shown,target,.0167,length):target;
    const error=Math.abs(shown.p-real.p)*length;
    worst=Math.max(worst,error);total+=error;count++;worstSide=Math.max(worstSide,Math.abs(shown.x-real.x));
  }
  assert.ok(worst<6,`worst ${worst}`);
  assert.ok(total/count<2.5,`mean ${total/count}`);
  assert.ok(worstSide<3,`side ${worstSide}`);
});
