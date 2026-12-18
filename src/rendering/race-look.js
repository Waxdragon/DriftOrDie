import * as THREE from '../../vendor/three.module.js';

export const ROAD_Y=-.14;
const lightDirection=new THREE.Vector3(.80,.29,-.57).normalize();
const skyVertex=`
  varying vec3 ray;
  void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const skyFragment=`
  uniform vec3 zenith, horizon, cloudTint, sunDir;
  uniform float sunStrength, clouds;
  varying vec3 ray;
  float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float grain(vec2 p){
    vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
  }
  void main(){
    vec3 d=normalize(ray);
    float up=d.y, toSun=max(0.,dot(d,sunDir));
    vec3 sky=mix(horizon,zenith,smoothstep(-.075,.66,up));
    sky=mix(sky,vec3(1.,.38,.15),sunStrength*pow(toSun,10.)*.30);
    vec2 field=d.xz/max(up+.22,.06)*vec2(3.25,1.45)+vec2(5.6,.3);
    float wisps=grain(field)*.63+grain(field*2.05)*.27+grain(field*4.12)*.10;
    float cloud=smoothstep(.47,.71,wisps)*smoothstep(.015,.11,up)*(1.-smoothstep(.49,.93,up));
    sky=mix(sky,cloudTint,cloud*clouds*.82);
    float disc=smoothstep(.99945,.99975,toSun), halo=.35*pow(toSun,165.)+.17*pow(toSun,30.);
    sky=mix(sky,vec3(1.,.81,.44),halo*sunStrength);
    sky=mix(sky,vec3(1.,.94,.77),disc*sunStrength*(1.-cloud*.42));
    gl_FragColor=vec4(sky,1.);
    #include <colorspace_fragment>
  }
`;

export function createRaceLighting(scene){
  const uniforms={zenith:{value:new THREE.Color()}, horizon:{value:new THREE.Color()}, cloudTint:{value:new THREE.Color()},
    sunDir:{value:lightDirection}, sunStrength:{value:0}, clouds:{value:0}};
  const sky=new THREE.Mesh(new THREE.SphereGeometry(895,32,18),new THREE.ShaderMaterial({
    uniforms,vertexShader:skyVertex,fragmentShader:skyFragment,side:THREE.BackSide,depthWrite:false,depthTest:false,toneMapped:false,
  }));
  sky.renderOrder=-100;sky.frustumCulled=false;
  const hemisphere=new THREE.HemisphereLight('#a8d8f4','#77666b',1.55);
  const sun=new THREE.DirectionalLight('#ffe0b3',2.8);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00032;sun.shadow.normalBias=.10;
  Object.assign(sun.shadow.camera,{left:-75,right:75,bottom:-75,top:75,near:15,far:285});
  sun.shadow.camera.updateProjectionMatrix();
  const fill=new THREE.DirectionalLight('#94c7ff',.7);fill.position.set(-80,43,100);
  scene.add(sky,hemisphere,sun,sun.target,fill);
  const forward=new THREE.Vector3();
  function aim(camera,ground){
    sky.position.copy(camera.position);
    camera.getWorldDirection(forward);
    // A small, snapped shadow region follows every camera rather than only lighting the map origin.
    const x=Math.round((camera.position.x+forward.x*37)/4)*4;
    const z=Math.round((camera.position.z+forward.z*37)/4)*4;
    sun.target.position.set(x,ground?ground(x,z):0,z);
    sun.position.copy(sun.target.position).addScaledVector(lightDirection,155);
  }
  function apply(preset){
    uniforms.zenith.value.set(preset.top);uniforms.horizon.value.set(preset.horizon);
    uniforms.cloudTint.value.set(preset.cloud);uniforms.clouds.value=preset.cloudOpacity;
    uniforms.sunStrength.value=preset.sun;
    sun.color.set(preset.key);sun.intensity=preset.light;fill.intensity=preset.fill;
    hemisphere.color.set(preset.skyFill);hemisphere.intensity=preset.ambient;
  }
  return {aim,apply};
}

function asphaltTexture(){
  const size=256, data=new Uint8Array(size*size*4);
  let seed=27131;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const n=seed/4294967296, aggregate=n<.05?-19:n>.91?14:0;
    const patch=Math.sin(x*Math.PI/64+Math.cos(y*Math.PI/32)*.7)*Math.cos(y*Math.PI/64)*3.6;
    const shade=Math.round(225+(n-.5)*26+aggregate+patch), i=(y*size+x)*4;
    data[i]=shade;data[i+1]=shade;data[i+2]=shade;data[i+3]=255;
  }
  const map=new THREE.DataTexture(data,size,size);
  map.colorSpace=THREE.SRGBColorSpace;map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.generateMipmaps=true;map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter;map.needsUpdate=true;
  return map;
}

export function createRoadFinish(){
  const wet={value:0},road=new THREE.MeshStandardMaterial({color:'#424956',map:asphaltTexture(),roughness:.88});
  road.name='Textured asphalt';
  road.onBeforeCompile=shader=>{
    shader.uniforms.roadWet=wet;
    shader.vertexShader='varying vec3 roadWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nroadWorld=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader='uniform float roadWet; varying vec3 roadWorld;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float mottling=sin(roadWorld.x*.16+sin(roadWorld.z*.11)*1.4)*cos(roadWorld.z*.15);
        float film=smoothstep(-.24,.78,mottling);
        diffuseColor.rgb*=.96+.045*mottling-roadWet*(.27+.12*film);`)
      .replace('#include <opaque_fragment>',`vec3 towardEye=normalize(cameraPosition-roadWorld);
        float skim=pow(1.-clamp(towardEye.y,0.,1.),3.5);
        outgoingLight+=vec3(.12,.19,.24)*roadWet*skim*(.19+.48*film);
        #include <opaque_fragment>`);
  };
  return {road,setWet(value){wet.value=value;road.roughness=1-(.12+.42*value);},
    setFiltering(anisotropy){if(road.map.anisotropy!==anisotropy){road.map.anisotropy=anisotropy;road.map.needsUpdate=true;}}};
}

// Black contact ovals projected directly onto the asphalt, including with shadow maps off.
export function createContactShadow(scene,map){
  const material=new THREE.MeshBasicMaterial({map,transparent:true,vertexColors:true,depthWrite:false});
  const mesh=new THREE.Mesh(new THREE.BufferGeometry(),material);mesh.name='Car contact shadow';mesh.renderOrder=2;
  mesh.position.y=ROAD_Y+.065;scene.add(mesh);
  function fit(width,length,tires){
    const xyz=[],uv=[],color=[],indices=[];
    function oval(x,z,w,l,opacity){
      const i=xyz.length/3;
      xyz.push(x-w/2,0,z-l/2, x-w/2,0,z+l/2, x+w/2,0,z-l/2, x+w/2,0,z+l/2);
      uv.push(0,0,0,1,1,0,1,1);
      for(let k=0;k<4;k++)color.push(1,1,1,opacity);
      indices.push(i,i+1,i+2,i+2,i+1,i+3);
    }
    oval(0,0,width*1.65,length*1.28,.80);
    oval(0,.12,width*1.24,length*.99,.58);
    for(const {x,z,radius} of tires)oval(x,z,radius*2.15,radius*3.4,.88);
    const geometry=new THREE.BufferGeometry();geometry.setIndex(indices);
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(color,4));
    mesh.geometry.dispose();mesh.geometry=geometry;
  }
  return {fit,follow(car){mesh.visible=car.visible;mesh.position.x=car.position.x;mesh.position.z=car.position.z;mesh.position.y=car.position.y-(car.userData.groundOffset||.12)+ROAD_Y+.065;mesh.rotation.y=car.rotation.y;}};
}

export function createJet(radius,length,color,opacity){
  // Three intersecting feathered fins give the flame volume without a hard cone silhouette.
  const position=[],uv=[],indices=[];
  for(let i=0;i<3;i++){
    const a=i*Math.PI/3,x=Math.cos(a),y=Math.sin(a),j=i*4;
    position.push(-x,-y,0,x,y,0,-x,-y,1,x,y,1);uv.push(0,0,1,0,0,1,1,1);
    indices.push(j,j+1,j+2,j+2,j+1,j+3);
  }
  const geometry=new THREE.BufferGeometry();geometry.setIndex(indices);
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  const wave={value:0};
  const material=new THREE.MeshBasicMaterial({color,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,side:THREE.DoubleSide,forceSinglePass:true});
  material.onBeforeCompile=shader=>{
    shader.uniforms.jetWave=wave;
    shader.vertexShader='varying vec2 jetUv;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\njetUv=uv;');
    shader.fragmentShader='uniform float jetWave; varying vec2 jetUv;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float t=jetUv.y;
      float taper=(.61+.39*smoothstep(0.,.20,t))*pow(max(.01,1.-t),.48);
      float drift=sin(t*9.-jetWave)*t*.12;
      float side=abs(jetUv.x*2.-1.+drift)/taper;
      float hot=exp(-side*side*4.2)*(1.-smoothstep(.65,1.,side));
      float ripple=.77+.23*sin(t*31.-jetWave);
      diffuseColor.a*=hot*ripple*smoothstep(0.,.055,t)*(1.-smoothstep(.36,1.,t));`);
  };
  const mesh=new THREE.Mesh(geometry,material);mesh.visible=false;mesh.renderOrder=20;
  return {mesh,material,opacity,radius,length,wave};
}
