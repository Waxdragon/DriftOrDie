import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {CIRCUIT_SECTORS,TRACK_HALF_WIDTH,TOUR_LABELS,buildCircuitScenery,createCoastalCircuit,createCorridorTest,sampleCircuit,tourView} from '../src/race/circuit.js';
import {ROAD_Y} from '../src/rendering/race-look.js';

const circuit=createCoastalCircuit();
const points=Array.from({length:1024},(_,i)=>circuit.route.getPoint(i/1024));
const overlaps=createCorridorTest(points);

test('West Bay closes smoothly and its distant sections have space for both shoulders',()=>{
  assert.equal(Math.round(circuit.length),2038);
  assert.ok(circuit.route.getPoint(0).distanceTo(circuit.route.getPoint(1))<.001);
  const starts=CIRCUIT_SECTORS.map(([key])=>circuit.sectors[key]);
  starts.forEach((d,i)=>assert.ok(d>(starts[i-1]??0)&&d<circuit.length));
  for(let d=0;d<circuit.length;d+=2){
    const a=sampleCircuit(circuit.route,circuit.length,d-1).tangent;
    const b=sampleCircuit(circuit.route,circuit.length,d+1).tangent;
    assert.ok(a.dot(b)>Math.cos(2/(TRACK_HALF_WIDTH+3)),`too tight near ${d}m`);
  }
  for(let i=0;i<points.length;i+=2)for(let j=i+2;j<points.length;j+=2){
    const gap=Math.min(j-i,points.length+i-j)*circuit.length/points.length;
    if(gap>=75)assert.ok(points[i].distanceTo(points[j])>2*TRACK_HALF_WIDTH+6,`roads overlap near ${i},${j}`);
  }
});

test('the four-second intro includes Sunset Viaduct without dropping the start grid',()=>{
  assert.deepEqual([.5,1.5,2.5,3.3,3.9].map(t=>tourView(circuit,t).shot),[0,1,2,3,4]);
  assert.equal(TOUR_LABELS[tourView(circuit,3.3).shot],'Sunset Viaduct');
  assert.deepEqual(tourView(circuit,3.1,true).position.toArray(),tourView(circuit,3.4,true).position.toArray());
});

test('above-road bridge fixtures and new landmarks leave the driving corridor clear',()=>{
  const original=globalThis.document;
  const context=Object.fromEntries(['fillRect','beginPath','moveTo','lineTo','fill','fillText'].map(method=>[method,()=>{}]));
  globalThis.document={createElement:()=>({getContext:()=>context})};
  const scene=new THREE.Group();
  let props;
  try{props=buildCircuitScenery(scene,circuit,overlaps);}finally{globalThis.document=original;}
  scene.updateMatrixWorld(true);
  const bridge=props.getObjectByName('Sunset Viaduct');
  assert.ok(bridge?.children.length>3&&bridge.children.length<15,'bridge fixtures stay in material batches');
  assert.ok(props.getObjectByName('West Bay Observatory'));
  assert.ok(props.getObjectByName('West Bay boardwalk'));
  const turbines=props.children.filter(o=>o.name==='Cliffside wind turbine');
  assert.equal(turbines.length,3);
  const matrix=new THREE.Matrix4(),box=new THREE.Box3();
  for(const mesh of bridge.children){
    mesh.geometry.computeBoundingBox();
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);matrix.premultiply(mesh.matrixWorld);
      box.copy(mesh.geometry.boundingBox).applyMatrix4(matrix);
      if(box.max.y<ROAD_Y)continue; // Subdeck and piers are below the asphalt.
      const {min,max}=box;
      const edges=[[min.x,min.z,max.x,min.z],[min.x,max.z,max.x,max.z],[min.x,min.z,min.x,max.z],[max.x,min.z,max.x,max.z]];
      assert.ok(!edges.some(edge=>overlaps(...edge,TRACK_HALF_WIDTH)),`fixture intrudes at ${box.getCenter(new THREE.Vector3()).toArray()}`);
    }
  }
});