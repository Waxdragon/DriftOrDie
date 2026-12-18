import * as THREE from '../../vendor/three.module.js';

const paintColors={gold:['#e8b547','#161b24']};
// Livery Studio choices. Ids are stored in saves and relayed in duels; keep server.py in step.
export const liveryBases=Object.freeze({
  ocean:['Ocean Blue','#1274d6','#0a3f84'],sunset:['Sunset Red','#e0443a','#8d1f2e'],emerald:['Emerald','#1f9d55','#0f5c33'],
  tangerine:['Tangerine','#f27c24','#a3410f'],violet:['Violet','#8a4bd6','#52248d'],pearl:['Pearl White','#e8edf2','#98a4b3'],
  graphite:['Graphite','#2b3139','#12161b'],teal:['Marina Teal','#0d8f86','#0a5259'],
});
export const liveryStripes=Object.freeze({
  ivory:['Ivory','#fff6d8'],gold:['Gold','#f0c050'],black:['Black','#12161b'],red:['Red','#e63348'],aqua:['Aqua','#35e3d4'],white:['White','#ffffff'],
});
export const liveryStyles=Object.freeze({
  twin:['Twin Stripes',0],center:['Center Stripe',1],split:['Two-Tone Split',2],checker:['Checker Belt',3],fade:['Front Fade',4],plain:['Plain',5],
});
export const rimFinishes=Object.freeze({
  black:['Gloss Black','#14181d'],gold:['Brushed Gold','#d9a640'],bronze:['Bronze','#8a5a34'],white:['Pearl White','#eef2f5'],red:['Race Red','#d12c3c'],teal:['Marina Teal','#14a89d'],
});
export const defaultLivery=Object.freeze({base:'teal',stripe:'ivory',style:'twin'});
export const validLivery=value=>Boolean(value)&&Object.hasOwn(liveryBases,value.base)&&Object.hasOwn(liveryStripes,value.stripe)&&Object.hasOwn(liveryStyles,value.style);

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

// Dress a car from an outfit {paint, number, livery, rims}. Only marked shell materials are
// painted and only rim materials are refinished, so everything stays in car-local space.
export function applyCustomsPaint(car,outfit){
  const restorePaint=paintBody(car,outfit),restoreRims=finishRims(car,outfit.rims);
  return ()=>{restoreRims();restorePaint();};
}

function finishRims(car,finish){
  const color=rimFinishes[finish]?.[1];
  if(!color)return ()=>{};
  const changed=[],copies=[];
  car.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const original=mesh.material,slots=Array.isArray(original)?original:[original];
    if(!slots.some(material=>material.userData.customsRim))return;
    const painted=slots.map(material=>{
      if(!material.userData.customsRim)return material;
      const copy=material.clone();copy.map=null;copy.color.set(color);copy.metalness=.9;copy.roughness=.24;copies.push(copy);return copy;
    });
    changed.push({mesh,original});mesh.material=Array.isArray(original)?painted:painted[0];
  });
  return ()=>{for(const {mesh,original} of changed)mesh.material=original;copies.forEach(copy=>copy.dispose());};
}

function paintBody(car,{paint,number,livery}){
  // The Marina Motors livery is simply a stored Studio design.
  const design=paint==='marina'?{base:'teal',stripe:'ivory',style:'twin'}:paint==='studio'&&validLivery(livery)?livery:null;
  const colors=design?[liveryBases[design.base][1],liveryBases[design.base][2]]:paintColors[paint];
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
  const badge=design?numberBadge(number):null,copies=[];
  const stripe=new THREE.Color(design?liveryStripes[design.stripe][1]:'#ffffff'),style=design?liveryStyles[design.style][1]:0;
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
          shader.uniforms.customsIvory={value:stripe};
          shader.uniforms.customsStyle={value:style};
          shader.vertexShader=`uniform mat4 customsToCar; varying vec3 customsPos;\n${shader.vertexShader}`.replace(
            '#include <begin_vertex>','#include <begin_vertex>\ncustomsPos=(customsToCar*vec4(transformed,1.0)).xyz;');
          shader.fragmentShader=`uniform vec3 customsMin,customsSize,customsIvory; uniform sampler2D customsBadge; uniform float customsStyle; varying vec3 customsPos;\n${shader.fragmentShader}`.replace(
            '#include <color_fragment>',`#include <color_fragment>
            vec3 p=(customsPos-customsMin)/max(customsSize,vec3(.001));
            float aa=max(.003,fwidth(p.x));
            float tape=0.0;
            if(customsStyle<.5){
              float stripe=abs(abs(p.x-.5)-.075);
              tape=(1.0-smoothstep(.035-aa,.035+aa,stripe))*smoothstep(.38,.55,p.y);
            }else if(customsStyle<1.5){
              tape=(1.0-smoothstep(.085-aa,.085+aa,abs(p.x-.5)))*smoothstep(.38,.55,p.y);
            }else if(customsStyle<2.5){
              tape=smoothstep(.5-aa,.5+aa,p.x)*smoothstep(.22,.3,p.y);
            }else if(customsStyle<3.5){
              float belt=smoothstep(.2,.22,p.y)*(1.0-smoothstep(.34,.36,p.y))*smoothstep(.3,.34,abs(p.x-.5));
              tape=belt*mod(floor(p.z*22.0)+floor((p.y-.2)*70.0),2.0);
            }else if(customsStyle<4.5){
              tape=smoothstep(.2,1.0,p.z)*smoothstep(.2,.3,p.y);
            }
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
