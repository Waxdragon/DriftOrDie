import * as THREE from '../../vendor/three.module.js';
import { mergeGeometries } from '../../vendor/examples/jsm/utils/BufferGeometryUtils.js';
import {rigWheel} from './wheels.js?v=open-road-v1';

// Track poses and the chase camera agree on local -Z as forward. GLB exports do not.
export const showroomCars = {
  lambo: { name: 'Lamborghini Aventador', file: 'lamborghini_aventador_sv_police_dubai.glb', yaw: Math.PI },
  ferrari288: { name: 'Ferrari 288 GTO', file: 'ferrari_288_gto.glb', yaw: 0 },
  roma: { name: 'Ferrari Roma', file: '2020_ferrari_roma.glb', yaw: Math.PI, batch: true },
  worksFerrari: { name: 'LB Works Ferrari F40', file: 'lb-works_ferrari_f40_-__free.glb', yaw: 0 },
  nissan: { name: 'Nissan GT-R GT3', file: 'nissan_r35_gt3_from_gran_turismo.glb', yaw: Math.PI, batch: true, locked: true },
};

// GT exports contain hundreds of rigid wheel/body meshes. Batch compatible opaque
// parts once so rotating them doesn't require thousands of draw calls per frame.
function batchOpaqueParts(root) {
  const groups = new Map();
  root.updateWorldMatrix(true,true);
  const inverse=root.matrixWorld.clone().invert();
  root.traverse(object => {
    if (!object.isMesh || object.isSkinnedMesh || !object.visible || object.morphTargetInfluences) return;
    const { material, geometry } = object;
    if (Array.isArray(material) || material.transparent || material.transmission > 0 || object.matrixWorld.determinant() < 0) return;
    const attributes = Object.keys(geometry.attributes).sort().map(name => {
      const a = geometry.attributes[name];
      return `${name}:${a.itemSize}:${a.normalized}:${a.array.constructor.name}`;
    });
    if (Object.values(geometry.attributes).some(attribute => attribute.isInterleavedBufferAttribute)) return;
    const key = `${material.id}/${Boolean(geometry.index)}/${attributes.join('/')}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(object);
  });
  for (const parts of groups.values()) {
    if (parts.length < 2) continue;
    const copies = parts.map(part => part.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,part.matrixWorld)));
    const combined = mergeGeometries(copies);
    copies.forEach(geometry => geometry.dispose());
    if (!combined) continue;
    parts.forEach(part => part.removeFromParent());
    root.add(new THREE.Mesh(combined, parts[0].material));
  }
}

// The 288 GTO was exported by material, with tires and rims merged across corners.
// Extract only triangles in the four measured wheel boxes from the two wheel materials.
function splitGtoWheels(source){
  const wheels=[[],[],[],[]],parts=[];
  source.traverse(part=>{
    if(part.isMesh&&(/Gto84fenderr1Mtl/i.test(part.material.name)||part.name==='Object_27'))parts.push(part);
  });
  for(const part of parts){
    const {geometry}=part,{position}=geometry.attributes,index=geometry.index;
    if(!index)continue;
    const buckets=[[],[],[],[],[]];
    const corner=i=>{
      const x=position.getX(i),long=position.getY(i),y=position.getZ(i);
      if(y<-.06||y>2.26)return -1;
      const side=x>=16.14&&x<=17.02?0:x>=21.94&&x<=22.82?1:-1;
      const axle=Math.abs(long-19.78)<1.17?0:Math.abs(long-28.62)<1.17?2:-1;
      return side<0||axle<0?-1:side+axle;
    };
    for(let i=0;i<index.count;i+=3){
      const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2),box=corner(a);
      buckets[box>=0&&corner(b)===box&&corner(c)===box?box:4].push(a,b,c);
    }
    buckets.forEach((indices,i)=>{
      if(!indices.length)return;
      // Compact attributes too: the wheel pivots use the actual geometry bounds.
      const subset=new THREE.BufferGeometry(),vertices=[...new Set(indices)],remap=new Map(vertices.map((v,j)=>[v,j]));
      subset.setIndex(indices.map(v=>remap.get(v)));
      for(const [name,attr] of Object.entries(geometry.attributes)){
        const values=new attr.array.constructor(vertices.length*attr.itemSize);
        const stride=attr.isInterleavedBufferAttribute?attr.data.stride:attr.itemSize,offset=attr.offset??0;
        vertices.forEach((v,j)=>{
          const start=v*stride+offset;values.set(attr.array.subarray(start,start+attr.itemSize),j*attr.itemSize);
        });
        subset.setAttribute(name,new THREE.BufferAttribute(values,attr.itemSize,attr.normalized));
      }
      const mesh=part.clone();mesh.geometry=subset;part.parent.add(mesh);if(i<4)wheels[i].push(mesh);
    });
    part.removeFromParent();
  }
  return wheels.filter(parts=>parts.length);
}

function rigShowroomWheels(model,source,car){
  if(car===showroomCars.ferrari288){
    for(const parts of splitGtoWheels(source))rigWheel(model,parts);
  }else if(car===showroomCars.roma){
    const combined=source.getObjectByProperty('name','Combined_Wheels_3D_');
    const wheels=[[],[],[],[]],center=new THREE.Vector3(),bounds=new THREE.Box3();
    combined?.traverse(part=>{
      if(!part.isMesh)return;
      model.worldToLocal(bounds.setFromObject(part).getCenter(center));
      wheels[(center.z<0?2:0)+(center.x<0?0:1)].push(part);
    });
    for(const parts of wheels)if(parts.length)rigWheel(model,parts);
  }else{
    const groups=[];
    source.traverse(part=>{if(/^Wheel_[FR][LR]$|^Tire[._]?\d|^_DWheel_(Front|Rear)_[LR]$/.test(part.name))groups.push(part);});
    for(const wheel of groups)rigWheel(model,[wheel],wheel.children.filter(part=>/^Brake[._\d]/.test(part.name)));
  }
}

export function buildShowroomModel(source, car) {
  // Wrap the asset rather than overwriting its exported transform. The 288 GTO
  // has an off-center origin; the Roma and Nissan use centimeter-scale exports.
  const model = new THREE.Group();
  const oriented = new THREE.Group();
  oriented.rotation.y = car.yaw;
  oriented.add(source);
  model.add(oriented);
  const bounds = new THREE.Box3().setFromObject(oriented, true);
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const length = Math.max(size.x, size.z);
  if (!Number.isFinite(length) || length <= 0) throw new Error(`Invalid model bounds: ${car.file}`);
  const scale = 8 / length;
  oriented.scale.setScalar(scale);
  oriented.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
  model.updateMatrixWorld(true);
  rigShowroomWheels(model,source,car);
  if(car.batch){
    batchOpaqueParts(oriented);
    for(const child of model.children)if(child.name==='RaceWheelSteer')batchOpaqueParts(child.getObjectByName('RaceWheelRoll'));
  }
  return model;
}

// Fit the full turntable sweep, not just the initial frame, so narrow windows
// and sideways angles cannot crop the mirrors or bumpers.
export function frameTurntable(camera, bounds, aspect, viewportFill = .87) {
  if (!bounds || bounds.isEmpty() || aspect <= 0) return;
  const centerY = (bounds.min.y + bounds.max.y) / 2;
  const back = new THREE.Vector3(.63, .27, -.73).normalize();
  const right = new THREE.Vector3().crossVectors(camera.up, back).normalize();
  const up = new THREE.Vector3().crossVectors(back, right);
  const tanY = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * viewportFill;
  const tanX = tanY * aspect;
  let distance = 0;
  const corner = new THREE.Vector3();
  for (let step = 0; step < 24; step++) {
    const angle = step * Math.PI / 12;
    for (const x of [bounds.min.x, bounds.max.x]) for (const z of [bounds.min.z, bounds.max.z]) {
      for (const y of [bounds.min.y, bounds.max.y]) {
        corner.set(x * Math.cos(angle) + z * Math.sin(angle), y - centerY, z * Math.cos(angle) - x * Math.sin(angle));
        distance = Math.max(distance, corner.dot(back) + Math.max(Math.abs(corner.dot(right)) / tanX, Math.abs(corner.dot(up)) / tanY));
      }
    }
  }
  camera.position.copy(back).multiplyScalar(distance).add(new THREE.Vector3(0, centerY, 0));
  camera.lookAt(0, centerY, 0);
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
}
