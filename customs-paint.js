import * as THREE from './vendor/three.module.js';

const paintColors={marina:['#0d8f86','#0a5259'],gold:['#e8b547','#161b24']};

function numberBadge(number){
  const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff6d8';ctx.fillRect(5,5,118,118);
  ctx.strokeStyle='#162c33';ctx.lineWidth=4;ctx.strokeRect(9,9,110,110);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#14272c';
  ctx.font='bold italic 78px sans-serif';ctx.fillText(String(number).padStart(2,'0'),63,69,101);
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
  return map;
}

// Paint only marked shell materials. Everything remains in car-local space as it steers or rotates.
export function applyCustomsPaint(car,paint,number){
  const colors=paintColors[paint];
  if(!colors)return ()=>{};
  car.updateWorldMatrix(true,true);
  const fromWorld=car.matrixWorld.clone().invert(),bounds=new THREE.Box3(),part=new THREE.Box3();
  const meshes=[];
  car.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const original=mesh.material,slots=Array.isArray(original)?original:[original];
    if(!slots.some(material=>material.userData.customsPaint))return;
    const transform=new THREE.Matrix4().multiplyMatrices(fromWorld,mesh.matrixWorld);
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    bounds.union(part.copy(mesh.geometry.boundingBox).applyMatrix4(transform));
    meshes.push({mesh,original,slots,transform});
  });
  if(!meshes.length)return ()=>{};
  const size=bounds.getSize(new THREE.Vector3());
  const badge=paint==='marina'?numberBadge(number):null,copies=[];
  for(const {mesh,original,slots,transform} of meshes){
    const repainted=slots.map(material=>{
      const slot=material.userData.customsPaint;
      if(!slot)return material;
      const coat=material.clone();copies.push(coat);
      coat.color.set(colors[slot-1]);
      if(paint==='gold'){
        coat.metalness=slot===1?.46:.15;coat.roughness=slot===1?.34:.27;coat.clearcoat=.78;
      }else{
        coat.onBeforeCompile=shader=>{
          shader.uniforms.customsToCar={value:transform};
          shader.uniforms.customsMin={value:bounds.min};
          shader.uniforms.customsSize={value:size};
          shader.uniforms.customsBadge={value:badge};
          shader.uniforms.customsIvory={value:new THREE.Color('#fff6d8')};
          shader.vertexShader=`uniform mat4 customsToCar; varying vec3 customsPos;\n${shader.vertexShader}`.replace(
            '#include <begin_vertex>','#include <begin_vertex>\ncustomsPos=(customsToCar*vec4(transformed,1.0)).xyz;');
          shader.fragmentShader=`uniform vec3 customsMin,customsSize,customsIvory; uniform sampler2D customsBadge; varying vec3 customsPos;\n${shader.fragmentShader}`.replace(
            '#include <color_fragment>',`#include <color_fragment>
            vec3 p=(customsPos-customsMin)/max(customsSize,vec3(.001));
            float stripe=abs(abs(p.x-.5)-.075);
            float aa=max(.003,fwidth(p.x));
            float tape=(1.0-smoothstep(.035-aa,.035+aa,stripe))*smoothstep(.38,.55,p.y);
            diffuseColor.rgb=mix(diffuseColor.rgb,customsIvory,tape);
            vec2 uvBadge=vec2((p.z-.50)*8.5*(p.x<.5?1.0:-1.0)+.5,(p.y-.47)*2.7+.5);
            vec4 stamp=texture2D(customsBadge,clamp(uvBadge,0.0,1.0));
            diffuseColor.rgb=mix(diffuseColor.rgb,stamp.rgb,stamp.a*smoothstep(.27,.36,abs(p.x-.5)));`);
        };
      }
      return coat;
    });
    mesh.material=Array.isArray(original)?repainted:repainted[0];
  }
  return ()=>{
    for(const {mesh,original} of meshes)mesh.material=original;
    copies.forEach(coat=>coat.dispose());badge?.dispose();
  };
}
