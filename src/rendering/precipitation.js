import * as THREE from '../../vendor/three.module.js';

const profiles={
  rain:{count:2600,span:144,height:76,fall:33,wind:9.5},
  snow:{count:2200,span:126,height:70,fall:2.9,wind:1.1},
};
const vertex=`
  attribute vec4 seed;
  uniform float time, span, height, fall, wind, snow;
  varying vec2 shape;
  varying float opacity;
  void main(){
    float pace=mix(.58,1.38,seed.w);
    vec2 movement=vec2(wind,wind*.34)*time*pace;
    float wave=time*mix(.48,1.12,seed.w)+seed.z*47.;
    movement+=snow*vec2(sin(wave),cos(wave*.71))*mix(.45,2.1,seed.z);
    vec2 center=cameraPosition.xz;
    vec2 xz=mod(seed.xz*span+movement-center+span*.5,span)-span*.5+center;
    float floorY=max(-.2,cameraPosition.y-38.);
    float y=mod(seed.y*height-time*fall*pace,height)+floorY;
    vec3 world=vec3(xz.x,y,xz.y);
    vec4 view=viewMatrix*vec4(world,1.);
    vec2 direction=normalize((mat3(viewMatrix)*vec3(wind,-fall,wind*.34)).xy+vec2(.001));
    vec2 across=vec2(-direction.y,direction.x);
    vec2 p=position.xy*2.;
    float size=mix(.075,.43,seed.w*seed.w);
    vec2 streak=across*p.x*mix(.061,.126,seed.z)+direction*p.y*mix(.50,1.48,seed.w);
    view.xy+=mix(streak,p*size,snow);
    gl_Position=projectionMatrix*view;
    shape=p;
    float distanceToEye=length(world-cameraPosition);
    opacity=smoothstep(3.,10.,distanceToEye)*(1.-smoothstep(span*.26,span*.48,distanceToEye));
    opacity*=smoothstep(0.,1.3,y-floorY)*(1.-smoothstep(height-7.,height,y-floorY));
    opacity*=mix(.53,1.,seed.w);
  }
`;
const fragment=`
  uniform float snow, dim;
  varying vec2 shape;
  varying float opacity;
  void main(){
    float r=length(shape);
    float flake=(1.-smoothstep(.2,1.,r))*.91;
    float streak=(1.-smoothstep(.2,1.,abs(shape.x)))*(1.-smoothstep(.30,1.,abs(shape.y)))*.77;
    float alpha=mix(streak,flake,snow)*opacity*dim;
    gl_FragColor=vec4(mix(vec3(.54,.78,1.),vec3(.94,.97,1.),snow),alpha);
    #include <colorspace_fragment>
  }
`;

// A camera-local window into a world-space, GPU-animated field. Wrapping at the
// edge keeps precipitation on the entire circuit with no per-frame buffer uploads.
export function createPrecipitation(scene){
  const plane=new THREE.PlaneGeometry(1,1);
  const geometry=new THREE.InstancedBufferGeometry().copy(plane);
  plane.dispose();
  const seeds=new Float32Array(Math.max(...Object.values(profiles).map(p=>p.count))*4);
  let seed=42657;
  for(let i=0;i<seeds.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    seeds[i]=seed/4294967296;
  }
  geometry.setAttribute('seed',new THREE.InstancedBufferAttribute(seeds,4));
  const uniforms={time:{value:0},span:{value:0},height:{value:0},fall:{value:0},wind:{value:0},snow:{value:0},dim:{value:1}};
  const mesh=new THREE.Mesh(geometry,new THREE.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:fragment,
    transparent:true,depthWrite:false,toneMapped:false,side:THREE.DoubleSide,forceSinglePass:true}));
  mesh.name='Live precipitation';mesh.frustumCulled=false;mesh.renderOrder=30;mesh.visible=false;scene.add(mesh);
  let currentMode;
  return {
    update(mode,dt,quality,reduced){
      const profile=profiles[mode];mesh.visible=Boolean(profile);
      if(!profile)return;
      if(mode!==currentMode){
        currentMode=mode;
        for(const key of ['span','height','fall','wind'])uniforms[key].value=profile[key];
        uniforms.snow.value=Number(mode==='snow');uniforms.time.value=0;
      }
      geometry.instanceCount=Math.round(profile.count*(quality==='performance'?.63:quality==='quality'?1:.85)*(reduced?.7:1));
      uniforms.dim.value=reduced?.76:1;
      if(!reduced)uniforms.time.value+=dt;
    },
  };
}
