import * as THREE from '../../vendor/three.module.js';
import { mergeGeometries } from '../../vendor/examples/jsm/utils/BufferGeometryUtils.js';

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
  root.updateMatrixWorld(true);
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
    const copies = parts.map(part => part.geometry.clone().applyMatrix4(part.matrixWorld));
    const combined = mergeGeometries(copies);
    copies.forEach(geometry => geometry.dispose());
    if (!combined) continue;
    parts.forEach(part => part.removeFromParent());
    root.add(new THREE.Mesh(combined, parts[0].material));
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
  if (car.batch) batchOpaqueParts(model);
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
