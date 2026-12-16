import assert from 'node:assert/strict';
import test from 'node:test';
import {DUEL_EXTRAPOLATE_MS,DUEL_SAMPLE_LIMIT,addPeerSample,peerPose} from '../duel-sync.js';

const length=1000;
test('orders samples by sender clock and rejects repeats, late packets, and bad values',()=>{
  const samples=[];
  assert.ok(addPeerSample(samples,{t:100,p:.1,line:0,speed:30}));
  assert.ok(!addPeerSample(samples,{t:100,p:.2,line:0,speed:30}));
  assert.ok(!addPeerSample(samples,{t:50,p:.05,line:0,speed:30}));
  assert.ok(!addPeerSample(samples,{t:200,p:NaN,line:0,speed:30}));
  for(let i=0;i<DUEL_SAMPLE_LIMIT+10;i++)addPeerSample(samples,{t:200+i,p:.2,line:0,speed:30});
  assert.equal(samples.length,DUEL_SAMPLE_LIMIT);
});
test('interpolates position, lane, and speed between samples',()=>{
  const samples=[{t:0,p:0,line:0,speed:20},{t:100,p:.04,line:1,speed:40}];
  assert.deepEqual(peerPose(samples,50,length),{p:.02,line:.5,speed:30});
  assert.equal(peerPose(samples,-20,length).p,0);
  assert.equal(peerPose([],0,length),null);
});
test('extrapolates only briefly after the newest sample and never beyond the finish',()=>{
  const samples=[{t:0,p:.5,line:.3,speed:50}];
  assert.equal(peerPose(samples,100,length).p,.5+50*.1/length);
  assert.equal(peerPose(samples,DUEL_EXTRAPOLATE_MS+5000,length).p,.5+50*DUEL_EXTRAPOLATE_MS/1000/length);
  assert.equal(peerPose([{t:0,p:.99,line:0,speed:80}],300,length).p,1);
});

// Meters and seconds throughout. A deterministic stand-in for two phones on a jittery connection: the sender reports every
// 80 ms, each packet takes 20-140 ms to arrive, and the clocks disagree by 40 ms.
test('stays within a car length of where the other driver really was despite jittery delivery',()=>{
  let seed=7;const random=()=>(seed=(seed*1664525+1013904223)>>>0)/2**32;
  const truth=t=>{ // accelerate, ease off, then a lane change at 6 s
    const seconds=t/1000,d=seconds<4?6*seconds*seconds:96+48*(seconds-4);
    return {p:d/length,line:seconds<6?0:Math.min(1,(seconds-6)/.35),speed:seconds<4?12*seconds:48};
  };
  const arrivals=[];
  for(let t=0;t<12000;t+=80){const s=truth(t);arrivals.push({at:t+20+random()*120,sample:{t:t+40,...s}});}
  arrivals.sort((a,b)=>a.at-b.at);
  const samples=[];let next=0,worst=0,total=0,count=0,worstLane=0;
  for(let now=1500;now<11500;now+=16.7){
    while(next<arrivals.length&&arrivals[next].at<=now)addPeerSample(samples,arrivals[next++].sample);
    const shown=peerPose(samples,now+40-200,length),real=truth(now+40-200);
    const error=Math.abs(shown.p-real.p)*length;
    worst=Math.max(worst,error);total+=error;count++;worstLane=Math.max(worstLane,Math.abs(shown.line-real.line));
  }
  console.log(`worst ${worst.toFixed(2)} m, mean ${(total/count).toFixed(2)} m, lane ${worstLane.toFixed(3)}`);
  assert.ok(worst<6,`worst ${worst}`);
  assert.ok(total/count<2.5,`mean ${total/count}`);
  assert.ok(worstLane<.12,`lane ${worstLane}`);
});
