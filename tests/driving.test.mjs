import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {ROAD_LIMIT,crossesPad,decodeRoadOffset,duelPadLayout,encodeRoadOffset,rivalSteering,steerCar} from '../src/race/driving.js';
import {animateWheels,linkedWheels,rigWheel,resetWheels} from '../src/cars/wheels.js';

test('holding steer reaches either shoulder and releasing keeps the car at a continuous offset',()=>{
  let car={x:0,vel:0};
  for(let i=0;i<19;i++)car=steerCar(car,1,46,1/60);
  const released=car.x;
  for(let i=0;i<60;i++)car=steerCar(car,0,46,1/60);
  assert.ok(car.x>released&&car.x<8&&car.vel<.01);
  for(let i=0;i<150;i++)car=steerCar(car,-1,46,1/60);
  assert.equal(car.x,-ROAD_LIMIT);
  assert.equal(car.vel,0);
  assert.equal(decodeRoadOffset(encodeRoadOffset(car.x)),car.x);
});

test('bot can choose either side of the road to overtake',()=>{
  const car={x:0,vel:0};
  assert.ok(rivalSteering(car,0,-1,9)>0);
  assert.ok(rivalSteering(car,0,1,9)<0);
  assert.equal(rivalSteering(car,0,1,40),0);
});

test('boost pads detect a swept crossing and are mirrored between teams',()=>{
  const placements=[[140,0,'boost'],[260,0,'nitro']];
  assert.deepEqual(duelPadLayout(placements,0),[[140,-4.6,'boost',0],[260,-13.8,'nitro',1]]);
  assert.deepEqual(duelPadLayout(placements,1),[[140,4.6,'boost',0],[260,13.8,'nitro',1]]);
  assert.equal(crossesPad(133,147,-4,-6,140,-4.6),true);
  assert.equal(crossesPad(133,147,4,6,140,-4.6),false);
  assert.equal(crossesPad(133,133,-5,-5,140,-4.6),false);
  assert.equal(crossesPad(110,150,12,-4.6,120,-4.6),false);
});

test('all wheels roll and only the front axle steers around independent pivots',()=>{
  const model=new THREE.Group();
  for(const z of [-2,2]){
    const wheel=new THREE.Mesh(new THREE.SphereGeometry(.5));
    wheel.position.set(1,.5,z);model.add(wheel);rigWheel(model,[wheel]);
  }
  const wheels=linkedWheels(model.clone(true));
  animateWheels(wheels,34,15,.1);
  assert.ok(wheels[0].steer.rotation.y<-.25);
  assert.equal(wheels[1].steer.rotation.y,0);
  assert.equal(wheels[0].roll.rotation.x,wheels[1].roll.rotation.x);
  assert.notEqual(wheels[0].roll.rotation.x,0);
  resetWheels(wheels);
  assert.deepEqual(wheels.map(w=>[w.steer.rotation.y,w.roll.rotation.x]),[[0,0],[0,0]]);
});
