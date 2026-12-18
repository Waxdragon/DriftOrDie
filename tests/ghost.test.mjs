import test from 'node:test';
import assert from 'node:assert/strict';
import {GHOST_LIMIT,createGhostStore,createGhostRecorder,sampleGhost,formatGhostTime} from '../src/race/ghost.js';

const run=(time,lane=1)=>[[0,0,lane],[time/2,.45,1-lane],[time,1,lane]];

test('records a bounded trace at fixed intervals and keeps the exact finish',()=>{
  const recorder=createGhostRecorder(1);
  recorder.capture(.08,.08,.9);
  recorder.capture(.23,.23,.3);
  recorder.capture(.257,1,0);
  recorder.capture(.3,1,0);
  assert.deepEqual(recorder.samples.map(s=>s[0]),[0,.1,.2,.257]);
  assert.ok(Math.abs(recorder.samples[1][2]-.82)<1e-9);
  assert.ok(Math.abs(recorder.samples[2][1]-.2)<1e-9);
  assert.deepEqual(recorder.samples.at(-1),[.257,1,0]);
  const longest=createGhostRecorder(1);
  longest.capture(GHOST_LIMIT,1,1);
  assert.equal(longest.samples.length,GHOST_LIMIT*10+1);
});

test('replay interpolates progress and lane and clamps beyond its endpoints',()=>{
  const trace={samples:run(24),time:24};
  assert.equal(sampleGhost(trace,-1).progress,0);
  assert.equal(sampleGhost(trace,6).progress,.225);
  assert.equal(sampleGhost(trace,6).lane,.5);
  assert.equal(sampleGhost(trace,12).lane,0);
  assert.equal(sampleGhost(trace,50).progress,1);
  assert.equal(formatGhostTime(25.304),'0:25.30');
});

test('keeps only the quickest complete lap and restores it after reload',()=>{
  let text=null;
  const storage=()=>({getItem:()=>text,setItem:(_key,value)=>{text=value;}});
  const store=createGhostStore(storage);
  assert.equal(store.best,null);
  assert.equal(store.save(run(26)),true);
  assert.equal(store.save(run(28)),false);
  assert.equal(store.save(run(26,0)),false);
  assert.equal(store.save(run(25,0)),true);
  assert.deepEqual(createGhostStore(storage).best,{time:25,samples:run(25,0)});
});

test('circuits use separate replay stores and longer circuits can record beyond a minute',()=>{
  const data=new Map(),storage=()=>({getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)});
  const island=createGhostStore(storage,{track:'island',limit:170});
  const recording=createGhostRecorder(.42,170);
  recording.capture(92,1,.79);
  assert.equal(island.save(recording.samples),true);
  assert.equal(createGhostStore(storage,{track:'island',limit:170}).best.time,92);
  assert.equal(createGhostStore(storage,{track:'west'}).best,null);
});

test('rejects invalid or partial replays; denied storage keeps a session best',()=>{
  const denied=()=>{throw Error('Storage disabled');};
  const store=createGhostStore(denied);
  assert.equal(store.best,null);
  for(const invalid of [null,run(GHOST_LIMIT+1),[[0,0,0],[12,.7,1]],[[0,0,0],[4,.6,0],[3,1,0]],[[0,0,0],[4,1,2]],[[0,0,0],[3,.8,0],[5,.6,1],[20,1,0]]]){
    assert.equal(store.save(invalid),false);
    assert.equal(createGhostStore(()=>({getItem:()=>JSON.stringify(invalid)})).best,null);
  }
  assert.equal(store.save(run(24)),true);
  assert.equal(store.best.time,24);
});
