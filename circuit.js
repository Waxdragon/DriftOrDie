import * as THREE from './vendor/three.module.js';
import {createRoadFinish,ROAD_Y} from './race-look.js?v=2';

export const TRACK_HALF_WIDTH = 23;
export const TOUR_SECONDS = 4;
export const TOUR_LABELS = ['Beachfront Sweep', 'Marina S-Bends', 'Lighthouse Hairpin', 'Coastal Cup · Starting Grid'];
const point = (x, z) => new THREE.Vector3(x, 0, z);

export function createCoastalCircuit() {
  const route = new THREE.CurvePath();
  const sectors = {};
  let start = point(0, -380), distance = 0;
  const add = curve => {
    curve.arcLengthDivisions = 256;
    route.add(curve);
    distance += curve.getLength();
  };
  const line = (x, z) => {
    const end = point(x, z);
    add(new THREE.LineCurve3(start, end));
    start = end;
  };
  const bend = (x1, z1, x2, z2, x, z) => {
    const end = point(x, z);
    add(new THREE.CubicBezierCurve3(start, point(x1, z1), point(x2, z2), end));
    start = end;
  };
  line(78, -380);
  sectors.beach = distance;
  bend(137, -380, 168, -330, 168, -274);
  sectors.marina = distance;
  bend(168, -231, 108, -225, 108, -181);
  bend(108, -140, 153, -136, 153, -95);
  bend(153, -56, 116, -34, 64, -34);
  line(-64, -34);
  sectors.lighthouse = distance;
  bend(-94, -34, -118, -56, -118, -86);
  bend(-118, -116, -94, -138, -64, -138);
  bend(-43, -138, -28, -154, -28, -182);
  bend(-28, -236, -109, -228, -109, -285);
  bend(-109, -341, -80, -380, -22, -380);
  line(0, -380);
  return {route, length: distance, sectors};
}

// CurvePath.getPoint already uses arc distance across its component curves.
export function sampleCircuit(route, length, distance) {
  const u = ((distance % length + length) % length) / length;
  const before = (u + 1 - .45 / length) % 1;
  const after = (u + .45 / length) % 1;
  const center = route.getPoint(u);
  const tangent = route.getPoint(after).sub(route.getPoint(before)).normalize();
  return {center, tangent, normal:new THREE.Vector3(-tangent.z, 0, tangent.x)};
}

const solid = (color, roughness=1) => new THREE.MeshStandardMaterial({color,roughness});
const lit = color => new THREE.MeshBasicMaterial({color, toneMapped:false});
const plank = new THREE.BoxGeometry(1,1,1);
function block(parent, material, w,h,d, x,y,z) {
  const mesh=new THREE.Mesh(plank,material);
  mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.receiveShadow=true;
  parent.add(mesh);return mesh;
}
function horizontal(parent, material,w,d,x,y,z) {
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,d),material);
  mesh.rotation.x=-Math.PI/2;mesh.position.set(x,y,z);mesh.receiveShadow=true;
  parent.add(mesh);return mesh;
}

export function buildCircuitSurface(parent, circuit) {
  const {route,length,sectors} = circuit;
  const cache=new Map();
  function strip(material,start,end,offset,width,y,step=2,scuff=0) {
    if(!cache.has(material))cache.set(material,{vertices:[],indices:[],uvs:[],colors:[]});
    const {vertices,indices,uvs,colors}=cache.get(material);
    const count=Math.ceil((end-start)/step),first=vertices.length/3;
    for(let i=0;i<=count;i++){
      const {center,normal}=sampleCircuit(route,length,start+(end-start)*i/count);
      for(const side of [1,-1]){
        const t=i/count,fade=scuff?Math.min(1,t*7,(1-t)*6):1;
        const edge=offset+side*width/2*(.55+.45*fade)+(scuff?Math.sin(t*2.9)*.21:0);
        const x=center.x+normal.x*edge,z=center.z+normal.z*edge;
        vertices.push(x,y,z);uvs.push(x/7,z/7);
        if(scuff)colors.push(1,1,1,fade*scuff*(.77+.23*Math.sin(i*.61)**2));
      }
      if(i){const v=first+(i-1)*2;indices.push(v,v+2,v+1,v+1,v+2,v+3);}
    }
  }
  const roadFinish=createRoadFinish(),edge=solid('#f4e9d0'),dash=solid('#d4d7d8');
  const red=solid('#d63842'),cream=solid('#fff1d6'),teal=solid('#168b83'),navy=solid('#293d59');
  strip(roadFinish.road,0,length,0,TRACK_HALF_WIDTH*2,ROAD_Y);
  for(const side of [-1,1]){
    strip(edge,0,length,side*21.8,.25,-.105);
    for(let i=0,d=0;d<length;d+=4.5,i++){
      const marina=d>=sectors.marina-10&&d<sectors.marina+180;
      strip(i%2?cream:marina?teal:red,d,Math.min(d+4.5,length),side*22.55,1.65,-.09);
    }
    strip(navy,sectors.beach-18,sectors.marina+155,side*24.5,2.5,-.17);
  }
  for(const offset of [-9.2,0,9.2]){
    for(let d=8;d<length-8;d+=15)strip(dash,d,d+6,offset,.18,-.115);
  }
  for(let row=0;row<2;row++)for(let col=0;col<22;col++)
    strip((row+col)%2?cream:navy,row*1.6,(row+1)*1.6,(col-10.5)*1.94,1.94,-.1);
  // Braking references just before the lighthouse turn, outside the painted edge.
  const brakePaint=solid('#ffd170');
  for(const d of [sectors.lighthouse-36,sectors.lighthouse-21,sectors.lighthouse-10])
    for(const side of [-1,1])strip(brakePaint,d,d+1.2,side*22.45,1,-.07);
  const rubber=new THREE.MeshBasicMaterial({color:'#171c24',transparent:true,vertexColors:true,depthWrite:false});
  rubber.name='Braking rubber';
  for(const [turn,approach] of [[sectors.marina,40],[sectors.lighthouse,61]]){
    for(const [lane,strength,end] of [[-13.8,.29,8],[-4.6,.44,14],[4.6,.39,10],[13.8,.27,6]]){
      for(const wheel of [-.97,.97])strip(rubber,turn-approach+Math.abs(lane)*.39,turn+end,
        lane+wheel,.4,ROAD_Y+.012,1.7,strength);
    }
  }
  for(const [material,{vertices,indices,uvs,colors}] of cache){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    if(colors.length)geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,material);mesh.receiveShadow=true;parent.add(mesh);
  }
  return roadFinish;
}

function signMaterial(title, subtitle, number, background, accent) {
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=384;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=background;ctx.fillRect(0,0,1024,384);
  ctx.fillStyle=accent;ctx.fillRect(0,0,1024,13);ctx.fillRect(0,371,1024,13);
  ctx.fillStyle='#ffffff22';ctx.beginPath();ctx.moveTo(790,13);ctx.lineTo(1024,13);ctx.lineTo(1024,371);ctx.lineTo(650,371);ctx.fill();
  ctx.font='900 italic 170px system-ui';ctx.fillText(number,752,278);
  ctx.fillStyle=accent;ctx.font='800 28px system-ui';ctx.fillText('BEACHSIDE GRAND PRIX   /   SECTOR '+number,52,79);
  ctx.fillStyle='#fff7e7';ctx.font='italic 900 113px system-ui';ctx.fillText(title,46,232,935);
  ctx.fillStyle=accent;ctx.font='800 34px system-ui';ctx.fillText(subtitle,52,316);
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({map,toneMapped:false});
}

export function buildCircuitScenery(parent, circuit, overlaps) {
  const {route,length,sectors}=circuit;
  const steel=solid('#26384a',.52),sand=solid('#e9bc78'),foam=lit('#9fead9');
  const paint=solid('#fff2d6'),red=solid('#e9384b'),wood=solid('#9f6440');
  const glass=lit('#ffdc88'),leaf=solid('#207e60');
  const turf=solid('#638174'),frost={value:0};
  turf.onBeforeCompile=shader=>{
    shader.uniforms.shoreFrost=frost;
    shader.vertexShader='varying vec2 turfPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nturfPos=(modelMatrix*vec4(position,1.)).xz;');
    shader.fragmentShader='varying vec2 turfPos; uniform float shoreFrost;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float patches=sin(turfPos.x*.075+sin(turfPos.y*.06)*1.1)*sin(turfPos.y*.11);
      float flecks=sin(turfPos.x*.26+turfPos.y*.16)*sin(turfPos.y*.35-turfPos.x*.11);
      diffuseColor.rgb *= .91+.16*patches+.045*flecks;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.65,.77,.83),shoreFrost*(.36+.48*smoothstep(-.55,.65,patches+flecks*.18)));`);
  };
  horizontal(parent,turf,455,540,0,-.22,-210);
  horizontal(parent,sand,36,570,212,-.215,-210);
  const sea=new THREE.ShaderMaterial({fog:true,
    uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{
      deep:{value:new THREE.Color('#246982')},shallow:{value:new THREE.Color('#29a695')},weatherLight:{value:1},
    }]),
    vertexShader:`varying vec3 p;
      #include <fog_pars_vertex>
      void main(){p=(modelMatrix*vec4(position,1.)).xyz;vec4 mvPosition=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader:`varying vec3 p;uniform vec3 deep,shallow;uniform float weatherLight;
      #include <fog_pars_fragment>
      void main(){
        float ripple=sin(p.x*.32+sin(p.z*.091)*2.1)*sin(p.z*.42-p.x*.17);
        float bands=smoothstep(.63,.96,ripple)*.085;
        float fade=1.-smoothstep(50.,380.,distance(cameraPosition,p));
        vec3 water=mix(shallow,deep,smoothstep(227.,475.,p.x))*weatherLight;
        water+=vec3(.58,.90,1.)*bands*fade;
        gl_FragColor=vec4(water,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
  horizontal(parent,sea,1000,1300,730,-.255,-200);
  horizontal(parent,foam,.8,570,230,-.246,-210);
  for(const z of [-292,-240,-188]){
    block(parent,wood,30,.4,5,240,.3,z);
    for(const x of [229,240,251])for(const side of [-1,1])block(parent,steel,.32,2,.32,x,.17,z+side*2.2);
  }
  for(const [x,z,angle] of [[268,-280,.2],[284,-220,-.24],[267,-172,.4]]){
    const boat=new THREE.Group();boat.position.set(x,.2,z);boat.rotation.y=angle;parent.add(boat);
    block(boat,paint,3,.8,8,0,.2,0);block(boat,steel,.18,7,.18,0,3.5,0);
    const sail=new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([0,1,-2.8,0,1,2.8,0,7,0],3)),new THREE.MeshBasicMaterial({color:'#fff1dd',side:THREE.DoubleSide}));boat.add(sail);
  }
  const props=new THREE.Group(),festival=new THREE.Group();
  props.name='Trackside landmarks';festival.name='Winter Lights decorations';festival.visible=false;
  props.userData={seaLight:sea.uniforms.weatherLight,frost,setFestival(active){festival.visible=festivalGantry.visible=active;gantrySign.visible=!active;}};
  parent.add(props,festival);
  function place(group,distance,side,minOffset,radius,yaw=0,destination=props){
    const {center,normal,tangent}=sampleCircuit(route,length,distance);
    group.rotation.y=Math.atan2(-tangent.x,-tangent.z)+yaw;
    const {min,max}=new THREE.Box3().setFromObject(group);
    const footprint=Math.max(radius,Math.hypot(Math.max(Math.abs(min.x),Math.abs(max.x)),Math.max(Math.abs(min.z),Math.abs(max.z))));
    for(let offset=minOffset;offset<=minOffset+35;offset+=3){
      const p=center.clone().addScaledVector(normal,side*offset);
      if(overlaps(p.x,p.z,p.x,p.z,TRACK_HALF_WIDTH+footprint+1))continue;
      group.position.copy(p);
      destination.add(group);return true;
    }
    return false;
  }
  for(const [d,side,title,subtitle,number,bg,accent] of [
    [sectors.beach-23,-1,'COASTAL CUP','01    /    BEACHFRONT SWEEP','01','#192647','#fff273'],
    [sectors.marina+5,-1,'MARINA MOTORS','02    /    LEFT–RIGHT S-BENDS','02','#102942','#61f3dd'],
    [sectors.lighthouse-10,1,'LIGHTHOUSE POINT','03    /    BRAKE FOR HAIRPIN','03','#431a37','#ffd170'],
  ]){
    const group=new THREE.Group();group.name=title;
    for(const x of [-5,5])block(group,steel,.55,9,.55,x,4.5,0);
    block(group,steel,20,7.7,.55,0,8,0);
    const face=new THREE.Mesh(new THREE.PlaneGeometry(19.6,7.35),signMaterial(title,subtitle,number,bg,accent));
    face.position.set(0,8,.29);group.add(face);
    const back=face.clone();back.position.z=-.29;back.rotation.y=Math.PI;group.add(back);
    place(group,d,side,35,11,side*.60);
  }
  // The gantry crosses above the cars; both supports stay past the shoulders.
  const gantry=new THREE.Group();gantry.position.set(0,0,-380);gantry.rotation.y=-Math.PI/2;parent.add(gantry);
  for(const x of [-25.8,25.8]){
    block(gantry,steel,1.15,10.2,1.45,x,5.1,0);
    block(gantry,red,1.4,1.9,1.65,x,1,0);
  }
  block(gantry,steel,53.6,1.6,1.4,0,9.4,0);
  const gantrySign=new THREE.Mesh(new THREE.PlaneGeometry(16.5,5),signMaterial('COASTAL CUP','START  /  FINISH','01','#161d38','#fff273'));
  gantrySign.position.set(0,10.6,.75);gantry.add(gantrySign);
  for(const x of [-9,-7,-5,5,7,9])block(gantry,glass,.8,.29,.38,x,8.85,.72);
  const festivalGantry=new THREE.Group();festivalGantry.name='Winter festival gantry';festivalGantry.visible=false;gantry.add(festivalGantry);
  const festivalSign=new THREE.Mesh(gantrySign.geometry,signMaterial('WINTER LIGHTS','COASTAL CUP    /    FESTIVAL','✦','#142e3c','#ffdc98'));
  festivalSign.position.copy(gantrySign.position);festivalGantry.add(festivalSign);
  const bulbs=['#ffcf75','#ff8e90','#a1f1d7','#ffdba9'].map(lit),bulbShape=new THREE.SphereGeometry(1,8,6);
  function bulb(parent,x,y,z,r,i){
    const mesh=new THREE.Mesh(bulbShape,bulbs[i%bulbs.length]);mesh.position.set(x,y,z);mesh.scale.setScalar(r);parent.add(mesh);
  }
  for(let i=0;i<32;i++){
    const x=-24+i*48/31,y=9.75-.78*Math.sin((x+24)*Math.PI/16)**2;
    bulb(festivalGantry,x,y,.91,.24,i);
  }
  const festivalBanner=signMaterial('WINTER LIGHTS','SEASONAL CUP','✦','#173747','#ffdc98');
  const pine=new THREE.ConeGeometry(1,1,8);
  for(const [d,side] of [[28,-1],[48,1],[sectors.marina+90,1],[sectors.lighthouse+26,-1],[sectors.lighthouse+128,1],[length-42,-1]]){
    const tree=new THREE.Group();tree.name='Festive trackside lantern tree';
    block(tree,wood,.65,1.4,.65,0,.7,0);
    for(let tier=0;tier<3;tier++){
      const branch=new THREE.Mesh(pine,leaf),radius=3.3-tier*.65,y=2.5+tier*1.7;
      branch.scale.set(radius,3.5,radius);branch.position.y=y;tree.add(branch);
      for(let i=0;i<8;i++){
        const a=(i+.5)*Math.PI/4,r=radius*.87;
        bulb(tree,Math.cos(a)*r,y-1.35,Math.sin(a)*r,.24,i+tier);
      }
    }
    bulb(tree,0,7.8,0,.48,0);
    place(tree,d,side,29,4,0,festival);
  }
  for(const [d,side] of [[66,-1],[sectors.lighthouse+4,-1]]){
    const board=new THREE.Group();
    for(const x of [-4.7,4.7])block(board,steel,.35,5.5,.35,x,2.75,0);
    const banner=new THREE.Mesh(new THREE.PlaneGeometry(11.5,4.15),festivalBanner);banner.position.set(0,5,.24);board.add(banner);
    place(board,d,side,32,6,side*.65,festival);
  }

  const stand=new THREE.Group();stand.name='Coastal Cup grandstand';
  for(let i=0;i<4;i++){
    block(stand,steel,26,1.35+i,2.1,0,.48+i*.5,-i*2.05);
    for(let j=-6;j<=6;j++)block(stand,i%2?paint:red,1.35,.4,.7,j*1.86,1.35+i,-i*2.05);
  }
  block(stand,steel,27,.32,9.6,0,6.2,-3.1);
  for(const x of [-12,12])block(stand,steel,.4,6.2,.4,x,3.1,-7.2);
  place(stand,46,1,43,16,-Math.PI/2);

  const duneGeometry=new THREE.IcosahedronGeometry(1,1);
  const duneMats=[solid('#a4a97c'),solid('#789475'),solid('#8e9975'),solid('#baa37b')];
  for(let i=0;i<38;i++){
    const d=32+(i*83)%Math.floor(length-70),side=i%3===0?-1:1;
    const mound=new THREE.Mesh(duneGeometry,duneMats[i%4]);
    const group=new THREE.Group();group.name='Low coastal dune';
    const size=5+(i%5)*2;
    mound.scale.set(size,.8+(i%4)*.82,size*.74);mound.position.y=-.9;group.add(mound);
    place(group,d,side,32+(i%4)*7,size);
  }
  const leafBlade=new THREE.BufferGeometry();
  leafBlade.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0, 1.35,.28,-.78, 1.55,.5,0, 1.35,.28,.78, 3.5,-.75,0],3));
  leafBlade.setIndex([0,2,1,0,3,2,1,2,4,2,3,4]);leafBlade.computeVertexNormals();leaf.side=THREE.DoubleSide;
  for(let i=0;i<18;i++){
    const palm=new THREE.Group();palm.name='Beach palm';
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.25,.48,7,7),wood);trunk.position.y=3.5;trunk.castShadow=true;palm.add(trunk);
    for(let j=0;j<6;j++){
      const angle=j*Math.PI/3+i*.6;
      const frond=new THREE.Mesh(leafBlade,leaf);
      frond.position.y=7+(j%2)*.24;frond.rotation.y=-angle;frond.castShadow=true;palm.add(frond);
    }
    place(palm,sectors.beach-12+i*16,-1,29+(i%3)*2,5);
  }
  const lighthouse=new THREE.Group();lighthouse.name='Lighthouse';
  for(let i=0;i<7;i++){
    const tower=new THREE.Mesh(new THREE.CylinderGeometry(4-i*.24,4.24-i*.24,3.4,18),i%2?red:paint);
    tower.position.y=1.7+i*3.4;tower.castShadow=true;lighthouse.add(tower);
  }
  const lantern=new THREE.Mesh(new THREE.CylinderGeometry(3,3,3.1,16),glass);
  lantern.position.y=25.35;lighthouse.add(lantern);
  const roof=new THREE.Mesh(new THREE.ConeGeometry(3.85,3.3,16),red);roof.position.y=28.55;roof.castShadow=true;lighthouse.add(roof);
  place(lighthouse,sectors.lighthouse+79,1,37,6);
  const arrows=signMaterial('‹ ‹ ‹','TURN LEFT','03','#222940','#ffe37f');
  const arrowFace=new THREE.PlaneGeometry(6,2.25);
  for(let i=0;i<4;i++){
    const board=new THREE.Group();board.name='Braking chevron';
    block(board,steel,.2,2.9,.26,0,1.45,0);
    const face=new THREE.Mesh(arrowFace,arrows);face.position.set(0,3,.16);board.add(face);
    place(board,sectors.lighthouse-23+i*12,1,27.5,3.2,.43);
  }
  return props;
}

export function tourView(circuit, elapsed) {
  const {route,length,sectors}=circuit;
  if(elapsed>=3.25){
    const t=Math.min(1,(elapsed-3.25)/(TOUR_SECONDS-3.25));
    return {position:point(-24+11.3*t,-390+5.4*t).setY(8-3*t),target:point(12,-384.6).setY(1.5),shot:3};
  }
  const shot=Math.min(2,Math.floor(Math.max(0,elapsed)*3/3.25));
  const t=Math.min(1,Math.max(0,elapsed*3/3.25-shot));
  const views=[
    [sectors.beach-12,35,30,25,80],
    [sectors.marina-38,36,36,-43,67],
    [sectors.lighthouse-27,42,27,32,78],
  ];
  const [from,travel,height,offset,ahead]=views[shot];
  const d=from+travel*t;
  const {center,normal}=sampleCircuit(route,length,d);
  const target=sampleCircuit(route,length,d+ahead).center;
  center.addScaledVector(normal,-offset);center.y=height-t*8;target.y=2.5;
  return {position:center,target,shot};
}
