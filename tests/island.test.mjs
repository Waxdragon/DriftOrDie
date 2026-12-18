import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {TRACK_HALF_WIDTH,createCorridorTest,sampleCircuit} from '../src/race/circuit.js?v=island-v1';
import {ISLAND_LAP_SECONDS,ISLAND_SECTORS,buildIslandWorld,createIslandCircuit,islandTourView} from '../src/race/island.js';
import {ISLAND} from '../src/race/island-data.js';
import {SPRINT_PROFILES,createSoloRival} from '../src/race/rival.js';

const circuit=createIslandCircuit();
const points=Array.from({length:1024},(_,i)=>circuit.route.getPoint(i/1024));
const overlaps=createCorridorTest(points);

test('Phillip Island is a large closed circuit with a real climb',()=>{
  assert.ok(circuit.length>4800&&circuit.length<5400,`length ${circuit.length}`);
  assert.ok(circuit.route.getPoint(0).distanceTo(circuit.route.getPoint(1))<.001);
  const heights=points.map(p=>p.y);
  assert.ok(Math.max(...heights)-Math.min(...heights)>40,'at least 40 m of elevation change');
  let steepest=0;
  for(let d=0;d<circuit.length;d+=4)steepest=Math.max(steepest,Math.abs(sampleCircuit(circuit.route,circuit.length,d).slope));
  assert.ok(steepest<.12,`steepest grade ${(steepest*100).toFixed(1)}%`);
  const sectors=ISLAND_SECTORS.map(([key])=>circuit.sectors[key]);
  sectors.forEach((distance,i)=>assert.ok(distance>(sectors[i-1]??0)&&distance<circuit.length));
});

test('distant sections keep space for both shoulders and no bend folds the road',()=>{
  for(let i=0;i<points.length;i+=2)for(let j=i+2;j<points.length;j+=2){
    const gap=Math.min(j-i,points.length+i-j)*circuit.length/points.length;
    if(gap>=150)assert.ok(Math.hypot(points[i].x-points[j].x,points[i].z-points[j].z)>2*TRACK_HALF_WIDTH+14,`roads too close near ${i},${j}`);
  }
  for(let d=0;d<circuit.length;d+=3){
    const a=sampleCircuit(circuit.route,circuit.length,d-3).tangent,b=sampleCircuit(circuit.route,circuit.length,d+3).tangent;
    assert.ok(a.angleTo(b)<6/TRACK_HALF_WIDTH,`bend too tight at ${d}`);
  }
});

test('terrain stays under the asphalt and props leave the driving corridor clear',()=>{
  const original=globalThis.document;
  const context=new Proxy({},{get:()=>()=>{},set:()=>true});
  globalThis.document={createElement:()=>({getContext:()=>context})};
  const root=new THREE.Group();
  let world;
  try{world=buildIslandWorld(root,circuit,overlaps);}finally{globalThis.document=original;}
  const terrain=root.children.find(o=>o.name==='Phillip Island terrain'),pos=terrain.geometry.attributes.position;
  const T=ISLAND.terrain,cell=28,cols=Math.floor(T.step*(T.cols-1)/cell)+1;
  const H=(i,j)=>pos.getY(j*cols+i);
  const meshY=(x,z)=>{
    const fx=(x-T.x0)/cell,fz=(z-T.z0)/cell,i=Math.floor(fx),j=Math.floor(fz),u=fx-i,v=fz-j;
    return u+v<=1?H(i,j)*(1-u-v)+H(i+1,j)*u+H(i,j+1)*v:H(i+1,j)*(1-v)+H(i,j+1)*(1-u)+H(i+1,j+1)*(u+v-1);
  };
  for(let d=0;d<circuit.length;d+=6){
    const s=sampleCircuit(circuit.route,circuit.length,d);
    for(let offset=-26;offset<=26;offset+=4){
      const p=s.center.clone().addScaledVector(s.normal,offset);
      assert.ok(meshY(p.x,p.z)<s.center.y-.1,`terrain pokes through the road at ${d} m, offset ${offset}`);
    }
  }
  assert.ok(root.children.some(o=>o.name==='Bass Strait'));
  const names=world.landmarks.children.map(o=>o.name);
  for(const name of ['Pit garages','Main grandstand','Norfolk pines','Sea stacks','Doohan Corner','Bass Strait waterfall'])assert.ok(names.includes(name),name);
  for(const group of world.landmarks.children.filter(o=>o.isGroup&&o.name!=='Phillip Island gantry')){
    assert.ok(!overlaps(group.position.x,group.position.z,group.position.x,group.position.z,TRACK_HALF_WIDTH+6),`${group.name} stands on the road`);
  }
});

test('the intro covers the circuit and the solo rival finishes inside the time limit',()=>{
  assert.deepEqual([.5,1.5,2.5,3.3,3.9].map(t=>islandTourView(circuit,t).shot),[0,1,2,3,4]);
  for(const profile of SPRINT_PROFILES){
    const rival=createSoloRival(circuit.length,circuit.sectors,2,'coastal',profile,circuit.layout);
    for(let i=0;i<ISLAND_LAP_SECONDS*2*60&&rival.finishTime===null;i++)rival.step(1/60);
    assert.ok(rival.finishTime>circuit.length*2/60&&rival.finishTime<ISLAND_LAP_SECONDS*2*.8,`${profile} ${rival.finishTime}`);
  }
  for(const [d,lane] of circuit.pickups.map(p=>[p[0],p[1]])){
    assert.ok(d>40&&d<circuit.length-40&&(lane===0||lane===1));
    assert.ok(!circuit.corners.some(c=>d>c.from-20&&d<c.to+20),`pickup at ${d} sits in a bend`);
  }
});
