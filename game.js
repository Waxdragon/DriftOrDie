import * as THREE from './vendor/three.module.js';
import { GLTFLoader } from './vendor/examples/jsm/loaders/GLTFLoader.js';

const frame=document.querySelector('.game-frame');
const byId=id=>document.getElementById(id);
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const GOAL=445,RACE_SECONDS=45,ACCELERATION=17,MAX_SPEED=52,DRAG=8;
const startZ=-4,finishZ=startZ-GOAL,lanes=[-13.8,-4.6,4.6,13.8];
let running=false,finished=false,accelerating=false,timeLeft=RACE_SECONDS,speed=0,lastFrame=0,currentLane=1,targetLane=1,nitroUntil=0;

const scene=new THREE.Scene();
scene.background=new THREE.Color('#72c6fa');
scene.fog=new THREE.Fog('#b7e6fa',170,760);
const camera=new THREE.PerspectiveCamera(56,1,.1,1100);
camera.position.set(0,6.2,13);
camera.lookAt(0,-1,-20);
const renderer=new THREE.WebGLRenderer({canvas:byId('gameCanvas'),antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.15;

scene.add(new THREE.HemisphereLight(0xc9edff,0x88785a,2.1));
const sun=new THREE.DirectionalLight(0xfff2d5,3.2);sun.position.set(-70,120,60);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-100;sun.shadow.camera.right=100;sun.shadow.camera.top=120;sun.shadow.camera.bottom=-120;scene.add(sun);
const fill=new THREE.DirectionalLight(0x8bcfff,.8);fill.position.set(80,45,-180);scene.add(fill);

const mats={
  asphalt:new THREE.MeshStandardMaterial({color:'#454752',roughness:.88}),
  sand:new THREE.MeshStandardMaterial({color:'#e8cf9c',roughness:1}),
  ocean:new THREE.MeshStandardMaterial({color:'#12a7d0',roughness:.32,metalness:.08}),
  grass:new THREE.MeshStandardMaterial({color:'#65a85e',roughness:1}),
  curbRed:new THREE.MeshStandardMaterial({color:'#e9434a',roughness:.7}),
  curbWhite:new THREE.MeshStandardMaterial({color:'#f4f1e9',roughness:.65}),
  line:new THREE.MeshStandardMaterial({color:'#f6f6ee',roughness:.8}),
  rail:new THREE.MeshStandardMaterial({color:'#c6d1d6',metalness:.62,roughness:.35}),
  railDark:new THREE.MeshStandardMaterial({color:'#758791',metalness:.5,roughness:.42}),
  palm:new THREE.MeshStandardMaterial({color:'#287a3d',roughness:.9}),
  trunk:new THREE.MeshStandardMaterial({color:'#8c623d',roughness:1}),
  glass:new THREE.MeshStandardMaterial({color:'#173849',metalness:.3,roughness:.2}),
  blue:new THREE.MeshPhysicalMaterial({color:'#087ce9',metalness:.48,roughness:.23,clearcoat:.95,clearcoatRoughness:.15}),
  blueLight:new THREE.MeshPhysicalMaterial({color:'#45bbff',metalness:.28,roughness:.2,clearcoat:1,clearcoatRoughness:.12}),
  red:new THREE.MeshPhysicalMaterial({color:'#e63348',metalness:.45,roughness:.24,clearcoat:.95,clearcoatRoughness:.15}),
  tire:new THREE.MeshStandardMaterial({color:'#15191e',roughness:.92}),
  metal:new THREE.MeshStandardMaterial({color:'#343940',metalness:.75,roughness:.3}),
  tail:new THREE.MeshStandardMaterial({color:'#ff1b46',emissive:'#e90026',emissiveIntensity:1.6}),
};
function box(w,h,d,material,x,y,z,parent=scene){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
function plane(w,h,material,x,y,z,rotationX=-Math.PI/2){const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);mesh.rotation.x=rotationX;mesh.position.set(x,y,z);mesh.receiveShadow=true;scene.add(mesh);return mesh;}

// Fixed coastal world: the player car moves through it; road and scenery do not scroll.
plane(65,720,mats.sand,-50,-.28,-205);
plane(320,720,mats.grass,181,-.3,-205);
plane(245,720,mats.ocean,-207.5,-.38,-205);
const sunDisc=new THREE.Mesh(new THREE.SphereGeometry(8,24,16),new THREE.MeshBasicMaterial({color:'#fff0b8'}));sunDisc.position.set(-125,76,-235);scene.add(sunDisc);
const cloudMaterial=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:1,transparent:true,opacity:.8});
function addCloud(x,y,z,scale=1){const cloud=new THREE.Group();cloud.position.set(x,y,z);for(const [cx,cy,cz,sx,sy,sz] of [[0,0,0,8,2.8,3.3],[5,1,0,6,3.5,3.2],[-5,.4,1,5.7,2.6,3.4],[1,2.2,-1,5.4,3,3]]){const puff=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),cloudMaterial);puff.position.set(cx,cy,cz);puff.scale.set(sx*scale,sy*scale,sz*scale);cloud.add(puff);}scene.add(cloud);}
addCloud(-72,42,-135,1.2);addCloud(-12,53,-265,.8);addCloud(85,47,-190,1.05);addCloud(145,58,-335,1.25);
box(37,.35,535,mats.asphalt,0,-.17,-205);
// Concrete shoulders and the segmented red/white curb from the supplied reference.
box(2.4,.18,535,mats.railDark,-19.7,.02,-205);box(2.4,.18,535,mats.railDark,19.7,.02,-205);
for(let i=0;i<110;i++){const z=40-i*4.85,mat=i%2?mats.curbWhite:mats.curbRed;box(1.05,.16,4.8,mat,-18.35,.09,z);box(1.05,.16,4.8,mat,18.35,.09,z);}
// Long white lane dashes and the road's subtle center markings.
for(const x of [-9.2,0,9.2])for(let i=0;i<36;i++)box(.24,.035,7.2,mats.line,x,.025,24-i*14.5);
// Metal safety rails and supports.
for(const side of [-1,1]){box(.34,.34,525,mats.rail,side*21.3,1.1,-205);box(.55,.18,525,mats.railDark,side*21.3,1.48,-205);for(let i=0;i<45;i++)box(.38,1.35,.42,mats.railDark,side*21.3,.62,35-i*12);}
// Stacked tire safety buffers add race-track detail just beyond the curbs.
const barrierTireGeometry=new THREE.TorusGeometry(.58,.17,9,18);
function addTireBarrier(side,z){const barrier=new THREE.Group();barrier.position.set(side*19.85,0,z);scene.add(barrier);for(let row=0;row<2;row++)for(let tireIndex=0;tireIndex<3;tireIndex++){const tire=new THREE.Mesh(barrierTireGeometry,mats.tire);tire.rotation.y=Math.PI/2;tire.position.set(0,.62+row*1.05,(tireIndex-1)*1.03);tire.castShadow=true;tire.receiveShadow=true;barrier.add(tire);}}
for(const z of [-34,-118,-202,-286,-370])for(const side of [-1,1])addTireBarrier(side,z);

// Repeating low-poly palms.
function addPalm(x,z,scale=1){const g=new THREE.Group();g.position.set(x,0,z);g.scale.setScalar(scale);scene.add(g);const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.2,.42,7,7),mats.trunk);trunk.position.y=3.5;trunk.castShadow=true;g.add(trunk);const crownY=7;for(let i=0;i<8;i++){const leaf=new THREE.Mesh(new THREE.SphereGeometry(1,7,5),mats.palm);leaf.scale.set(.4,.17,3.1);leaf.rotation.y=i*Math.PI/4;leaf.rotation.x=-.22;leaf.position.set(Math.sin(i*Math.PI/4)*1.35,crownY-.1,Math.cos(i*Math.PI/4)*1.35);leaf.castShadow=true;g.add(leaf);}const coconuts=new THREE.Mesh(new THREE.SphereGeometry(.42,8,6),new THREE.MeshStandardMaterial({color:'#72502f',roughness:.9}));coconuts.position.set(0,crownY,0);g.add(coconuts);}
for(let i=0;i<16;i++){const z=20-i*31;addPalm(-27-(i%3)*2,z,.75+(i%4)*.12);if(i%2===0)addPalm(27+(i%3)*2,z-9,.7+(i%4)*.12);}

// A distant beach city skyline with simple window bands.
const buildingColors=['#658eae','#779eb8','#47779c','#8ba9bb','#46698d','#7892a3'];
for(let i=0;i<25;i++){const z=12-i*21,x=37+(i%4)*9,height=12+((i*17)%34),w=7+(i%3)*2;const building=new THREE.Mesh(new THREE.BoxGeometry(w,height,8),new THREE.MeshStandardMaterial({color:buildingColors[i%buildingColors.length],roughness:.8}));building.position.set(x,height/2-.25,z);building.castShadow=true;scene.add(building);for(let row=0;row<Math.floor(height/4);row++){const windows=new THREE.Mesh(new THREE.BoxGeometry(w*.7,.22,.05),new THREE.MeshStandardMaterial({color:'#bde9ff',emissive:'#73b9e8',emissiveIntensity:.22}));windows.position.set(x,height/2-.25-height*.15-row*2.7,z+4.03);scene.add(windows);}}
// Give the coast a lived-in beach-resort feel rather than an empty sand-and-grass backdrop.
const foamMaterial=new THREE.MeshStandardMaterial({color:'#eafaff',emissive:'#8ddcff',emissiveIntensity:.12,roughness:.6,transparent:true,opacity:.82});
const beachCanopies=['#ff6158','#ffc93a','#39c5c9','#bf83dc','#f4f1e6'].map(color=>new THREE.MeshStandardMaterial({color,roughness:.8,side:THREE.DoubleSide}));
const towelMats=['#ed5b57','#338bd2','#f5ce4c','#50ad79'].map(color=>new THREE.MeshStandardMaterial({color,roughness:1}));
function addBeachUmbrella(x,z,index){const group=new THREE.Group();group.position.set(x,0,z);scene.add(group);const pole=new THREE.Mesh(new THREE.CylinderGeometry(.055,.075,2.7,8),mats.railDark);pole.position.y=1.35;group.add(pole);const shade=new THREE.Mesh(new THREE.ConeGeometry(2.55,.95,10),beachCanopies[index%beachCanopies.length]);shade.position.y=2.75;shade.castShadow=true;group.add(shade);const towel=box(2.8,.09,4.1,towelMats[index%towelMats.length],x+3,.06,z+1,group);towel.rotation.y=(index%2?-.24:.24);const chair=box(.8,.12,1.15,mats.curbWhite,x-2,.28,z+1,group);chair.rotation.x=-.18;}
for(let i=0;i<10;i++){const z=-20-i*43,x=-31-(i%3)*3.5;addBeachUmbrella(x,z,i);if(i%3===1)addBeachUmbrella(x-5,z-13,i+2);}
function addLifeguardTower(x,z){const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);for(const sx of [-1,1])for(const sz of [-1,1])box(.2,4.5,.2,mats.trunk,sx*1.45,2.25,sz*1.15,g);box(4,.3,3.5,mats.trunk,0,4.45,0,g);box(3.1,.15,2.1,new THREE.MeshStandardMaterial({color:'#f5f3e9'}),0,5.15,-.05,g);box(4.8,.28,3.8,new THREE.MeshStandardMaterial({color:'#e94749'}),0,6.35,0,g);box(4.7,.2,3.7,new THREE.MeshStandardMaterial({color:'#fff3dc'}),0,6.08,0,g);for(let i=0;i<5;i++)box(.09,.12,2.5,mats.railDark,2.1,1.15+i*.48,1.55,g);box(3.8,.12,.12,mats.railDark,0,5.15,1.55,g);}
addLifeguardTower(-32,-98);addLifeguardTower(-37,-265);addLifeguardTower(-32,-425);
// Curving foam lines and shallow aqua ripples mark the shoreline.
for(let i=0;i<30;i++){const z0=28-i*21;for(let band=0;band<2;band++){const points=[];for(let j=0;j<=8;j++){const z=z0-j*2.8,x=-87-band*5+Math.sin((j+i*.7)*.68)*1.8;points.push(new THREE.Vector3(x,-.22,z));}const curve=new THREE.CatmullRomCurve3(points);const wave=new THREE.Mesh(new THREE.TubeGeometry(curve,22,.12,4,false),foamMaterial);scene.add(wave);}}
// Low dunes, smooth coastal rocks, and flowering scrub break up the flat terrain.
const duneMats=['#e8cf9c','#dfc28b','#efdaa9'].map(color=>new THREE.MeshStandardMaterial({color,roughness:1}));
const scrubMat=new THREE.MeshStandardMaterial({color:'#437e45',roughness:1});
for(let i=0;i<22;i++){const z=18-i*25,x=-34-(i%4)*5;const dune=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),duneMats[i%3]);dune.position.set(x,.05,z);dune.scale.set(5,.8,8);dune.receiveShadow=true;scene.add(dune);if(i%2===0){const scrub=new THREE.Mesh(new THREE.SphereGeometry(1,8,6),scrubMat);scrub.position.set(x+5,.65,z-5);scrub.scale.set(1.7,.8,1.3);scene.add(scrub);}}
// Layered roadside planting softens the railings and carries the tropical palette around the course.
const hedgeMats=['#39844d','#4c9955','#277443'].map(color=>new THREE.MeshStandardMaterial({color,roughness:1}));
for(let i=0;i<18;i++){const z=18-i*30;for(const side of [-1,1]){const x=side*27.2;for(let clump=0;clump<3;clump++){const shrub=new THREE.Mesh(new THREE.SphereGeometry(1,9,7),hedgeMats[(i+clump)%3]);shrub.position.set(x+side*(clump-1)*1.2,.7+((clump+i)%2)*.15,z+clump*1.3);shrub.scale.set(1.1,.75,1.4);shrub.castShadow=true;scene.add(shrub);}if(i%3===0){const flower=new THREE.Mesh(new THREE.SphereGeometry(.22,7,6),new THREE.MeshStandardMaterial({color:i%2?'#ffd34d':'#fa7994',emissive:'#7b4020',emissiveIntensity:.12}));flower.position.set(x-side*1.4,1.05,z-1);scene.add(flower);}}}
function addBeachCafe(x,z,wallColor,roofColor){const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);const wallMat=new THREE.MeshStandardMaterial({color:wallColor,roughness:.85}),roofMat=new THREE.MeshStandardMaterial({color:roofColor,roughness:.8});box(8,4.5,6,wallMat,0,2.25,0,g);box(9,.32,6.8,roofMat,0,4.62,0,g);const roof=new THREE.Mesh(new THREE.ConeGeometry(5.7,1.6,4),roofMat);roof.rotation.y=Math.PI/4;roof.position.y=5.55;roof.castShadow=true;g.add(roof);box(1.35,2.55,.12,new THREE.MeshStandardMaterial({color:'#604737'}),0,1.3,3.06,g);for(const side of [-1,1]){const window=new THREE.Mesh(new THREE.BoxGeometry(1.75,1.65,.08),new THREE.MeshPhysicalMaterial({color:'#91dff5',metalness:.15,roughness:.2,clearcoat:.7}));window.position.set(side*2.35,2.55,3.08);g.add(window);box(2.1,.12,.2,mats.curbWhite,side*2.35,1.65,3.08,g);}box(8.5,.28,1.2,roofMat,0,4.05,3.55,g);}
addBeachCafe(-38,-205,'#f5ead0','#df6650');addBeachCafe(38,-325,'#e8f0df','#328c86');
// Warm promenade lamps and colorful raceway boards line the landward shoulder.
const lampMat=new THREE.MeshStandardMaterial({color:'#fff1b7',emissive:'#ffc94f',emissiveIntensity:1.15});
for(let i=0;i<10;i++){const z=8-i*55;for(const side of [-1,1]){const x=side*25.5;const post=new THREE.Mesh(new THREE.CylinderGeometry(.11,.18,7,8),mats.railDark);post.position.set(x,3.5,z);scene.add(post);box(2.7,.16,.16,mats.railDark,x-side*1.2,6.75,z);const lamp=new THREE.Mesh(new THREE.BoxGeometry(.8,.18,.5),lampMat);lamp.position.set(x-side*2.25,6.6,z);scene.add(lamp);if(i%2===0){box(4.6,1.6,.18,new THREE.MeshStandardMaterial({color:i%4===0?'#087ce9':'#f04b52',roughness:.7}),side*25,3.2,z-9);box(4.25,.12,.08,mats.curbWhite,side*25,3.2,z-8.87);}}}
// A small beach-club grandstand adds a clear destination-side spectator area.
const standX=28.5,standZ=-145;box(9,.45,15,mats.railDark,standX,1.2,standZ);for(let row=0;row<4;row++){const tier=box(7.8,.32,2.5,new THREE.MeshStandardMaterial({color:['#087ce9','#f3c640','#e94c55','#f4f1e9'][row]}),standX+row*.55,1.55+row*.67,standZ-4+row*2.2);tier.castShadow=true;for(let person=0;person<7;person++){const fan=new THREE.Mesh(new THREE.SphereGeometry(.28,7,6),new THREE.MeshStandardMaterial({color:['#f5d5b2','#324e79','#bf503e','#f1f1ea'][ (person+row)%4],roughness:.9}));fan.position.set(standX-2.8+person*.9,1.95+row*.67,standZ-4+row*2.2);scene.add(fan);}}box(9,2.2,.45,new THREE.MeshStandardMaterial({color:'#f0c738'}),standX,5.7,standZ-8);box(8.5,.18,.5,mats.railDark,standX,7,standZ-8);
// Banners on roadside poles.
for(const [x,z,color] of [[-23,-80,'#e94b55'],[23,-145,'#f0bd31']]){const pole=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,8,8),mats.railDark);pole.position.set(x,4,z);scene.add(pole);const flag=new THREE.Mesh(new THREE.PlaneGeometry(3.2,5),new THREE.MeshStandardMaterial({color,side:THREE.DoubleSide,roughness:.8}));flag.position.set(x+1.45,5.5,z);scene.add(flag);}
// Small sailboat silhouette on the water.
box(6,.45,1.6,new THREE.MeshStandardMaterial({color:'#f2f1df'}),-105,.2,-118);box(.13,8,.13,mats.railDark,-105,4.3,-118);const sail=new THREE.Mesh(new THREE.ConeGeometry(2.7,6,3),new THREE.MeshStandardMaterial({color:'#f8f6e9',side:THREE.DoubleSide}));sail.position.set(-106.6,4.5,-118);sail.rotation.z=Math.PI/2;scene.add(sail);

// Checkered finish arch well down the straight road.
box(.8,8,.8,mats.railDark,-18.2,4,finishZ);box(.8,8,.8,mats.railDark,18.2,4,finishZ);box(37,.85,1.2,mats.railDark,0,8,finishZ);
for(let row=0;row<2;row++)for(let col=0;col<22;col++){const material=(row+col)%2?mats.curbWhite:new THREE.MeshStandardMaterial({color:'#1c2733',roughness:.8});box(1.65,.85,1.3,material,-17.3+col*1.65,8.25+row*.87,finishZ+1);}
for(let i=0;i<37;i++)box(1,.06,2,i%2?mats.curbWhite:mats.metal,-18+i,0,finishZ+5);

// Glowing road pickups like the blue speed chevrons and gold bolt in the image.
const pickups=[];
function addPickup(lane,z,kind){const x=lanes[lane],isNitro=kind==='nitro',color=isNitro?'#ffd22c':'#00bfff',emissive=isNitro?'#ffae00':'#00aaff',g=new THREE.Group();g.position.set(x,.2,z);g.userData={lane,kind,collected:false};scene.add(g);const glowMat=new THREE.MeshStandardMaterial({color,emissive,emissiveIntensity:1.8,roughness:.25});const ring=new THREE.Mesh(new THREE.TorusGeometry(2.3,.16,8,40),glowMat);ring.rotation.x=-Math.PI/2;ring.position.y=.15;g.add(ring);if(kind==='boost'){for(let i=0;i<2;i++){const arrow=new THREE.Mesh(new THREE.ConeGeometry(1.1,2.4,3),glowMat);arrow.rotation.x=Math.PI/2;arrow.position.set(0,1.8+i*1.65,0);g.add(arrow);}}else{const shape=new THREE.Shape();shape.moveTo(-.3,2.5);shape.lineTo(1.1,.2);shape.lineTo(.25,.2);shape.lineTo(.75,-2.5);shape.lineTo(-1.1,.1);shape.lineTo(-.25,.1);shape.closePath();const bolt=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.45,bevelEnabled:true,bevelThickness:.08,bevelSize:.08,bevelSegments:1}),glowMat);bolt.position.y=2.2;g.add(bolt);}pickups.push(g);}
addPickup(0,startZ-34,'boost');addPickup(1,startZ-86,'nitro');addPickup(0,startZ-150,'nitro');addPickup(1,startZ-225,'boost');addPickup(0,startZ-315,'boost');

function makeCar(colorMat,accentMat,withLights=true){const car=new THREE.Group();car.userData.wheels=[];
  // Beveled, tapered sports-car body instead of a flat box silhouette.
  const outline=new THREE.Shape();outline.moveTo(-.66,-2.8);outline.lineTo(.66,-2.8);outline.quadraticCurveTo(.98,-2.76,1.08,-2.35);outline.lineTo(1.22,-1.35);outline.quadraticCurveTo(1.28,-.95,1.28,.95);outline.lineTo(1.12,2.22);outline.quadraticCurveTo(1.07,2.62,.72,2.68);outline.lineTo(-.72,2.68);outline.quadraticCurveTo(-1.07,2.62,-1.12,2.22);outline.lineTo(-1.28,.95);outline.quadraticCurveTo(-1.28,-.95,-1.22,-1.35);outline.lineTo(-1.08,-2.35);outline.quadraticCurveTo(-.98,-2.76,-.66,-2.8);
  const shellGeometry=new THREE.ExtrudeGeometry(outline,{depth:.64,bevelEnabled:true,bevelSegments:4,steps:1,bevelSize:.1,bevelThickness:.1,curveSegments:8});shellGeometry.rotateX(Math.PI/2);const shell=new THREE.Mesh(shellGeometry,colorMat);shell.position.y=1.08;shell.castShadow=true;shell.receiveShadow=true;car.add(shell);
  const hood=new THREE.Mesh(new THREE.BoxGeometry(1.72,.09,1.35),accentMat);hood.position.set(0,1.105,-1.72);car.add(hood);
  const rearDeck=new THREE.Mesh(new THREE.BoxGeometry(1.8,.08,.78),colorMat);rearDeck.position.set(0,1.11,2.03);car.add(rearDeck);
  const glassMat=new THREE.MeshPhysicalMaterial({color:'#10283b',metalness:.48,roughness:.12,clearcoat:.9});
  const cabinPaint=new THREE.Mesh(new THREE.SphereGeometry(1,28,18),colorMat);cabinPaint.scale.set(.86,.45,1.2);cabinPaint.position.set(0,1.2,-.02);car.add(cabinPaint);
  const canopy=new THREE.Mesh(new THREE.SphereGeometry(1,28,18),glassMat);canopy.scale.set(.72,.34,.98);canopy.position.set(0,1.42,-.02);car.add(canopy);
  const roof=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),accentMat);roof.scale.set(.54,.09,.55);roof.position.set(0,1.68,-.12);car.add(roof);
  const rearWindow=new THREE.Mesh(new THREE.BoxGeometry(1.2,.045,.48),glassMat);rearWindow.position.set(0,1.36,1.04);rearWindow.rotation.x=-.42;car.add(rearWindow);
  const frontWindow=new THREE.Mesh(new THREE.BoxGeometry(1.22,.045,.52),glassMat);frontWindow.position.set(0,1.38,-1.03);frontWindow.rotation.x=.48;car.add(frontWindow);
  const rimMat=new THREE.MeshStandardMaterial({color:'#a9b5be',metalness:.86,roughness:.2});
  for(const side of [-1,1]){const sideGlass=new THREE.Mesh(new THREE.BoxGeometry(.035,.27,1.08),glassMat);sideGlass.position.set(side*.89,1.31,-.02);car.add(sideGlass);const mirror=new THREE.Mesh(new THREE.BoxGeometry(.27,.12,.34),colorMat);mirror.position.set(side*1.21,1.01,-.83);car.add(mirror);
    for(const z of [-1.65,1.62]){const wheelGroup=new THREE.Group();wheelGroup.position.set(side*1.2,.43,z);const tire=new THREE.Mesh(new THREE.CylinderGeometry(.43,.43,.29,28),mats.tire);tire.rotation.z=Math.PI/2;wheelGroup.add(tire);const rim=new THREE.Mesh(new THREE.CylinderGeometry(.245,.245,.31,20),rimMat);rim.rotation.z=Math.PI/2;wheelGroup.add(rim);const hub=new THREE.Mesh(new THREE.CylinderGeometry(.08,.08,.325,12),mats.metal);hub.rotation.z=Math.PI/2;wheelGroup.add(hub);car.add(wheelGroup);car.userData.wheels.push({pivot:wheelGroup,radius:.43});}
    const sideSkirt=new THREE.Mesh(new THREE.BoxGeometry(.16,.22,2.7),mats.metal);sideSkirt.position.set(side*1.16,.47,.05);car.add(sideSkirt);}
  const bumper=new THREE.Mesh(new THREE.BoxGeometry(2.15,.2,.18),mats.metal);bumper.position.set(0,.48,2.7);car.add(bumper);
  if(withLights){for(const x of [-.86,.86]){const taillight=new THREE.Mesh(new THREE.BoxGeometry(.82,.14,.07),new THREE.MeshPhysicalMaterial({color:'#ff1745',emissive:'#fa0028',emissiveIntensity:3.1,clearcoat:1}));taillight.position.set(x,.86,2.74);car.add(taillight);}for(const x of [-.56,.56]){const exhaust=new THREE.Mesh(new THREE.CylinderGeometry(.12,.14,.2,12),mats.metal);exhaust.rotation.x=Math.PI/2;exhaust.position.set(x,.43,2.82);car.add(exhaust);}const spoiler=new THREE.Mesh(new THREE.BoxGeometry(1.75,.09,.2),accentMat);spoiler.position.set(0,1.18,2.28);car.add(spoiler);}
  car.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});return car;}
const playerCar=makeCar(mats.blue,mats.blueLight,true);playerCar.scale.setScalar(1);playerCar.position.set(lanes[1],0,startZ);scene.add(playerCar);
const opponentCar=makeCar(mats.red,mats.red,true);opponentCar.scale.setScalar(1);opponentCar.position.set(lanes[2],0,startZ-65);scene.add(opponentCar);
let opponentLane=2,opponentLaneTimer=0;
let turboFx=null;
function createTurboFx(parent){const root=new THREE.Group();root.visible=false;parent.add(root);const flames=[];for(const x of [-.62,.62]){const outer=new THREE.Mesh(new THREE.ConeGeometry(.34,1.55,12),new THREE.MeshBasicMaterial({color:'#29cfff',transparent:true,opacity:.86,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));outer.rotation.x=Math.PI/2;outer.position.set(x,.58,3.55);root.add(outer);const core=new THREE.Mesh(new THREE.ConeGeometry(.16,1.12,10),new THREE.MeshBasicMaterial({color:'#e9fbff',transparent:true,opacity:.92,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));core.rotation.x=Math.PI/2;core.position.set(x,.58,3.5);root.add(core);flames.push(outer,core);}const glow=new THREE.PointLight(0x27cfff,0,7);glow.position.set(0,.62,2.85);root.add(glow);const count=28,positions=new Float32Array(count*3),particles=[];function respawn(p){p.age=Math.random()*.18;p.life=.22+Math.random()*.3;p.x=(Math.random()-.5)*1.05;p.y=.48+Math.random()*.35;p.z=2.9;p.vx=(Math.random()-.5)*1.7;p.vy=(Math.random()-.5)*1.1;p.vz=3.5+Math.random()*3.5;}for(let i=0;i<count;i++){const p={};respawn(p);particles.push(p);}const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));const sparks=new THREE.Points(geometry,new THREE.PointsMaterial({color:'#70e9ff',size:.22,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false,sizeAttenuation:true}));root.add(sparks);return{root,flames,glow,particles,positions,geometry};}
function updateTurboFx(now,dt,active){if(!turboFx)return;turboFx.root.visible=active;if(!active)return;const pulse=.82+Math.sin(now*.055)*.2;for(let i=0;i<turboFx.flames.length;i++)turboFx.flames[i].scale.y=pulse*(i%2?.78:1);turboFx.glow.intensity=1.6+Math.sin(now*.045)*.75;for(let i=0;i<turboFx.particles.length;i++){const p=turboFx.particles[i];p.age+=dt;if(p.age>=p.life){p.age=0;p.life=.22+Math.random()*.3;p.x=(Math.random()-.5)*1.05;p.y=.48+Math.random()*.35;p.z=2.9;p.vx=(Math.random()-.5)*1.7;p.vy=(Math.random()-.5)*1.1;p.vz=3.5+Math.random()*3.5;}const t=p.age;turboFx.positions[i*3]=p.x+p.vx*t;turboFx.positions[i*3+1]=p.y+p.vy*t;turboFx.positions[i*3+2]=p.z+p.vz*t;}turboFx.geometry.attributes.position.needsUpdate=true;}
function installConceptCar(parent,source,isBlue){
  const model=source.clone(true),wheelGroups=[];model.rotation.y=Math.PI;
  model.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;if(object.material){const original=Array.isArray(object.material)?object.material:[object.material];const updated=original.map(material=>{const copy=material.clone(),name=(copy.name||'').toLowerCase();if(name.includes('paint 1')){copy.color.set(isBlue?'#087ce9':'#e63348');copy.metalness=.18;copy.roughness=.27;copy.clearcoat=.72;}else if(name.includes('paint 2')){copy.color.set(isBlue?'#064a9b':'#951c30');copy.metalness=.16;copy.roughness=.31;copy.clearcoat=.55;}else if(isBlue&&name.includes('carmine'))copy.color.set('#172b42');return copy;});object.material=Array.isArray(object.material)?updated:updated[0];}}if(/^Wheel(Front|Rear)[LR]$/.test(object.name))wheelGroups.push(object);});
  const scale=isBlue?1.75:1.4,wheelData=[];model.updateMatrixWorld(true);
  for(const wheelGroup of wheelGroups){
    // Brake pads stay fixed; only the tire, rim, and brake disc roll with the wheel.
    for(const pad of wheelGroup.children.filter(child=>child.name.includes('BrakePad')))model.attach(pad);
    model.updateMatrixWorld(true);const wheelBounds=new THREE.Box3().setFromObject(wheelGroup),wheelSize=wheelBounds.getSize(new THREE.Vector3()),wheelCenter=wheelBounds.getCenter(new THREE.Vector3()),wheelParent=wheelGroup.parent,localCenter=wheelParent.worldToLocal(wheelCenter.clone());
    const pivot=new THREE.Group();pivot.position.copy(localCenter);wheelParent.add(pivot);model.updateMatrixWorld(true);pivot.attach(wheelGroup);
    wheelData.push({pivot,radius:Math.max(wheelSize.y,wheelSize.z)*.5*scale});
  }
  model.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(model),center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
  model.scale.setScalar(scale);model.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);parent.clear();parent.scale.setScalar(1);parent.add(model);parent.userData.wheels=wheelData;
  console.info(`Loaded detailed ${isBlue?'blue':'red'} sports car`,size.toArray());
}
new GLTFLoader().load('./assets/models/car-concept.glb',gltf=>{installConceptCar(playerCar,gltf.scene,true);installConceptCar(opponentCar,gltf.scene,false);turboFx=createTurboFx(playerCar);},undefined,error=>{console.error('Could not load detailed car model; using procedural fallback.',error);turboFx=createTurboFx(playerCar);});

// Fixed chase-style view, close to the supplied third-person composition.
function resize(){const rect=frame.getBoundingClientRect();renderer.setSize(rect.width,rect.height,false);camera.aspect=rect.width/rect.height;camera.updateProjectionMatrix();}
function setMessage(text){byId('raceMessage').textContent=text;}
function updateHud(){const distance=clamp(startZ-playerCar.position.z,0,GOAL);byId('distance').innerHTML=`${Math.floor(distance)} <i>/ ${GOAL}</i>`;byId('timer').textContent=running?`00:${String(Math.max(0,Math.ceil(timeLeft))).padStart(2,'0')}`:'--:--';byId('laneStatus').textContent=`LANE ${currentLane+1}`;byId('laneLeft').classList.toggle('active',currentLane===0);byId('laneRight').classList.toggle('active',currentLane===1);byId('driverStatus').textContent=finished?'Finish line reached!':running?`${Math.round(speed*3.6)} km/h · ${accelerating?'accelerating':'coasting'}`:'Ready at the starting line';}
function changeLane(lane){if(lane<0||lane>1||lane===currentLane)return;currentLane=lane;targetLane=lane;setMessage(`Moving to lane ${lane+1} — collect the glowing pickups!`);updateHud();}
function collectPickups(now){for(const pickup of pickups){if(pickup.userData.collected)continue;pickup.rotation.y+=.012;pickup.position.y=.2+Math.sin(now*.003+pickup.position.z)*.3;if(Math.abs(playerCar.position.z-pickup.position.z)<4.5&&Math.abs(playerCar.position.x-pickup.position.x)<4.5){pickup.userData.collected=true;pickup.visible=false;if(pickup.userData.kind==='boost'){speed=Math.min(MAX_SPEED,speed+18);setMessage('⚡ Speed boost collected!');}else{nitroUntil=now+4200;setMessage('⚡ Nitro collected — extra speed for a few seconds!');}updateHud();}}}
function startDriving(){if(finished)return;accelerating=true;if(!running){running=true;setMessage('Hold Space to accelerate. Change lanes to collect the glowing boosts.');}byId('driveButton').classList.add('pressed');updateHud();}
function stopDriving(){accelerating=false;byId('driveButton').classList.remove('pressed');}
function finishRace(){running=false;finished=true;accelerating=false;speed=0;stopDriving();byId('driveButton').disabled=true;byId('driveButton').textContent='FINISHED';setMessage('🏁 You reached the Beachside Finish Line!');updateHud();}
function resetRace(){running=false;finished=false;accelerating=false;speed=0;timeLeft=RACE_SECONDS;currentLane=1;targetLane=1;opponentLane=2;opponentLaneTimer=0;playerCar.position.set(lanes[1],0,startZ);opponentCar.position.set(lanes[2],0,startZ-65);nitroUntil=0;for(const pickup of pickups){pickup.userData.collected=false;pickup.visible=true;}byId('driveButton').disabled=false;byId('driveButton').innerHTML='ACCELERATE <kbd>SPACE</kbd>';setMessage('Hold Accelerate or Space. Use ← / → to switch lanes.');updateHud();}
function frameLoop(now){
  const dt=lastFrame?Math.min((now-lastFrame)/1000,.05):0;lastFrame=now;
  if(running&&!finished){
    const boosted=now<nitroUntil,maxSpeed=MAX_SPEED*(boosted?1.65:1);
    speed=accelerating?Math.min(maxSpeed,speed+ACCELERATION*(boosted?1.35:1)*dt):Math.max(0,speed-DRAG*dt);
    playerCar.position.z-=speed*dt;playerCar.position.x+=(lanes[targetLane]-playerCar.position.x)*Math.min(1,dt*8);playerCar.position.y=.025+Math.sin(now*.012)*.035*(speed/MAX_SPEED);
    for(const wheel of playerCar.userData.wheels)wheel.pivot.rotation.x=(wheel.pivot.rotation.x-speed*dt/wheel.radius)%(Math.PI*2);
    opponentCar.position.z=playerCar.position.z-65;opponentLaneTimer-=dt;if(opponentLaneTimer<=0){opponentLane=opponentLane===2?3:2;opponentLaneTimer=5;}opponentCar.position.x+=(lanes[opponentLane]-opponentCar.position.x)*Math.min(1,dt*2);
    for(const wheel of opponentCar.userData.wheels)wheel.pivot.rotation.x=(wheel.pivot.rotation.x-speed*dt/wheel.radius)%(Math.PI*2);
    collectPickups(now);timeLeft=Math.max(0,timeLeft-dt);
    if(startZ-playerCar.position.z>=GOAL)finishRace();else if(timeLeft<=0){running=false;stopDriving();speed=0;setMessage('Time is up — reset to race again.');updateHud();}
    if(running)updateHud();
  }else playerCar.position.x+=(lanes[targetLane]-playerCar.position.x)*Math.min(1,dt*8);
  const turboActive=running&&!finished&&now<nitroUntil;updateTurboFx(now,dt,turboActive);
  const targetFov=turboActive?62:56;if(Math.abs(camera.fov-targetFov)>.01){camera.fov+=(targetFov-camera.fov)*Math.min(1,dt*3);camera.updateProjectionMatrix();}
  const cameraZ=playerCar.position.z+12.5;camera.position.z+=(cameraZ-camera.position.z)*Math.min(1,dt*5);camera.position.y+=(6.2-camera.position.y)*Math.min(1,dt*3);camera.position.x+=(playerCar.position.x-camera.position.x)*Math.min(1,dt*5);camera.lookAt(playerCar.position.x,-1,playerCar.position.z-20);
  renderer.render(scene,camera);requestAnimationFrame(frameLoop);
}

const driveButton=byId('driveButton');driveButton.addEventListener('pointerdown',event=>{if(event.button!==undefined&&event.button!==0)return;event.preventDefault();driveButton.setPointerCapture?.(event.pointerId);startDriving();});driveButton.addEventListener('pointerup',stopDriving);driveButton.addEventListener('pointercancel',stopDriving);driveButton.addEventListener('lostpointercapture',stopDriving);
byId('laneLeft').addEventListener('click',()=>changeLane(0));byId('laneRight').addEventListener('click',()=>changeLane(1));
byId('resetButton').addEventListener('click',resetRace);
document.addEventListener('keydown',event=>{if(event.code==='Space'){event.preventDefault();if(!event.repeat)startDriving();}if(event.key==='ArrowLeft'||event.key.toLowerCase()==='a')changeLane(0);if(event.key==='ArrowRight'||event.key.toLowerCase()==='d')changeLane(1);if(event.key==='Enter'&&finished)resetRace();});document.addEventListener('keyup',event=>{if(event.code==='Space')stopDriving();});window.addEventListener('blur',stopDriving);window.addEventListener('resize',resize);
resize();updateHud();renderer.render(scene,camera);requestAnimationFrame(frameLoop);
