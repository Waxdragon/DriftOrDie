import * as THREE from './vendor/three.module.js';
import { GLTFLoader } from './vendor/examples/jsm/loaders/GLTFLoader.js';
import { buildShowroomModel, frameTurntable, showroomCars } from './showroom.js?v=showroom-zoom-v99';

const frame=document.querySelector('.game-frame');
const byId=id=>document.getElementById(id);
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const LAP_COUNT=5;let GOAL=445;const RACE_SECONDS=45,ACCELERATION=17,MAX_SPEED=52,DRAG=8;
const startZ=-4,finishZ=startZ-GOAL,lanes=[-13.8,-4.6,4.6,13.8];
let running=false,finished=false,paused=false,accelerating=false,braking=false,raceMode='coastal',activeLapCount=LAP_COUNT,weatherMode='sunset',nitroChain=0,lastNitroCollect=0,nitroBoostLevel=1,timeLeft=RACE_SECONDS*LAP_COUNT,speed=0,lastFrame=0,hudAccumulator=0,currentLane=1,targetLane=1,nitroStartedAt=0,nitroUntil=0,playerDistance=0,completedLaps=0,lapElapsed=0,bestLapTime=Number(localStorage.getItem('beachside-best-lap'))||0,messageTimer=0,menuOpen=true,gameStarted=false,selectedCar='blue',conceptCarSource=null;

const scene=new THREE.Scene();
scene.background=new THREE.Color('#c8d0d1');
scene.fog=new THREE.Fog('#b7e6fa',170,760);
const camera=new THREE.PerspectiveCamera(56,1,.1,1100);
const cameraTarget=new THREE.Vector3(),cameraPosition=new THREE.Vector3(),cameraForward=new THREE.Vector3(),cameraLookMatrix=new THREE.Matrix4(),cameraDesiredQuaternion=new THREE.Quaternion();
camera.position.set(0,6.2,13);
camera.lookAt(0,-1,-20);
const renderer=new THREE.WebGLRenderer({canvas:byId('gameCanvas'),antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.15;
const previewCanvas=byId('carPreviewCanvas'),previewRenderer=new THREE.WebGLRenderer({canvas:previewCanvas,alpha:true,antialias:true});previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));previewRenderer.outputColorSpace=THREE.SRGBColorSpace;const previewScene=new THREE.Scene(),previewCamera=new THREE.PerspectiveCamera(26,1,.01,100),previewRoot=new THREE.Group();previewScene.add(previewRoot);previewCamera.position.set(7.2,3.2,10.5);previewCamera.lookAt(0,1,0);previewScene.add(new THREE.HemisphereLight(0xdff6ff,0x18283b,2.3));const previewKey=new THREE.DirectionalLight(0xffffff,3);previewKey.position.set(-4,7,6);previewScene.add(previewKey);const garagePreviewCanvas=byId('garagePreviewCanvas'),garagePreviewRenderer=new THREE.WebGLRenderer({canvas:garagePreviewCanvas,alpha:true,antialias:true});garagePreviewRenderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));garagePreviewRenderer.outputColorSpace=THREE.SRGBColorSpace;const garagePreviewScene=new THREE.Scene(),garagePreviewCamera=new THREE.PerspectiveCamera(25,1,.01,100),garagePreviewRoot=new THREE.Group();garagePreviewScene.add(garagePreviewRoot);garagePreviewCamera.position.set(5.5,2.4,7.4);garagePreviewCamera.lookAt(0,1,0);garagePreviewScene.add(new THREE.HemisphereLight(0xe8f8ff,0x17263a,2.5));const garagePreviewKey=new THREE.DirectionalLight(0xffffff,3.4);garagePreviewKey.position.set(-4,8,7);garagePreviewScene.add(garagePreviewKey);
const previewGarageStage=garagePreviewCanvas.parentElement;
const startRaceButtons=document.querySelectorAll('[data-start-race]');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let menuTab='home',previewSelectedCar='lambo',pendingShowroomCar=null,garagePreviewBounds=null;
let previewDragging=false,previewPointerX=0,garagePreviewDragging=false,garagePreviewPointerX=0;
previewScene.add(new THREE.HemisphereLight(0xffe3f0,0x9695dc,1.15));
garagePreviewScene.add(new THREE.HemisphereLight(0xffe3f0,0x9695dc,1.03));
previewCanvas.style.cursor=garagePreviewCanvas.style.cursor='grab';
const shadowMap=new Uint8Array(32*32*4);
for(let y=0;y<32;y++)for(let x=0;x<32;x++){
  const falloff=Math.max(0,1-Math.hypot((x-15.5)/15.5,(y-15.5)/15.5));
  shadowMap[(y*32+x)*4+3]=Math.round(255*falloff**1.4);
}
const softShadow=new THREE.DataTexture(shadowMap,32,32);
softShadow.magFilter=THREE.LinearFilter;softShadow.needsUpdate=true;
const shadowGeometry=new THREE.PlaneGeometry(1,1);
shadowGeometry.rotateX(-Math.PI/2);
const shadowMaterial=new THREE.MeshBasicMaterial({map:softShadow,transparent:true,depthWrite:false,opacity:.82,polygonOffset:true,polygonOffsetFactor:1});
function turntableShadow(stage){
  const shadow=new THREE.Mesh(shadowGeometry,shadowMaterial);
  shadow.position.y=-.04;
  stage.add(shadow);
  return shadow;
}
const previewShadow=turntableShadow(previewScene),garageShadow=turntableShadow(garagePreviewScene);
byId('homeShowcase').append(garagePreviewCanvas);
const weatherPreviewCanvas=byId('weatherPreviewCanvas'),weatherPreviewRenderer=new THREE.WebGLRenderer({canvas:weatherPreviewCanvas,alpha:true,antialias:true});weatherPreviewRenderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));weatherPreviewRenderer.outputColorSpace=THREE.SRGBColorSpace;const weatherPreviewScene=new THREE.Scene(),weatherPreviewCamera=new THREE.PerspectiveCamera(38,1,.1,120),weatherPreviewRoot=new THREE.Group();weatherPreviewScene.add(weatherPreviewRoot);weatherPreviewCamera.position.set(0,5.7,11.5);weatherPreviewCamera.lookAt(0,0,-18);weatherPreviewScene.add(new THREE.HemisphereLight(0xe7f7ff,0x304052,2.2));const weatherPreviewSun=new THREE.DirectionalLight(0xffffff,2.5);weatherPreviewSun.position.set(-6,10,8);weatherPreviewScene.add(weatherPreviewSun);const weatherRoad=new THREE.Mesh(new THREE.PlaneGeometry(18,70),new THREE.MeshStandardMaterial({color:'#454752',roughness:.9}));weatherRoad.rotation.x=-Math.PI/2;weatherRoad.position.set(0,0,-20);weatherPreviewRoot.add(weatherRoad);for(const x of [-6,0,6])for(let i=0;i<9;i++){const mark=new THREE.Mesh(new THREE.BoxGeometry(.12,.025,3.2),new THREE.MeshStandardMaterial({color:'#f7f5e8'}));mark.position.set(x,.025,10-i*7.5);weatherPreviewRoot.add(mark);}for(const x of [-10.5,10.5]){const shoulder=new THREE.Mesh(new THREE.BoxGeometry(3,.12,70),new THREE.MeshStandardMaterial({color:'#c9b789',roughness:1}));shoulder.position.set(x,-.08,-20);weatherPreviewRoot.add(shoulder);for(let i=0;i<8;i++){const barrier=new THREE.Mesh(new THREE.BoxGeometry(1.2,.65,.8),new THREE.MeshStandardMaterial({color:'#8d7560',roughness:1}));barrier.position.set(x<0?-9.2:9.2,.3,8-i*8.5);weatherPreviewRoot.add(barrier);}}const weatherPreviewParticlePositions=new Float32Array(240);for(let i=0;i<80;i++){weatherPreviewParticlePositions[i*3]=(Math.random()-.5)*26;weatherPreviewParticlePositions[i*3+1]=Math.random()*15;weatherPreviewParticlePositions[i*3+2]=Math.random()*-60;}const weatherPreviewParticleGeometry=new THREE.BufferGeometry();weatherPreviewParticleGeometry.setAttribute('position',new THREE.BufferAttribute(weatherPreviewParticlePositions,3));const weatherPreviewParticles=new THREE.Points(weatherPreviewParticleGeometry,new THREE.PointsMaterial({color:'#ffffff',size:.12,transparent:true,opacity:0,depthWrite:false}));weatherPreviewScene.add(weatherPreviewParticles);function updateWeatherPreview(mode){const settings={sunset:{bg:'#d58d5c',road:'#4b4b55',particle:'#fff2c1',opacity:0,sun:2.8,label:'SUNSET · CLEAR TRACK'},snow:{bg:'#a8bfce',road:'#59636b',particle:'#ffffff',opacity:.9,sun:1.2,label:'SNOW · LOW GRIP'},rain:{bg:'#405a70',road:'#343c49',particle:'#8bd8ff',opacity:.75,sun:.7,label:'RAIN · WET TRACK'}}[mode]||null;if(!settings)return;weatherPreviewScene.background=new THREE.Color(settings.bg);weatherRoad.material.color.set(settings.road);weatherPreviewParticles.material.color.set(settings.particle);weatherPreviewParticles.material.opacity=settings.opacity;weatherPreviewParticles.visible=settings.opacity>0;weatherPreviewSun.intensity=settings.sun;byId('weatherPreviewLabel').textContent=settings.label;}
updateWeatherPreview('sunset');

scene.add(new THREE.HemisphereLight(0xc9edff,0x88785a,2.1));
const sun=new THREE.DirectionalLight(0xfff2d5,3.2);sun.position.set(-70,120,60);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-100;sun.shadow.camera.right=100;sun.shadow.camera.top=120;sun.shadow.camera.bottom=-120;scene.add(sun);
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
// Freestanding, brightly painted tire stacks sit on the verges, separate from the guardrails.
const stackTireGeometry=new THREE.TorusGeometry(.72,.25,10,20);
const stackTireMaterials=['#ec514b','#f4f0e5','#238bd0','#ffc83d'].map(color=>new THREE.MeshStandardMaterial({color,roughness:.78}));
function addTireStack(side,z,index){const stack=new THREE.Group();stack.position.set(side*23.3,0,z);scene.add(stack);for(let row=0;row<4;row++){const tyre=new THREE.Mesh(stackTireGeometry,stackTireMaterials[(index+row)%stackTireMaterials.length]);tyre.rotation.x=-Math.PI/2;tyre.position.y=.25+row*.52;tyre.castShadow=true;tyre.receiveShadow=true;stack.add(tyre);}}
for(let i=0;i<7;i++)for(const side of [-1,1])addTireStack(side,-16-i*66,i);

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

// Replace the fictional beach scene with the supplied real-world OSM district.
const legacyWorld=scene.children.filter(child=>!child.isLight);legacyWorld.forEach(child=>child.visible=false);
const skyMaterial=new THREE.ShaderMaterial({uniforms:{topColor:{value:new THREE.Color('#4a9fe0')},horizonColor:{value:new THREE.Color('#dff6ff')}},vertexShader:'varying float vHeight;void main(){vHeight=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:'uniform vec3 topColor;uniform vec3 horizonColor;varying float vHeight;void main(){float blend=smoothstep(-.08,.82,vHeight);gl_FragColor=vec4(mix(horizonColor,topColor,blend),1.0);}',side:THREE.BackSide,depthWrite:false,depthTest:false});
const skyDome=new THREE.Mesh(new THREE.SphereGeometry(900,32,16),skyMaterial);skyDome.renderOrder=-100;skyDome.frustumCulled=false;scene.add(skyDome);
const skyCloudRoot=new THREE.Group();skyCloudRoot.renderOrder=-90;scene.add(skyCloudRoot);const skyCloudMaterial=new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.82,depthWrite:false,depthTest:false});
function addSkyCloud(x,y,z,scale=1){const cloud=new THREE.Group();cloud.position.set(x,y,z);for(const [cx,cy,cz,sx,sy,sz] of [[0,0,0,9,2.5,3.2],[6,.7,0,6.4,3.5,3.4],[-6,.35,.8,6,2.8,3.6],[1.5,2.1,-.8,5.5,2.8,3.1]]){const puff=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),skyCloudMaterial);puff.position.set(cx*scale,cy*scale,cz*scale);puff.scale.set(sx*scale,sy*scale,sz*scale);cloud.add(puff);}skyCloudRoot.add(cloud);}
addSkyCloud(-28,34,-78,1.35);addSkyCloud(42,43,-132,1.15);addSkyCloud(-72,48,-188,1.4);addSkyCloud(8,58,-265,1.05);addSkyCloud(125,62,-335,1.3);addSkyCloud(-125,68,-118,1.1);addSkyCloud(92,54,-238,1.25);addSkyCloud(-18,72,-360,1.2);addSkyCloud(178,49,-286,1.05);addSkyCloud(-178,46,-275,.9);
const skySun=new THREE.Mesh(new THREE.SphereGeometry(10,24,16),new THREE.MeshBasicMaterial({color:'#fff2bb',transparent:true,opacity:.95,depthTest:false}));skySun.position.set(-118,82,-245);scene.add(skySun);const sunHalo=new THREE.Mesh(new THREE.SphereGeometry(19,24,16),new THREE.MeshBasicMaterial({color:'#ffe9a3',transparent:true,opacity:.16,depthTest:false}));sunHalo.position.copy(skySun.position);scene.add(sunHalo);
const weatherRoot=new THREE.Group();weatherRoot.renderOrder=30;weatherRoot.frustumCulled=false;scene.add(weatherRoot);const weatherParticles={rain:null,snow:null};
function createWeatherParticles(){const rainPositions=new Float32Array(900*6);for(let i=0;i<900;i++){const x=(Math.random()-.5)*300,y=Math.random()*90+8,z=(Math.random()-.5)*600;rainPositions[i*6]=x;rainPositions[i*6+1]=y;rainPositions[i*6+2]=z;rainPositions[i*6+3]=x+1.2;rainPositions[i*6+4]=y-5.5;rainPositions[i*6+5]=z+1.2;}const rainGeometry=new THREE.BufferGeometry();rainGeometry.setAttribute('position',new THREE.Float32BufferAttribute(rainPositions,3));const rain=new THREE.LineSegments(rainGeometry,new THREE.LineBasicMaterial({color:'#9fc7dd',transparent:true,opacity:.5,depthWrite:false}));rain.visible=false;weatherRoot.add(rain);weatherParticles.rain={mesh:rain,positions:rainPositions};const snowPositions=new Float32Array(1200*3);for(let i=0;i<1200;i++){snowPositions[i*3]=(Math.random()-.5)*300;snowPositions[i*3+1]=Math.random()*90-5;snowPositions[i*3+2]=(Math.random()-.5)*600;}const snowGeometry=new THREE.BufferGeometry();snowGeometry.setAttribute('position',new THREE.Float32BufferAttribute(snowPositions,3));const snow=new THREE.Points(snowGeometry,new THREE.PointsMaterial({color:'#ffffff',size:1.25,transparent:true,opacity:.9,depthWrite:false,sizeAttenuation:true}));snow.visible=false;weatherRoot.add(snow);weatherParticles.snow={mesh:snow,positions:snowPositions};}
function applyWeather(mode){weatherMode=mode;const palettes={sunset:{top:'#4a9fe0',horizon:'#dff6ff',fog:'#b7e6fa',cloud:'#ffffff',cloudOpacity:.82,sun:.95,halo:.16,light:3.2,fill:.8},snow:{top:'#7f91a5',horizon:'#e5edf2',fog:'#c7d4dc',cloud:'#eef5fa',cloudOpacity:.9,sun:.38,halo:.08,light:1.45,fill:.55},rain:{top:'#304e69',horizon:'#8296a5',fog:'#718795',cloud:'#637585',cloudOpacity:.72,sun:.08,halo:.02,light:1.05,fill:.35}}[mode]||null;if(!palettes)return;skyMaterial.uniforms.topColor.value.set(palettes.top);skyMaterial.uniforms.horizonColor.value.set(palettes.horizon);scene.fog.color.set(palettes.fog);skyCloudMaterial.color.set(palettes.cloud);skyCloudMaterial.opacity=palettes.cloudOpacity;skySun.material.opacity=palettes.sun;sunHalo.material.opacity=palettes.halo;sun.intensity=palettes.light;fill.intensity=palettes.fill;weatherRoot.visible=mode!=='sunset';weatherParticles.rain.mesh.visible=mode==='rain';weatherParticles.snow.mesh.visible=mode==='snow';const label=mode==='snow'?'SNOW':mode==='rain'?'RAIN':'SUNSET';byId('weatherStatus').textContent=label;document.querySelectorAll('.weather-card').forEach(card=>card.classList.toggle('selected',card.dataset.weather===mode));updateWeatherPreview(mode);}
function updateWeather(now,dt){if(weatherMode==='sunset')return;if(weatherMode==='rain'){const p=weatherParticles.rain.positions;for(let i=0;i<p.length;i+=6){p[i+1]-=82*dt;p[i+4]-=82*dt;p[i]+=3*dt;p[i+3]+=3*dt;if(p[i+1]<-6){const x=(Math.random()-.5)*300,z=(Math.random()-.5)*600,y=Math.random()*85+55;p[i]=x;p[i+1]=y;p[i+2]=z;p[i+3]=x+1.2;p[i+4]=y-5.5;p[i+5]=z+1.2;}}weatherParticles.rain.mesh.geometry.attributes.position.needsUpdate=true;}else{const p=weatherParticles.snow.positions;for(let i=0;i<p.length;i+=3){p[i+1]-=7*dt;p[i]+=Math.sin(now*.001+i)*.018;p[i+2]+=Math.cos(now*.001+i)*.012;if(p[i+1]<-3){p[i]=(Math.random()-.5)*300;p[i+1]=Math.random()*85+55;p[i+2]=(Math.random()-.5)*600;}}weatherParticles.snow.mesh.geometry.attributes.position.needsUpdate=true;}}
createWeatherParticles();weatherRoot.position.set(0,0,-200);applyWeather('sunset');
const groundMaterial=new THREE.MeshStandardMaterial({color:'#778568',roughness:1});
const ground=box(380,.38,360,groundMaterial,0,-.38,-245);ground.receiveShadow=true;
const sidewalkMaterial=new THREE.MeshStandardMaterial({color:'#b9b19d',roughness:1});
for(const x of [-105,105])box(12,.035,330,sidewalkMaterial,x,-.17,-245);

// Extra district props fill the open ground around the limited OSM neighborhood.
const propsRoot=new THREE.Group();scene.add(propsRoot);
const propBuildingMats=['#c68f70','#d7ba8d','#a9b7a1','#b18cae','#8fa9b9','#d0a65f'].map(color=>new THREE.MeshStandardMaterial({color,roughness:.88}));
const propWindowMat=new THREE.MeshStandardMaterial({color:'#9eddf0',emissive:'#3c91b1',emissiveIntensity:.22,roughness:.2,metalness:.12});
const propRoofMat=new THREE.MeshStandardMaterial({color:'#56616a',roughness:.8});
function addPropBuilding(x,z,width,depth,height,index){const g=new THREE.Group();g.position.set(x,0,z);propsRoot.add(g);const body=box(width,height,depth,propBuildingMats[index%propBuildingMats.length],0,height/2,0,g);body.castShadow=true;box(width+.35,.28,depth+.35,propRoofMat,0,height+.14,0,g);for(const side of [-1,1]){for(let row=0;row<Math.max(2,Math.floor(height/3.8));row++){const window=new THREE.Mesh(new THREE.BoxGeometry(Math.max(.7,width*.18),.8,.045),propWindowMat);window.position.set(side*(width*.27),1.55+row*2.65,depth/2+.025);g.add(window);}for(let col=0;col<Math.max(2,Math.floor(depth/3.2));col++){const window=new THREE.Mesh(new THREE.BoxGeometry(.045,.8,Math.max(.65,depth*.18)),propWindowMat);window.position.set(width/2+.025,1.55+col*2.65,-depth*.28+col*depth*.42);g.add(window);}}const door=box(1.15,2.15,.08,new THREE.MeshStandardMaterial({color:'#684a3e',roughness:.8}),0,1.08,depth/2+.05,g);door.castShadow=true;}
// Buildings come from the OSM extract below; no synthetic buildings are placed here.
const propTreeMats=['#2c7542','#3d9250','#5b9e4f'].map(color=>new THREE.MeshStandardMaterial({color,roughness:1}));
function addPropTree(x,z,scale=1){const g=new THREE.Group();g.position.set(x,0,z);g.scale.setScalar(scale);propsRoot.add(g);const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.24,.4,3.2,8),mats.trunk);trunk.position.y=1.6;trunk.castShadow=true;g.add(trunk);for(const [y,s] of [[3.1,1.35],[4.15,1.05],[5.05,.7]]){const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(s,1),propTreeMats[Math.abs(Math.floor((x+z+y)*7))%propTreeMats.length]);crown.position.y=y;crown.castShadow=true;g.add(crown);}}
[[-55,-118,1.15],[-54,-205,.9],[-55,-305,1.2],[-55,-395,.85],[54,-118,.9],[54,-215,1.2],[54,-315,.95],[54,-395,1.1]].forEach(([x,z,s])=>addPropTree(x,z,s));
const propLampMat=new THREE.MeshStandardMaterial({color:'#3e4a50',metalness:.55,roughness:.4});const propLampGlow=new THREE.MeshStandardMaterial({color:'#fff0ad',emissive:'#ffbd42',emissiveIntensity:1.4});
function addPropLamp(x,z){const pole=new THREE.Mesh(new THREE.CylinderGeometry(.1,.16,6.5,8),propLampMat);pole.position.set(x,3.25,z);pole.castShadow=true;propsRoot.add(pole);const arm=box(1.8,.12,.12,propLampMat,x+(x<0?-.8:.8),6.35,z,propsRoot);arm.rotation.z=x<0?-.08:.08;const light=new THREE.Mesh(new THREE.SphereGeometry(.23,10,8),propLampGlow);light.position.set(x+(x<0?-1.55:1.55),6.18,z);propsRoot.add(light);}
for(let i=0;i<7;i++){addPropLamp(-48,-100-i*48);addPropLamp(48,-125-i*48);}
const parkedCarMats=['#d74747','#2f79c9','#e2b331','#5b9b68'].map(color=>new THREE.MeshStandardMaterial({color,metalness:.3,roughness:.35}));
function addParkedCar(x,z,index){const g=new THREE.Group();g.position.set(x,.05,z);g.rotation.y=index%2?.12:-.12;propsRoot.add(g);box(3.3,.8,6.2,parkedCarMats[index%parkedCarMats.length],0,.72,0,g);box(2.15,.75,2.3,mats.glass,0,1.25,-.2,g);for(const side of [-1,1])for(const wheelZ of [-2,2]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.22,16),mats.tire);wheel.rotation.z=Math.PI/2;wheel.position.set(side*1.58,.43,wheelZ);g.add(wheel);}}
[[-45,-145,0],[-45,-335,1],[45,-190,2],[45,-370,3]].forEach(([x,z,i])=>addParkedCar(x,z,i));
const propBarrierMat=new THREE.MeshStandardMaterial({color:'#f0c83d',roughness:.7});for(const [x,z] of [[-32,-150],[32,-225],[-32,-350],[32,-405]]){for(let i=0;i<4;i++){const barrier=box(1.6,.85,.18,i%2?mats.curbWhite:propBarrierMat,x+i*1.7-2.55,.43,z,propsRoot);barrier.rotation.y=.08;}}
const trackRoot=new THREE.Group();scene.add(trackRoot);
let trackPath=[new THREE.Vector3(0,0,startZ),new THREE.Vector3(0,0,finishZ)],trackDistances=[0,GOAL],trackLength=GOAL,trackClosed=false,circuitCurve=null;
function createF1Circuit(){const points=[[0,-365],[48,-365],[88,-345],[112,-310],[114,-265],[92,-235],[48,-220],[72,-194],[111,-165],[120,-120],[92,-82],[38,-68],[-28,-68],[-86,-86],[-116,-120],[-116,-168],[-84,-194],[-38,-208],[-58,-238],[-96,-258],[-108,-300],[-86,-334],[-42,-355]].map(([x,z])=>new THREE.Vector3(x,0,z));circuitCurve=new THREE.CatmullRomCurve3(points,true,'centripetal',.5);circuitCurve.arcLengthDivisions=1024;trackClosed=true;const sampleCount=512;trackPath=Array.from({length:sampleCount},(_,index)=>circuitCurve.getPointAt(index/sampleCount));}
function rebuildTrackMetrics(){trackDistances=[0];for(let i=1;i<trackPath.length;i++)trackDistances[i]=trackDistances[i-1]+trackPath[i].distanceTo(trackPath[i-1]);if(trackClosed)trackDistances.push(trackDistances[trackDistances.length-1]+trackPath[0].distanceTo(trackPath[trackPath.length-1]));trackLength=trackDistances[trackDistances.length-1]||GOAL;GOAL=Math.max(1,Math.round(trackLength));}
function trackPose(distance,lane=0){const d=Math.max(0,Math.min(trackLength,distance)),u=trackClosed?d/trackLength:Math.min(1,d/trackLength),center=circuitCurve?circuitCurve.getPointAt(u):trackPath[0].clone(),tangent=circuitCurve?circuitCurve.getTangentAt(u).normalize():trackPath[1].clone().sub(trackPath[0]).normalize(),normal=new THREE.Vector3(-tangent.z,0,tangent.x),horizontalLength=Math.max(.001,Math.hypot(tangent.x,tangent.z));center.addScaledVector(normal,lanes[lane]??0);return{x:center.x,y:center.y,z:center.z,angle:Math.atan2(-tangent.x,-tangent.z),pitch:Math.atan2(tangent.y,horizontalLength)};}
createF1Circuit();
function addTrackSegment(a,b,material,width,y=.02,parent=trackRoot){const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,len=Math.hypot(dx,dz);if(len<.1)return;const mesh=box(width,.12,len,material,(a.x+b.x)/2,y,(a.z+b.z)/2,parent);mesh.rotation.set(-Math.atan2(dy,len),Math.atan2(dx,dz),0);return mesh;}
function addTrackRibbon(path,halfWidth,material,y=-.15,parent=trackRoot){if(path.length<2)return;const positions=[],indices=[],count=path.length;for(let i=0;i<count;i++){const previous=path[trackClosed?(i-1+count)%count:Math.max(0,i-1)],next=path[trackClosed?(i+1)%count:Math.min(count-1,i+1)],tangent=next.clone().sub(previous);tangent.y=0;tangent.normalize();const normal=new THREE.Vector3(-tangent.z,0,tangent.x),point=path[i];positions.push(point.x+normal.x*halfWidth,point.y+y,point.z+normal.z*halfWidth,point.x-normal.x*halfWidth,point.y+y,point.z-normal.z*halfWidth);if(i){const v=(i-1)*2;indices.push(v,v+2,v+1,v+1,v+2,v+3);}}if(trackClosed){const v=(count-1)*2;indices.push(v,0,v+1,v+1,0,1);}const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
function addTrackEdge(path,offset,width,material,y=.08,parent=trackRoot){if(path.length<2)return;const positions=[],indices=[],count=path.length;for(let i=0;i<count;i++){const previous=path[trackClosed?(i-1+count)%count:Math.max(0,i-1)],next=path[trackClosed?(i+1)%count:Math.min(count-1,i+1)],tangent=next.clone().sub(previous);tangent.y=0;tangent.normalize();const normal=new THREE.Vector3(-tangent.z,0,tangent.x),center=path[i].clone().addScaledVector(normal,offset);positions.push(center.x+normal.x*width*.5,center.y+y,center.z+normal.z*width*.5,center.x-normal.x*width*.5,center.y+y,center.z-normal.z*width*.5);if(i){const v=(i-1)*2;indices.push(v,v+2,v+1,v+1,v+2,v+3);}}if(trackClosed){const v=(count-1)*2;indices.push(v,0,v+1,v+1,0,1);}const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
function buildTrack(){trackRoot.clear();rebuildTrackMetrics();addTrackRibbon(trackPath,23,mats.asphalt,-.15);const segmentCount=trackClosed?trackPath.length:trackPath.length-1;for(let i=0;i<segmentCount;i++){const nextIndex=trackClosed?(i+1)%trackPath.length:i+1,a=trackPath[i],b=trackPath[nextIndex],direction=b.clone().sub(a).normalize(),normal=new THREE.Vector3(-direction.z,0,direction.x),leftA=a.clone().addScaledVector(normal,18.5),leftB=b.clone().addScaledVector(normal,18.5),rightA=a.clone().addScaledVector(normal,-18.5),rightB=b.clone().addScaledVector(normal,-18.5),segmentStart=trackDistances[i],segmentEnd=trackDistances[i+1];for(const offset of [-9.2,0,9.2])for(let d=segmentStart+7;d<segmentEnd-2;d+=14.5){const p=trackPose(d,0),q=trackPose(Math.min(trackLength,d+7),0),tangent=new THREE.Vector3(q.x-p.x,0,q.z-p.z).normalize(),markCenter=new THREE.Vector3(p.x,p.y+.025,p.z).add(new THREE.Vector3(-tangent.z,0,tangent.x).multiplyScalar(offset));const mark=box(.24,.035,7.2,mats.line,markCenter.x,markCenter.y,markCenter.z,trackRoot);mark.rotation.y=Math.atan2(tangent.x,tangent.z);}}
const finish=trackPose(trackLength,0),finishGroup=new THREE.Group();finishGroup.position.set(finish.x,finish.y,finish.z);finishGroup.rotation.y=finish.angle;trackRoot.add(finishGroup);box(.8,8,.8,mats.railDark,-30,4,0,finishGroup);box(.8,8,.8,mats.railDark,45,4,0,finishGroup);box(76,.85,1.2,mats.railDark,7.5,8,0,finishGroup);for(let row=0;row<2;row++)for(let col=0;col<22;col++)box(1.65,.85,1.3,(row+col)%2?mats.curbWhite:new THREE.MeshStandardMaterial({color:'#1c2733',roughness:.8}),-17.3+col*1.65,8.25+row*.87,1,finishGroup);}
const adsRoot=new THREE.Group();scene.add(adsRoot);
const adTextures=[['CHENNAI DRIVE','#d8473f','#ffe064'],['COASTAL CAFE','#196c8d','#f7d36a'],['RACE WEEKEND','#3c4d9d','#f4f1e9'],['CITY MOTORS','#3f7f55','#f5c84c']].map(([title,background,accent])=>{const canvas=document.createElement('canvas');canvas.width=768;canvas.height=320;const context=canvas.getContext('2d');context.fillStyle=background;context.fillRect(0,0,canvas.width,canvas.height);context.fillStyle=accent;context.fillRect(0,245,canvas.width,75);context.fillStyle='#ffffff';context.font='900 62px Arial';context.textAlign='center';context.textBaseline='middle';context.fillText(title,canvas.width/2,125);context.font='700 24px Arial';context.fillText('DRIVE SMART · DRIVE FAST',canvas.width/2,282);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;});
function rebuildBillboards(){adsRoot.clear();if(trackLength<50)return;for(let distance=55,index=0;distance<trackLength-35;distance+=95,index++){const pose=trackPose(distance,0),forward=new THREE.Vector3(-Math.sin(pose.angle),0,-Math.cos(pose.angle)),lateral=new THREE.Vector3(-forward.z,0,forward.x),center=new THREE.Vector3(pose.x,pose.y,pose.z);for(const side of [-1,1]){const group=new THREE.Group();group.position.copy(center).addScaledVector(lateral,side*38);group.rotation.y=pose.angle+Math.PI/2;adsRoot.add(group);const poleMaterial=new THREE.MeshStandardMaterial({color:'#444b50',metalness:.55,roughness:.5});for(const x of [-4,4]){const pole=new THREE.Mesh(new THREE.CylinderGeometry(.1,.14,5.8,8),poleMaterial);pole.position.set(x,2.9,0);pole.castShadow=true;group.add(pole);const foot=new THREE.Mesh(new THREE.CylinderGeometry(.28,.34,.18,10),poleMaterial);foot.position.set(x,.09,0);foot.castShadow=true;group.add(foot);}const board=new THREE.Mesh(new THREE.PlaneGeometry(9.5,4.2),new THREE.MeshStandardMaterial({map:adTextures[(index+(side>0?1:0))%adTextures.length],side:THREE.DoubleSide,roughness:.7}));board.position.y=5.1;board.castShadow=true;group.add(board);const trim=new THREE.Mesh(new THREE.BoxGeometry(9.8,.16,.16),mats.railDark);trim.position.set(0,3.02,0);group.add(trim);}}}
const sideBarricadeRoot=new THREE.Group();scene.add(sideBarricadeRoot);let sideBarricadeAsset=null;
function rebuildSideBarricades(){sideBarricadeRoot.clear();if(!sideBarricadeAsset||trackLength<50)return;for(let distance=0;distance<trackLength;distance+=5){const pose=trackPose(distance,null),forward=new THREE.Vector3(-Math.sin(pose.angle),0,-Math.cos(pose.angle)),lateral=new THREE.Vector3(-forward.z,0,forward.x);for(const side of [-1,1]){const sideOffset=24,sidePosition=new THREE.Vector3(pose.x,pose.y+.02,pose.z).addScaledVector(lateral,side*sideOffset);if(distanceToTrack(sidePosition.x,sidePosition.z)<23.5)continue;const barricade=sideBarricadeAsset.clone(true);barricade.scale.setScalar(1.35);barricade.position.copy(sidePosition);barricade.rotation.y=pose.angle+Math.PI/2;barricade.traverse(object=>{if(object.name==='Cube')object.visible=false;if(object.isMesh){object.castShadow=true;object.receiveShadow=true;const materials=Array.isArray(object.material)?object.material:[object.material];materials.forEach(material=>{if(material){material.side=THREE.DoubleSide;material.needsUpdate=true;}});}});sideBarricadeRoot.add(barricade);}}}
new GLTFLoader().load('./low_poly_barricade_game_ready_ii.glb',gltf=>{sideBarricadeAsset=gltf.scene;rebuildSideBarricades();},undefined,error=>console.warn('Side barricade model unavailable.',error));
buildTrack();
const trackLandRoot=new THREE.Group();scene.add(trackLandRoot);
function addTracksideLand(startDistance,endDistance,outerOffset=58){const landMaterial=new THREE.MeshStandardMaterial({color:'#778568',roughness:1});for(const side of [-1,1]){const positions=[],indices=[],samples=Math.ceil((endDistance-startDistance)/3)+1;for(let index=0;index<samples;index++){const distance=Math.min(endDistance,startDistance+index*3),pose=trackPose(distance,null),forward=new THREE.Vector3(-Math.sin(pose.angle),0,-Math.cos(pose.angle)),lateral=new THREE.Vector3(-forward.z,0,forward.x),inner=new THREE.Vector3(pose.x, -.19, pose.z).addScaledVector(lateral,side*22.5),outer=new THREE.Vector3(pose.x, -.19, pose.z).addScaledVector(lateral,side*outerOffset);positions.push(inner.x,inner.y,inner.z,outer.x,outer.y,outer.z);if(index){const v=(index-1)*2;indices.push(v,v+2,v+1,v+1,v+2,v+3);}}const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();const land=new THREE.Mesh(geometry,landMaterial);land.receiveShadow=true;trackLandRoot.add(land);}}
addTracksideLand(400,580);addTracksideLand(580,720,120);
const osmContext=new THREE.Group();osmContext.position.set(0,0,-245);scene.add(osmContext);
const roadObstacles=[];
function distanceToTrack(x,z){let nearest=Infinity;for(let distance=0;distance<trackLength;distance+=3){const pose=trackPose(distance,null);nearest=Math.min(nearest,Math.hypot(x-pose.x,z-pose.z));}return nearest;}
function obstacleIntersectsTrack(object,clearance=55){const bounds=new THREE.Box3().setFromObject(object),center=bounds.getCenter(new THREE.Vector3());bounds.expandByScalar(clearance);for(let distance=0;distance<trackLength;distance+=8){const pose=trackPose(distance,0);if(bounds.containsPoint(new THREE.Vector3(pose.x,center.y,pose.z)))return true;}return false;}
function removeRoadsideObstaclesFromTrack(){roadObstacles.length=0;const start=trackPose(0,0),startClearRadius=80;for(const object of propsRoot.children){const bounds=new THREE.Box3().setFromObject(object),center=bounds.getCenter(new THREE.Vector3()),nearStart=Math.hypot(center.x-start.x,center.z-start.z)<startClearRadius;if(obstacleIntersectsTrack(object)||nearStart)object.visible=false;else roadObstacles.push(object);}for(const object of osmContext.children){if(!object.userData.osmBuilding)continue;const bounds=new THREE.Box3().setFromObject(object),center=bounds.getCenter(new THREE.Vector3()),nearStart=Math.hypot(center.x-start.x,center.z-start.z)<startClearRadius;if(obstacleIntersectsTrack(object)||nearStart)object.visible=false;else roadObstacles.push(object);}}
function obstacleAhead(distance,lane){const pose=trackPose(Math.min(trackLength,distance),lane),point=new THREE.Vector3(pose.x,pose.y+1,pose.z);for(const object of roadObstacles){if(!object.visible)continue;const bounds=new THREE.Box3().setFromObject(object);bounds.expandByScalar(-.35);if(bounds.distanceToPoint(point)<2.8)return true;}return false;}
const osmRoadMaterials={main:new THREE.MeshStandardMaterial({color:'#34383b',roughness:.92}),minor:new THREE.MeshStandardMaterial({color:'#55534c',roughness:.96}),sidewalk:new THREE.MeshStandardMaterial({color:'#c8bfae',roughness:1})};
const osmBuildingMaterials=['#c7a77d','#d9c39b','#b7a68b','#c78e72','#b6c29c','#8c9189'].map(color=>new THREE.MeshStandardMaterial({color,roughness:.9}));
const osmRoadSegments=[],osmBuildingObjects=[];
function osmProjection(lat,lon,bounds){const metersPerLon=111320*Math.cos((bounds.minLat+bounds.maxLat)*Math.PI/360);return new THREE.Vector2((lon-(bounds.minLon+bounds.maxLon)/2)*metersPerLon*.35,-(lat-(bounds.minLat+bounds.maxLat)/2)*111320*.65);}
function addOsmRoad(points,highway){if(points.length<2)return;const material=['secondary','tertiary','primary'].includes(highway)?osmRoadMaterials.main:osmRoadMaterials.minor;const width=['secondary','tertiary'].includes(highway)?2.2:1.25;for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.y-a.y,len=Math.hypot(dx,dz),midX=(a.x+b.x)/2;if(len<.1)continue;osmRoadSegments.push({a:a.clone(),b:b.clone(),width});if(Math.min(a.x,b.x)<22&&Math.max(a.x,b.x)>-22)continue;const segment=box(width,.045,len,material,midX,.015,(a.y+b.y)/2,osmContext);segment.rotation.y=Math.atan2(dx,dz);}}
function addOsmBuilding(points,index){if(points.length<3)return;let minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x));const minZ=Math.min(...points.map(p=>p.y)),maxZ=Math.max(...points.map(p=>p.y));if(minX<22&&maxX>-22){const shift=(minX+maxX)/2>=0?22-minX:-22-maxX;minX+=shift;maxX+=shift;}const width=Math.max(1.2,maxX-minX),depth=Math.max(1.2,maxZ-minZ),height=1.8+(index%5)*.7;const building=box(width,height,depth,osmBuildingMaterials[index%osmBuildingMaterials.length],(minX+maxX)/2,height/2,(minZ+maxZ)/2,osmContext);building.userData.osmBuilding=true;const roof=box(width+.12,.08,depth+.12,mats.curbWhite,(minX+maxX)/2,height+.04,(minZ+maxZ)/2,osmContext);roof.userData.osmBuilding=true;osmBuildingObjects.push({building,roof});}

function removeBuildingsOverOsmRoads(){for(const pair of osmBuildingObjects){const bounds=new THREE.Box3().setFromObject(pair.building);bounds.min.z-=osmContext.position.z;bounds.max.z-=osmContext.position.z;const centerY=bounds.getCenter(new THREE.Vector3()).y;let overlaps=false;for(const road of osmRoadSegments){const roadBounds=bounds.clone().expandByScalar(road.width*.5+.2),steps=Math.max(1,Math.ceil(road.a.distanceTo(road.b)));for(let step=0;step<=steps;step++){const t=step/steps,x=road.a.x+(road.b.x-road.a.x)*t,z=road.a.y+(road.b.y-road.a.y)*t;if(roadBounds.containsPoint(new THREE.Vector3(x,centerY,z))){overlaps=true;break;}}if(overlaps)break;}pair.building.visible=!overlaps;pair.roof.visible=!overlaps;}}
let osmRouteLocal=[];
function removeOsmBuildingsFromRoute(){for(const object of osmContext.children){if(!object.userData.osmBuilding)continue;const p=new THREE.Vector2(object.position.x,object.position.z);let nearest=Infinity;for(let i=1;i<osmRouteLocal.length;i++){const a=osmRouteLocal[i-1],b=osmRouteLocal[i],ab=b.clone().sub(a),t=Math.max(0,Math.min(1,p.clone().sub(a).dot(ab)/Math.max(.001,ab.lengthSq()))),q=a.clone().addScaledVector(ab,t);nearest=Math.min(nearest,p.distanceTo(q));}object.visible=nearest>23;}}
async function loadOsmContext(){try{const xml=await fetch('./map.osm').then(response=>{if(!response.ok)throw new Error(`map.osm ${response.status}`);return response.text();});const doc=new DOMParser().parseFromString(xml,'application/xml'),boundsNode=doc.querySelector('bounds');if(!boundsNode)throw new Error('OSM bounds missing');const bounds={minLat:+boundsNode.getAttribute('minlat'),minLon:+boundsNode.getAttribute('minlon'),maxLat:+boundsNode.getAttribute('maxlat'),maxLon:+boundsNode.getAttribute('maxlon')},nodes=new Map();doc.querySelectorAll('node').forEach(node=>nodes.set(node.getAttribute('id'),osmProjection(+node.getAttribute('lat'),+node.getAttribute('lon'),bounds)));let buildingIndex=0;const ways=[];doc.querySelectorAll('way').forEach(way=>{const tags={};way.querySelectorAll(':scope > tag').forEach(tag=>tags[tag.getAttribute('k')]=tag.getAttribute('v'));const refs=[...way.querySelectorAll(':scope > nd')].map(nd=>nd.getAttribute('ref')).filter(ref=>nodes.has(ref));const points=refs.map(ref=>nodes.get(ref));ways.push({tags,refs,points});if(tags.building)addOsmBuilding(points,buildingIndex++);if(tags.highway)addOsmRoad(points,tags.highway);});
  const graph=new Map(),ignoredHighways=new Set(['footway','path','steps','pedestrian','cycleway','corridor','construction']);for(const way of ways){if(!way.tags.highway||ignoredHighways.has(way.tags.highway)||way.refs.length<2)continue;for(let i=1;i<way.refs.length;i++){const a=way.refs[i-1],b=way.refs[i],pa=nodes.get(a),pb=nodes.get(b),weight=pa.distanceTo(pb);if(!graph.has(a))graph.set(a,[]);if(!graph.has(b))graph.set(b,[]);graph.get(a).push({to:b,weight});graph.get(b).push({to:a,weight});}}
  function farthestFrom(start){const distances=new Map([[start,0]]),previous=new Map(),queue=[[0,start]];while(queue.length){queue.sort((a,b)=>a[0]-b[0]);const [distance,node]=queue.shift();if(distance!==distances.get(node))continue;for(const edge of graph.get(node)||[]){const next=distance+edge.weight;if(next<(distances.get(edge.to)??Infinity)){distances.set(edge.to,next);previous.set(edge.to,node);queue.push([next,edge.to]);}}}let farthest=start;for(const [node,distance] of distances)if(distance>distances.get(farthest))farthest=node;return{farthest,distances,previous};}
  let route=[];if(graph.size){const first=graph.keys().next().value,endA=farthestFrom(first).farthest,result=farthestFrom(endA),endB=result.farthest;for(let node=endB;node!=null;node=result.previous.get(node))route.push(nodes.get(node));route.reverse();}
  if(route.length>4){osmRouteLocal=route.map(point=>new THREE.Vector2(point.x,point.y));createF1Circuit();buildTrack();rebuildSideBarricades();removeBuildingsOverOsmRoads();removeOsmBuildingsFromRoute();removeRoadsideObstaclesFromTrack();rebuildRoutePickups();positionCarsOnTrack();}console.info(`Loaded OSM context: ${nodes.size} nodes, ${buildingIndex} buildings, ${route.length} OSM route points, ${Math.round(trackLength)}m five-lap F1 circuit`);}catch(error){console.warn('OSM context unavailable; keeping the stylized district.',error);}}
loadOsmContext();
// Route pickups are created after the real OSM route has been assembled.
// Glowing road pickups like the blue speed chevrons and gold bolt in the image.
const pickups=[];
function addPickup(lane,distance,kind){const pose=trackPose(distance,lane),isNitro=kind==='nitro',color=isNitro?'#ffd22c':'#00bfff',emissive=isNitro?'#ffae00':'#00aaff',g=new THREE.Group();g.position.set(pose.x,pose.y+.2,pose.z);g.rotation.y=pose.angle;g.userData={lane,kind,distance,collected:false};trackRoot.add(g);const glowMat=new THREE.MeshStandardMaterial({color,emissive,emissiveIntensity:1.8,roughness:.25});const ring=new THREE.Mesh(new THREE.TorusGeometry(2.3,.16,8,40),glowMat);ring.rotation.x=-Math.PI/2;ring.position.y=.15;g.add(ring);if(kind==='boost'){for(let i=0;i<2;i++){const arrow=new THREE.Mesh(new THREE.ConeGeometry(1.1,2.4,3),glowMat);arrow.rotation.x=Math.PI/2;arrow.position.set(0,1.8+i*1.65,0);g.add(arrow);}}else{const shape=new THREE.Shape();shape.moveTo(-.3,2.5);shape.lineTo(1.1,.2);shape.lineTo(.25,.2);shape.lineTo(.75,-2.5);shape.lineTo(-1.1,.1);shape.lineTo(-.25,.1);shape.closePath();const bolt=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.45,bevelEnabled:true,bevelThickness:.08,bevelSize:.08,bevelSegments:1}),glowMat);bolt.position.y=2.2;g.add(bolt);}pickups.push(g);}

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
    for(const z of [-1.65,1.62]){const wheelGroup=new THREE.Group();wheelGroup.position.set(side*1.2,.43,z);const tire=new THREE.Mesh(new THREE.CylinderGeometry(.43,.43,.29,28),mats.tire);tire.rotation.z=Math.PI/2;wheelGroup.add(tire);const rim=new THREE.Mesh(new THREE.CylinderGeometry(.245,.245,.31,20),rimMat);rim.rotation.z=Math.PI/2;wheelGroup.add(rim);const hub=new THREE.Mesh(new THREE.CylinderGeometry(.08,.08,.325,12),mats.metal);hub.rotation.z=Math.PI/2;wheelGroup.add(hub);car.add(wheelGroup);car.userData.wheels.push({pivot:wheelGroup,radius:.43,front:z<0});}
    const sideSkirt=new THREE.Mesh(new THREE.BoxGeometry(.16,.22,2.7),mats.metal);sideSkirt.position.set(side*1.16,.47,.05);car.add(sideSkirt);}
  const bumper=new THREE.Mesh(new THREE.BoxGeometry(2.15,.2,.18),mats.metal);bumper.position.set(0,.48,2.7);car.add(bumper);
  if(withLights){for(const x of [-.86,.86]){const taillight=new THREE.Mesh(new THREE.BoxGeometry(.82,.14,.07),new THREE.MeshPhysicalMaterial({color:'#ff1745',emissive:'#fa0028',emissiveIntensity:3.1,clearcoat:1}));taillight.position.set(x,.86,2.74);car.add(taillight);}for(const x of [-.56,.56]){const exhaust=new THREE.Mesh(new THREE.CylinderGeometry(.12,.14,.2,12),mats.metal);exhaust.rotation.x=Math.PI/2;exhaust.position.set(x,.43,2.82);car.add(exhaust);}const spoiler=new THREE.Mesh(new THREE.BoxGeometry(1.75,.09,.2),accentMat);spoiler.position.set(0,1.18,2.28);car.add(spoiler);}
  car.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});return car;}
const playerCar=makeCar(mats.blue,mats.blueLight,true);playerCar.scale.setScalar(1);playerCar.position.set(lanes[1],0,startZ);scene.add(playerCar);
const opponentCar=makeCar(mats.red,mats.red,true);opponentCar.scale.setScalar(1);opponentCar.position.set(lanes[2],0,startZ-65);scene.add(opponentCar);
let opponentLane=2,opponentLaneTimer=0;
function setCarToTrack(car,distance,lane){const pose=trackPose(distance,lane);car.position.set(pose.x,pose.y+(car.userData.groundOffset||.12),pose.z);car.rotation.x=pose.pitch;car.rotation.y=pose.angle;}
function rebuildRoutePickups(){for(const pickup of pickups)pickup.visible=false;pickups.length=0;const placements=raceMode==='nitro'?Array.from({length:20},(_,index)=>[(.06+index*.045)%1,index%4===0||index%4===3?0:1,'nitro']):[[.28,0,'boost'],[.42,1,'nitro'],[.58,0,'boost'],[.73,1,'nitro'],[.88,0,'boost']];for(const [fraction,lane,kind] of placements)addPickup(lane,trackLength*fraction,kind);}
function positionCarsOnTrack(){playerDistance=0;setCarToTrack(playerCar,0,1);setCarToTrack(opponentCar,Math.min(trackLength-12,65),2);}
let turboFx=null;
function createTurboFx(parent){
  const root=new THREE.Group();root.visible=false;root.renderOrder=20;parent.add(root);
  const exhaustXs=parent.userData.exhaustXs||[-.72,.72],exhaustY=parent.userData.exhaustY||.43,exhaustZ=parent.userData.exhaustZ||3.84;
  const exhaustMetal=new THREE.MeshStandardMaterial({color:'#89949c',metalness:.92,roughness:.22}),exhaustInterior=new THREE.MeshBasicMaterial({color:'#101820'});
  if(!parent.userData.useModelExhaust)for(const x of exhaustXs){const pipe=new THREE.Mesh(new THREE.CylinderGeometry(.15,.17,.38,18),exhaustMetal);pipe.rotation.x=Math.PI/2;pipe.position.set(x,exhaustY,exhaustZ-.12);parent.add(pipe);const rim=new THREE.Mesh(new THREE.TorusGeometry(.145,.04,8,20),exhaustMetal);rim.position.set(x,exhaustY,exhaustZ+.075);parent.add(rim);const opening=new THREE.Mesh(new THREE.CircleGeometry(.12,18),exhaustInterior);opening.position.set(x,exhaustY,exhaustZ+.08);parent.add(opening);}
  const plumes=[];
  for(let index=0;index<exhaustXs.length;index++){
    const plume=new THREE.Group();plume.position.set(exhaustXs[index],exhaustY,exhaustZ+.1);root.add(plume);
    const layers=[];
    for(const [radius,length,color,opacity] of [[.43,3.8,'#15aaff',.34],[.29,3.05,'#22d9ff',.62],[.145,2.2,'#d9fbff',.94]]){const material=new THREE.MeshBasicMaterial({color,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,side:THREE.DoubleSide});const jet=new THREE.Mesh(new THREE.ConeGeometry(radius,length,16),material);jet.rotation.x=Math.PI/2;jet.position.z=length*.5;plume.add(jet);layers.push({mesh:jet,material,opacity,length});}
    const glow=new THREE.PointLight(0x2bcfff,0,7);glow.position.z=.2;plume.add(glow);plumes.push({layers,glow,phase:index*1.7});
  }
  return{root,plumes};
}
function updateTurboFx(now,dt,strength){if(!turboFx)return;const power=clamp(Math.max(strength,accelerating?.22:0),0,1);turboFx.root.visible=power>.015;if(!turboFx.root.visible)return;for(const plume of turboFx.plumes){const pulse=.92+Math.sin(now*.045+plume.phase)*.08;for(let i=0;i<plume.layers.length;i++){const layer=plume.layers[i];layer.mesh.scale.y=pulse*power;layer.material.opacity=layer.opacity*power;}plume.glow.intensity=(3.2+Math.sin(now*.05+plume.phase)*1.2)*power;}}
function installConceptCar(parent,source,color,isPlayer=true){
  const isBlue=color==='blue',primaryColors={blue:'#087ce9',red:'#e63348',green:'#2fa85b',orange:'#f07822',purple:'#8f4bd6'},secondaryColors={blue:'#064a9b',red:'#951c30',green:'#17683b',orange:'#a83b12',purple:'#57258f'},primaryColor=primaryColors[color]||primaryColors.blue,secondaryColor=secondaryColors[color]||secondaryColors.blue,model=source.clone(true),wheelGroups=[];model.rotation.y=Math.PI;
  model.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;if(object.material){const original=Array.isArray(object.material)?object.material:[object.material];const updated=original.map(material=>{const copy=material.clone(),name=(copy.name||'').toLowerCase();if(name.includes('paint 1')){copy.color.set(primaryColor);copy.metalness=.18;copy.roughness=.27;copy.clearcoat=.72;}else if(name.includes('paint 2')){copy.color.set(secondaryColor);copy.metalness=.16;copy.roughness=.31;copy.clearcoat=.55;}else if(isBlue&&name.includes('carmine'))copy.color.set('#172b42');return copy;});object.material=Array.isArray(object.material)?updated:updated[0];}}if(/^Wheel(Front|Rear)[LR]$/.test(object.name))wheelGroups.push(object);});
  const scale=isPlayer?1.75:1.4,wheelData=[];model.updateMatrixWorld(true);
  for(const wheelGroup of wheelGroups){
    // Brake pads stay fixed; only the tire, rim, and brake disc roll with the wheel.
    for(const pad of wheelGroup.children.filter(child=>child.name.includes('BrakePad')))model.attach(pad);
    model.updateMatrixWorld(true);const wheelBounds=new THREE.Box3().setFromObject(wheelGroup),wheelSize=wheelBounds.getSize(new THREE.Vector3()),wheelCenter=wheelBounds.getCenter(new THREE.Vector3()),wheelParent=wheelGroup.parent,localCenter=wheelParent.worldToLocal(wheelCenter.clone());
    const pivot=new THREE.Group();pivot.position.copy(localCenter);wheelParent.add(pivot);model.updateMatrixWorld(true);pivot.attach(wheelGroup);
    wheelData.push({pivot,radius:Math.max(wheelSize.y,wheelSize.z)*.5*scale,front:wheelGroup.name.includes('Front')});
  }
  model.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(model),center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
  model.scale.setScalar(scale);model.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);parent.clear();parent.scale.setScalar(1);parent.add(model);parent.userData.wheels=wheelData;parent.userData.useModelExhaust=false;
  model.updateMatrixWorld(true);const wheelBounds=new THREE.Box3();for(const wheel of wheelData)wheelBounds.expandByObject(wheel.pivot);parent.userData.groundOffset=-wheelBounds.min.y+.04;parent.userData.exhaustXs=[-.72,.72];parent.userData.exhaustY=.43;parent.userData.exhaustZ=3.84;
  console.info(`Loaded detailed ${color} sports car`,size.toArray());
}
function showGaragePreview(color){
  if(!conceptCarSource)return;
  const materials=new Set();
  garagePreviewRoot.traverse(object=>{
    if(object.isMesh)for(const material of [object.material].flat())materials.add(material);
  });
  materials.forEach(material=>material.dispose());
  garagePreviewRoot.clear();
  const holder=new THREE.Group();
  installConceptCar(holder,conceptCarSource,color,true);
  garagePreviewBounds=new THREE.Box3().setFromObject(holder);
  garagePreviewRoot.add(holder);
  garagePreviewRoot.rotation.y=0;
  resizeTurntable(garagePreviewRenderer,garagePreviewCamera,garagePreviewBounds);
}
function installShowroomCar(parent,car){
  const model=car.model.clone(true);
  model.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}});
  parent.clear();parent.scale.setScalar(1);parent.add(model);
  Object.assign(parent.userData,{wheels:[],groundOffset:.04,exhaustXs:[-.72,.72],exhaustY:.43,exhaustZ:car.bounds.max.z-.1,useModelExhaust:true});
}
function updateShowroomSelection(){
  const equipped=showroomCars[selectedCar]?.name||'Garage GT';
  byId('showroomEquipped').textContent=`${equipped} equipped`;
  startRaceButtons.forEach(button=>{button.disabled=Boolean(pendingShowroomCar);});
  document.querySelectorAll('[data-preview-car]').forEach(card=>{
    const key=card.dataset.previewCar;
    card.classList.toggle('selected',key===previewSelectedCar);
    card.setAttribute('aria-pressed',String(key===previewSelectedCar));
    card.querySelector('b').textContent=showroomCars[key].locked?'PREVIEW ONLY':key===selectedCar?'EQUIPPED':key===pendingShowroomCar?'LOADING':'USE CAR';
  });
}
function showPreviewCar(key){
  const car=showroomCars[key],feedback=byId('previewFeedback');
  if(previewRoot.children[0]!==car.model){
    previewRoot.clear();
    if(car.model)previewRoot.add(car.model);
    previewRoot.rotation.y=0;
  }
  byId('previewCarStatus').textContent=car.name;
  feedback.hidden=Boolean(car.model);
  feedback.textContent=car.error?'Model unavailable. Select this car again to retry.':`Loading ${car.name}…`;
  if(car.model)resizeTurntable(previewRenderer,previewCamera,car.bounds);
  updateShowroomSelection();
}
const showroomLoader=new GLTFLoader();
function loadShowroomCar(key){
  const car=showroomCars[key];
  if(car.model)return Promise.resolve(car.model);
  if(car.request)return car.request;
  car.error=false;
  car.request=showroomLoader.loadAsync(`./${car.file}`).then(gltf=>{
    const model=buildShowroomModel(gltf.scene,car);
    car.bounds=new THREE.Box3().setFromObject(model);
    car.model=model;
    if(pendingShowroomCar===key){
      selectedCar=key;
      pendingShowroomCar=null;
    }
    if(previewSelectedCar===key)showPreviewCar(key);
  }).catch(error=>{
    car.error=true;
    if(pendingShowroomCar===key)pendingShowroomCar=null;
    if(previewSelectedCar===key)showPreviewCar(key);
    console.warn(`Showroom asset unavailable: ${car.file}`,error);
  }).finally(()=>{car.request=null;});
  return car.request;
}
function selectShowroomCar(key){
  const car=showroomCars[key];
  previewSelectedCar=key;
  pendingShowroomCar=car.locked||car.model?null:key;
  if(!car.locked&&car.model)selectedCar=key;
  loadShowroomCar(key);
  showPreviewCar(key);
}
new GLTFLoader().load('./assets/models/car-concept.glb',gltf=>{
  conceptCarSource=gltf.scene;
  const garageSelected=!showroomCars[selectedCar];
  if(garageSelected){
    installConceptCar(playerCar,conceptCarSource,selectedCar,true);
    turboFx=createTurboFx(playerCar);
  }
  showGaragePreview(garageSelected?selectedCar:'blue');
  installConceptCar(opponentCar,conceptCarSource,'red',false);
},undefined,error=>{
  console.error('Could not load detailed car model; using procedural fallback.',error);
  if(!turboFx)turboFx=createTurboFx(playerCar);
});

// Fixed chase-style view, close to the supplied third-person composition.
function resizeTurntable(viewRenderer,viewCamera,bounds){
  const {clientWidth:width,clientHeight:height}=viewRenderer.domElement;
  if(!width||!height)return;
  viewRenderer.setSize(width,height,false);
  if(bounds)frameTurntable(viewCamera,bounds,width/height,menuTab==='home' ? .87 : .96);
  else{viewCamera.aspect=width/height;viewCamera.updateProjectionMatrix();}
}
function resize(){
  const rect=frame.getBoundingClientRect();renderer.setSize(rect.width,rect.height,false);camera.aspect=rect.width/rect.height;camera.updateProjectionMatrix();
  if(menuTab==='cars')resizeTurntable(previewRenderer,previewCamera,showroomCars[previewSelectedCar].bounds);
  if(menuTab==='home'||menuTab==='garage')resizeTurntable(garagePreviewRenderer,garagePreviewCamera,garagePreviewBounds);
  if(menuTab==='weather')resizeTurntable(weatherPreviewRenderer,weatherPreviewCamera);
}
function setMessage(text,duration=2200){const message=byId('raceMessage');message.textContent=text;message.classList.add('show');clearTimeout(messageTimer);messageTimer=setTimeout(()=>message.classList.remove('show'),duration);}
function selectMenuCar(color){pendingShowroomCar=null;selectedCar=color;updateShowroomSelection();document.querySelectorAll('.car-card[data-car]').forEach(card=>{card.classList.toggle('selected',card.dataset.car===color);const action=card.querySelector('b');if(action)action.textContent=card.dataset.car===color?'SELECTED':'USE CAR';});if(conceptCarSource){if(turboFx?.root)turboFx.root.remove();installConceptCar(playerCar,conceptCarSource,color,true);turboFx=createTurboFx(playerCar);showGaragePreview(color);}const carNames={blue:'Ocean GT',red:'Sunset GT',green:'Emerald GT',orange:'Orange GT',purple:'Purple GT'};setMessage(`${carNames[color]||'Car'} selected.`,1400);}
function beginRace(){
  if(!menuOpen||pendingShowroomCar)return;
  const car=showroomCars[selectedCar];
  if(car?.model&&!car.locked){
    installShowroomCar(playerCar,car);
    turboFx=createTurboFx(playerCar);
  }
  positionCarsOnTrack();
  updateChaseCamera(1);
  menuOpen=false;gameStarted=true;
  document.body.classList.remove('menu-open');
  byId('homeMenu').classList.add('hidden');
  byId('homeMenu').inert=true;
  resize();
  setMessage('Grid ready — hold Space to accelerate.');
}
function openMenuTab(tab){
  menuTab=tab;
  const menuShell=document.querySelector('.menu-shell');
  menuShell.classList.toggle('non-home',tab!=='home');
  menuShell.classList.toggle('cars-focus',tab==='cars');
  menuShell.classList.toggle('garage-focus',tab==='garage');
  document.querySelectorAll('.menu-tab').forEach(button=>{
    const active=button.dataset.menuTab===tab;
    button.classList.toggle('active',active);
    if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  });
  document.querySelectorAll('.menu-panel').forEach(panel=>panel.classList.toggle('active',panel.dataset.menuPanel===tab));
  document.querySelector('.menu-panel-wrap').scrollTop=0;
  if(tab==='home')byId('homeShowcase').append(garagePreviewCanvas);
  if(tab==='garage')previewGarageStage.prepend(garagePreviewCanvas);
  if(tab==='cars'){
    if(!showroomCars[previewSelectedCar].error)loadShowroomCar(previewSelectedCar);
    showPreviewCar(previewSelectedCar);
  }
  resize();
}
function selectEvent(mode){raceMode=mode;activeLapCount=mode==='nitro'?3:LAP_COUNT;byId('homeEventName').textContent=mode==='nitro'?'Nitro Run':'Coastal Sprint';byId('homeEventDetails').textContent=mode==='nitro'?'3 laps · chain nitro pickups':`${LAP_COUNT} laps · ${GOAL.toLocaleString('en-US')} m circuit`;timeLeft=RACE_SECONDS*activeLapCount;nitroChain=0;lastNitroCollect=0;nitroBoostLevel=1;document.querySelectorAll('.event-card[data-event]').forEach(card=>card.classList.toggle('selected',card.dataset.event===mode));rebuildRoutePickups();updateHud();setMessage(mode==='nitro'?'Nitro Run selected — chain 2 or 3 nitros for super boost!':'Coastal Sprint selected.',1800);}
function formatRaceTime(seconds){const total=Math.max(0,Math.ceil(seconds)),minutes=Math.floor(total/60),remaining=total%60;return `${String(minutes).padStart(2,'0')}:${String(remaining).padStart(2,'0')}`;}
function recordLapTime(){if(lapElapsed<=0)return;if(!bestLapTime||lapElapsed<bestLapTime){bestLapTime=lapElapsed;localStorage.setItem('beachside-best-lap',String(bestLapTime));setMessage(`🏆 New best lap: ${formatRaceTime(bestLapTime)}`);}}
function updateHud(){const distance=clamp(playerDistance,0,GOAL),boost=getNitroStrength(performance.now());byId('distance').innerHTML=`${Math.floor(distance)} <i>/ ${GOAL}</i>`;byId('lapStatus').textContent=`LAP ${Math.min(activeLapCount,completedLaps+1)} / ${activeLapCount}`;byId('lapTime').textContent=`LAP ${formatRaceTime(lapElapsed)}`;byId('bestLap').textContent=bestLapTime?`BEST ${formatRaceTime(bestLapTime)}`:'BEST --:--';byId('boostFill').style.width=`${Math.round(boost*100)}%`;byId('boostLabel').textContent=boost>.12?'NITRO ACTIVE':accelerating?'BOOST READY':'BOOST READY';byId('laneStatus').textContent=`LANE ${currentLane+1}`;byId('laneLeft').classList.toggle('active',currentLane===0);byId('laneRight').classList.toggle('active',currentLane===1);byId('driverStatus').textContent=finished?(raceMode==='nitro'?'Nitro Run complete!':'5-lap finish reached!'):paused?'Race paused — press P or Resume':running?`${raceMode==='nitro'?'NITRO RUN':'COASTAL CUP'} · Lap ${completedLaps+1}/${activeLapCount} · ${Math.round(speed*3.6)} km/h · ${nitroChain>1?`CHAIN x${nitroChain}`:boost>.12?'TURBO':braking?'braking':accelerating?'accelerating':'coasting'}`:'Ready at the starting line';}
function changeLane(lane){if(lane<0||lane>1||lane===currentLane)return;currentLane=lane;targetLane=lane;setMessage(`Moving to lane ${lane+1} — collect the glowing pickups!`);updateHud();}
function activateNitro(now,duration,power=1){if(now>=nitroUntil){nitroStartedAt=now;nitroBoostLevel=power;}else nitroBoostLevel=Math.max(nitroBoostLevel,power);nitroUntil=Math.max(nitroUntil,now+duration);}
function getNitroStrength(now){if(now>=nitroUntil){nitroBoostLevel=1;return 0;}const fadeIn=clamp((now-nitroStartedAt)/320,0,1),fadeOut=clamp((nitroUntil-now)/620,0,1);return fadeIn*fadeOut*nitroBoostLevel;}
function dampValue(current,target,lambda,dt){return current+(target-current)*(1-Math.exp(-lambda*dt));}
function dampAngle(current,target,lambda,dt){const delta=Math.atan2(Math.sin(target-current),Math.cos(target-current));return current+delta*(1-Math.exp(-lambda*dt));}
function collectPickups(now){for(const pickup of pickups){if(pickup.userData.collected)continue;pickup.rotation.y+=.012;const lanePose=trackPose(pickup.userData.distance,pickup.userData.lane);pickup.position.y=lanePose.y+.2+Math.sin(now*.003+pickup.userData.distance)*.3;const pickupWindow=raceMode==='nitro'?8:6,pickupRadius=6,sameNitroLane=raceMode!=='nitro'||pickup.userData.lane===currentLane;if(Math.abs(playerDistance-pickup.userData.distance)<pickupWindow&&sameNitroLane&&Math.hypot(playerCar.position.x-lanePose.x,playerCar.position.z-lanePose.z)<pickupRadius){pickup.userData.collected=true;pickup.visible=false;if(raceMode==='nitro'&&pickup.userData.kind==='nitro'){if(now-lastNitroCollect>3000)nitroChain=0;lastNitroCollect=now;if(nitroChain>=3){nitroChain=0;setMessage('⛔ Chain limit reached — this nitro is not valid.');}else{nitroChain++;const power=nitroChain>=3?1.6:nitroChain===2?1.35:1.1,duration=nitroChain>=3?5200:nitroChain===2?3600:2800,targetSpeed=nitroChain>=3?100:nitroChain===2?78:65;speed=Math.max(speed,targetSpeed);activateNitro(now,duration,power);setMessage(nitroChain>=3?'🔥 OVERDRIVE x3 — maximum speed!':nitroChain===2?'⚡ SUPER NITRO x2 — speed increased!':'⚡ Nitro chain started — catch the next one within 3 seconds!');}}else if(pickup.userData.kind==='boost'){speed=Math.min(MAX_SPEED*1.65,speed+12);activateNitro(now,1450);setMessage('⚡ Turbo boost collected!');}else{activateNitro(now,4200);setMessage('⚡ Nitro engaged — turbo boost active!');}updateHud();}}}
function startDriving(){if(menuOpen||!gameStarted||finished)return;braking=false;accelerating=true;speed=Math.max(speed,8);if(!running){running=true;setMessage('Use ↑ / Space to accelerate, ↓ to brake, and ← / → to change lanes.');}byId('driveButton').classList.add('pressed');updateHud();}
function stopDriving(){accelerating=false;byId('driveButton').classList.remove('pressed');}
function togglePause(){if(finished||!running)return;paused=!paused;stopDriving();byId('pauseButton').textContent=paused?'RESUME':'PAUSE';setMessage(paused?'Race paused — press P or Resume to continue.':'Race resumed — hold Space to accelerate.');updateHud();}
function startBraking(){braking=true;accelerating=false;byId('driveButton').classList.remove('pressed');updateHud();}
function stopBraking(){braking=false;updateHud();}
function finishRace(){running=false;finished=true;accelerating=false;braking=false;speed=0;stopDriving();completedLaps=activeLapCount;byId('driveButton').disabled=true;byId('driveButton').textContent='FINISHED';setMessage(raceMode==='nitro'?'🔥 Nitro Run complete — overdrive champion!':'🏁 Five laps complete — F1 finish!');updateHud();}
function resetRace(){running=false;finished=false;paused=false;accelerating=false;braking=false;speed=0;playerDistance=0;completedLaps=0;lapElapsed=0;hudAccumulator=0;timeLeft=RACE_SECONDS*activeLapCount;currentLane=1;targetLane=1;opponentLane=2;opponentLaneTimer=0;nitroStartedAt=0;nitroUntil=0;nitroChain=0;lastNitroCollect=0;nitroBoostLevel=1;positionCarsOnTrack();for(const pickup of pickups){pickup.userData.collected=false;pickup.visible=true;}byId('driveButton').disabled=false;byId('driveButton').innerHTML='ACCELERATE <kbd>SPACE</kbd>';byId('pauseButton').textContent='PAUSE';setMessage(raceMode==='nitro'?'Hold Accelerate and chain nitros for overdrive!':'Hold Accelerate or Space. Complete five laps and use ← / → to change lanes.');updateHud();}
function drawTurntable(viewRenderer,viewScene,viewCamera,root,shadow,bounds){
  shadow.rotation.y=root.rotation.y;
  shadow.scale.set((bounds.max.x-bounds.min.x)*1.5,1,(bounds.max.z-bounds.min.z)*1.25);
  viewRenderer.render(viewScene,viewCamera);
}
function renderMenuPreview(dt){
  if(menuTab==='cars'&&previewRoot.children.length){
    if(!previewDragging&&!reducedMotion.matches)previewRoot.rotation.y+=dt*.35;
    drawTurntable(previewRenderer,previewScene,previewCamera,previewRoot,previewShadow,showroomCars[previewSelectedCar].bounds);
  }else if((menuTab==='home'||menuTab==='garage')&&garagePreviewBounds){
    if(!garagePreviewDragging&&!reducedMotion.matches)garagePreviewRoot.rotation.y+=dt*.28;
    drawTurntable(garagePreviewRenderer,garagePreviewScene,garagePreviewCamera,garagePreviewRoot,garageShadow,garagePreviewBounds);
  }else if(menuTab==='weather'){
    if(weatherPreviewParticles.visible&&!reducedMotion.matches){
      const positions=weatherPreviewParticleGeometry.attributes.position;
      for(let i=1;i<positions.array.length;i+=3){
        positions.array[i]-=dt*3.5;
        if(positions.array[i]<0)positions.array[i]=15;
      }
      positions.needsUpdate=true;
    }
    weatherPreviewRenderer.render(weatherPreviewScene,weatherPreviewCamera);
  }
}
function updateChaseCamera(dt){
  cameraForward.set(-Math.sin(playerCar.rotation.y),0,-Math.cos(playerCar.rotation.y));
  // Leave enough space below the bumper for the driving HUD.
  cameraTarget.set(playerCar.position.x,playerCar.position.y+.25,playerCar.position.z).addScaledVector(cameraForward,5.2);
  cameraPosition.set(playerCar.position.x,playerCar.position.y+5,playerCar.position.z).addScaledVector(cameraForward,-12.7);
  camera.position.lerp(cameraPosition,1-Math.exp(-8*dt));
  cameraLookMatrix.lookAt(camera.position,cameraTarget,camera.up);
  cameraDesiredQuaternion.setFromRotationMatrix(cameraLookMatrix);
  camera.quaternion.slerp(cameraDesiredQuaternion,1-Math.exp(-10*dt));
  skyDome.position.copy(camera.position);
}
function frameLoop(now){
  const dt=lastFrame?Math.min((now-lastFrame)/1000,.2):0;lastFrame=now;
  requestAnimationFrame(frameLoop);
  if(menuOpen){renderMenuPreview(dt);return;}
  if(raceMode==='nitro'&&nitroChain&&now-lastNitroCollect>3000)nitroChain=0;
  if(running&&!finished&&!paused){
    lapElapsed+=dt;const boostStrength=getNitroStrength(now),maxSpeed=MAX_SPEED*(1+.65*boostStrength);
    if(braking)speed=Math.max(0,speed-DRAG*2.8*dt);else if(speed>maxSpeed)speed=Math.max(maxSpeed,speed-DRAG*1.8*dt);else speed=accelerating?Math.min(maxSpeed,speed+ACCELERATION*(1+.35*boostStrength)*dt):Math.max(0,speed-DRAG*dt);
    const nextDistance=Math.min(trackLength,playerDistance+speed*dt);playerDistance=nextDistance;if(playerDistance>=trackLength){recordLapTime();lapElapsed=0;if(completedLaps>=activeLapCount-1){playerDistance=trackLength;finishRace();}else{playerDistance-=trackLength;completedLaps++;for(const pickup of pickups){pickup.userData.collected=false;pickup.visible=true;}setMessage(raceMode==='nitro'?`Nitro lap ${completedLaps+1} of ${activeLapCount} — keep the chain alive!`:`Lap ${completedLaps+1} of ${activeLapCount} — keep pushing!`);}}const playerPose=trackPose(playerDistance,targetLane),followAlpha=1-Math.exp(-10*dt);playerCar.position.x+=(playerPose.x-playerCar.position.x)*followAlpha;playerCar.position.z+=(playerPose.z-playerCar.position.z)*followAlpha;playerCar.position.y=playerPose.y+(playerCar.userData.groundOffset||.12)+Math.sin(now*.012)*.035*(speed/MAX_SPEED);playerCar.rotation.x=dampValue(playerCar.rotation.x,playerPose.pitch,10,dt);playerCar.rotation.y=dampAngle(playerCar.rotation.y,playerPose.angle,12,dt);
    for(const wheel of playerCar.userData.wheels)if(!wheel.front)wheel.pivot.rotation.x=(wheel.pivot.rotation.x-speed*dt/wheel.radius)%(Math.PI*2);
    const opponentDistance=Math.min(trackLength-8,playerDistance+65);opponentLaneTimer-=dt;if(opponentLaneTimer<=0){opponentLane=opponentLane===2?3:2;opponentLaneTimer=5;}const opponentPose=trackPose(opponentDistance,opponentLane),opponentAlpha=1-Math.exp(-4*dt);opponentCar.position.x+=(opponentPose.x-opponentCar.position.x)*opponentAlpha;opponentCar.position.z+=(opponentPose.z-opponentCar.position.z)*opponentAlpha;opponentCar.position.y=opponentPose.y+(opponentCar.userData.groundOffset||.12);opponentCar.rotation.x=dampValue(opponentCar.rotation.x,opponentPose.pitch,8,dt);opponentCar.rotation.y=dampAngle(opponentCar.rotation.y,opponentPose.angle,8,dt);
    for(const wheel of opponentCar.userData.wheels)if(!wheel.front)wheel.pivot.rotation.x=(wheel.pivot.rotation.x-speed*dt/wheel.radius)%(Math.PI*2);
    collectPickups(now);timeLeft=Math.max(0,timeLeft-dt);
    if(finished){}else if(timeLeft<=0){running=false;stopDriving();speed=0;setMessage('Time is up — reset to race again.');updateHud();}
    hudAccumulator+=dt;if(running&&hudAccumulator>=.1){hudAccumulator=0;updateHud();}
  }else{const pose=trackPose(playerDistance,targetLane),idleAlpha=1-Math.exp(-10*dt);playerCar.position.x+=(pose.x-playerCar.position.x)*idleAlpha;playerCar.position.z+=(pose.z-playerCar.position.z)*idleAlpha;playerCar.position.y=pose.y+(playerCar.userData.groundOffset||.12);playerCar.rotation.x=dampValue(playerCar.rotation.x,pose.pitch,10,dt);playerCar.rotation.y=dampAngle(playerCar.rotation.y,pose.angle,12,dt);}
  const boostStrength=running&&!finished&&!paused?getNitroStrength(now):0;updateTurboFx(now,dt,boostStrength);
  const targetFov=56+8*boostStrength;if(Math.abs(camera.fov-targetFov)>.01){camera.fov=dampValue(camera.fov,targetFov,4,dt);camera.updateProjectionMatrix();}
  updateChaseCamera(dt);
  updateWeather(now,dt);
  renderer.render(scene,camera);
}

const driveButton=byId('driveButton');driveButton.addEventListener('pointerdown',event=>{if(event.button!==undefined&&event.button!==0)return;event.preventDefault();driveButton.setPointerCapture?.(event.pointerId);startDriving();});driveButton.addEventListener('pointerup',stopDriving);driveButton.addEventListener('pointercancel',stopDriving);driveButton.addEventListener('lostpointercapture',stopDriving);
byId('laneLeft').addEventListener('click',()=>changeLane(0));byId('laneRight').addEventListener('click',()=>changeLane(1));
byId('resetButton').addEventListener('click',resetRace);byId('pauseButton').addEventListener('click',togglePause);startRaceButtons.forEach(button=>button.addEventListener('click',beginRace));document.querySelectorAll('.menu-tab').forEach(button=>button.addEventListener('click',()=>openMenuTab(button.dataset.menuTab)));document.querySelectorAll('[data-menu-jump]').forEach(button=>button.addEventListener('click',()=>openMenuTab(button.dataset.menuJump)));document.querySelectorAll('.car-card[data-car]').forEach(card=>card.addEventListener('click',()=>selectMenuCar(card.dataset.car)));document.querySelectorAll('.event-card[data-event]').forEach(card=>card.addEventListener('click',()=>selectEvent(card.dataset.event)));document.querySelectorAll('.shop-card').forEach(card=>card.addEventListener('click',()=>setMessage('Shop item preview — earn coins by racing.',1400)));document.querySelectorAll('.weather-card').forEach(card=>card.addEventListener('click',()=>{applyWeather(card.dataset.weather);setMessage(`${card.dataset.weather==='snow'?'❄️ Snow':card.dataset.weather==='rain'?'🌧️ Rain':'🌅 Sunset'} weather selected.`,1400);}));document.querySelectorAll('.preview-car-choice').forEach(card=>card.addEventListener('click',()=>selectShowroomCar(card.dataset.previewCar)));previewCanvas.addEventListener('pointerdown',event=>{previewDragging=true;previewPointerX=event.clientX;previewCanvas.setPointerCapture?.(event.pointerId);});previewCanvas.addEventListener('pointermove',event=>{if(!previewDragging)return;previewRoot.rotation.y+=(event.clientX-previewPointerX)*.012;previewPointerX=event.clientX;});previewCanvas.addEventListener('pointerup',()=>{previewDragging=false;});previewCanvas.addEventListener('pointercancel',()=>{previewDragging=false;});garagePreviewCanvas.addEventListener('pointerdown',event=>{garagePreviewDragging=true;garagePreviewPointerX=event.clientX;garagePreviewCanvas.setPointerCapture?.(event.pointerId);});garagePreviewCanvas.addEventListener('pointermove',event=>{if(!garagePreviewDragging)return;garagePreviewRoot.rotation.y+=(event.clientX-garagePreviewPointerX)*.012;garagePreviewPointerX=event.clientX;});garagePreviewCanvas.addEventListener('pointerup',()=>{garagePreviewDragging=false;});garagePreviewCanvas.addEventListener('pointercancel',()=>{garagePreviewDragging=false;});
document.addEventListener('keydown',event=>{if(menuOpen)return;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.code))event.preventDefault();if((event.code==='Space'||event.code==='ArrowUp')&&!event.repeat)startDriving();if(event.code==='ArrowDown'&&!event.repeat)startBraking();if(event.key==='ArrowLeft'||event.key.toLowerCase()==='a')changeLane(0);if(event.key==='ArrowRight'||event.key.toLowerCase()==='d')changeLane(1);if(event.key.toLowerCase()==='p'&&!event.repeat)togglePause();if(event.key==='Enter'&&finished)resetRace();});document.addEventListener('keyup',event=>{if(event.code==='Space'||event.code==='ArrowUp')stopDriving();if(event.code==='ArrowDown')stopBraking();});window.addEventListener('blur',()=>{stopDriving();stopBraking();});window.addEventListener('resize',resize);
document.body.classList.add('menu-open');openMenuTab('home');updateShowroomSelection();updateHud();requestAnimationFrame(frameLoop);
