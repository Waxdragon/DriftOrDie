import * as THREE from '../../vendor/three.module.js';
import {createRoadFinish,ROAD_Y} from '../rendering/race-look.js?v=island-v1';

export const TRACK_HALF_WIDTH = 23;
export const TOUR_SECONDS = 4;
export const TOUR_LABELS = ['Beachfront Sweep', 'Marina S-Bends', 'Lighthouse Hairpin', 'Sunset Viaduct', 'Coastal Cup · Starting Grid'];
export const CIRCUIT_SECTORS = [['beach','Beachfront Sweep','#81e4ca'], ['marina','Marina S-Bends','#66deff'], ['lighthouse','Lighthouse Hairpin','#ffb16b'], ['viaduct','Sunset Viaduct','#ffda82'], ['cliffs','Cliffside Point','#c0abff']];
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
  // West extension: a causeway beyond the lighthouse, a broad cliffside turn, then the return to the grid.
  bend(-28, -234, -78, -268, -135, -268);
  sectors.viaduct = distance;
  line(-355, -268);
  sectors.cliffs = distance;
  bend(-413, -268, -462, -310, -462, -372);
  bend(-462, -438, -412, -488, -346, -488);
  line(-275, -488);
  bend(-210, -488, -191, -380, -116, -380);
  line(0, -380);
  return {route, length: distance, sectors};
}

// CurvePath.getPoint already uses arc distance across its component curves.
export function sampleCircuit(route, length, distance) {
  const u = ((distance % length + length) % length) / length;
  const before = (u + 1 - .45 / length) % 1;
  const after = (u + .45 / length) % 1;
  const center = route.getPoint(u);
  const tangent = route.getPoint(after).sub(route.getPoint(before));
  tangent.y = 0;tangent.normalize();
  // Hilly circuits report their climb here; the flat West Bay route always reads zero.
  const rise = route.getPoint((u + 3 / length) % 1).y - route.getPoint((u + 1 - 3 / length) % 1).y;
  return {center, tangent, normal:new THREE.Vector3(-tangent.z, 0, tangent.x), slope:rise / 6};
}

function segmentDistanceSq(px,pz,ax,az,bx,bz){
  const dx=bx-ax,dz=bz-az,len=dx*dx+dz*dz;
  const t=len?Math.max(0,Math.min(1,((px-ax)*dx+(pz-az)*dz)/len)):0;
  return (px-ax-t*dx)**2+(pz-az-t*dz)**2;
}
// A footprint is checked against the full closed circuit, not just its nearby placement point.
export function createCorridorTest(path){
  return (ax,az,bx,bz,clearance)=>{
    const minX=Math.min(ax,bx)-clearance,maxX=Math.max(ax,bx)+clearance;
    const minZ=Math.min(az,bz)-clearance,maxZ=Math.max(az,bz)+clearance;
    const dx=bx-ax,dz=bz-az,limitSq=clearance*clearance;
    for(let i=0;i<path.length;i++){
      const c=path[i],d=path[(i+1)%path.length];
      if(Math.max(c.x,d.x)<minX||Math.min(c.x,d.x)>maxX||Math.max(c.z,d.z)<minZ||Math.min(c.z,d.z)>maxZ)continue;
      const sx=d.x-c.x,sz=d.z-c.z,det=dx*sz-dz*sx;
      if(Math.abs(det)>1e-9){
        const x=c.x-ax,z=c.z-az,t=(x*sz-z*sx)/det,u=(x*dz-z*dx)/det;
        if(t>=0&&t<=1&&u>=0&&u<=1)return true;
      }
      if(Math.min(segmentDistanceSq(ax,az,c.x,c.z,d.x,d.z),segmentDistanceSq(bx,bz,c.x,c.z,d.x,d.z),
        segmentDistanceSq(c.x,c.z,ax,az,bx,bz),segmentDistanceSq(d.x,d.z,ax,az,bx,bz))<=limitSq)return true;
    }
    return false;
  };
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
  const red=solid('#d63842'),cream=solid('#fff1d6'),teal=solid('#168b83'),navy=solid('#293d59'),gold=solid('#d49e56'),violet=solid('#7a62a0');
  strip(roadFinish.road,0,length,0,TRACK_HALF_WIDTH*2,ROAD_Y);
  for(const side of [-1,1]){
    strip(edge,0,length,side*21.8,.25,-.105);
    for(let i=0,d=0;d<length;d+=4.5,i++){
      const marina=d>=sectors.marina-10&&d<sectors.marina+180;
      const west=d>=sectors.viaduct&&d<sectors.cliffs+218;
      strip(i%2?cream:marina?teal:west?(d<sectors.cliffs?gold:violet):red,d,Math.min(d+4.5,length),side*22.55,1.65,-.09);
    }
    strip(navy,sectors.beach-18,sectors.marina+155,side*24.5,2.5,-.17);
    strip(navy,sectors.viaduct+45,sectors.cliffs+24,side*23.8,2.3,-.14);
  }
  for(const offset of [-9.2,0,9.2]){
    for(let d=8;d<length-8;d+=15)strip(dash,d,d+6,offset,.18,-.115);
  }
  for(let row=0;row<2;row++)for(let col=0;col<22;col++)
    strip((row+col)%2?cream:navy,row*1.6,(row+1)*1.6,(col-10.5)*1.94,1.94,-.1);
  // Braking references just before the lighthouse turn, outside the painted edge.
  const brakePaint=solid('#ffd170');
  for(const d of [sectors.lighthouse-36,sectors.lighthouse-21,sectors.lighthouse-10,sectors.cliffs-36,sectors.cliffs-21,sectors.cliffs-10])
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

export function signMaterial(title, subtitle, number, background, accent) {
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
  horizontal(parent,turf,431,570,11.5,-.22,-230);
  // A real gap in the ground gives the west bridge water beneath its deck.
  horizontal(parent,turf,156,340,-438,-.22,-374);
  horizontal(parent,turf,156,214,-282,-.22,-430);
  horizontal(parent,turf,156,104,-282,-.22,-152);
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
  horizontal(parent,sea,690,780,-526,-3.9,-355);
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
    [sectors.viaduct+28,1,'SUNSET VIADUCT','04    /    WEST BAY CAUSEWAY','04','#13333d','#ffd887'],
    [sectors.cliffs+80,-1,'CLIFFSIDE POINT','05    /    SKYLINE RETURN','05','#2a2845','#c6baff'],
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

  buildWestBay(props,circuit,overlaps,place,{steel,glass,paint,wood});

  const duneGeometry=new THREE.IcosahedronGeometry(1,1);
  const duneMats=[solid('#a4a97c'),solid('#789475'),solid('#8e9975'),solid('#baa37b')];
  for(let i=0;i<38;i++){
    const d=32+(i*83)%Math.floor(length-70),side=i%3===0?-1:1;
    if(d>sectors.viaduct+43&&d<sectors.cliffs+32)continue;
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

// Batch static fixture boxes by material so adding detail does not add one draw call per lamp or cable.
function batchBoxes(group){
  const byMaterial=new Map();
  for(const mesh of [...group.children]){
    if(!mesh.isMesh||mesh.geometry!==plank)continue;
    mesh.updateMatrix();
    if(!byMaterial.has(mesh.material))byMaterial.set(mesh.material,[]);
    byMaterial.get(mesh.material).push(mesh.matrix.clone());
    group.remove(mesh);
  }
  for(const [material,matrices] of byMaterial){
    const batch=new THREE.InstancedMesh(plank,material,matrices.length);
    matrices.forEach((matrix,i)=>batch.setMatrixAt(i,matrix));
    batch.instanceMatrix.needsUpdate=true;batch.receiveShadow=true;group.add(batch);
  }
}

function buildWestBay(parent,{route,length,sectors},overlaps,place,{steel,glass,paint,wood}){
  const bronze=solid('#b87945',.55),slate=solid('#3a5867'),window=lit('#5ddacb'),lamp=lit('#fff3b3'),buoyRed=solid('#ee6954');
  const bridge=new THREE.Group();bridge.name='Sunset Viaduct';parent.add(bridge);
  const at=(d,offset,y)=>{
    const {center,normal}=sampleCircuit(route,length,sectors.viaduct+d);
    return center.addScaledVector(normal,offset).setY(y);
  };
  function beam(group,material,a,b,thickness){
    const midpoint=a.clone().lerp(b,.5),dir=b.clone().sub(a);
    const mesh=block(group,material,thickness,dir.length(),thickness,midpoint.x,midpoint.y,midpoint.z);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());
  }
  // Raised deck structure is below the asphalt. Rails, towers and stays are outside the corridor.
  const deck=at(138,0,-1.45);
  block(bridge,steel,168,2.45,47,deck.x,deck.y,deck.z);
  for(const d of [78,138,198]){
    const pier=at(d,0,-4.35);
    for(const side of [-1,1])block(bridge,slate,6.5,8,5,pier.x,pier.y,pier.z+side*16);
  }
  for(const side of [-1,1]){
    for(let d=60;d<=214;d+=7){
      const p=at(d,side*25.5,1.2);
      if(overlaps(p.x,p.z,p.x,p.z,TRACK_HALF_WIDTH+1))continue;
      block(bridge,slate,.8,2.7,.66,p.x,p.y,p.z);
      block(bridge,glass,.95,.20,.74,p.x,2.42,p.z);
      if(d<214){
        beam(bridge,bronze,at(d,side*25.5,1.4),at(d+7,side*25.5,1.4),.22);
        beam(bridge,steel,at(d,side*25.5,.45),at(d+7,side*25.5,.45),.32);
      }
    }
    for(const d of [102,176]){
      const base=at(d,side*31.8,0);
      if(overlaps(base.x,base.z,base.x,base.z,TRACK_HALF_WIDTH+4))continue;
      block(bridge,slate,4.5,7,4.7,base.x,-1.8,base.z);
      block(bridge,steel,3.2,26,2.7,base.x,12,base.z);
      block(bridge,bronze,3.8,1.2,3.1,base.x,25.4,base.z);
      block(bridge,lamp,.9,20,.3,base.x,13.7,base.z-side*1.38);
      block(bridge,glass,2.05,1.65,2,base.x,26.8,base.z);
      for(const direction of [-1,1])for(let stay=1;stay<=4;stay++){
        beam(bridge,bronze,at(d,side*30.6,15.8+stay*2.0),at(d+direction*(5.5+stay*8),side*25.5,2.2),.19);
      }
    }
    for(const d of [51,134,219]){
      const p=at(d,side*29.5,0);
      if(overlaps(p.x,p.z,p.x,p.z,TRACK_HALF_WIDTH+2))continue;
      block(bridge,steel,.55,8.1,.55,p.x,4,p.z);
      block(bridge,slate,.8,.18,3,p.x,7.93,p.z-side*1.1);
      block(bridge,window,.66,.24,1.8,p.x,7.75,p.z-side*1.15);
    }
  }
  batchBoxes(bridge);

  const bluff=new THREE.Group();bluff.name='West Bay cliffs';
  const rockShape=new THREE.IcosahedronGeometry(1,1);
  for(const [material,index] of ['#67717b','#8b776d','#a48c73'].map((color,i)=>[solid(color),i])){
    const rocks=new THREE.InstancedMesh(rockShape,material,15);
    const temp=new THREE.Object3D();let count=0;
    for(let i=0;i<15;i++){
      const d=sectors.cliffs+3+i*18+index*5;
      const {center,normal}=sampleCircuit(route,length,d);
      const radius=5+(i*7+index)%12;
      const p=center.addScaledVector(normal,-(37+radius+index*6));
      if(overlaps(p.x,p.z,p.x,p.z,TRACK_HALF_WIDTH+radius+2))continue;
      temp.position.set(p.x,-2+(i%3)*1.2,p.z);
      temp.rotation.y=i*1.97;temp.scale.set(radius,4.2+(i*11+index)%11,radius*.83);temp.updateMatrix();
      rocks.setMatrixAt(count++,temp.matrix);
    }
    rocks.count=count;rocks.instanceMatrix.needsUpdate=true;bluff.add(rocks);
  }
  parent.add(bluff);

  const observatory=new THREE.Group();observatory.name='West Bay Observatory';
  const round=(rTop,rBottom,height,y,material)=>{
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(rTop,rBottom,height,24),material);mesh.position.y=y;observatory.add(mesh);
  };
  round(12,14,5,0,slate);round(11,12.5,1.2,3.1,bronze);round(9.6,9.6,5.2,6.2,steel);
  round(9.7,9.7,2.6,7,window);round(11.2,11.2,.65,9.1,paint);
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12;
    block(observatory,steel,.54,4.2,.54,Math.cos(a)*9.7,7,Math.sin(a)*9.7);
  }
  const dome=new THREE.Mesh(new THREE.SphereGeometry(9.6,28,12,0,Math.PI*2,0,Math.PI/2),bronze);
  dome.scale.y=.57;dome.position.y=9.42;observatory.add(dome);
  block(observatory,steel,.4,5,.4,0,16.8,0);block(observatory,lamp,.63,.52,.63,0,19.45,0);
  batchBoxes(observatory);place(observatory,sectors.cliffs+143,-1,43,14);

  const rotors=[];
  const towerGeometry=new THREE.CylinderGeometry(.39,1.35,22,12);
  for(const [advance,offset] of [[175,43],[224,51],[271,48]]){
    const turbine=new THREE.Group();turbine.name='Cliffside wind turbine';
    const tower=new THREE.Mesh(towerGeometry,paint);tower.position.y=11.2;turbine.add(tower);
    block(turbine,slate,7,1.7,7,0,.2,0);block(turbine,paint,2.65,1.6,2.3,0,22.4,0);
    const rotor=new THREE.Group();rotor.position.set(0,22.5,1.4);turbine.add(rotor);
    const hub=new THREE.Mesh(new THREE.SphereGeometry(.92,12,8),steel);rotor.add(hub);
    for(let i=0;i<3;i++){
      const blade=new THREE.Group();blade.rotation.z=i*Math.PI*2/3;
      block(blade,paint,1.25,9.3,.3,0,5.3,0).rotation.z=-.08;
      block(blade,bronze,.62,2.1,.3,.34,10.6,0).rotation.z=-.08;
      rotor.add(blade);
    }
    if(place(turbine,sectors.cliffs+advance,-1,offset,13,.4))rotors.push(rotor);
  }
  parent.userData.animate=dt=>{for(let i=0;i<rotors.length;i++)rotors[i].rotation.z+=dt*(.57+i*.16);};

  const waterfront=new THREE.Group();waterfront.name='West Bay boardwalk';
  block(waterfront,wood,22,1,7,0,-.8,0);
  for(const x of [-10,-5,0,5,10])for(const z of [-2.7,2.7])block(waterfront,bronze,.42,5.2,.42,x,-2.8,z);
  for(const x of [-8,0,8]){
    block(waterfront,steel,.26,3,.26,x,1.2,-2.9);block(waterfront,lamp,.8,.34,.8,x,2.9,-2.9);
  }
  block(waterfront,slate,6,3.1,4.2,6,1.25,0);block(waterfront,window,4.7,1.68,.12,6,1.65,2.14);
  block(waterfront,buoyRed,6.4,.37,4.9,6,2.97,0);
  batchBoxes(waterfront);place(waterfront,sectors.viaduct+98,1,33,12);
}

export function tourView(circuit, elapsed, still=false) {
  const {route,length,sectors}=circuit;
  const cuts=[0,1,2.1,2.95,3.58,TOUR_SECONDS];
  if(elapsed>=cuts[4]){
    const t=still?.25:Math.min(1,(elapsed-cuts[4])/(TOUR_SECONDS-cuts[4]));
    return {position:point(-24+11.3*t,-390+5.4*t).setY(8-3*t),target:point(12,-384.6).setY(1.5),shot:4};
  }
  const shot=cuts.findIndex((end,index)=>index>0&&elapsed<end)-1;
  const t=still?.25:Math.max(0,(elapsed-cuts[shot])/(cuts[shot+1]-cuts[shot]));
  const views=[
    [sectors.beach-12,35,30,25,80],
    [sectors.marina-38,36,36,-43,67],
    [sectors.lighthouse-27,42,27,32,78],
    [sectors.viaduct+24,54,24,-32,94],
  ];
  const [from,travel,height,offset,ahead]=views[shot];
  const d=from+travel*t;
  const {center,normal}=sampleCircuit(route,length,d);
  const target=sampleCircuit(route,length,d+ahead).center;
  center.addScaledVector(normal,-offset);center.y=height-t*8;target.y=2.5;
  return {position:center,target,shot};
}
