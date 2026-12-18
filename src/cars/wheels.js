import * as THREE from '../../vendor/three.module.js';

// Create chassis-aligned pivots even when a GLB's source wheels use different axes.
export function rigWheel(root,parts,fixed=[]){
  const bounds=new THREE.Box3();
  for(const part of parts)bounds.expandByObject(part,true);
  if(bounds.isEmpty())return null;
  const center=root.worldToLocal(bounds.getCenter(new THREE.Vector3()));
  const steer=new THREE.Group(),roll=new THREE.Group();
  steer.name='RaceWheelSteer';roll.name='RaceWheelRoll';
  steer.position.copy(center);steer.add(roll);root.add(steer);
  for(const part of fixed)steer.attach(part);
  for(const part of parts)roll.attach(part);
  steer.userData.radius=Math.max(.12,(bounds.max.y-bounds.min.y)/2);
  steer.userData.front=center.z<0;
  return steer;
}

export function linkedWheels(root){
  const wheels=[];
  root.traverse(steer=>{
    if(steer.name==='RaceWheelSteer')wheels.push({steer,roll:steer.getObjectByName('RaceWheelRoll'),...steer.userData});
  });
  return wheels;
}

export function animateWheels(wheels,speed,lateral,dt){
  const angle=Math.max(-.45,Math.min(.45,-lateral/Math.max(speed,9)*1.55));
  const blend=1-Math.exp(-14*dt);
  for(const {steer,roll,radius,front} of wheels){
    steer.rotation.y+=((front?angle:0)-steer.rotation.y)*blend;
    roll.rotation.x=(roll.rotation.x-speed*dt/radius)%(Math.PI*2);
  }
}

export function resetWheels(wheels){
  for(const {steer,roll} of wheels){steer.rotation.y=0;roll.rotation.x=0;}
}
