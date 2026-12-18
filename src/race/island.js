import * as THREE from '../../vendor/three.module.js';
import {ISLAND} from './island-data.js';
import {createRoadFinish,ROAD_Y} from '../rendering/race-look.js?v=island-v1';
import {TRACK_HALF_WIDTH,TOUR_SECONDS,sampleCircuit,signMaterial} from './circuit.js?v=island-v1';

// Phillip Island Grand Prix Circuit: the real OpenStreetMap layout over Copernicus elevation data.
const SECTOR_INFO={
  doohan:['Doohan Corner','#81e4ca'],southern:['Southern Loop','#66deff'],siberia:['Siberia','#ffb16b'],
  hayshed:['Hayshed','#ffda82'],lukey:['Lukey Heights','#c0abff'],honda:['Honda Hairpin','#ff8f8f'],stoner:['Stoner Corner','#a8e69a'],
};
export const ISLAND_SECTORS=Object.entries(ISLAND.sectors).sort((a,b)=>a[1]-b[1]).map(([key])=>[key,SECTOR_INFO[key][0],SECTOR_INFO[key][1]]);
export const ISLAND_TOUR_LABELS=['Gardner Straight','Doohan Corner','Bass Strait Cove','Lukey Heights','Phillip Island · Starting Grid'];
export const ISLAND_VIEWS={marina:1.6,lighthouse:2.53,viaduct:3.3};
export const ISLAND_LABELS={marina:'Doohan',lighthouse:'Bass Strait Cove',viaduct:'Lukey Heights'};
export const ISLAND_LAP_SECONDS=170;

const point=(x,y,z)=>new THREE.Vector3(x,y,z);
const smoothstep=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const unitRandom=seed=>{let s=seed>>>0;return()=>((s=(s*1664525+1013904223)>>>0)/4294967296);};

export function createIslandCircuit(){
  const points=[];
  for(let i=0;i<ISLAND.route.length;i+=3)points.push(point(ISLAND.route[i],ISLAND.route[i+1],ISLAND.route[i+2]));
  const curve=new THREE.CatmullRomCurve3(points,true,'centripetal');
  curve.arcLengthDivisions=4096;
  const length=curve.getLength(),ratio=length/ISLAND.length;
  const route={getPoint:u=>curve.getPointAt(((u%1)+1)%1)};
  const sectors={};
  for(const [key,distance] of Object.entries(ISLAND.sectors))sectors[key]=distance*ratio;
  const corners=ISLAND.corners.map(([from,to,radius,angle])=>({from:from*ratio,to:to*ratio,radius,angle}));
  // Pickups sit on long straights; the rival slows by corner tightness.
  const pickups=ISLAND.pickups.map(([d,lane,kind])=>[d*ratio,lane,kind]);
  const slow=corners.map(({from,to,radius})=>[from,to,radius<45?1.5:radius<95?1:.55]);
  return {id:'island',route,length,sectors,corners,pickups,slow,layout:{pickups,slow}};
}

function terrainField(route,routeLength){
  const T=ISLAND.terrain,V=ISLAND.vertical;
  const cove=sampleCircuit(route,routeLength,routeLength*.286);
  const dem=(i,j)=>T.heights[Math.min(T.rows-1,Math.max(0,j))*T.cols+Math.min(T.cols-1,Math.max(0,i))];
  const cubic=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
  function demAt(x,z){
    const u=(x-T.x0)/T.step,v=(z-T.z0)/T.step,i=Math.floor(u),j=Math.floor(v),fu=u-i,fv=v-j,rows=[];
    for(let r=-1;r<=2;r++)rows.push(cubic(dem(i-1,j+r),dem(i,j+r),dem(i+1,j+r),dem(i+2,j+r),fu));
    return cubic(rows[0],rows[1],rows[2],rows[3],fv);
  }
  // Nearest road sample, with a coarse hash so every terrain vertex finds it quickly.
  const CELL=150,hash=new Map(),samples=[];
  const count=Math.ceil(routeLength/6);
  for(let i=0;i<count;i++){
    const p=route.getPoint(i/count);
    samples.push(p);
    const key=Math.floor(p.x/CELL)+','+Math.floor(p.z/CELL);
    if(!hash.has(key))hash.set(key,[]);
    hash.get(key).push(p);
  }
  function nearest(x,z){
    const cx=Math.floor(x/CELL),cz=Math.floor(z/CELL),found=[];
    let best=Infinity;
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
      const list=hash.get((cx+a)+','+(cz+b));
      if(!list)continue;
      for(const p of list){const d=(p.x-x)**2+(p.z-z)**2;found.push(p,d);if(d<best)best=d;}
    }
    if(!found.length)return {distance:Infinity,y:0};
    // Blend nearby road sections so the shelf never steps sharply between two close arms of the circuit.
    const near=Math.sqrt(best);
    let total=0,y=0;
    for(let i=0;i<found.length;i+=2){
      const weight=Math.exp(-(Math.sqrt(found[i+1])-near)/12);
      total+=weight;y+=found[i].y*weight;
    }
    return {distance:near,y:y/total};
  }
  function heightAt(x,z,info){
    const raw=demAt(x,z);
    let base=raw*V;
    // Seabed: land fades to deep water within a couple of metres of DEM sea level.
    base-=7*(1-smoothstep(0,2.2,raw));
    const near=nearest(x,z);
    const land=smoothstep(2,9,raw);
    const hills=(Math.sin(x*.0062+z*.0041)+Math.sin(z*.0078-x*.0035)*.8)*7+(Math.sin(x*.019+z*.013)+Math.sin(z*.027-x*.016)*.7)*2.4;
    const range=(.5+.5*Math.sin(x*.0021+1.3)*Math.sin(z*.0017-.4))**2*115+(.5+.5*Math.sin(x*.0043+z*.0031+2))**2*40;
    base+=land*(hills*smoothstep(80,280,near.distance)+range*smoothstep(420,1500,near.distance));
    // The road corridor stays level with the asphalt, then relaxes into the natural slope.
    const w=1-smoothstep(72,250,near.distance);
    let height=near.distance>=CELL?base:base*(1-w)+(near.y-.8)*w;
    // An art-directed sea inlet continues the existing shoreline toward the cliff road.
    // It starts beyond the road shelf and widens toward Bass Strait.
    const dx=x-cove.center.x,dz=z-cove.center.z;
    const along=dx*cove.tangent.x+dz*cove.tangent.z,off=dx*cove.normal.x+dz*cove.normal.z;
    const width=49+Math.max(0,off-85)*.45;
    const bank=1-smoothstep(width*.65,width,Math.abs(along+18));
    const inlet=bank*smoothstep(66,140,off)*smoothstep(51,77,near.distance);
    if(inlet>0&&height>-3)height+=(-3-height)*inlet;
    if(info){info.distance=near.distance;info.raw=raw;}
    return height;
  }
  return {heightAt,nearest,samples};
}

export function buildIslandWorld(parent,circuit,overlaps){
  const {route,length,sectors}=circuit;
  const field=terrainField(route,length);
  const roadFinish=buildSurface(parent,circuit);
  const frost={value:0},seaUniforms={weatherLight:{value:1}},waterTime={value:0};

  // Terrain: DEM relief with the circuit carved in, coloured by height, slope and distance from the road.
  const x0=ISLAND.terrain.x0,z0=ISLAND.terrain.z0,span=ISLAND.terrain.step*(ISLAND.terrain.cols-1),spanZ=ISLAND.terrain.step*(ISLAND.terrain.rows-1);
  const cell=28,cols=Math.floor(span/cell)+1,rows=Math.floor(spanZ/cell)+1;
  const positions=new Float32Array(cols*rows*3),colors=new Float32Array(cols*rows*3),info={},meta=new Float32Array(cols*rows*2);
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const x=x0+i*cell,z=z0+j*cell,k=j*cols+i,y=field.heightAt(x,z,info);
    positions.set([x,y,z],k*3);meta[k*2]=info.distance;meta[k*2+1]=info.raw;
  }
  const indices=[];
  for(let j=0;j<rows-1;j++)for(let i=0;i<cols-1;i++){
    const a=j*cols+i,b=a+1,c=a+cols,d=c+1;
    indices.push(a,c,b,b,c,d);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const normals=geometry.attributes.normal,tint=new THREE.Color(),rnd=unitRandom(11);
  const palette={grass:new THREE.Color('#678f58'),dry:new THREE.Color('#99a066'),rock:new THREE.Color('#7f776d'),sand:new THREE.Color('#e1cf9f'),
    gravel:new THREE.Color('#bba982'),shallow:new THREE.Color('#68c8bf'),deep:new THREE.Color('#18567d'),foam:new THREE.Color('#eaf7ef'),pine:new THREE.Color('#4d7656')};
  for(let k=0;k<cols*rows;k++){
    const y=positions[k*3+1],slope=1-normals.getY(k),distance=meta[k*2],raw=meta[k*2+1];
    if(y<0){
      tint.copy(palette.shallow).lerp(palette.deep,smoothstep(0,6.5,-y));
      tint.lerp(palette.foam,.6*smoothstep(-.9,-.05,y));
    }else{
      tint.copy(palette.grass).lerp(palette.dry,smoothstep(20,125,y)*.7+(rnd()-.5)*.14);
      tint.lerp(palette.sand,(1-smoothstep(.5,8,y))*.9);
      tint.lerp(palette.rock,smoothstep(.30,.62,slope));
      tint.lerp(palette.gravel,(1-smoothstep(33,58,distance))*.85);
    }
    colors.set([tint.r,tint.g,tint.b],k*3);
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  const turf=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:0});
  turf.onBeforeCompile=shader=>{
    shader.uniforms.shoreFrost=frost;
    shader.vertexShader='varying vec2 turfPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nturfPos=(modelMatrix*vec4(position,1.)).xz;');
    shader.fragmentShader='varying vec2 turfPos; uniform float shoreFrost;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float patches=sin(turfPos.x*.045+sin(turfPos.y*.037)*1.3)*sin(turfPos.y*.061+sin(turfPos.x*.03));
      float flecks=sin(turfPos.x*.31+turfPos.y*.19)*sin(turfPos.y*.43-turfPos.x*.13);
      diffuseColor.rgb*=.86+.17*patches+.05*flecks;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.83,.88),shoreFrost*.62);`);
  };
  const terrain=new THREE.Mesh(geometry,turf);terrain.name='Phillip Island terrain';terrain.receiveShadow=true;parent.add(terrain);

  const sea=new THREE.Mesh(new THREE.PlaneGeometry(9000,9000),new THREE.ShaderMaterial({fog:true,transparent:true,depthWrite:false,
    uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{deep:{value:new THREE.Color('#186991')},shallow:{value:new THREE.Color('#36c7bd')},weatherLight:{value:1},waterTime:{value:0}}]),
    vertexShader:`varying vec3 p;
      #include <fog_pars_vertex>
      void main(){p=(modelMatrix*vec4(position,1.)).xyz;vec4 mvPosition=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader:`varying vec3 p;uniform vec3 deep,shallow;uniform float weatherLight,waterTime;
      #include <fog_pars_fragment>
      void main(){
        float ripple=sin(p.x*.095+sin(p.z*.07)*2.1-waterTime*1.4)*sin(p.z*.16-p.x*.055+waterTime*.8);
        float bands=smoothstep(.65,.95,ripple)*.19;
        float fade=1.-smoothstep(50.,420.,distance(cameraPosition,p));
        vec3 water=mix(shallow,deep,smoothstep(40.,900.,distance(cameraPosition.xz,p.xz)))*weatherLight;
        water+=vec3(.58,.90,1.)*bands*fade;
        gl_FragColor=vec4(water,.87);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`}));
  sea.material.uniforms.weatherLight=seaUniforms.weatherLight;
  sea.material.uniforms.waterTime=waterTime;
  sea.name='Bass Strait';sea.rotation.x=-Math.PI/2;sea.position.set(x0+span/2,0,z0+spanZ/2);sea.renderOrder=2;parent.add(sea);

  const props=new THREE.Group();props.name='Phillip Island landmarks';parent.add(props);
  props.userData={
    frost,setFestival(){},
    seaLight:{get value(){return seaUniforms.weatherLight.value;},set value(v){seaUniforms.weatherLight.value=v;}},
  };
  const solid=(color,roughness=1)=>new THREE.MeshStandardMaterial({color,roughness});
  const steel=solid('#2b3a49',.55),paint=solid('#f5efe2'),red=solid('#d8404a'),navy=solid('#233752'),glass=new THREE.MeshBasicMaterial({color:'#ffdc88',toneMapped:false});
  const plank=new THREE.BoxGeometry(1,1,1);
  const block=(group,material,w,h,d,x,y,z)=>{
    const mesh=new THREE.Mesh(plank,material);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.receiveShadow=true;group.add(mesh);return mesh;
  };
  const groundAt=(x,z)=>field.heightAt(x,z);
  function place(group,distance,side,minOffset,radius,yaw=0){
    const {center,normal,tangent}=sampleCircuit(route,length,distance);
    group.rotation.y=Math.atan2(-tangent.x,-tangent.z)+yaw;
    for(let offset=minOffset;offset<=minOffset+40;offset+=4){
      const p=center.clone().addScaledVector(normal,side*offset);
      if(overlaps&&overlaps(p.x,p.z,p.x,p.z,TRACK_HALF_WIDTH+radius+1))continue;
      group.position.set(p.x,Math.max(center.y-.8,groundAt(p.x,p.z)),p.z);
      props.add(group);return true;
    }
    return false;
  }

  // Start/finish gantry spans the road with the pit complex and grandstand on either side.
  {
    const {center,tangent}=sampleCircuit(route,length,0);
    const gantry=new THREE.Group();gantry.name='Phillip Island gantry';
    gantry.position.copy(center);gantry.position.y-=.1;gantry.rotation.y=Math.atan2(-tangent.x,-tangent.z);
    for(const x of [-26.5,26.5]){block(gantry,steel,1.3,11,1.5,x,5.5,0);block(gantry,red,1.6,2,1.8,x,1,0);}
    block(gantry,steel,55,1.7,1.5,0,10,0);
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(17,5.1),signMaterial('PHILLIP ISLAND','START  /  FINISH','01','#12203a','#7cf0d8'));
    sign.position.set(0,11.3,.8);gantry.add(sign);
    const back=sign.clone();back.position.z=-.8;back.rotation.y=Math.PI;gantry.add(back);
    for(const x of [-10,-8,-6,6,8,10])block(gantry,glass,.8,.3,.4,x,9.35,.8);
    props.add(gantry);
  }
  const pit=new THREE.Group();pit.name='Pit garages';
  block(pit,paint,16,6,250,0,3,0);block(pit,navy,17,1.2,251,0,6.6,0);block(pit,red,17.2,.5,251,0,7.4,0);
  for(let i=-11;i<=11;i++)block(pit,steel,.6,3.8,6,-8.1,2.1,i*10.5);
  place(pit,24,1,44,22);
  const stand=new THREE.Group();stand.name='Main grandstand';
  for(let i=0;i<5;i++){
    block(stand,steel,36,1.4+i*.9,2.6,0,.6+i*.9,-i*2.6);
    for(let j=-8;j<=8;j++)block(stand,i%2?paint:red,1.6,.45,.9,j*2.05,1.55+i*.9,-i*2.6);
  }
  block(stand,steel,38,.35,12,0,8,-5);
  for(const x of [-17,17])block(stand,steel,.45,8,.45,x,4,-9.5);
  place(stand,-110,-1,48,20,Math.PI/2);

  // Sector boards with corner names ahead of each bend.
  const sectorEntries=ISLAND_SECTORS.map(([key,title,accent],index)=>({key,title,accent,number:String(index+2).padStart(2,'0')}));
  const darkGrounds=['#192647','#102942','#431a37','#13333d','#2a2845','#3a1d1d','#1c3a2b'];
  sectorEntries.forEach(({key,title,accent,number},index)=>{
    const group=new THREE.Group();group.name=title;
    for(const x of [-5,5])block(group,steel,.55,9,.55,x,4.5,0);
    block(group,steel,20,7.7,.55,0,8,0);
    const face=new THREE.Mesh(new THREE.PlaneGeometry(19.6,7.35),signMaterial(title.toUpperCase(),`${number}    /    PHILLIP ISLAND`,number,darkGrounds[index%darkGrounds.length],accent));
    face.position.set(0,8,.29);group.add(face);
    const back=face.clone();back.position.z=-.29;back.rotation.y=Math.PI;group.add(back);
    const side=(index%2?1:-1);
    if(!place(group,sectors[key]-26,side,36,12,side*.6))place(group,sectors[key]-26,-side,36,12,-side*.6);
  });

  // A stylized spring on the cove headland, facing into the approach to the seaside straight.
  const waterfall=new THREE.Group();waterfall.name='Bass Strait waterfall';
  const headland=sampleCircuit(route,length,length*.302);
  const site=headland.center.clone().addScaledVector(headland.normal,77);
  if(!overlaps?.(site.x,site.z,site.x,site.z,TRACK_HALF_WIDTH+29)){
    waterfall.position.set(site.x,groundAt(site.x,site.z),site.z);
    const face=headland.tangent.clone().multiplyScalar(-.82).addScaledVector(headland.normal,-.57);
    waterfall.rotation.y=Math.atan2(face.x,face.z);
    buildCascade(waterfall,waterTime);
    props.add(waterfall);
  }

  // Vegetation and rocks: instanced and kept off the driving surface.
  const rnd2=unitRandom(2026),dummy=new THREE.Object3D(),colorsTmp=new THREE.Color();
  const pineMesh=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,7),solid('#ffffff'),3200);
  const scrubMesh=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),solid('#ffffff'),2600);
  const rockMesh=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshStandardMaterial({color:'#ffffff',roughness:1,flatShading:true}),520);
  let pines=0,scrubs=0,rocks=0;
  const lowX=Math.min(...field.samples.map(p=>p.x))-520,highX=Math.max(...field.samples.map(p=>p.x))+520;
  const lowZ=Math.min(...field.samples.map(p=>p.z))-520,highZ=Math.max(...field.samples.map(p=>p.z))+520;
  const probe={};
  for(let x=lowX;x<highX;x+=22)for(let z=lowZ;z<highZ;z+=22){
    const px=x+(rnd2()-.5)*20,pz=z+(rnd2()-.5)*20,y=field.heightAt(px,pz,probe);
    if(y<1.8||probe.distance<TRACK_HALF_WIDTH+9||Math.hypot(px-site.x,pz-site.z)<31)continue;
    const above=Math.hypot(field.heightAt(px+6,pz)-field.heightAt(px-6,pz),field.heightAt(px,pz+6)-field.heightAt(px,pz-6))/12;
    const lush=smoothstep(26,60,probe.distance)*(1-smoothstep(105,150,y)*.45),roll=rnd2();
    if(above>.62&&rocks<520&&roll<.22){
      dummy.position.set(px,y+.2,pz);dummy.rotation.set(rnd2()*3,rnd2()*6,rnd2()*3);
      const size=1.5+rnd2()*3.6;dummy.scale.set(size*1.3,size*.8,size);dummy.updateMatrix();
      rockMesh.setMatrixAt(rocks,dummy.matrix);rockMesh.setColorAt(rocks++,colorsTmp.set(roll<.1?'#83796c':'#6d6a66'));
      continue;
    }
    if(above>.5)continue;
    if(roll<.075*lush&&probe.raw>6&&pines<3200){
      const h=7+rnd2()*8;dummy.position.set(px,y+h/2-.3,pz);dummy.rotation.set(0,rnd2()*6,0);dummy.scale.set(2.2+h*.1,h,2.2+h*.1);dummy.updateMatrix();
      pineMesh.setMatrixAt(pines,dummy.matrix);pineMesh.setColorAt(pines++,colorsTmp.set(['#2c5a42','#38684b','#2a4f3f'][pines%3]));
    }else if(roll>.62&&roll<.62+.2*lush&&scrubs<2600){
      const size=1.4+rnd2()*2.3;dummy.position.set(px,y+size*.3,pz);dummy.rotation.set(0,rnd2()*6,0);dummy.scale.set(size*1.3,size*.8,size);dummy.updateMatrix();
      scrubMesh.setMatrixAt(scrubs,dummy.matrix);scrubMesh.setColorAt(scrubs++,colorsTmp.set(['#6b8a52','#80904f','#58784a','#8e9a62'][scrubs%4]));
    }
  }
  for(const [mesh,n] of [[pineMesh,pines],[scrubMesh,scrubs],[rockMesh,rocks]]){
    mesh.count=n;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;props.add(mesh);
  }
  pineMesh.name='Norfolk pines';scrubMesh.name='Coastal tea-tree scrub';rockMesh.name='Cliff rocks';

  // Sea stacks stand just offshore.
  const stackMesh=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,6),new THREE.MeshStandardMaterial({color:'#837a6d',roughness:1,flatShading:true}),28);
  let stacks=0;
  for(let attempt=0;attempt<4000&&stacks<28;attempt++){
    const px=lowX+rnd2()*(highX-lowX),pz=lowZ+rnd2()*(highZ-lowZ),y=field.heightAt(px,pz,probe);
    if(y>-3.5||y<-6.6)continue;
    let shore=false;
    for(const [dx,dz] of [[80,0],[-80,0],[0,80],[0,-80]])if(field.heightAt(px+dx,pz+dz)>6)shore=true;
    if(!shore)continue;
    const h=9+rnd2()*18,w=3+rnd2()*5;dummy.position.set(px,y+h*.46,pz);dummy.rotation.set(0,rnd2()*6,0);dummy.scale.set(w,h,w*.8);dummy.updateMatrix();
    stackMesh.setMatrixAt(stacks++,dummy.matrix);
  }
  stackMesh.count=stacks;stackMesh.instanceMatrix.needsUpdate=true;stackMesh.name='Sea stacks';props.add(stackMesh);

  props.userData.heightAt=groundAt;
  return {roadFinish,landmarks:props,heightAt:groundAt,update(dt){waterTime.value=(waterTime.value+dt)%2048;}};
}

function buildCascade(group,time){
  const slab=new THREE.DodecahedronGeometry(1,0),palette=['#666c69','#77766f','#8b887a','#858875','#5b6d61'];
  const layers=palette.map(color=>new THREE.MeshStandardMaterial({color,flatShading:true,roughness:1}));
  const random=unitRandom(211);
  for(let row=0;row<4;row++)for(let i=-2;i<=2;i++){
    if(row>=2&&Math.abs(i)===2)continue;
    const mesh=new THREE.Mesh(slab,layers[(i+row+5)%layers.length]);
    mesh.position.set(i*(6-row*.4),row*7+3,-row*2-2-random()*2);
    mesh.scale.set(6+random()*2,5+random()*2,8+random()*1.5);
    mesh.rotation.set((random()-.5)*.22,random(),(random()-.5)*.22);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
  }
  const pool=new THREE.Mesh(new THREE.CircleGeometry(9,36),new THREE.MeshBasicMaterial({color:'#329c9f'}));
  pool.rotation.x=-Math.PI/2;pool.scale.set(1.26,.78,1);pool.position.set(0,1.7,9);group.add(pool);
  const flow=new THREE.MeshBasicMaterial({color:'#d6fcff',side:THREE.DoubleSide});
  flow.onBeforeCompile=shader=>{
    shader.uniforms.waterTime=time;
    shader.vertexShader='varying vec2 flowUV;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nflowUV=uv;');
    shader.fragmentShader='varying vec2 flowUV; uniform float waterTime;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float strands=sin(flowUV.x*75.0+sin(flowUV.y*29.0-waterTime*5.0)*1.1);
      float streak=sin(flowUV.y*47.0-waterTime*12.0+sin(flowUV.x*27.0)*1.4);
      diffuseColor.rgb=mix(vec3(.05,.37,.44),diffuseColor.rgb,.57+.22*strands+.17*streak);`);
  };
  function sheet(points){
    const position=[],uv=[],indices=[];
    points.forEach(([x,y,z,w],i)=>{
      position.push(x-w/2,y,z,x+w/2,y,z);uv.push(0,i/(points.length-1),1,i/(points.length-1));
      if(i){const n=i*2;indices.push(n-2,n-1,n,n,n-1,n+1);}
    });
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);
    group.add(new THREE.Mesh(geometry,flow));
  }
  sheet([[-1,30,-7,5],[-1,29,-3,6],[-1,25,1,5],[-1,18,4,6],[-1,15,6,8],[-.5,12,7,7],[0,5,8,8],[0,1.8,10,11]]);
  sheet([[4,28,-6,2],[4,26,-2,2.5],[4,17,4.5,3],[3.6,13,6.2,3.4],[3,6,8.8,4],[3,1.8,11,5]]);
  const foam=new THREE.MeshBasicMaterial({color:'#cefff1',transparent:true,opacity:.65,depthWrite:false});
  for(let i=0;i<3;i++){
    const ring=new THREE.Mesh(new THREE.RingGeometry(3+i*1.7,3.28+i*1.76,28,1,Math.PI*.03,Math.PI*.96),foam);
    ring.rotation.x=-Math.PI/2;ring.rotation.z=Math.PI;ring.scale.x=1.48;ring.position.set(0,1.81+i*.02,10);group.add(ring);
  }
}

function buildSurface(parent,circuit){
  const {route,length}=circuit;
  const cache=new Map();
  // On the inside of a tight bend an offset can pass the centre of curvature and fold the ribbon, so it is clamped.
  const clampInner=(offset,kappa)=>{
    if(offset*kappa<=0)return offset;
    const limit=Math.max(.5,1/Math.abs(kappa)-1.2);
    return Math.sign(offset)*Math.min(Math.abs(offset),limit);
  };
  const frame=distance=>{
    const here=sampleCircuit(route,length,distance),before=sampleCircuit(route,length,distance-3).tangent,after=sampleCircuit(route,length,distance+3).tangent;
    here.kappa=(after.x-before.x)*here.normal.x/6+(after.z-before.z)*here.normal.z/6;
    return here;
  };
  function strip(material,start,end,offset,width,yOffset,step=2.5){
    if(!cache.has(material))cache.set(material,{vertices:[],indices:[],uvs:[]});
    const {vertices,indices,uvs}=cache.get(material);
    const count=Math.max(1,Math.ceil((end-start)/step)),first=vertices.length/3;
    for(let i=0;i<=count;i++){
      const {center,normal,kappa}=frame(start+(end-start)*i/count);
      for(const side of [1,-1]){
        const edge=clampInner(offset+side*width/2,kappa),x=center.x+normal.x*edge,z=center.z+normal.z*edge;
        vertices.push(x,center.y+yOffset,z);uvs.push(x/7,z/7);
      }
      if(i){const v=first+(i-1)*2;indices.push(v,v+2,v+1,v+1,v+2,v+3);}
    }
  }
  // A vertical band along the verge for guard rails and the road's retaining face.
  function wall(material,offset,from,to,top,bottom,step=3){
    if(!cache.has(material))cache.set(material,{vertices:[],indices:[],uvs:[]});
    const {vertices,indices,uvs}=cache.get(material);
    const count=Math.ceil((to-from)/step),first=vertices.length/3;
    for(let i=0;i<=count;i++){
      const {center,normal,kappa}=frame(from+(to-from)*i/count);
      const o=clampInner(offset,kappa),x=center.x+normal.x*o,z=center.z+normal.z*o;
      vertices.push(x,center.y+top,z,x,center.y+bottom,z);uvs.push(i,1,i,0);
      if(i){const v=first+(i-1)*2;indices.push(v,v+1,v+2,v+2,v+1,v+3);}
    }
  }
  const roadFinish=createRoadFinish(),solid=(c,r=1)=>new THREE.MeshStandardMaterial({color:c,roughness:r,side:THREE.DoubleSide});
  const edge=solid('#f4e9d0'),dash=solid('#d4d7d8'),red=solid('#d63842'),cream=solid('#fff1d6'),navy=solid('#293d59'),teal=solid('#168b83');
  const rail=new THREE.MeshStandardMaterial({color:'#b9c3ca',roughness:.42,metalness:.45,side:THREE.DoubleSide});
  const rim=solid('#d63842',.6),retaining=solid('#3a3c3d');
  strip(roadFinish.road,0,length,0,TRACK_HALF_WIDTH*2,ROAD_Y);
  for(const side of [-1,1]){
    strip(edge,0,length,side*21.8,.25,ROAD_Y+.035);
    const kerbStep=4.5;
    for(let i=0,d=0;d<length;d+=kerbStep,i++){
      const tight=circuit.corners.some(c=>d>=c.from-28&&d<=c.to+28);
      strip(i%2?cream:tight?red:teal,d,Math.min(d+kerbStep,length),side*22.55,1.65,ROAD_Y+.05,kerbStep);
    }
    strip(navy,0,length,side*24.6,2.4,ROAD_Y+.02,4);
    wall(retaining,side*23.5,0,length,ROAD_Y,-2.2);
    wall(rail,side*29,0,length,1,-.1,4);
    wall(rim,side*29,0,length,1,.82,4);
  }
  for(const offset of [-9.2,0,9.2])for(let d=8;d<length-8;d+=15)strip(dash,d,d+6,offset,.18,ROAD_Y+.04,3);
  for(let row=0;row<2;row++)for(let col=0;col<22;col++)strip((row+col)%2?cream:navy,row*1.6,(row+1)*1.6,(col-10.5)*1.94,1.94,ROAD_Y+.06,1.6);
  for(const [material,{vertices,indices,uvs}] of cache){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,material);mesh.receiveShadow=true;parent.add(mesh);
  }
  return roadFinish;
}

export function islandTourView(circuit,elapsed,still=false){
  const {route,length,sectors}=circuit;
  const cuts=[0,1,2.1,2.95,3.58,TOUR_SECONDS];
  if(elapsed>=cuts[4]){
    const t=still?.25:Math.min(1,(elapsed-cuts[4])/(TOUR_SECONDS-cuts[4]));
    const here=sampleCircuit(route,length,-34+11*t),ahead=sampleCircuit(route,length,18);
    return {position:here.center.addScaledVector(here.normal,-9+4*t).setY(here.center.y+8-3*t),target:ahead.center.setY(ahead.center.y+1.5),shot:4};
  }
  const shot=cuts.findIndex((end,index)=>index>0&&elapsed<end)-1;
  const t=still?.25:Math.max(0,(elapsed-cuts[shot])/(cuts[shot+1]-cuts[shot]));
  const views=[
    [-70,70,38,-58,150],
    [sectors.doohan-130,70,46,52,130],
    [length*.262,64,33,12,165],
    [sectors.lukey-90,90,44,60,130],
  ];
  const [from,travel,height,offset,ahead]=views[shot];
  const d=from+travel*t;
  const {center,normal}=sampleCircuit(route,length,d);
  const target=sampleCircuit(route,length,d+ahead).center;
  const baseY=center.y;
  center.addScaledVector(normal,-offset);center.y=baseY+height-t*8;target.y+=2.5;
  if(shot===2){target.addScaledVector(normal,94);target.y-=9;}
  return {position:center,target,shot};
}
