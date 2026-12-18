import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/examples/jsm/loaders/GLTFLoader.js';
import { TRACK_HALF_WIDTH, TOUR_SECONDS, TOUR_LABELS, CIRCUIT_SECTORS, createCoastalCircuit, createCorridorTest, sampleCircuit, buildCircuitSurface, buildCircuitScenery, tourView } from './race/circuit.js?v=island-v1';
import {createMinimap} from './ui/minimap.js?v=island-v1';
import {createPrecipitation} from './rendering/precipitation.js?v=1';
import {createContactShadow,createJet,createRaceLighting} from './rendering/race-look.js?v=island-v1';
import { buildShowroomModel, frameTurntable, showroomCars } from './cars/showroom.js?v=open-road-v1';
import {animateWheels,linkedWheels,resetWheels,rigWheel} from './cars/wheels.js?v=open-road-v1';

import {createRaceAudio} from './audio.js?v=showroom-revs-v1';
import {bindSettings,loadSettings} from './ui/settings.js?v=1';
import {awardCustomsCoins,bindCustoms,flames,loadCustoms,outfitFor,rewardFor,tuneFor} from './cars/shop.js?v=island-v1';
import {applyCustomsPaint} from './cars/customs-paint.js?v=studio-v1';
import {bindDuel,duelResults} from './online/multiplayer.js?v=open-road-v1';
import {DUEL_DELAY_MS,GRID_X,SYNC_BOOST_MS,addPeerSample,advanceDuelPose,carPowered,completedDuelLaps,nearbyDuelDistance,peerPose,resolveContact,stepSync,visibleRivalOffset} from './online/duel-sync.js?v=open-road-v1';
import {coastalPickups,createSoloRival,createSprintProfilePicker,soloRaceResult} from './race/rival.js?v=open-road-v1';
import {ROAD_MARKERS as lanes,crossesPad,decodeRoadOffset,duelPadLayout,encodeRoadOffset,steerCar} from './race/driving.js?v=open-road-v1';

const frame=document.querySelector('.game-frame');
const byId=id=>document.getElementById(id);
const gameAudio=createRaceAudio(),settings=loadSettings();
const chaseProfiles={
  close:{height:5,distance:12.7,fov:56,lead:17},
  wide:{height:6.8,distance:17.6,fov:62,lead:23},
  high:{height:9.2,distance:14.4,fov:58,lead:23},
};
const graphicsCaps={performance:.85,balanced:1.5,quality:2};
const carPitch={blue:1,red:1.03,green:1.01,orange:.98,purple:1.05,lambo:1.13,ferrari288:1.08,roma:1.02,worksFerrari:1.10,nissan:.92};
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const LAP_COUNT=5;let GOAL=445;const RACE_SECONDS=60,ACCELERATION=17,MAX_SPEED=52,DRAG=8,COASTAL_NITRO_MS=4200;
const WINTER_LIGHTS_TARGET=3,WINTER_BOOST_MS=5000;
let winterLights=0,nitroMeterSpan=0,nitroMeterHitAt=-Infinity;
const boostGauge=byId('boostGauge'),boostMeter=byId('boostMeter'),boostLabel=byId('boostLabel'),boostTime=byId('boostTime');
const customs=loadCustoms();
let duel=null,duelUI;
let replayModule,replayUnavailable=false;
const replayStores=new Map();
function currentReplayStore(){
  if(!replayModule)return null;
  if(!replayStores.has(activeTrackId))replayStores.set(activeTrackId,replayModule.createGhostStore(undefined,{track:activeTrackId,limit:replayLimit()}));
  return replayStores.get(activeTrackId);
}
const replayLimit=()=>track.lapSeconds;
let bestRun=null;
let customsUI,raceTuneId='stock',raceTune=tuneFor('stock'),clearRacePaint=()=>{};
let shopOutfit=outfitFor(customs),shopFx=null,shopNitroActive=false,garageViewKey='',clearPreviewPaint=()=>{};
const startZ=-4,finishZ=startZ-GOAL;
let activeTrackId='west',selectedTrackId='west',wantedCircuit='west',circuitNotice='';
const steering={left:0,right:0};
let playerLateral=0,lastBump=-Infinity,pausedAt=null;
const bestLapBase=()=>activeTrackId==='west'?'beachside-best-lap-west-bay-v1':`beachside-best-lap-${activeTrackId}-v1`;
const activeBestLapKey=()=>raceTuneId==='stock'?bestLapBase():`${bestLapBase()}-${raceTuneId}`;
function readBestLap(){
  try{const time=Number(localStorage.getItem(activeBestLapKey()));return Number.isFinite(time)&&time>0?time:0;}
  catch{return 0;}
}
let running=false,finished=false,paused=false,accelerating=false,braking=false,raceMode='coastal',activeLapCount=LAP_COUNT,weatherMode='sunset',nitroChain=0,lastNitroCollect=0,nitroBoostLevel=1,timeLeft=RACE_SECONDS*LAP_COUNT,speed=0,lastFrame=0,hudAccumulator=0,nitroStartedAt=0,nitroUntil=0,playerDistance=0,completedLaps=0,lapElapsed=0,bestLapTime=readBestLap(),messageTimer=0,menuOpen=true,gameStarted=false,selectedCar='blue',conceptCarSource=null;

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
function makePreviewRenderer(canvas){
  try{
    const view=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});
    view.outputColorSpace=THREE.SRGBColorSpace;
    return view;
  }catch(error){
    console.warn('Optional car preview renderer unavailable.',error);
    return null;
  }
}
const previewCanvas=byId('carPreviewCanvas'),previewRenderer=makePreviewRenderer(previewCanvas);const previewScene=new THREE.Scene(),previewCamera=new THREE.PerspectiveCamera(26,1,.01,100),previewRoot=new THREE.Group();previewScene.add(previewRoot);previewCamera.position.set(7.2,3.2,10.5);previewCamera.lookAt(0,1,0);previewScene.add(new THREE.HemisphereLight(0xdff6ff,0x18283b,2.3));const previewKey=new THREE.DirectionalLight(0xffffff,3);previewKey.position.set(-4,7,6);previewScene.add(previewKey);const garagePreviewCanvas=byId('garagePreviewCanvas'),garagePreviewRenderer=makePreviewRenderer(garagePreviewCanvas);const garagePreviewScene=new THREE.Scene(),garagePreviewCamera=new THREE.PerspectiveCamera(25,1,.01,100),garagePreviewRoot=new THREE.Group();garagePreviewScene.add(garagePreviewRoot);garagePreviewCamera.position.set(5.5,2.4,7.4);garagePreviewCamera.lookAt(0,1,0);garagePreviewScene.add(new THREE.HemisphereLight(0xe8f8ff,0x17263a,2.5));const garagePreviewKey=new THREE.DirectionalLight(0xffffff,3.4);garagePreviewKey.position.set(-4,8,7);garagePreviewScene.add(garagePreviewKey);
const previewGarageStage=garagePreviewCanvas.parentElement;
const startRaceButtons=document.querySelectorAll('[data-start-race]');
const systemReducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const reducedMotion={get matches(){return settings.motion==='reduced'||(settings.motion==='system'&&systemReducedMotion.matches);}};
const touchControls=matchMedia('(any-pointer: coarse)');
let autoThrottleEngaged=false;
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
const trackPreviewStages={events:byId('eventPreviewStage'),weather:byId('weatherPreviewStage'),circuits:byId('circuitPreviewStage')};
const trackPreviewCamera=new THREE.PerspectiveCamera(53,1,.1,1100);
const events={
  coastal:{name:'Coastal Sprint',laps:LAP_COUNT,view:3.24,description:'Race one red rival to the flag. Steer across the road to hit speed and nitro pickups.'},
  nitro:{name:'Nitro Run',laps:3,view:1.62,description:'Catch the next nitro within three seconds to build a chain. Three in a row kicks in Overdrive.'},
  winter:{name:'Winter Lights Cup',laps:3,view:3.81,description:`Steer through ${WINTER_LIGHTS_TARGET} of the 4 glowing green lights each lap to trigger Frost Boost.`},
};
const circuitChoices={
  west:{name:'West Bay',shot:'COASTAL CUP / SUNSET VIADUCT',description:'2.0 km through the beachfront, marina and cliffside viaduct.'},
  island:{name:'Phillip Island',shot:'AUSTRALIA / BASS STRAIT COVE',description:'Real Australian GP layout with rolling hills, sea cliffs and a scenic waterfall.'},
};
const eventLapCount=()=>raceMode==='coastal'&&selectedTrackId==='island'?2:events[raceMode].laps;
const rewardEvent=()=>raceMode==='coastal'&&activeTrackId==='island'?'island':raceMode;
// A seasonal preset overrides the live race, not the player's Weather selection.
const raceWeather=()=>duel||bestRun?'sunset':raceMode==='winter'?'snow':weatherMode;
const previewPaused={weather:false,events:false,circuits:false};
let weatherView='marina',trackPreviewDirty=true,trackPreviewDelta=0,eventPreviewTime=0,lastPreviewReduced;
const garageNames={blue:'Ocean GT',red:'Sunset GT',green:'Emerald GT',orange:'Orange GT',purple:'Purple GT'};
let garageColor='blue',viewedGarage='blue';
const EQUIP_KEY='beachside-equipped-car-v1';
function saveEquipped(){try{localStorage.setItem(EQUIP_KEY,JSON.stringify({car:selectedCar,garage:garageColor}));}catch{}}
function currentCarName(){return showroomCars[selectedCar]?.name||garageNames[garageColor]||'Ocean GT';}
function showEquippedPreview(){
  const showroom=showroomCars[selectedCar];
  showGaragePreview(showroom?.model?selectedCar:garageColor,outfitFor(customs),showroom?.model?showroom:null);
}
function refreshStagePreview(){if(menuTab==='garage')showGaragePreview(viewedGarage);else showEquippedPreview();}
function updateFinalEquipUI(){
  const name=currentCarName();
  document.querySelectorAll('[data-current-car]').forEach(node=>{node.textContent=name;});
  byId('homeGarageCar').textContent=name;
  const garage=byId('finalEquipGarage'),equippedGarage=selectedCar===viewedGarage;
  garage.disabled=equippedGarage;garage.textContent=equippedGarage?'EQUIPPED':'FINAL EQUIP';
  const view=showroomCars[previewSelectedCar],shop=byId('finalEquipShowroom');
  shop.disabled=view.locked||selectedCar===previewSelectedCar||pendingShowroomCar===previewSelectedCar;
  shop.textContent=view.locked?'LOCKED':selectedCar===previewSelectedCar?'EQUIPPED':pendingShowroomCar===previewSelectedCar?'LOADING…':'FINAL EQUIP';
  document.querySelectorAll('.car-card[data-car]').forEach(card=>{
    const key=card.dataset.car;
    card.classList.toggle('selected',key===viewedGarage);
    card.querySelector('b').textContent=key===selectedCar?'EQUIPPED':key===viewedGarage?'VIEWING':'VIEW';
  });
}
function setEquippedCar(key,garage=garageColor){
  selectedCar=key;garageColor=garage;pendingShowroomCar=null;
  saveEquipped();updateShowroomSelection();
}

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
const lighting=createRaceLighting(scene);
const precipitation=createPrecipitation(scene);
const weatherPresets={
  sunset:{name:'Sunset',detail:'Golden hour',summary:'Golden light · soft sea haze',top:'#326e9a',horizon:'#efb888',fog:'#d4bbb0',near:112,far:610,cloud:'#f6cfb8',cloudOpacity:.76,sun:1,light:3.05,key:'#ffe0b6',fill:.80,skyFill:'#a1cbea',ambient:1.47,wet:0,sea:1},
  rain:{name:'Rain',detail:'Wet road · low visibility',summary:'Wind-driven rain · wet asphalt sheen',top:'#25374f',horizon:'#7d94a8',fog:'#7890a2',near:80,far:465,cloud:'#485970',cloudOpacity:.85,sun:0,light:1.22,key:'#dce9ff',fill:.46,skyFill:'#9bb1c8',ambient:1.55,wet:1,sea:.62},
  snow:{name:'Snow',detail:'Falling flurries',summary:'Drifting flakes · frosted verges',top:'#7f9bb4',horizon:'#e4eef7',fog:'#bacbd9',near:102,far:550,cloud:'#eef5ff',cloudOpacity:.82,sun:.09,light:1.55,key:'#eef5ff',fill:.58,skyFill:'#c2d9ef',ambient:1.70,wet:.15,sea:.76},
};
function applyWeather(mode){
  const preset=weatherPresets[mode];
  if(!preset)return;
  weatherMode=mode;
  for(const card of document.querySelectorAll('.weather-card')){
    const selected=card.dataset.weather===mode;
    card.classList.toggle('selected',selected);card.setAttribute('aria-pressed',String(selected));
  }
  byId('weatherStatus').textContent=preset.name.toUpperCase();
  byId('weatherPreviewLabel').textContent=preset.name;
  byId('weatherPreviewSummary').textContent=preset.summary;
  syncEventPanel();
  syncPreviewControls();
  trackPreviewDirty=true;
}
let drawnWeather,drawnFestival,roadAnisotropy=1;
function setSceneConditions(mode,festival){
  if(drawnWeather!==mode){
    const preset=weatherPresets[mode];
    lighting.apply(preset);
    scene.fog.color.set(preset.fog);scene.fog.near=preset.near*track.fogScale;scene.fog.far=preset.far*track.fogScale;
    roadFinish.setWet(preset.wet);trackLandmarks.userData.seaLight.value=preset.sea;
    trackLandmarks.userData.frost.value=Number(mode==='snow');
    drawnWeather=mode;
  }
  if(drawnFestival!==festival){trackLandmarks.userData.setFestival(festival);drawnFestival=festival;}
}
const trackRoot=new THREE.Group();scene.add(trackRoot);
const pickupRoot=new THREE.Group();pickupRoot.name='Race pickups';scene.add(pickupRoot);
const westCircuit=createCoastalCircuit();
const westPath=Array.from({length:1024},(_,i)=>westCircuit.route.getPoint(i/1024));
const minimap=createMinimap(byId('raceMinimap'),westPath,westCircuit,CIRCUIT_SECTORS);
const mapXs=westPath.map(p=>p.x),mapZs=westPath.map(p=>p.z),minX=Math.min(...mapXs)-20,minZ=Math.min(...mapZs)-20;
byId('duelRouteOutline').setAttribute('d',westPath.filter((_,i)=>i%4===0).map(({x,z},i)=>`${i?'L':'M'}${x.toFixed(1)} ${z.toFixed(1)}`).join(' ')+' Z');
document.querySelector('.duel-route').setAttribute('viewBox',`${minX} ${minZ} ${Math.max(...mapXs)-minX+20} ${Math.max(...mapZs)-minZ+20}`);
const trackHalfWidth=TRACK_HALF_WIDTH,roadsideGap=.5;
const westOverlaps=createCorridorTest(westPath);
const westRoad=buildCircuitSurface(trackRoot,westCircuit);
const sceneryRoot=new THREE.Group();scene.add(sceneryRoot);
const westLandmarks=buildCircuitScenery(sceneryRoot,westCircuit,westOverlaps);
// Each circuit bundles its geometry, scenery, camera shots and race tuning; the race code only talks to the active one.
const tracks={west:{
  id:'west',circuit:westCircuit,path:westPath,groups:[trackRoot,sceneryRoot],roadFinish:westRoad,landmarks:westLandmarks,overlaps:westOverlaps,
  sectors:CIRCUIT_SECTORS,tourLabels:TOUR_LABELS,tour:(elapsed,still)=>tourView(westCircuit,elapsed,still),
  views:{marina:1.62,lighthouse:2.68,viaduct:3.26},viewLabels:{marina:'Marina',lighthouse:'Lighthouse',viaduct:'Viaduct'},
  fogScale:1,pickups:()=>coastalPickups(westCircuit.length,westCircuit.sectors),layout:undefined,lapSeconds:RACE_SECONDS,ground:()=>0,
}};
let track=tracks.west,circuit=track.circuit,trackLength=circuit.length,trackPath=track.path,roadFinish=track.roadFinish,trackLandmarks=track.landmarks,overlapsTrackCorridor=track.overlaps;
GOAL=Math.round(trackLength);
function trackPose(distance,offset=0){
  const {center,tangent,normal,slope}=sampleCircuit(circuit.route,trackLength,distance);
  center.addScaledVector(normal,offset);
  return {x:center.x,y:center.y,z:center.z,angle:Math.atan2(-tangent.x,-tangent.z),pitch:Math.atan(slope||0)};
}
function setTrack(id){
  const next=tracks[id]||tracks.west;
  if(next===track)return;
  for(const known of Object.values(tracks))for(const group of known.groups)group.visible=known===next;
  track=next;activeTrackId=next.id;circuit=next.circuit;trackLength=circuit.length;trackPath=next.path;
  roadFinish=next.roadFinish;trackLandmarks=next.landmarks;overlapsTrackCorridor=next.overlaps;GOAL=Math.round(trackLength);
  minimap.setTrack(trackPath,circuit,next.sectors);
  drawnWeather=undefined;drawnFestival=undefined; // Re-apply wet road, sea light and frost to this circuit's materials.
  if(!Object.hasOwn(track.views,weatherView))weatherView='marina';
  for(const button of document.querySelectorAll('[data-weather-view]')){
    button.textContent=track.viewLabels[button.dataset.weatherView];
    button.setAttribute('aria-pressed',String(button.dataset.weatherView===weatherView));
  }
  byId('heroBadge').innerHTML=next.id==='island'?'PHILLIP ISLAND <span>·</span> GRAND PRIX CIRCUIT':'COASTAL CUP <span>·</span> BEACHFRONT CIRCUIT';
  byId('heroLine').textContent=next.id==='island'?'Climb Lukey Heights. Beat your best lap.':'Cross West Bay. Beat your best lap.';
  const credit=document.querySelector('.osm-attribution');
  credit.textContent=next.id==='island'?'Phillip Island circuit © OpenStreetMap contributors · terrain: Copernicus DEM':'Map context © OpenStreetMap contributors';
  credit.hidden=next.id==='west'&&!osmContext.children.length;
  eventPreviewTime=0;trackPreviewDirty=true;trackPreviewDelta=0;
  bestLapTime=readBestLap();
}
// Phillip Island loads on demand, so West Bay racing never waits for it or depends on it.
let islandLoading=null;
function loadIsland(){
  if(tracks.island)return Promise.resolve(true);
  islandLoading??=import('./race/island.js?v=open-road-v1').then(module=>{
    const islandCircuit=module.createIslandCircuit();
    const path=Array.from({length:1024},(_,i)=>islandCircuit.route.getPoint(i/1024));
    const overlaps=createCorridorTest(path);
    const root=new THREE.Group();root.name='Phillip Island';root.visible=false;scene.add(root);
    const world=module.buildIslandWorld(root,islandCircuit,overlaps);
    world.roadFinish.setFiltering(Math.min(renderer.capabilities.getMaxAnisotropy()||1,roadAnisotropy));
    tracks.island={
      id:'island',circuit:islandCircuit,path,groups:[root],roadFinish:world.roadFinish,landmarks:world.landmarks,overlaps,sectors:module.ISLAND_SECTORS,
      tourLabels:module.ISLAND_TOUR_LABELS,tour:(elapsed,still)=>module.islandTourView(islandCircuit,elapsed,still),
      views:module.ISLAND_VIEWS,viewLabels:module.ISLAND_LABELS,pickups:()=>islandCircuit.pickups,layout:islandCircuit.layout,
      lapSeconds:module.ISLAND_LAP_SECONDS,ground:world.heightAt,fogScale:1.55,updateScenery:world.update,
    };
    return true;
  }).catch(error=>{islandLoading=null;console.warn('Phillip Island circuit unavailable:',error);return false;});
  return islandLoading;
}
applyWeather('sunset');
const osmContext=new THREE.Group();osmContext.position.set(0,0,-245);scene.add(osmContext);
const osmRoadMaterials={main:new THREE.MeshStandardMaterial({color:'#34383b',roughness:.92}),minor:new THREE.MeshStandardMaterial({color:'#55534c',roughness:.96})};
function osmProjection(lat,lon,bounds){const metersPerLon=111320*Math.cos((bounds.minLat+bounds.maxLat)*Math.PI/360);return new THREE.Vector2((lon-(bounds.minLon+bounds.maxLon)/2)*metersPerLon*.35,-(lat-(bounds.minLat+bounds.maxLat)/2)*111320*.65);}
function addOsmRoad(points,highway){if(points.length<2)return;const material=['secondary','tertiary','primary'].includes(highway)?osmRoadMaterials.main:osmRoadMaterials.minor;const width=['secondary','tertiary'].includes(highway)?2.2:1.25;for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.y-a.y,len=Math.hypot(dx,dz),midX=(a.x+b.x)/2;if(len<.1||Math.min(a.x,b.x)<22&&Math.max(a.x,b.x)>-22)continue;if(overlapsTrackCorridor(a.x,a.y+osmContext.position.z,b.x,b.y+osmContext.position.z,trackHalfWidth+width/2+roadsideGap))continue;const segment=box(width,.045,len,material,midX,.015,(a.y+b.y)/2,osmContext);segment.rotation.y=Math.atan2(dx,dz);}}
// Optional local reference streets only. They never rebuild the active race.
async function loadOsmContext(){
  try{
    const response=await fetch('./map.osm');
    if(!response.ok)return;
    const doc=new DOMParser().parseFromString(await response.text(),'application/xml');
    const boundsNode=doc.querySelector('bounds');
    if(!boundsNode)return;
    const bounds={minLat:+boundsNode.getAttribute('minlat'),minLon:+boundsNode.getAttribute('minlon'),maxLat:+boundsNode.getAttribute('maxlat'),maxLon:+boundsNode.getAttribute('maxlon')};
    const nodes=new Map([...doc.querySelectorAll('node')].map(node=>[node.getAttribute('id'),osmProjection(+node.getAttribute('lat'),+node.getAttribute('lon'),bounds)]));
    for(const way of doc.querySelectorAll('way')){
      const highway=way.querySelector(':scope > tag[k="highway"]')?.getAttribute('v');
      if(!highway)continue;
      const points=[...way.querySelectorAll(':scope > nd')].map(nd=>nodes.get(nd.getAttribute('ref'))).filter(Boolean);
      addOsmRoad(points,highway);
    }
    if(osmContext.children.length)document.querySelector('.osm-attribution').hidden=false;
  }catch(error){console.warn('Optional OSM context unavailable.',error);}
}
if(new URLSearchParams(location.search).get('osm')==='1')loadOsmContext();
// Glowing road pickups like the blue speed chevrons and gold bolt in the image.
const pickups=[];
function addPickup(distance,offset,kind,index){
  const pose=trackPose(distance,offset),g=new THREE.Group();
  const [color,emissive]=kind==='light'?['#afff98','#39e765']:kind==='nitro'?['#ffd22c','#ffae00']:['#00bfff','#00aaff'];
  g.position.set(pose.x,pose.y+.2,pose.z);g.rotation.y=pose.angle;
  g.userData={offset,kind,distance,index,baseY:g.position.y,collected:false};pickupRoot.add(g);
  const glowMat=new THREE.MeshStandardMaterial({color,emissive,emissiveIntensity:1.8,roughness:.25});
  const ring=new THREE.Mesh(new THREE.TorusGeometry(2.3,.16,8,40),glowMat);
  ring.rotation.x=-Math.PI/2;ring.position.y=.15;g.add(ring);
  if(kind==='light'){
    const crystal=new THREE.Mesh(new THREE.OctahedronGeometry(1.65),glowMat);
    crystal.scale.y=1.45;crystal.position.y=2.7;g.add(crystal);
  }else if(kind==='boost'){
    for(let i=0;i<2;i++){
      const arrow=new THREE.Mesh(new THREE.ConeGeometry(1.1,2.4,3),glowMat);
      arrow.rotation.x=Math.PI/2;arrow.position.set(0,1.8+i*1.65,0);g.add(arrow);
    }
  }else{
    const shape=new THREE.Shape();shape.moveTo(-.3,2.5);shape.lineTo(1.1,.2);shape.lineTo(.25,.2);shape.lineTo(.75,-2.5);shape.lineTo(-1.1,.1);shape.lineTo(-.25,.1);shape.closePath();
    const bolt=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.45,bevelEnabled:true,bevelThickness:.08,bevelSize:.08,bevelSegments:1}),glowMat);
    bolt.position.y=2.2;g.add(bolt);
  }
  pickups.push(g);
}

function makeCar(colorMat,accentMat,withLights=true){const car=new THREE.Group();car.userData.wheels=[];
  colorMat.userData.customsPaint=1;accentMat.userData.customsPaint=2;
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
    for(const z of [-1.65,1.62]){
      const steer=new THREE.Group(),roll=new THREE.Group();steer.position.set(side*1.2,.43,z);steer.add(roll);car.add(steer);
      const tire=new THREE.Mesh(new THREE.CylinderGeometry(.43,.43,.29,28),mats.tire);tire.rotation.z=Math.PI/2;roll.add(tire);
      const rim=new THREE.Mesh(new THREE.CylinderGeometry(.245,.245,.31,20),mats.metal);rim.rotation.z=Math.PI/2;roll.add(rim);
      for(let i=0;i<5;i++){
        const angle=i*Math.PI*2/5,spoke=new THREE.Mesh(new THREE.BoxGeometry(.035,.15,.048),rimMat);
        spoke.position.set(side*.16,Math.cos(angle)*.145,Math.sin(angle)*.145);spoke.rotation.x=angle;roll.add(spoke);
      }
      car.userData.wheels.push({steer,roll,radius:.43,front:z<0});
    }
    const sideSkirt=new THREE.Mesh(new THREE.BoxGeometry(.16,.22,2.7),mats.metal);sideSkirt.position.set(side*1.16,.47,.05);car.add(sideSkirt);}
  const bumper=new THREE.Mesh(new THREE.BoxGeometry(2.15,.2,.18),mats.metal);bumper.position.set(0,.48,2.7);car.add(bumper);
  if(withLights){for(const x of [-.86,.86]){const taillight=new THREE.Mesh(new THREE.BoxGeometry(.82,.14,.07),new THREE.MeshPhysicalMaterial({color:'#ff1745',emissive:'#fa0028',emissiveIntensity:3.1,clearcoat:1}));taillight.position.set(x,.86,2.74);car.add(taillight);}for(const x of [-.56,.56]){const exhaust=new THREE.Mesh(new THREE.CylinderGeometry(.12,.14,.2,12),mats.metal);exhaust.rotation.x=Math.PI/2;exhaust.position.set(x,.43,2.82);car.add(exhaust);}const spoiler=new THREE.Mesh(new THREE.BoxGeometry(1.75,.09,.2),accentMat);spoiler.position.set(0,1.18,2.28);car.add(spoiler);}
  car.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});return car;}
const playerCar=makeCar(mats.blue,mats.blueLight,true);playerCar.scale.setScalar(1);playerCar.position.set(lanes[1],0,startZ);scene.add(playerCar);playerCar.rotation.order='YXZ';
const proceduralPlayer={parts:[...playerCar.children],data:{...playerCar.userData}};
const rivalPaint=mats.red.clone(),rivalTrim=mats.red.clone();
const opponentCar=makeCar(rivalPaint,rivalTrim,true);opponentCar.scale.setScalar(1);scene.add(opponentCar);opponentCar.rotation.order='YXZ';
const proceduralOpponent={parts:[...opponentCar.children],data:{...opponentCar.userData}};
const raceContacts=new Map([playerCar,opponentCar].map(car=>[car,createContactShadow(scene,softShadow)]));
function fitRaceShadow(car,width,length){
  const shadow=raceContacts.get(car);if(!shadow)return;
  const tires=car.userData.wheels.map(({steer,radius})=>{
    const {x,z}=car.worldToLocal(steer.getWorldPosition(new THREE.Vector3()));return {x,z,radius};
  });
  if(!tires.length)for(const x of [-width*.41,width*.41])for(const z of [-length*.30,length*.30])tires.push({x,z,radius:.54});
  shadow.fit(width,length,tires);
}
for(const car of raceContacts.keys())fitRaceShadow(car,2.55,5.45);
function drawRaceScene(view,dt,{mode=raceWeather(),festival=!duel&&raceMode==='winter'}={}){
  setSceneConditions(mode,festival);
  precipitation.update(mode,dt,settings.graphics,reducedMotion.matches);
  if(!reducedMotion.matches){trackLandmarks.userData.animate?.(dt);track.updateScenery?.(dt);}
  lighting.aim(view,track.ground);
  for(const [car,shadow] of raceContacts)shadow.follow(car);
  renderer.render(scene,view);
}
const nextSprintProfile=createSprintProfilePicker();
let soloRival=null,soloResult=null,playerOffset=lanes[1],opponentOffset=lanes[2];
function rebuildRoutePickups(){
  for(const pickup of pickups){
    pickup.removeFromParent();
    const materials=new Set();
    pickup.traverse(object=>{if(object.isMesh){object.geometry.dispose();materials.add(object.material);}});
    materials.forEach(material=>material.dispose());
  }
  pickups.length=0;
  const placements=raceMode==='nitro'
    ?Array.from({length:20},(_,i)=>[track.id==='island'?trackLength*(.06+Math.floor(i/5)*.22)+(i%5)*95:trackLength*(.06+i*.045),[1,0,2,3,1][i%5],'nitro'])
    :raceMode==='winter'
    ?[.12,.34,.57,.81].map((fraction,index)=>[trackLength*fraction,[1,3,0,2][index],'light'])
    :track.pickups();
  const pads=duel?duelPadLayout(placements,duel.team):placements.map(([distance,marker,kind],index)=>[distance,lanes[marker],kind,index]);
  for(const placement of pads)addPickup(...placement);
  resetLapPickups();
}
function resetLapPickups(){
  winterLights=0;if(duel)duel.pads=0;
  for(const pickup of pickups){pickup.userData.collected=false;pickup.visible=true;}
}
function setCarAtOffset(car,distance,offset){const pose=trackPose(distance,offset);car.position.set(pose.x,pose.y+(car.userData.groundOffset||.12),pose.z);car.rotation.x=pose.pitch;car.rotation.y=pose.angle;resetWheels(car.userData.wheels);}
function positionCarsOnTrack(startingRace=false){
  steering.left=steering.right=playerLateral=0;lastBump=-Infinity;
  playerDistance=0;playerOffset=duel?GRID_X[duel.team]:lanes[1];opponentOffset=duel?GRID_X[1-duel.team]:lanes[2];
  const sprint=raceMode==='coastal';
  const profile=startingRace&&!duel&&!bestRun&&sprint?nextSprintProfile():undefined;
  soloRival=duel||bestRun?null:createSoloRival(trackLength,circuit.sectors,activeLapCount,sprint?'coastal':raceMode,profile,track.layout);
  soloResult=null;
  if(bestRun)Object.assign(bestRun,{target:bestRun.store.best,record:null,result:'',distance:0,line:lanes[2]});
  opponentCar.visible=!bestRun||Boolean(bestRun.target);
  setCarAtOffset(playerCar,0,playerOffset);setCarAtOffset(opponentCar,0,opponentOffset);
  if(bestRun?.target)updateBestRival(0);
}
positionCarsOnTrack();
rebuildRoutePickups();
let turboFx=createTurboFx(playerCar),rivalFx;
function createTurboFx(parent,hardware=true,lighting=true){
  const root=new THREE.Group();root.renderOrder=20;parent.add(root);
  const rival=!lighting,scale=rival&&parent.userData.exhaustZ ? .8 : 1;
  const exhaustXs=parent.userData.exhaustXs||(rival?[-.56,.56]:[-.72,.72]);
  const exhaustY=(parent.userData.exhaustY||.43)*scale,exhaustZ=(parent.userData.exhaustZ||(rival?2.92:3.84))*scale;
  const exhaustMetal=new THREE.MeshStandardMaterial({color:'#89949c',metalness:.92,roughness:.22}),exhaustInterior=new THREE.MeshBasicMaterial({color:'#101820'});
  if(hardware&&!parent.userData.useModelExhaust)for(const x of exhaustXs){const pipe=new THREE.Mesh(new THREE.CylinderGeometry(.15,.17,.38,18),exhaustMetal);pipe.rotation.x=Math.PI/2;pipe.position.set(x,exhaustY,exhaustZ-.12);parent.add(pipe);const rim=new THREE.Mesh(new THREE.TorusGeometry(.145,.04,8,20),exhaustMetal);rim.position.set(x,exhaustY,exhaustZ+.075);parent.add(rim);const opening=new THREE.Mesh(new THREE.CircleGeometry(.12,18),exhaustInterior);opening.position.set(x,exhaustY,exhaustZ+.08);parent.add(opening);}
  const plumes=[];
  for(let index=0;index<exhaustXs.length;index++){
    const plume=new THREE.Group();plume.position.set(exhaustXs[index]*scale,exhaustY,exhaustZ+.1);root.add(plume);
    const layers=[];
    for(const args of [[.64,4.1,'#15aaff',.55],[.42,3.55,'#22d9ff',.78],[.235,2.75,'#d9fbff',1]]){
      const jet=createJet(...args);plume.add(jet.mesh);layers.push(jet);
    }
    const glow=lighting?new THREE.PointLight(0x2bcfff,0,7):null;
    if(glow){glow.position.z=.2;plume.add(glow);}
    plumes.push({layers,glow,phase:index*1.7});
  }
  return{root,plumes};
}
function setExhaustColor(fx,key){
  const palette=flames[key]||flames.blue;
  for(const plume of fx.plumes){
    plume.glow.color.set(palette.glow);
    plume.layers.forEach((layer,i)=>layer.mesh.material.color.set(palette.colors[i]));
  }
}
function updateTurboFx(now,strength,fx=turboFx){
  const power=clamp(strength,0,1),visible=power>.015;
  // Keep point lights in the graph at idle to avoid recompiling track shaders on the first throttle press.
  for(const plume of fx.plumes){
    const wave=reducedMotion.matches?plume.phase:now*.022+plume.phase;
    const pulse=.95+Math.sin(wave)*.05;
    for(const layer of plume.layers){
      const width=layer.radius*(.55+.45*power);
      layer.mesh.visible=visible;layer.mesh.scale.set(width,width,layer.length*pulse*power);
      layer.material.opacity=layer.opacity*power;layer.wave.value=wave;
    }
    if(plume.glow)plume.glow.intensity=visible?(3.4+Math.sin(wave)*.65)*power:0;
  }
}
const primaryColors={blue:'#087ce9',red:'#e63348',green:'#2fa85b',orange:'#f07822',purple:'#8f4bd6'};
const secondaryColors={blue:'#064a9b',red:'#951c30',green:'#17683b',orange:'#a83b12',purple:'#57258f'};
function installConceptCar(parent,source,color,isPlayer=true){
  const isBlue=color==='blue',primaryColor=primaryColors[color]||primaryColors.blue,secondaryColor=secondaryColors[color]||secondaryColors.blue,model=source.clone(true),wheelGroups=[];model.rotation.y=Math.PI;
  model.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;if(object.material){const original=Array.isArray(object.material)?object.material:[object.material];const updated=original.map(material=>{const copy=material.clone(),name=(copy.name||'').toLowerCase();if(name.includes('paint 1')){copy.userData.customsPaint=1;copy.color.set(primaryColor);copy.metalness=.18;copy.roughness=.22;copy.clearcoat=.86;copy.clearcoatRoughness=.19;}else if(name.includes('paint 2')){copy.userData.customsPaint=2;copy.color.set(secondaryColor);copy.metalness=.16;copy.roughness=.25;copy.clearcoat=.72;copy.clearcoatRoughness=.21;}else if(isBlue&&name.includes('carmine'))copy.color.set('#172b42');if(/^rim/.test(name))copy.userData.customsRim=true;return copy;});object.material=Array.isArray(object.material)?updated:updated[0];}}if(/^Wheel(Front|Rear)[LR]$/.test(object.name))wheelGroups.push(object);});
  const scale=isPlayer?1.75:1.4,root=new THREE.Group();root.add(model);
  const bounds=new THREE.Box3().setFromObject(model),center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
  model.scale.setScalar(scale);model.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);root.updateMatrixWorld(true);
  for(const wheel of wheelGroups)rigWheel(root,[wheel],wheel.children.filter(child=>child.name.includes('BrakePad')));
  const wheels=linkedWheels(root),wheelBounds=new THREE.Box3();
  for(const wheel of wheels)wheelBounds.expandByObject(wheel.roll,true);
  parent.clear();parent.scale.setScalar(1);parent.add(root);
  Object.assign(parent.userData,{wheels,groundOffset:wheels.length ? .04-wheelBounds.min.y : .04,useModelExhaust:false,exhaustXs:[-.72,.72],exhaustY:.43,exhaustZ:3.84});
  fitRaceShadow(parent,size.x*scale,size.z*scale);
  console.info(`Loaded detailed ${color} sports car`,size.toArray());
}
// Keep the preview visible while the detailed car downloads, or if it fails to load.
const fallbackPreviewPaint=mats.blue.clone(),fallbackPreviewAccent=mats.blueLight.clone();
const fallbackPreviewCar=makeCar(fallbackPreviewPaint,fallbackPreviewAccent);
Object.assign(fallbackPreviewCar.userData,{exhaustXs:[-.56,.56],exhaustY:.43,exhaustZ:2.92,useModelExhaust:true});
function garageFitBounds(){
  if(menuTab!=='shop'||!shopNitroActive)return garagePreviewBounds;
  const bounds=garagePreviewBounds.clone();bounds.max.z+=2.85;
  return bounds;
}
function showGaragePreview(color,outfit=outfitFor(customs),showroom=null,inShop=false){
  const view=[color,outfit.paint,outfit.paint==='marina'||outfit.paint==='studio'?outfit.number:0,outfit.paint==='studio'?Object.values(outfit.livery).join('+'):'',outfit.rims,Boolean(conceptCarSource),inShop,Boolean(showroom)].join(':');
  if(view===garageViewKey){if(shopFx)setExhaustColor(shopFx,outfit.flame);return;}
  garageViewKey=view;
  clearPreviewPaint();
  if(shopFx){
    shopFx.root.removeFromParent();
    shopFx.root.traverse(object=>{if(object.isMesh){object.geometry.dispose();object.material.dispose();}});
    shopFx=null;
  }
  const previous=garagePreviewRoot.children[0];
  if(previous?.userData.disposePreviewMaterials){
    const materials=new Set();
    previous.traverse(object=>{if(object.isMesh)for(const material of [object.material].flat())materials.add(material);});
    materials.forEach(material=>material.dispose());
  }
  garagePreviewRoot.clear();
  let holder=fallbackPreviewCar;
  if(showroom){
    holder=new THREE.Group();installShowroomCar(holder,showroom);
  }else if(conceptCarSource){
    holder=new THREE.Group();installConceptCar(holder,conceptCarSource,color,true);
    holder.userData.disposePreviewMaterials=true;
  }else{
    fallbackPreviewPaint.color.set(primaryColors[color]||primaryColors.blue);
    fallbackPreviewAccent.color.set(secondaryColors[color]||secondaryColors.blue);
  }
  clearPreviewPaint=applyCustomsPaint(holder,outfit);
  garagePreviewBounds=new THREE.Box3().setFromObject(holder);
  if(inShop){shopFx=createTurboFx(holder,false);setExhaustColor(shopFx,outfit.flame);}
  garagePreviewRoot.add(holder);
  if(!shopNitroActive)garagePreviewRoot.rotation.y=0;
  resizeTurntable(garagePreviewRenderer,garagePreviewCamera,garageFitBounds());
}
function previewCustoms(outfit){
  shopOutfit=outfit;
  const showroom=showroomCars[selectedCar];
  showGaragePreview(showroom?.model?selectedCar:garageColor,shopOutfit,showroom?.model?showroom:null,true);
}
function setCustomsNitro(active){
  shopNitroActive=active;
  const button=document.querySelector('[data-customs-test]');
  button.setAttribute('aria-pressed',String(active));
  button.textContent=active?'Stop Nitro':'⚡ Test Nitro';
}
function testCustomsNitro(){
  if(!shopFx||!garagePreviewRenderer)return;
  setCustomsNitro(!shopNitroActive);
  if(shopNitroActive){garagePreviewRoot.rotation.y=1.83;gameAudio.play('boost');}
  resizeTurntable(garagePreviewRenderer,garagePreviewCamera,garageFitBounds());
}
function removeRacePaint(){clearRacePaint();clearRacePaint=()=>{};}
function applyRaceOutfit(outfit=outfitFor(customs)){
  removeRacePaint();
  clearRacePaint=applyCustomsPaint(playerCar,outfit);
  setExhaustColor(turboFx,outfit.flame);
}
function installShowroomCar(parent,car){
  const model=car.model.clone(true);
  model.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}});
  parent.clear();parent.scale.setScalar(1);parent.add(model);
  Object.assign(parent.userData,{wheels:linkedWheels(model),groundOffset:.04,exhaustXs:[-.72,.72],exhaustY:.43,exhaustZ:car.bounds.max.z-.1,useModelExhaust:true});
  const size=car.bounds.getSize(new THREE.Vector3());fitRaceShadow(parent,size.x,size.z);
}
function updateShowroomSelection(){
  document.querySelectorAll('[data-preview-car]').forEach(card=>{
    const key=card.dataset.previewCar;
    card.classList.toggle('selected',key===previewSelectedCar);
    card.setAttribute('aria-pressed',String(key===previewSelectedCar));
    card.querySelector('b').textContent=showroomCars[key].locked?'PREVIEW ONLY':key===selectedCar?'EQUIPPED':key===pendingShowroomCar?'LOADING':'VIEW';
  });
  updateFinalEquipUI();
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
  feedback.textContent=car.error?'Model unavailable. Select it again to retry, or start with your equipped car.':`Loading ${car.name}… You can start with your equipped car now.`;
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
    if(pendingShowroomCar===key){setEquippedCar(key);if(menuTab==='home')showEquippedPreview();}
    if(previewSelectedCar===key)showPreviewCar(key);
    if(menuOpen&&menuTab==='shop')customsUI?.refresh();
  }).catch(error=>{
    car.error=true;
    if(pendingShowroomCar===key)pendingShowroomCar=null;
    if(previewSelectedCar===key)showPreviewCar(key);else updateFinalEquipUI();
    console.warn(`Showroom asset unavailable: ${car.file}`,error);
  }).finally(()=>{car.request=null;});
  return car.request;
}
function selectShowroomCar(key){
  const car=showroomCars[key];
  previewSelectedCar=key;
  loadShowroomCar(key);
  showPreviewCar(key);
  revPreviewCar();
}
function finalEquipShowroom(){
  const key=previewSelectedCar,car=showroomCars[key];
  if(car.locked||selectedCar===key)return;
  if(car.model){setEquippedCar(key);setMessage(`${car.name} equipped for races and duels.`,1800);}
  else{pendingShowroomCar=key;loadShowroomCar(key);updateShowroomSelection();}
}
let conceptCarsInstalled=false;
function installRaceConceptCars(){
  if(!conceptCarSource||conceptCarsInstalled)return;
  if(!showroomCars[selectedCar]){
    equipGarageCar(selectedCar);
    applyRaceOutfit();
  }
  installConceptCar(opponentCar,conceptCarSource,'red',false);
  conceptCarsInstalled=true;
}
showGaragePreview(selectedCar);
new GLTFLoader().load('./assets/models/car-concept.glb',gltf=>{
  conceptCarSource=gltf.scene;
  // A late download should not hitch or swap the cars during a race.
  if(menuOpen){
    installRaceConceptCars();
    if(menuTab==='shop')customsUI?.refresh();else refreshStagePreview();
  }
},undefined,error=>{
  console.warn('Could not load detailed car model; using procedural fallback.',error);
});

// Fixed chase-style view, close to the supplied third-person composition.
function resizeTurntable(viewRenderer,viewCamera,bounds){
  if(!viewRenderer)return;
  const {clientWidth:width,clientHeight:height}=viewRenderer.domElement;
  if(!width||!height)return;
  viewRenderer.setSize(width,height,false);
  if(bounds)frameTurntable(viewCamera,bounds,width/height,menuTab==='home' ? .87 : .96);
  else{viewCamera.aspect=width/height;viewCamera.updateProjectionMatrix();}
}
function dockTrackCanvas(tab){
  const canvas=renderer.domElement;
  const parent=trackPreviewStages[tab]||frame;
  if(canvas.parentElement===parent)return;
  parent.prepend(canvas);
  canvas.setAttribute('aria-label',tab==='events'?'Live race event preview':tab==='weather'?'Live circuit weather':tab==='circuits'?'Live circuit preview':'3D beachside racing course');
  trackPreviewDirty=true;trackPreviewDelta=0;
}
function resize(){
  const stage=renderer.domElement.parentElement;
  const {width,height}=stage.getBoundingClientRect();
  if(width>0&&height>0){
    const activeCamera=stage===frame?camera:trackPreviewCamera;
    renderer.setSize(width,height,false);activeCamera.aspect=width/height;activeCamera.updateProjectionMatrix();
    trackPreviewDirty=true;
  }
  if(!menuOpen)return;
  if(menuTab==='cars')resizeTurntable(previewRenderer,previewCamera,showroomCars[previewSelectedCar].bounds);
  if(['home','garage','shop'].includes(menuTab))resizeTurntable(garagePreviewRenderer,garagePreviewCamera,garageFitBounds());
}
function applySettings(key){
  if(!key||key==='graphics'){
    const ratio=Math.min(window.devicePixelRatio||1,graphicsCaps[settings.graphics]);
    for(const view of [renderer,previewRenderer,garagePreviewRenderer])view?.setPixelRatio(ratio);
    renderer.shadowMap.enabled=settings.graphics!=='performance';
    roadAnisotropy={performance:1,balanced:4,quality:8}[settings.graphics];
    for(const known of Object.values(tracks))known.roadFinish.setFiltering(Math.min(renderer.capabilities.getMaxAnisotropy()||1,roadAnisotropy));
    resize();
  }
  if(!key||key.endsWith('Volume'))gameAudio.setMix(settings.masterVolume/100,settings.engineVolume/100,settings.effectsVolume/100);
  if(!key||key==='motion'){
    document.documentElement.dataset.motion=settings.motion;
    syncPreviewControls();trackPreviewDirty=true;
  }
  if(!key||key==='autoThrottle'){
    autoThrottleEngaged=false;
    syncTouchControls();
    if(!finished)syncDriveLabel();
  }
  if(!key||key==='units')updateHud();
}
function syncTouchControls(){byId('brakeButton').hidden=!(touchControls.matches||settings.autoThrottle);}
function syncDriveLabel(){byId('driveButton').innerHTML=settings.autoThrottle&&!duel?'DRIVE <kbd>SPACE</kbd>':'ACCELERATE <kbd>SPACE</kbd>';}
function throttleActive(){return running&&!paused&&!finished&&!braking&&(accelerating||(settings.autoThrottle&&autoThrottleEngaged));}
function updateSpeedometer(){
  const imperial=settings.units==='mph';
  byId('raceSpeed').textContent=Math.round(speed*(imperial?2.236936:3.6));
  byId('raceSpeedUnit').textContent=imperial?'mph':'km/h';
}
function setMessage(text,duration=2200){const message=byId('raceMessage');message.textContent=text;message.classList.add('show');clearTimeout(messageTimer);messageTimer=setTimeout(()=>message.classList.remove('show'),duration);}
let activePlayerModel='blue/procedural';
function equipGarageCar(color){
  const kind=conceptCarSource?'concept':'procedural',key=`${color}/${kind}`;
  if(activePlayerModel===key)return;
  removeRacePaint();
  if(conceptCarSource){
    installConceptCar(playerCar,conceptCarSource,color,true);turboFx=createTurboFx(playerCar);
  }else{
    if(!activePlayerModel.endsWith('/procedural')){
      playerCar.clear();playerCar.add(...proceduralPlayer.parts);playerCar.userData={...proceduralPlayer.data};turboFx=createTurboFx(playerCar);
      fitRaceShadow(playerCar,2.55,5.45);
    }
    mats.blue.color.set(primaryColors[color]);mats.blueLight.color.set(color==='blue'?'#45bbff':secondaryColors[color]);
  }
  activePlayerModel=key;
}
function selectMenuCar(color){
  // Viewing only: nothing changes for races until FINAL EQUIP.
  viewedGarage=color;showGaragePreview(color);updateFinalEquipUI();revPreviewCar();
}
function finalEquipGarage(){
  const color=viewedGarage;
  if(selectedCar===color)return;
  setEquippedCar(color,color);
  equipGarageCar(color);applyRaceOutfit();
  setMessage(`${garageNames[color]} equipped for races and duels.`,1800);
}
function beginRace(){
  if(!menuOpen||tourStartedAt!==null||renderer.getContext().isContextLost())return;
  setTrack(duel?'west':selectedTrackId);
  // Optional models must never hold up the grid or replace the car mid-race.
  const usingEquippedCar=pendingShowroomCar!==null;
  pendingShowroomCar=null;
  setCustomsNitro(false);
  raceTuneId=duel||bestRun?'stock':customs.tune;raceTune=tuneFor(raceTuneId);bestLapTime=duel?0:readBestLap();
  removeRacePaint();
  const raceCar=duel?.look?.car??selectedCar,car=showroomCars[raceCar];
  if(car?.model&&!car.locked){
    if(activePlayerModel!==raceCar){
      installShowroomCar(playerCar,car);turboFx=createTurboFx(playerCar);activePlayerModel=raceCar;
    }
  }else equipGarageCar(Object.hasOwn(garageNames,raceCar)?raceCar:garageColor);
  applyRaceOutfit(duel?.look);
  dockTrackCanvas();
  positionCarsOnTrack(true);
  byId('rivalHud').hidden=Boolean(duel||bestRun);byId('menuButton').hidden=Boolean(duel||bestRun);updateHud();
  camera.fov=chaseProfiles[settings.camera].fov;
  camera.updateProjectionMatrix();
  menuOpen=false;gameStarted=true;
  document.body.classList.remove('menu-open');
  byId('homeMenu').classList.add('hidden');
  byId('homeMenu').inert=true;
  byId('driveButton').focus({preventScroll:true});
  resize();updateChaseCamera(1);
  gameAudio.stopEngine();gameAudio.setCarPitch(carPitch[raceCar]??1);gameAudio.play('grid');gameAudio.prepareRace(raceWeather());
  setMessage(`${usingEquippedCar?'Using equipped car. ':''}${readyToDriveText()}`,3500);
}
function revPreviewCar(){
  if(!menuOpen||!['garage','cars'].includes(menuTab))return;
  const key=menuTab==='cars'?previewSelectedCar:viewedGarage;
  gameAudio.rev(key);
}
function openMenuTab(tab){
  const tabChanged=tab!==menuTab;
  if(tab!=='shop')setCustomsNitro(false);
  menuTab=tab;
  const menuShell=document.querySelector('.menu-shell');
  menuShell.classList.toggle('non-home',tab!=='home');
  menuShell.classList.toggle('cars-focus',tab==='cars');
  menuShell.classList.toggle('garage-focus',tab==='garage');
  menuShell.classList.toggle('duel-focus',tab==='multiplayer');
  document.querySelectorAll('.menu-tab').forEach(button=>{
    const active=button.dataset.menuTab===tab;
    button.classList.toggle('active',active);
    if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  });
  document.querySelectorAll('.menu-panel').forEach(panel=>panel.classList.toggle('active',panel.dataset.menuPanel===tab));
  byId('homeMenu').scrollTop=0;
  document.querySelector('.menu-panel-wrap').scrollTop=0;
  if(tab==='home'||tab==='garage'){
    const stage=tab==='home'?byId('homeShowcase'):previewGarageStage;
    stage.prepend(garagePreviewCanvas);
    refreshStagePreview();updateFinalEquipUI();
  }
  if(tab==='shop'){
    byId('customsStage').prepend(garagePreviewCanvas);
    customsUI.open();
  }
  if(tab==='multiplayer')syncBestRaceOption();
  dockTrackCanvas(tab);
  if(tab==='cars'){
    if(!showroomCars[previewSelectedCar].error)loadShowroomCar(previewSelectedCar);
    showPreviewCar(previewSelectedCar);
  }
  resize();
  if(tabChanged){
    if(tab==='garage'||tab==='cars')revPreviewCar();
    else{gameAudio.stopEngine();gameAudio.play('tab');}
  }
}
function syncEventPanel(){
  const event=events[raceMode],preset=weatherPresets[raceWeather()],choice=circuitChoices[activeTrackId],laps=eventLapCount();
  byId('homeEventName').textContent=byId('eventPreviewTitle').textContent=event.name;
  byId('homeEventDetails').textContent=`${laps} laps · ${choice.name}`;
  byId('homeWeatherName').textContent=preset.name;
  byId('homeWeatherDetail').textContent=raceMode==='winter'?'Winter Lights event preset':preset.detail;
  byId('weatherRaceNote').textContent=raceMode==='winter'?'Winter Lights Cup uses Snow. This selection is kept for your other races.':'Applies to Coastal Sprint and Nitro Run. Weather changes visibility, not grip.';
  byId('eventFeature').dataset.feature=raceMode;
  byId('eventPreviewShot').textContent=choice.name.toUpperCase();
  byId('eventLaps').textContent=`${laps} LAPS`;
  byId('eventConditions').textContent=raceMode==='winter'?'SNOW · FESTIVAL PRESET':preset.name.toUpperCase();
  byId('eventReward').textContent=`+${rewardFor(rewardEvent())} COINS ON FINISH`;
  byId('eventDescription').textContent=event.description;
  for(const card of document.querySelectorAll('.event-card[data-event]')){
    const selected=card.dataset.event===raceMode;
    card.classList.toggle('selected',selected);card.setAttribute('aria-pressed',String(selected));
    card.querySelector('b').textContent=selected?'SELECTED':card.dataset.event==='winter'?'FESTIVAL':'PREVIEW';
  }
  byId('circuitFeature').dataset.feature=activeTrackId;
  byId('circuitPreviewTitle').textContent=choice.name;
  byId('circuitPreviewShot').textContent=choice.shot;
  byId('circuitDescription').textContent=choice.description;
  byId('circuitLength').textContent=`${GOAL.toLocaleString('en-US')} M`;
  byId('circuitEvent').textContent=event.name.toUpperCase();
  for(const card of document.querySelectorAll('[data-circuit]')){
    const selected=card.dataset.circuit===selectedTrackId;
    card.classList.toggle('selected',selected);card.setAttribute('aria-pressed',String(selected));
    card.querySelector('b').textContent=selected?'SELECTED':card.dataset.circuit==='island'?'AUSTRALIA':'ORIGINAL';
  }
}
function syncRaceSelection(){
  activeLapCount=eventLapCount();timeLeft=track.lapSeconds*activeLapCount;
  eventPreviewTime=0;trackPreviewDirty=true;trackPreviewDelta=0;
  positionCarsOnTrack();syncEventPanel();rebuildRoutePickups();updateHud();
}
function selectEvent(mode){
  if(!Object.hasOwn(events,mode)||mode===raceMode)return;
  gameAudio.play('select');raceMode=mode;syncRaceSelection();
}
async function selectCircuit(id){
  if(!Object.hasOwn(circuitChoices,id))return;
  wantedCircuit=id;circuitNotice='';
  if(!tracks[id]){
    circuitNotice='LOADING CIRCUIT…';syncPreviewControls();
    const ready=await loadIsland();
    if(wantedCircuit!==id)return;
    circuitNotice=ready?'':'CIRCUIT UNAVAILABLE · TRY AGAIN';syncPreviewControls();
    if(!ready||!menuOpen||duel||bestRun||tourStartedAt!==null)return;
  }
  syncPreviewControls();
  if(id===selectedTrackId)return;
  gameAudio.play('select');selectedTrackId=id;setTrack(id);syncRaceSelection();
}
function formatRaceTime(seconds){const total=Math.max(0,Math.ceil(seconds)),minutes=Math.floor(total/60),remaining=total%60;return `${String(minutes).padStart(2,'0')}:${String(remaining).padStart(2,'0')}`;}
function recordLapTime(){
  if(duel||lapElapsed<=0||(bestLapTime&&lapElapsed>=bestLapTime))return;
  bestLapTime=lapElapsed;
  try{localStorage.setItem(activeBestLapKey(),String(bestLapTime));}catch{}
  setMessage(`🏆 New best lap: ${formatRaceTime(bestLapTime)}`);
}
function readyToDriveText(){return settings.autoThrottle?'Press Space or tap Drive to go.':'Hold Space, ↑, or Accelerate to go.';}
const soloResultLabels={win:'You win!',loss:'Rival wins',tie:'Dead heat'};
function updateRivalHud(){
  if(!soloRival)return;
  const gap=Math.round(completedLaps*trackLength+playerDistance-soloRival.distance);
  const label=soloResult?soloResultLabels[soloResult]
    :timeLeft<=0?(soloRival.finishTime===null?'Time expired':'Rival wins · time expired')
    :soloRival.finishTime!==null?'2nd · Rival finished'
    :!running?'Side by side on the grid'
    :Math.abs(gap)<2?'Side by side':`${gap>0?'1st · '+gap+' m ahead':'2nd · '+(-gap)+' m behind'}`;
  const element=byId('rivalPosition');if(element.textContent!==label)element.textContent=label;
}
function syncBestRaceOption(){
  const replayStore=currentReplayStore(),button=byId('raceBestButton');
  button.toggleAttribute('data-ready',Boolean(replayStore));
  button.disabled=!replayStore||duelUI.active();
  const label=replayStore?.best?`Best ${replayModule.formatGhostTime(replayStore.best.time)}`
    :replayStore?'Set a first lap':replayUnavailable?'Replay unavailable':'Loading replay…';
  byId('personalBest').textContent=`${circuitChoices[selectedTrackId].name} · ${label}`;
}
function updateBestRival(dt){
  const target=bestRun.target;
  if(!target)return;
  const {progress,lane,pace}=replayModule.sampleGhost(target,lapElapsed),line=decodeRoadOffset(lane);
  const velocity=lapElapsed<target.time?pace*trackLength:0;
  const lateral=dt?(line-bestRun.line)/dt:0;
  bestRun.line=line;bestRun.distance=progress*trackLength;
  opponentOffset=visibleRivalOffset({d:nearbyDuelDistance(bestRun.distance,playerDistance,trackLength),x:line,team:1},{d:playerDistance,x:playerOffset});
  moveOpponent(bestRun.distance,velocity,dt,lateral);
}
function updateBestRaceHud(){
  if(!bestRun)return;
  const target=bestRun.target;
  let label=bestRun.result;
  if(!label){
    if(timeLeft<=0)label='Time expired';
    else if(!target)label='Set your first lap';
    else if(!running)label=`Target ${replayModule.formatGhostTime(target.time)}`;
    else if(lapElapsed>=target.time)label='Rival finished';
    else{
      const gap=Math.round(playerDistance-bestRun.distance);
      label=Math.abs(gap)<2?'Side by side':`${Math.abs(gap)} m ${gap>0?'ahead':'behind'}`;
    }
  }
  const element=byId('bestRacePosition');if(element.textContent!==label)element.textContent=label;
}
let lastBoostFill=-1,lastBoostReadout='';
function updateBoostHud(now){
  const crew=duel&&!duel.captain;
  const clock=crew?now-duel.startAt-DUEL_DELAY_MS:pausedAt??now,winter=raceMode==='winter';
  const remaining=finished||timeLeft<=0?0:Math.max(0,(crew?duel.boostEnd??0:nitroUntil)-clock);
  const active=remaining>0&&(!duel||duel.go);
  const fraction=active?clamp(remaining/(crew?COASTAL_NITRO_MS:nitroMeterSpan||1),0,1):winter?winterLights/WINTER_LIGHTS_TARGET:0;
  const fill=Math.round(fraction*1000);
  if(fill!==lastBoostFill){
    boostGauge.style.setProperty('--nitro-level',fill/1000);lastBoostFill=fill;
  }
  // Show the strength that's still in effect, even after the window to chain another pickup closes.
  const tier=nitroBoostLevel>=1.6?3:nitroBoostLevel>=1.35?2:1;
  const mode=!active?(winter?'lights':'idle'):winter?'frost':raceMode==='nitro'&&tier>1?'chain':'active';
  const label=mode==='lights'?`LIGHTS ${winterLights}/${WINTER_LIGHTS_TARGET}`:mode==='frost'?'FROST BOOST'
    :mode==='chain'?(tier===3?'OVERDRIVE ×3':'SUPER NITRO ×2'):active?'NITRO ACTIVE':'NITRO';
  const seconds=active?(Math.ceil(remaining/100)/10).toFixed(1):null;
  const low=active&&remaining<=800,hit=active&&!crew&&clock-nitroMeterHitAt<240;
  const status=[mode,label,seconds,low,hit].join('|');
  if(status===lastBoostReadout)return;
  lastBoostReadout=status;
  boostGauge.dataset.mode=mode;
  boostGauge.toggleAttribute('data-low',low);boostGauge.toggleAttribute('data-hit',hit);
  boostLabel.textContent=label;boostTime.textContent=seconds===null?(winter?'':'—'):`${seconds}s`;
  boostMeter.setAttribute('aria-valuenow',Math.round(fraction*100));
  boostMeter.setAttribute('aria-valuetext',seconds!==null?`${seconds} seconds remaining`
    :winter?`${winterLights} of ${WINTER_LIGHTS_TARGET} lights collected`:'No boost active. Collect a pickup.');
}
function updateHud(){
  updateRivalHud();updateBestRaceHud();updateSpeedometer();
  const goal=duel?Math.floor(duel.length):GOAL;
  const now=performance.now(),distance=clamp(playerDistance,0,goal),boost=getNitroStrength(pausedAt??now);
  updateBoostHud(now);
  byId('distance').innerHTML=`${Math.floor(distance)} <i>/ ${goal}</i>`;
  byId('lapStatus').textContent=`LAP ${Math.min(activeLapCount,completedLaps+1)} / ${activeLapCount}`;
  byId('lapTime').textContent=`${duel?'RACE':'LAP'} ${bestRun?replayModule.formatGhostTime(lapElapsed):formatRaceTime(lapElapsed)}`;
  byId('bestLap').hidden=Boolean(duel);
  byId('bestLap').textContent=bestRun?(bestRun.store.best?`BEST ${replayModule.formatGhostTime(bestRun.store.best.time)}`:'BEST --:--'):bestLapTime?`BEST ${formatRaceTime(bestLapTime)}`:'BEST --:--';
  byId('laneStatus').textContent=duel?(duel.captain?'CAPTAIN':'CREW'):'FREE STEER';
  byId('laneLeft').classList.toggle('active',steering.left>0);byId('laneRight').classList.toggle('active',steering.right>0);
  byId('driverStatus').textContent=finished?(duel?'Duel finished':bestRun?'Best-lap challenge complete!':`${events[raceMode].name} complete!`):duel&&!duel.go?'Hold Accelerate for the green light':duel?.status?duel.status:paused?'Race paused — press P or Resume':running?(nitroChain>1?`Nitro chain ×${nitroChain}`:boost>.12?'Turbo engaged':braking?'Braking':throttleActive()?(settings.autoThrottle?'Auto-throttle on':'Accelerating'):'Coasting'):timeLeft<=0?'Time is up — press Restart':readyToDriveText();
}
function setSteering(side,held){
  if(held&&(menuOpen||!gameStarted||paused||finished||(duel&&!duel.captain)))return;
  const value=Number(held);
  if(steering[side]===value)return;
  steering[side]=value;updateHud();
}
function activateNitro(now,duration,power=1){
  gameAudio.play('boost',raceMode==='nitro'?nitroChain:0);
  if(now>=nitroUntil){nitroStartedAt=now;nitroBoostLevel=power;}else nitroBoostLevel=Math.max(nitroBoostLevel,power);
  nitroMeterHitAt=now;
  const until=now+duration*raceTune.duration;
  if(until>nitroUntil){nitroUntil=until;nitroMeterSpan=until-now;}
}
function raceSpeedLimit(boost){return MAX_SPEED*raceTune.top*(1+.65*boost)*(1+(raceTune.peak-1)*Math.min(boost,1));}
function getNitroStrength(now){if(now>=nitroUntil){nitroBoostLevel=1;return 0;}const fadeIn=clamp((now-nitroStartedAt)/320,0,1),fadeOut=clamp((nitroUntil-now)/620,0,1);return fadeIn*fadeOut*nitroBoostLevel;}
function dampValue(current,target,lambda,dt){return current+(target-current)*(1-Math.exp(-lambda*dt));}
function dampAngle(current,target,lambda,dt){const delta=Math.atan2(Math.sin(target-current),Math.cos(target-current));return current+delta*(1-Math.exp(-lambda*dt));}
function animatePickups(now,dt){
  for(const pickup of pickups)if(pickup.visible){
    const {baseY,distance}=pickup.userData;
    pickup.position.y=baseY+Math.sin(now*.003+distance)*.3;
    pickup.rotateY(dt*.85);
  }
}
function collectPickups(now,before,beforeOffset){
  const lapStart=duel?Math.floor(before/trackLength)*trackLength:0;
  for(const pickup of pickups){
    const {collected,distance,offset,kind,index}=pickup.userData;
    if(collected||!crossesPad(before,playerDistance,beforeOffset,playerOffset,distance+lapStart,offset,4,raceMode==='nitro'?4.4:3.7))continue;
    pickup.userData.collected=true;pickup.visible=false;
    if(duel)duel.pads|=1<<index;
    if(kind==='light'){
      if(winterLights<WINTER_LIGHTS_TARGET){
        winterLights++;
        if(winterLights===WINTER_LIGHTS_TARGET){
          activateNitro(now,WINTER_BOOST_MS);
          setMessage('❄ Frost Boost! Hold Accelerate to pull ahead.');
        }else{
          gameAudio.play('select');
          setMessage(`❄ Festival lights ${winterLights}/${WINTER_LIGHTS_TARGET} — steer toward the next light!`);
        }
      }
    }else if(raceMode==='nitro'&&kind==='nitro'){
      if(now-lastNitroCollect>3000)nitroChain=0;
      lastNitroCollect=now;
      if(nitroChain>=3){
        nitroChain=0;gameAudio.play('denied');setMessage('⛔ Chain limit reached — this nitro is not valid.');
      }else{
        nitroChain++;
        const power=nitroChain>=3?1.6:nitroChain===2?1.35:1.1,duration=nitroChain>=3?5200:nitroChain===2?3600:2800,targetSpeed=nitroChain>=3?100:nitroChain===2?78:65;
        speed=Math.max(speed,targetSpeed*raceTune.top*raceTune.peak);activateNitro(now,duration,power);
        setMessage(nitroChain>=3?'🔥 OVERDRIVE x3 — maximum speed!':nitroChain===2?'⚡ SUPER NITRO x2 — speed increased!':'⚡ Nitro chain started — catch the next one within 3 seconds!');
      }
    }else if(kind==='boost'){
      speed=Math.min(raceSpeedLimit(1),speed+12*raceTune.peak);activateNitro(now,1450);setMessage('⚡ Turbo boost collected!');
    }else{
      activateNitro(now,COASTAL_NITRO_MS);setMessage('⚡ Nitro engaged — turbo boost active!');
    }
    updateHud();
  }
}
function startDriving(){
  if(menuOpen||!gameStarted||finished||paused||braking||timeLeft<=0)return;
  accelerating=true;autoThrottleEngaged=!duel&&settings.autoThrottle;
  if(duel){byId('driveButton').classList.add('pressed');duelUI?.nudge();return;}
  speed=Math.max(speed,8);
  if(!running){
    running=true;
    if(bestRun)bestRun.record=replayModule.createGhostRecorder(encodeRoadOffset(playerOffset),replayLimit());
    setMessage(bestRun?(bestRun.target?'The red car is driving your fastest lap.':'Finish this lap to set the red car’s pace.'):raceMode==='winter'?`Steer through ${WINTER_LIGHTS_TARGET} green lights for Frost Boost.`:settings.autoThrottle?'Auto-throttle on — hold ↓ or Brake to slow down.':'Use ↑ / Space to accelerate, ↓ to brake, and hold ← / → to steer.');
  }
  byId('driveButton').classList.add('pressed');updateHud();
}
function stopDriving(){const was=accelerating;accelerating=false;byId('driveButton').classList.remove('pressed');if(duel&&was)duelUI?.nudge();}
function togglePause(){
  if(duel||finished||!running)return;
  paused=!paused;
  const now=performance.now();
  if(paused)pausedAt=now;
  else{
    const elapsed=now-pausedAt;
    if(nitroUntil>pausedAt){nitroStartedAt+=elapsed;nitroUntil+=elapsed;nitroMeterHitAt+=elapsed;}
    if(nitroChain)lastNitroCollect+=elapsed;
    pausedAt=null;
  }
  releaseDriveInputs();
  if(paused)gameAudio.stopEngine();
  gameAudio.play(paused?'pause':'resume');byId('pauseButton').textContent=paused?'RESUME':'PAUSE';
  setMessage(paused?'Race paused — press Esc or Resume to continue. R restarts, Q returns to the menu.':settings.autoThrottle?'Race resumed — press Space or Drive to re-engage auto-throttle.':'Race resumed — hold Space to accelerate.');
}
function startBraking(){if(menuOpen||!gameStarted||paused||finished||duel&&!duel.captain)return;braking=true;stopDriving();updateHud();}
function stopBraking(){braking=false;updateHud();}
function finishRace(playerFinishTime){
  if(finished)return;
  autoThrottleEngaged=false;gameAudio.stopEngine();gameAudio.play('finish');running=false;finished=true;
  accelerating=false;braking=false;speed=0;stopDriving();completedLaps=activeLapCount;
  byId('driveButton').disabled=true;byId('driveButton').textContent='FINISHED';
  if(duel){showDuelBanner('Crossed the line · confirming…');updateHud();return;}
  if(bestRun){
    const previous=bestRun.target?.time,improved=bestRun.store.save(bestRun.record?.samples);
    const diff=previous===undefined?null:Math.abs(previous-lapElapsed);
    bestRun.result=improved?(previous===undefined?'First lap set':'New personal best!'):diff!==null&&diff<.005?'Matched your best':'Your best run wins';
    const split=diff!==null?(diff<.005?' · Same pace':` · ${diff.toFixed(2)} s ${lapElapsed<previous?'faster':'slower'}`):'';
    setMessage(`${bestRun.result} · ${replayModule.formatGhostTime(lapElapsed)}${split}`,5500);
    byId('resetButton').focus({preventScroll:true});updateHud();return;
  }
  byId('finishShopButton').hidden=false;
  soloResult=soloRaceResult(playerFinishTime,soloRival.finishTime);
  const reward=awardCustomsCoins(customs,rewardEvent());
  setMessage(`🏁 ${soloResultLabels[soloResult]} · +${reward} coins for finishing`,4200);updateHud();
}
function returnToCustoms(){
  if(!finished)return;
  returnToMenu('shop');
}
function returnToMenu(tab){
  resetRace({silent:true});menuOpen=true;gameStarted=false;
  byId('rivalHud').hidden=true;
  document.body.classList.add('menu-open');
  byId('homeMenu').classList.remove('hidden');byId('homeMenu').inert=false;
  openMenuTab(tab);document.querySelector(`[data-menu-tab=${tab}]`).focus({preventScroll:true});
}
function resetRace({silent=false}={}){
  installRaceConceptCars();autoThrottleEngaged=false;gameAudio.stopEngine();if(!silent)gameAudio.play('grid');
  running=finished=paused=accelerating=braking=false;pausedAt=null;
  speed=playerDistance=completedLaps=lapElapsed=hudAccumulator=0;
  timeLeft=track.lapSeconds*activeLapCount;
  nitroStartedAt=nitroUntil=nitroChain=lastNitroCollect=nitroMeterSpan=0;nitroBoostLevel=1;nitroMeterHitAt=-Infinity;
  positionCarsOnTrack(!silent);resetLapPickups();
  byId('finishShopButton').hidden=true;byId('driveButton').disabled=false;
  syncDriveLabel();byId('pauseButton').textContent='PAUSE';
  setMessage(bestRun?readyToDriveText():settings.autoThrottle?'Press Space or Drive once to engage auto-throttle.':raceMode==='nitro'?'Hold Accelerate and chain nitros for overdrive!':`Hold Accelerate or Space. Complete ${activeLapCount} laps and hold ← / → to steer.`);
  if(bestRun&&!silent)byId('driveButton').focus({preventScroll:true});
  updateHud();
}
function startBestRace(){
  const store=currentReplayStore();
  if(!store||!menuOpen||duelUI.active()||tourStartedAt!==null||renderer.getContext().isContextLost())return;
  bestRun={store,solo:{mode:raceMode,laps:activeLapCount}};
  raceMode='coastal';activeLapCount=1;rebuildRoutePickups();resetRace({silent:true});
  byId('bestRaceHud').hidden=false;byId('duelExit').hidden=false;byId('duelExit').textContent='BACK';
  beginRace();
}
function exitBestRace(){
  const {mode,laps}=bestRun.solo;bestRun=null;
  raceMode=mode;activeLapCount=laps;setTrack(selectedTrackId);raceTuneId=customs.tune;raceTune=tuneFor(raceTuneId);bestLapTime=readBestLap();
  byId('bestRaceHud').hidden=true;byId('duelExit').hidden=true;
  rebuildRoutePickups();returnToMenu('multiplayer');
  byId('raceBestButton').focus({preventScroll:true});
}
function showDuelBanner(text){
  const banner=byId('duelBanner');banner.hidden=!text;
  if(banner.textContent!==text)banner.textContent=text;
}
const CALLS=[['🔥','GO GO!'],['⬅','STEER LEFT'],['➡','STEER RIGHT'],['🤝','HOLD TOGETHER']];
const TEAM_NAMES=['TIDE','FLARE'],TEAM_COLORS=['#3ee6ff','#ff4fa3'];
function makeTeamMark(color){
  const mark=new THREE.Mesh(new THREE.RingGeometry(1.5,1.9,40),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9,side:THREE.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
  mark.scale.set(1,2.1,1);mark.rotation.x=-Math.PI/2;mark.visible=false;mark.renderOrder=3;scene.add(mark);return mark;
}
const teamMarks=TEAM_COLORS.map(makeTeamMark);
function placeTeamMark(mark,car){
  mark.visible=Boolean(duel);
  if(!duel)return;
  mark.position.set(car.position.x,car.position.y-(car.userData.groundOffset||.12)+.07,car.position.z);
  mark.rotation.set(-Math.PI/2,0,0);mark.rotateZ(car.rotation.y);
}
function buildTeamHud(){
  const hud=byId('teamHud');
  hud.replaceChildren(...[0,1].map(team=>{
    const row=document.createElement('div');row.className=`team-row team-${team}`;row.dataset.team=String(team);
    const size=duel.teams[team].size||duel.teams[team].members.length;
    row.innerHTML=`<b>${TEAM_NAMES[team]}</b><span class="pedals" aria-hidden="true">${'<i></i>'.repeat(size)}</span><em></em><span class="sync" aria-hidden="true"><span></span></span>`;
    duel.teams[team].members.forEach((member,i)=>{
      const pedal=row.querySelector('.pedals').children[i];
      if(member.id===duel.id)pedal.classList.add('your-pedal');
    });
    return row;
  }));
}
function teamPressing(team){
  // Everyone's pedal, with your own shown instantly rather than after the network round trip.
  const fresh=performance.now()-duel.heardAt<=700;
  return duel.teams[team].members.map(member=>!duel.result&&(member.id===duel.id?accelerating&&!braking:fresh&&member.throttle));
}
function renderTeamHud(){
  const rows=byId('teamHud').children;
  for(const team of [0,1]){
    const row=rows[team],state=duel.teams[team],flags=teamPressing(team),on=flags.filter(Boolean).length;
    const powered=carPowered(on,state.need),sync=team===duel.team&&duel.captain?duel.sync:duel.shown[team].sync;
    row.classList.toggle('mine',team===duel.team);row.classList.toggle('powered',powered);
    [...row.querySelector('.pedals').children].forEach((pedal,index)=>pedal.classList.toggle('on',Boolean(flags[index])));
    const ownMissing=team===duel.team&&!accelerating;
    row.querySelector('em').textContent=duel.result?'FINAL':powered?`${on}/${state.need} ⚡ POWERED`:`${on}/${state.need} · ${ownMissing?'HOLD ACCEL':'WAITING'}`;
    row.querySelector('.sync span').style.width=`${Math.round(sync*100)}%`;
  }
}
function buildCallPad(){
  const pad=byId('callPad');
  pad.replaceChildren(...CALLS.map(([icon,label],index)=>{
    const button=document.createElement('button');button.type='button';button.dataset.call=String(index);
    button.setAttribute('aria-label',`Tell your team: ${label}`);button.innerHTML=`<span aria-hidden="true">${icon}</span><small>${label}</small>`;
    return button;
  }));
}
let callToastTimer=0;
function showToast(text,duration=2200){
  const toast=byId('callToast');toast.hidden=false;toast.textContent=text;
  clearTimeout(callToastTimer);callToastTimer=setTimeout(()=>{toast.hidden=true;},duration);
}
const showCall=(name,k)=>showToast(`${CALLS[k][0]} ${name}: ${CALLS[k][1]}`);
function sendCall(k){
  if(!duel||!duel.go||duel.result)return;
  const now=performance.now();
  if(now-(duel.lastCallAt??-Infinity)<500)return;
  duel.lastCallAt=now;duel.call={n:(duel.call?.n??0)+1,k};
  showCall('You',k);duelUI.nudge();
}
function duelRaceControls(active){
  document.body.classList.toggle('duel-racing',active);
  document.body.classList.toggle('duel-crew',active&&!duel?.captain);
  byId('pauseButton').hidden=active;byId('resetButton').hidden=active;
  byId('duelHud').hidden=!active;byId('duelExit').hidden=!active;
  byId('teamHud').hidden=!active;byId('callPad').hidden=!active;
  if(!active){byId('callToast').hidden=true;steering.left=steering.right=0;}
  else{
    buildTeamHud();buildCallPad();
    byId('duelRole').textContent=duel.captain?`🏁 TEAM ${TEAM_NAMES[duel.team]} · STEER + PEDAL`:`⚡ TEAM ${TEAM_NAMES[duel.team]} · HOLD ACCELERATE`;
  }
  byId('duelExit').textContent='LEAVE';
}
function exitDuelRace(){
  if(!duel)return;
  if(!duel.result)duelUI.leave('You left the duel.');
  const solo=duel.solo;duel=null;
  raceTuneId=customs.tune;raceTune=tuneFor(raceTuneId);bestLapTime=readBestLap();
  raceMode=solo.mode;activeLapCount=solo.laps;setTrack(selectedTrackId);applyWeather(solo.weather);
  showOpponentLook(null);
  teamMarks.forEach(mark=>{mark.visible=false;});
  rebuildRoutePickups();duelRaceControls(false);showDuelBanner('');returnToMenu('multiplayer');
}
function endDuel(text){
  if(!duel||duel.result)return;
  duel.result=true;running=false;finished=true;speed=0;duel.powered=false;steering.left=steering.right=0;
  releaseDriveInputs();gameAudio.stopEngine();
  byId('driveButton').disabled=true;byId('driveButton').textContent='FINISHED';
  byId('callPad').hidden=true;renderTeamHud();updateHud();
  byId('duelExit').textContent='LOBBY';byId('duelExit').focus({preventScroll:true});
  byId('duelPosition').textContent='Final result';showDuelBanner(text);
}
// The car other drivers see: what is actually installed on this screen, never a Shop preview.
function duelLook(){
  const showroom=showroomCars[selectedCar];
  const car=showroom?(showroom.model&&!showroom.locked?selectedCar:garageColor):selectedCar;
  const outfit=outfitFor(customs);
  const shell=!showroomCars[car];
  return {car,paint:shell?outfit.paint:'factory',number:outfit.number,flame:outfit.flame,
    livery:shell&&outfit.paint==='studio'?outfit.livery:null,rims:shell?outfit.rims:'stock'};
}
let opponentLookKey='solo',clearOpponentPaint=()=>{};
function showOpponentLook(look,loaded=false){
  // null restores the solo red rival.
  const key=look?`${look.car}/${look.paint}/${look.number}/${look.rims}/${look.livery?Object.values(look.livery).join('+'):''}`:'solo';
  if(key===opponentLookKey||(!loaded&&`wait/${key}`===opponentLookKey))return;
  const showroom=look&&showroomCars[look.car];
  const ready=!showroom||(showroom.model&&!showroom.locked);
  if(!ready){
    opponentLookKey=`wait/${key}`;
    const race=duel;
    if(!showroom.locked)loadShowroomCar(look.car).then(()=>{
      if(duel===race&&showroom.model&&opponentLookKey===`wait/${key}`)showOpponentLook(look,true);
    });
  }
  clearOpponentPaint();clearOpponentPaint=()=>{};
  if(ready)opponentLookKey=key;
  if(ready&&showroom){
    installShowroomCar(opponentCar,showroom);
  }else{
    const color=look&&Object.hasOwn(garageNames,look.car)?look.car:'red';
    if(conceptCarSource)installConceptCar(opponentCar,conceptCarSource,color,Boolean(look));
    else{
      // Independent paint materials: a missing asset must not turn both cars the same color.
      rivalPaint.color.set(primaryColors[color]);
      rivalTrim.color.set(color==='blue'?'#45bbff':secondaryColors[color]);
      opponentCar.clear();opponentCar.add(...proceduralOpponent.parts);opponentCar.userData={...proceduralOpponent.data};
      fitRaceShadow(opponentCar,2.55,5.45);
    }
    if(look&&!showroom)clearOpponentPaint=applyCustomsPaint(opponentCar,look);
  }
}
function applyTeamLook(){
  // Everyone on a team shares the captain's car. Swap in a showroom model if it finished downloading.
  const look=duel.look,car=showroomCars[look.car];
  if(car?.model&&!car.locked){
    if(activePlayerModel!==look.car){
      removeRacePaint();installShowroomCar(playerCar,car);turboFx=createTurboFx(playerCar);activePlayerModel=look.car;
    }
  }else equipGarageCar(Object.hasOwn(garageNames,look.car)?look.car:garageColor);
  applyRaceOutfit(look);
}
function receiveDuel(state,clock){
  for(const team of state.teams){
    const showroom=showroomCars[team.look?.car];
    // Start fetching every captain's car as soon as it is shared in the lobby.
    if(menuOpen&&!duel&&showroom&&!showroom.locked&&!showroom.model&&!showroom.request&&!showroom.error)loadShowroomCar(team.look.car);
  }
  if(state.phase==='countdown'||state.phase==='race'){
    if(!duel){
      if(!menuOpen||renderer.getContext().isContextLost()){
        duelUI.leave('Could not open the grid. Return to the menu and check your graphics.');return;
      }
      if(tourStartedAt!==null)endTrackTour();
      setTrack('west'); // Team duels always race West Bay, whatever solo event is selected.
      const grid=GRID_X.map(x=>({p:0,x,speed:0,sync:0,vel:0}));
      duel={id:state.you,team:state.team,captain:state.captain,round:state.round,startAt:clock.startAt,go:false,result:false,
        length:trackLength*state.laps,
        look:state.teams[state.team].look,teams:state.teams,samples:[[],[]],shown:grid,rivalDistance:0,rivalOffset:GRID_X[1-state.team],rivalSpeed:0,rivalBoost:0,
        lastLabel:0,sync:0,pads:0,powered:false,call:null,seen:{},heardAt:performance.now(),solo:{mode:raceMode,laps:activeLapCount,weather:weatherMode}};
      for(const member of state.teams[state.team].members)duel.seen[member.id]=member.call?.n??0;
      raceMode='coastal';activeLapCount=state.laps;rebuildRoutePickups();resetRace({silent:true});
      showOpponentLook(state.teams[1-state.team].look);
      beginRace();duelRaceControls(true);byId('duelPosition').textContent='On the grid';showDuelBanner('Get ready');
      const race=duel,car=showroomCars[race.look.car];
      if(!race.captain&&car&&!car.model)loadShowroomCar(race.look.car).then(()=>{
        if(duel===race&&!race.result&&car.model)applyTeamLook();
      });
    }
    if(duel.round!==state.round)return;
    duel.retrying=false;duel.teams=state.teams;duel.heardAt=performance.now();
    if(!duel.go)duel.startAt=clock.startAt;
    ingestTeamSamples(state);
    for(const member of state.teams[duel.team].members){
      const call=member.call;
      if(call&&call.n>(duel.seen[member.id]??0)){
        duel.seen[member.id]=call.n;
        if(member.id!==duel.id)showCall(member.name,call.k);
      }
    }
  }else if(duel&&!duel.result&&state.last_result?.round===duel.round){
    const result={...state,...state.last_result};
    duel.teams=state.teams;ingestTeamSamples(state);
    duel.drain=result.reason==='finish';lapElapsed=result.elapsed/1000;
    if(!finished)gameAudio.play(result.winner===duel.team?'finish':'denied');
    endDuel(duelResults[result.reason]?.(result)||'Race ended.');
  }
}
function ingestTeamSamples(state){
  state.teams.forEach((team,index)=>{
    // A captain's own car is simulated here; only the other cars are replayed from samples.
    if(index===duel.team&&duel.captain)return;
    for(const sample of team.samples??[])addPeerSample(duel.samples[index],sample);
  });
}
function duelCarSample(){
  if(!duel?.go||duel.result||!duel.captain)return null;
  return {p:finished?1:clamp(playerDistance/duel.length,0,1),x:Math.round(playerOffset*1000)/1000,speed:Math.round(speed*100)/100,sync:Math.round(duel.sync*1000)/1000,
    boost:Math.round(getNitroStrength(lastFrame)*1000)/1000,boostEnd:nitroUntil>lastFrame?Math.round(nitroUntil-duel.startAt):0,pads:duel.pads,
    t:Math.max(0,Math.round(lastFrame-duel.startAt))};
}
function updateDuelCars(now,dt){
  const clock=now-duel.startAt-DUEL_DELAY_MS;
  for(const team of [0,1]){
    const own=team===duel.team;
    if(own&&duel.captain)continue;
    const pose=peerPose(duel.samples[team],clock,duel.length);
    if(!pose)continue;
    const shown=duel.shown[team]=advanceDuelPose(duel.shown[team],pose,dt,duel.length);
    const boost=pose.boost;
    if(own){
      playerDistance=shown.p*duel.length;playerOffset=shown.x;speed=duel.result?0:shown.speed;playerLateral=shown.vel;
      if(!duel.result&&pose.boostEnd>(duel.boostEnd??0))gameAudio.play('boost');
      duel.boost=boost;duel.boostEnd=pose.boostEnd;
      updateDuelLaps();
      for(const pickup of pickups)pickup.visible=!(pose.pads&(1<<pickup.userData.index));
    }else{
      duel.rivalDistance=shown.p*duel.length;duel.rivalSpeed=shown.speed;duel.rivalBoost=boost;
      duel.rivalOffset=shown.x;
    }
  }
}
function updateDuelLaps(){
  const laps=completedDuelLaps(playerDistance,trackLength,activeLapCount);
  if(laps!==completedLaps){
    completedLaps=laps;
    if(!duel.result&&laps<activeLapCount){
      if(duel.captain)resetLapPickups();
      gameAudio.play('lap');showToast(`LAP ${laps+1} / ${activeLapCount}`,1200);
    }
    updateHud();
  }
}
function updateDuel(now,dt){
  if(duel.result){
    if(duel.drain)updateDuelCars(now,dt);
    return;
  }
  if(!duel.go){
    const count=Math.ceil((duel.startAt-now)/1000);
    if(count>0){showDuelBanner(String(count));}
    else{duel.go=true;running=true;showDuelBanner('GO!');gameAudio.play('grid');updateHud();}
    if(!duel.go){if(now-duel.lastLabel>120){duel.lastLabel=now;renderTeamHud();}return;}
  }
  if(!finished)lapElapsed=Math.max(0,(now-duel.startAt)/1000);
  if(now-duel.startAt>850&&!finished)showDuelBanner('');
  // The crew's pedals decide whether the shared car is powered.
  const team=duel.teams[duel.team],pressing=teamPressing(duel.team).filter(Boolean).length;
  duel.powered=carPowered(pressing,team.need);
  if(duel.captain){
    const size=team.size||team.members.length,sync=stepSync(duel.sync,dt,pressing,size);
    duel.sync=sync.meter;
    if(sync.fired){activateNitro(now,SYNC_BOOST_MS);showToast('✦ SYNC BOOST! Everyone held together.',1800);}
  }
  updateDuelCars(now,dt);
  if(now-duel.lastLabel>120){
    duel.lastLabel=now;renderTeamHud();
    // The HUD compares current progress, not the intentionally delayed visual pose.
    const other=peerPose(duel.samples[1-duel.team],now-duel.startAt,duel.length);
    const mine=duel.captain?playerDistance:(peerPose(duel.samples[duel.team],now-duel.startAt,duel.length)?.p??0)*duel.length;
    const gap=Math.round(mine-(other?.p??0)*duel.length),lapsApart=Math.floor(Math.abs(gap)/trackLength);
    const margin=lapsApart?`${lapsApart} ${lapsApart===1?'lap':'laps'}`:`${Math.abs(gap)} m`;
    byId('duelPosition').textContent=duel.retrying?'Reconnecting…':finished?'Confirming finish':Math.abs(gap)<2?'Side by side':`${gap>0?'Ahead':'Behind'} · ${margin}`;
    duel.status=duel.powered?`Car powered ${pressing}/${team.need}${duel.captain?' · steer with ← / →':''}`:accelerating?`Waiting for teammates — ${pressing}/${team.need} pedals held`:`Hold Accelerate — everyone on your team is needed (${pressing}/${team.need})`;
    updateHud();
  }
}
function moveOpponent(distance,velocity,dt,lateral=0){
  const pose=trackPose(distance,opponentOffset);
  opponentCar.position.set(pose.x,pose.y+(opponentCar.userData.groundOffset||.12),pose.z);
  opponentCar.rotation.x=dampValue(opponentCar.rotation.x,pose.pitch,8,dt);
  opponentCar.rotation.y=dampAngle(opponentCar.rotation.y,pose.angle+steerYaw(lateral,velocity),8,dt);
  animateWheels(opponentCar.userData.wheels,velocity,lateral,dt);
}
function drawTurntable(viewRenderer,viewScene,viewCamera,root,shadow,bounds){
  if(!viewRenderer)return;
  shadow.rotation.y=root.rotation.y;
  shadow.scale.set((bounds.max.x-bounds.min.x)*1.5,1,(bounds.max.z-bounds.min.z)*1.25);
  viewRenderer.render(viewScene,viewCamera);
}
function renderMenuPreview(dt){
  if(menuTab==='cars'&&previewRoot.children.length){
    if(!previewDragging&&!reducedMotion.matches)previewRoot.rotation.y+=dt*.35;
    drawTurntable(previewRenderer,previewScene,previewCamera,previewRoot,previewShadow,showroomCars[previewSelectedCar].bounds);
  }else if(['home','garage','shop'].includes(menuTab)&&garagePreviewBounds){
    if(shopFx&&menuTab==='shop')updateTurboFx(lastFrame,shopNitroActive?.78:0,shopFx);
    if(!shopNitroActive&&!garagePreviewDragging&&!reducedMotion.matches)garagePreviewRoot.rotation.y+=dt*.28;
    drawTurntable(garagePreviewRenderer,garagePreviewScene,garagePreviewCamera,garagePreviewRoot,garageShadow,garagePreviewBounds);
  }else if(trackPreviewStages[menuTab]){
    renderTrackPreview(dt);
  }
}
function selectWeatherView(view){
  if(!Object.hasOwn(track.views,view)||view===weatherView)return;
  gameAudio.play('tab');weatherView=view;trackPreviewDirty=true;
  for(const button of document.querySelectorAll('[data-weather-view]'))
    button.setAttribute('aria-pressed',String(button.dataset.weatherView===view));
}
function syncPreviewControls(){
  const reduced=reducedMotion.matches;
  lastPreviewReduced=reduced;
  for(const [tab,prefix] of [['weather','weather'],['events','event'],['circuits','circuit']]){
    const weather=tab==='weather',paused=previewPaused[tab];
    const button=byId(`${prefix}PreviewMotion`),status=byId(`${prefix}PreviewStatus`);
    button.hidden=reduced||(weather&&weatherMode==='sunset');
    button.textContent=weather?(paused?'Play weather':'Pause weather'):(paused?'Play preview':'Pause preview');
    status.textContent=tab==='circuits'&&circuitNotice?circuitNotice:reduced?'STILL PREVIEW':paused&&(!weather||weatherMode!=='sunset')?'PREVIEW PAUSED':tab==='events'?'LIVE EVENT PREVIEW':'LIVE CIRCUIT PREVIEW';
  }
}
function renderTrackPreview(dt){
  if(lastPreviewReduced!==reducedMotion.matches){syncPreviewControls();trackPreviewDirty=true;}
  const weather=menuTab==='weather',event=menuTab==='events',mode=weather?weatherMode:raceWeather();
  const animate=!previewPaused[menuTab]&&!reducedMotion.matches&&(!weather||mode!=='sunset');
  if(animate)trackPreviewDelta+=dt;
  if(!trackPreviewDirty&&(!animate||trackPreviewDelta<1/30))return;
  if(!weather&&animate)eventPreviewTime+=trackPreviewDelta;
  const drift=reducedMotion.matches?0:Math.sin(eventPreviewTime*.5)*.10;
  const shot=weather?track.views[weatherView]:track.id==='island'?track.views.lighthouse+drift:(event?events[raceMode].view:track.views.viaduct)+drift;
  const {position,target}=track.tour(shot);
  trackPreviewCamera.position.copy(position);trackPreviewCamera.lookAt(target);
  drawRaceScene(trackPreviewCamera,animate?trackPreviewDelta:0,{mode,festival:event&&raceMode==='winter'});
  trackPreviewDirty=false;trackPreviewDelta=0;
}
function updateChaseCamera(dt){
  cameraForward.set(-Math.sin(playerCar.rotation.y),0,-Math.cos(playerCar.rotation.y));
  // Keep the close chase framing, but lead the upcoming corner as speed rises.
  const profile=chaseProfiles[settings.camera];
  const ahead=trackPose(playerDistance+profile.lead,playerOffset);
  cameraTarget.set(playerCar.position.x,playerCar.position.y+.35,playerCar.position.z).addScaledVector(cameraForward,5.2);
  cameraTarget.x+=(ahead.x-playerCar.position.x)*.30;
  cameraTarget.z+=(ahead.z-playerCar.position.z)*.30;
  // On hills, look up or down the road and keep the camera above the asphalt behind the car.
  cameraTarget.y+=Math.tan(playerCar.rotation.x)*5.2+(ahead.y-playerCar.position.y)*.30;
  cameraPosition.set(playerCar.position.x,playerCar.position.y+profile.height,playerCar.position.z).addScaledVector(cameraForward,-profile.distance);
  if(track.id!=='west')cameraPosition.y=Math.max(playerCar.position.y,trackPose(playerDistance-profile.distance,playerOffset).y)+profile.height;
  const rivalAt=bestRun?.target?bestRun.distance:duel?nearbyDuelDistance(duel.rivalDistance,playerDistance,trackLength):null;
  if(rivalAt!==null){
    // When they're alongside, frame both cars (even on a portrait screen). Return to the normal chase as the gap opens.
    const gap=rivalAt-playerDistance,weight=1-THREE.MathUtils.smoothstep(Math.abs(gap),8,25);
    const separation=opponentOffset-playerOffset,shift=separation*.5*weight;
    const horizontal=Math.tan(THREE.MathUtils.degToRad(profile.fov*.5))*Math.max(.45,camera.aspect);
    const pullback=clamp((Math.abs(separation)*.5+3.5)/horizontal-profile.distance+Math.max(0,-gap)*.6,0,52)*weight;
    cameraPosition.x-=cameraForward.z*shift;cameraPosition.z+=cameraForward.x*shift;
    cameraTarget.x-=cameraForward.z*shift;cameraTarget.z+=cameraForward.x*shift;
    cameraPosition.addScaledVector(cameraForward,-pullback);cameraPosition.y+=Math.min(5.5,pullback*.15);
  }
  camera.position.lerp(cameraPosition,1-Math.exp(-8*dt));
  cameraLookMatrix.lookAt(camera.position,cameraTarget,camera.up);
  cameraDesiredQuaternion.setFromRotationMatrix(cameraLookMatrix);
  camera.quaternion.slerp(cameraDesiredQuaternion,1-Math.exp(-10*dt));
}
const trackTour=byId('trackTour'),watchTrack=byId('watchTrack'),closeTrackTour=byId('closeTrackTour');
let tourStartedAt=null,tourShot=-1;
function startTrackTour(){
  if(!menuOpen||menuTab!=='home'||tourStartedAt!==null)return;
  tourStartedAt=performance.now();tourShot=-1;
  gameAudio.play('select');
  byId('homeMenu').inert=true;
  frame.classList.add('tour-active');
  trackTour.hidden=false;
  closeTrackTour.focus();
}
function endTrackTour(){
  if(tourStartedAt===null)return;
  tourStartedAt=null;
  frame.classList.remove('tour-active');
  trackTour.hidden=true;
  byId('homeMenu').inert=false;
  watchTrack.focus();
}
function renderTrackTour(elapsed,dt){
  const view=track.tour(elapsed,reducedMotion.matches);
  camera.position.copy(view.position);camera.lookAt(view.target);
  if(view.shot!==tourShot){
    tourShot=view.shot;
    byId('trackTourTitle').textContent=track.tourLabels[tourShot];
  }
  drawRaceScene(camera,dt);
}
function placePlayer(dt,bounce=0){
  const pose=trackPose(playerDistance,playerOffset);
  playerCar.position.set(pose.x,pose.y+(playerCar.userData.groundOffset||.12)+bounce,pose.z);
  playerCar.rotation.x=dampValue(playerCar.rotation.x,pose.pitch,10,dt);
  playerCar.rotation.y=dampAngle(playerCar.rotation.y,pose.angle+steerYaw(running&&!paused?playerLateral:0,speed),12,dt);
  if(!paused)animateWheels(playerCar.userData.wheels,speed,running?playerLateral:0,dt);
}
const steerYaw=(lateral,forward)=>-clamp(lateral/Math.max(forward,14)*.9,-.3,.3);
function stepRace(now,dt){
  if(bestRun)dt=Math.min(dt,timeLeft);
  if(soloRival)soloRival.step(dt,{distance:completedLaps*trackLength+playerDistance,x:playerOffset});
  if(!duel)lapElapsed+=dt;
  const boostStrength=getNitroStrength(now),maxSpeed=raceSpeedLimit(boostStrength);
  if(braking)speed=Math.max(0,speed-DRAG*2.8*dt);
  else if(speed>maxSpeed)speed=Math.max(maxSpeed,speed-DRAG*1.8*dt);
  else speed=(duel?duel.powered:throttleActive())?Math.min(maxSpeed,speed+ACCELERATION*raceTune.acceleration*(1+.35*boostStrength)*dt):Math.max(0,speed-DRAG*dt);
  const before=playerDistance,beforeOffset=playerOffset;
  const lateral=steerCar({x:playerOffset,vel:playerLateral},steering.right-steering.left,speed,dt);
  playerOffset=lateral.x;playerLateral=lateral.vel;
  playerDistance=Math.min(duel?.length??trackLength,playerDistance+speed*dt);
  if(duel||soloRival){
    const rival=duel?{d:duel.rivalDistance,x:duel.rivalOffset,speed:duel.rivalSpeed}:{d:soloRival.visualDistance??soloRival.distance,x:soloRival.x,speed:soloRival.speed};
    rival.d=nearbyDuelDistance(rival.d,playerDistance,trackLength);
    const contact=resolveContact({before,d:playerDistance,x:playerOffset,vel:playerLateral,speed,team:duel?.team??0},rival);
    if(contact.bumped){
      playerDistance=Math.max(before,contact.d);playerOffset=contact.x;playerLateral=contact.vel;speed=contact.speed;
      if(now-lastBump>700){lastBump=now;gameAudio.play('lane',0);}
    }
    if(soloRival){
      opponentOffset=visibleRivalOffset({...rival,team:1},{d:playerDistance,x:playerOffset});
      moveOpponent(soloRival.visualDistance??soloRival.distance,soloRival.speed,dt,soloRival.vel);
    }
  }
  collectPickups(now,before,beforeOffset);
  const crossed=playerDistance>=trackLength;
  if(crossed&&bestRun)lapElapsed=Math.min(replayLimit(),lapElapsed-dt+Math.min(dt,(trackLength-before)/Math.max(speed,.001)));
  if(duel){
    updateDuelLaps();
    if(playerDistance>=duel.length)finishRace();
  }else if(crossed&&!bestRun){
    recordLapTime();lapElapsed=0;
    // Interpolate the finish within this tick, so updating the bot first doesn't give it the win.
    if(completedLaps>=activeLapCount-1)finishRace(soloRival&&soloRival.elapsed-dt+(trackLength-before)/Math.max(speed,.001));
    else{
      playerDistance-=trackLength;completedLaps++;gameAudio.play('lap');
      resetLapPickups();
      const lap=`Lap ${completedLaps+1} of ${activeLapCount}`;
      setMessage(raceMode==='winter'?`${lap} — festival lights are back!`:raceMode==='nitro'?`Nitro ${lap.toLowerCase()} — keep the chain alive!`:`${lap} — keep pushing!`);
    }
  }
  placePlayer(dt,reducedMotion.matches?0:Math.sin(now*.012)*.035*(speed/MAX_SPEED));
  if(bestRun){
    bestRun.record?.capture(lapElapsed,playerDistance/trackLength,encodeRoadOffset(playerOffset));
    updateBestRival(dt);
    if(crossed){finishRace();return;}
  }
  if(!duel)timeLeft=Math.max(0,timeLeft-dt);
  if(!finished&&timeLeft<=0){running=false;autoThrottleEngaged=false;stopDriving();speed=0;gameAudio.play('denied');setMessage('Time is up — reset to race again.');updateHud();}
  hudAccumulator+=dt;if(running&&hudAccumulator>=.1){hudAccumulator=0;updateHud();}
}
function frameLoop(now){
  const elapsed=lastFrame?Math.max(0,(now-lastFrame)/1000):0,dt=Math.min(elapsed,.2);lastFrame=now;
  requestAnimationFrame(frameLoop);
  if(renderer.getContext().isContextLost())return;
  if(tourStartedAt!==null){
    const elapsed=Math.max(0,(now-tourStartedAt)/1000);
    if(elapsed>=TOUR_SECONDS)endTrackTour();
    else renderTrackTour(elapsed,dt);
    return;
  }
  if(menuOpen){renderMenuPreview(dt);return;}
  if(duel)updateDuel(now,dt);
  if(!paused&&raceMode==='nitro'&&nitroChain&&now-lastNitroCollect>3000)nitroChain=0;
  if(running&&!finished&&!paused){
    if(duel){
      if(duel.captain){
        // Online clocks don't pause for rendering hitches. Substep so steering and contact stay smooth.
        const span=clamp(Math.min(elapsed,(now-duel.startAt)/1000),0,1),steps=Math.max(1,Math.ceil(span*30));
        for(let i=1;i<=steps&&!finished;i++)stepRace(now-(steps-i)*span*1000/steps,span/steps);
      }else{
        // The crew rides along: the captain's car is replayed from the network.
        placePlayer(dt);
      }
    }else{
      // Keep contact, steering and replay samples close together at low FPS.
      const steps=Math.max(1,Math.ceil(dt*30));
      for(let i=1;i<=steps&&running;i++)stepRace(now-(steps-i)*dt*1000/steps,dt/steps);
    }
  }else placePlayer(dt);
  if(!paused&&!reducedMotion.matches)animatePickups(now,dt);
  updateBoostHud(now);
  const crewRide=Boolean(duel&&!duel.captain);
  const boostStrength=crewRide?(running&&!finished?duel.boost||0:0):running&&!finished&&!paused?getNitroStrength(now):0;
  const driving=duel?Boolean(duel.powered):throttleActive();
  updateTurboFx(now,Math.max(boostStrength,driving?.22:0));
  if(duel){
    opponentOffset=visibleRivalOffset({d:nearbyDuelDistance(duel.rivalDistance,playerDistance,trackLength),x:duel.rivalOffset,team:1-duel.team},{d:playerDistance,x:playerOffset});
    const rival=duel.shown[1-duel.team];
    moveOpponent(duel.rivalDistance,rival.speed,dt,rival.vel);
    placeTeamMark(teamMarks[duel.team],playerCar);placeTeamMark(teamMarks[1-duel.team],opponentCar);
  }
  const rivalBoost=duel?(running?duel.rivalBoost:0):running&&!paused?soloRival?.boost||0:0;
  if(rivalBoost>0&&rivalFx?.root.parent!==opponentCar){
    rivalFx?.root.traverse(mesh=>{if(mesh.isMesh){mesh.geometry.dispose();mesh.material.dispose();}});
    rivalFx=createTurboFx(opponentCar,false,false);
  }
  if(rivalFx)updateTurboFx(now,rivalBoost*.7,rivalFx);
  gameAudio.drive(gameStarted&&!finished&&!paused&&timeLeft>0,speed/MAX_SPEED,driving,boostStrength,braking,raceWeather());
  const targetFov=chaseProfiles[settings.camera].fov+(reducedMotion.matches?0:8*boostStrength);if(Math.abs(camera.fov-targetFov)>.01){camera.fov=dampValue(camera.fov,targetFov,4,dt);camera.updateProjectionMatrix();}
  updateChaseCamera(dt);
  minimap.draw(now,{player:playerCar.position,yaw:playerCar.rotation.y,rival:opponentCar.visible?opponentCar.position:null,
    distance:playerDistance,playerColor:duel?TEAM_COLORS[duel.team]:undefined,rivalColor:duel?TEAM_COLORS[1-duel.team]:undefined});
  drawRaceScene(camera,paused?0:dt);
}

const driveButton=byId('driveButton');driveButton.addEventListener('pointerdown',event=>{if(event.button!==undefined&&event.button!==0)return;event.preventDefault();driveButton.setPointerCapture?.(event.pointerId);startDriving();});driveButton.addEventListener('pointerup',stopDriving);driveButton.addEventListener('pointercancel',stopDriving);driveButton.addEventListener('lostpointercapture',stopDriving);
for(const [event,action] of [['keydown',startDriving],['keyup',stopDriving]]){
  driveButton.addEventListener(event,input=>{
    if(input.code!=='Enter'||finished)return;
    input.preventDefault();if(!input.repeat)action();
  });
}
const brakeButton=byId('brakeButton');
brakeButton.addEventListener('pointerdown',event=>{
  if(event.button!==0)return;
  event.preventDefault();brakeButton.setPointerCapture?.(event.pointerId);startBraking();
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])brakeButton.addEventListener(event,stopBraking);
for(const [event,action] of [['keydown',startBraking],['keyup',stopBraking]])
  brakeButton.addEventListener(event,input=>{
    if(!['Space','Enter'].includes(input.code))return;
    input.preventDefault();input.stopPropagation();if(!input.repeat)action();
  });
if(touchControls.addEventListener)touchControls.addEventListener('change',syncTouchControls);
else touchControls.addListener?.(syncTouchControls);
for(const [id,side] of [['laneLeft','left'],['laneRight','right']]){
  const button=byId(id);
  button.addEventListener('pointerdown',event=>{
    if(event.button!==undefined&&event.button!==0)return;
    event.preventDefault();button.setPointerCapture?.(event.pointerId);setSteering(side,true);
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture','blur'])button.addEventListener(name,()=>setSteering(side,false));
  for(const [name,held] of [['keydown',true],['keyup',false]])button.addEventListener(name,event=>{
    if(event.code==='Enter'){event.preventDefault();event.stopPropagation();setSteering(side,held);}
  });
}
byId('callPad').addEventListener('click',event=>{const button=event.target.closest('[data-call]');if(button)sendCall(Number(button.dataset.call));});
byId('resetButton').addEventListener('click',()=>{if(!duel)resetRace();});
byId('pauseButton').addEventListener('click',togglePause);
byId('menuButton').addEventListener('click',()=>{if(!duel&&!bestRun)returnToMenu('home');});
byId('duelExit').addEventListener('click',()=>bestRun?exitBestRace():exitDuelRace());
byId('raceBestButton').addEventListener('click',startBestRace);
startRaceButtons.forEach(button=>button.addEventListener('click',()=>{
  if(duelUI.active())duelUI.leave('Lobby left to start a solo race.');
  beginRace();
}));
document.querySelectorAll('.menu-tab').forEach(button=>button.addEventListener('click',()=>openMenuTab(button.dataset.menuTab)));document.querySelectorAll('[data-menu-jump]').forEach(button=>button.addEventListener('click',()=>openMenuTab(button.dataset.menuJump)));document.querySelectorAll('.car-card[data-car]').forEach(card=>card.addEventListener('click',()=>selectMenuCar(card.dataset.car)));document.querySelectorAll('.event-card[data-event]').forEach(card=>card.addEventListener('click',()=>selectEvent(card.dataset.event)));document.querySelectorAll('.weather-card').forEach(card=>card.addEventListener('click',()=>{if(weatherMode!==card.dataset.weather)gameAudio.play('select');applyWeather(card.dataset.weather);}));byId('finalEquipGarage').addEventListener('click',finalEquipGarage);byId('finalEquipShowroom').addEventListener('click',finalEquipShowroom);document.querySelectorAll('.preview-car-choice').forEach(card=>card.addEventListener('click',()=>selectShowroomCar(card.dataset.previewCar)));previewCanvas.addEventListener('pointerdown',event=>{previewDragging=true;previewPointerX=event.clientX;previewCanvas.setPointerCapture?.(event.pointerId);});previewCanvas.addEventListener('pointermove',event=>{if(!previewDragging)return;previewRoot.rotation.y+=(event.clientX-previewPointerX)*.012;previewPointerX=event.clientX;});previewCanvas.addEventListener('pointerup',()=>{previewDragging=false;});previewCanvas.addEventListener('pointercancel',()=>{previewDragging=false;});garagePreviewCanvas.addEventListener('pointerdown',event=>{garagePreviewDragging=true;garagePreviewPointerX=event.clientX;garagePreviewCanvas.setPointerCapture?.(event.pointerId);});garagePreviewCanvas.addEventListener('pointermove',event=>{if(!garagePreviewDragging)return;garagePreviewRoot.rotation.y+=(event.clientX-garagePreviewPointerX)*.012;garagePreviewPointerX=event.clientX;});garagePreviewCanvas.addEventListener('pointerup',()=>{garagePreviewDragging=false;});garagePreviewCanvas.addEventListener('pointercancel',()=>{garagePreviewDragging=false;});
document.querySelectorAll('[data-circuit]').forEach(button=>button.addEventListener('click',()=>selectCircuit(button.dataset.circuit)));
const soundToggles=document.querySelectorAll('[data-sound-toggle]'),revButtons=document.querySelectorAll('[data-engine-preview]');
function syncSoundControls(){
  for(const button of soundToggles){
    button.setAttribute('aria-pressed',String(!gameAudio.muted));
    button.title=gameAudio.muted?'Unmute game sound':'Mute game sound';
    button.querySelector('.sound-label').textContent=gameAudio.muted?'SOUND OFF':'SOUND ON';
  }
  for(const button of revButtons)button.disabled=gameAudio.muted;
}
for(const event of ['pointerdown','keydown','click'])
  document.addEventListener(event,input=>{if(input.isTrusted)gameAudio.unlock();},{capture:true,passive:true});
function releaseDriveInputs(){autoThrottleEngaged=false;steering.left=steering.right=0;stopDriving();stopBraking();}
document.addEventListener('visibilitychange',()=>{
  gameAudio.setVisible(!document.hidden);
  if(document.hidden)releaseDriveInputs();
});
for(const button of soundToggles)button.addEventListener('click',()=>{
  gameAudio.setMuted(!gameAudio.muted);syncSoundControls();
  if(!gameAudio.muted)gameAudio.play('select');
});
for(const button of revButtons)button.addEventListener('click',revPreviewCar);
syncSoundControls();
document.querySelectorAll('[data-weather-view]').forEach(button=>button.addEventListener('click',()=>selectWeatherView(button.dataset.weatherView)));
for(const [tab,id] of [['weather','weatherPreviewMotion'],['events','eventPreviewMotion'],['circuits','circuitPreviewMotion']])byId(id).addEventListener('click',()=>{
  previewPaused[tab]=!previewPaused[tab];trackPreviewDelta=0;trackPreviewDirty=true;syncPreviewControls();
});
watchTrack.addEventListener('click',startTrackTour);closeTrackTour.addEventListener('click',endTrackTour);
const menuButtons=[...document.querySelectorAll('.menu-tab')];
const MENU_FOCUSABLE='button,a[href],input,select,textarea';
function menuFocusables(){
  return [...byId('homeMenu').querySelectorAll(MENU_FOCUSABLE)].filter(el=>{
    if(el.disabled||el.tabIndex<0||el.type==='hidden'||el.closest('[hidden],[inert]'))return false;
    const panel=el.closest('.menu-panel');
    if(panel&&!panel.classList.contains('active'))return false;
    const box=el.getBoundingClientRect();
    return box.width>0&&box.height>0&&getComputedStyle(el).visibility!=='hidden';
  });
}
function focusMenuTab(){(menuButtons.find(button=>button.dataset.menuTab===menuTab)||menuButtons[0]).focus({preventScroll:true});}
// Arrow keys jump to the nearest visible control in that direction, so every menu works without a mouse.
function moveMenuFocus(direction){
  const items=menuFocusables(),from=document.activeElement;
  if(!items.includes(from)){focusMenuTab();return;}
  const a=from.getBoundingClientRect(),ax=a.left+a.width/2,ay=a.top+a.height/2;
  let best=null,bestScore=Infinity,fallback=null,fallbackScore=Infinity;
  for(const item of items){
    if(item===from)continue;
    const box=item.getBoundingClientRect(),dx=box.left+box.width/2-ax,dy=box.top+box.height/2-ay;
    const along=direction==='right'?dx:direction==='left'?-dx:direction==='down'?dy:-dy;
    const across=direction==='left'||direction==='right'?Math.abs(dy):Math.abs(dx);
    if(along<2)continue;
    const score=along+across*2.5;
    // Prefer the neighbor in front; if none, take the closest one anywhere in that half-plane so focus never dead-ends.
    if(across<=along*3+a.height){if(score<bestScore){best=item;bestScore=score;}}
    else if(score<fallbackScore){fallback=item;fallbackScore=score;}
  }
  best=best||fallback;
  if(best){best.focus();best.scrollIntoView({block:'nearest',inline:'nearest'});}
  else if(direction==='up'&&!menuButtons.includes(from))focusMenuTab();
}
// A text caret mid-word and a slider keep their sideways arrows; Enter opens a dropdown, so no control traps focus.
function arrowBelongsToControl(target,key){
  const horizontal=key==='ArrowLeft'||key==='ArrowRight';
  if(target.matches?.('textarea'))return true;
  if(!target.matches?.('input'))return false;
  if(target.type==='range')return horizontal;
  if(['checkbox','radio','button','submit','reset','number'].includes(target.type))return false;
  if(!horizontal)return false;
  // At the end of the text, the arrow moves on instead of beeping at the edge.
  const {selectionStart:start,selectionEnd:end,value}=target;
  if(start===null||start!==end)return true;
  return key==='ArrowLeft'?start>0:start<value.length;
}
function handleMenuKey(event){
  if(event.defaultPrevented||event.isComposing||event.altKey||event.ctrlKey||event.metaKey)return;
  const target=event.target,key=event.key==='Unidentified'?event.code:event.key;
  const typing=target.matches?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])');
  if(tourStartedAt!==null){if(event.code==='Space'||key===' '){event.preventDefault();endTrackTour();openMenuTab('home');focusMenuTab();}return;}
  if(key==='Escape'){
    // Escape first leaves a form control, then a tab, then returns Home.
    if(typing){event.preventDefault();focusMenuTab();return;}
    if(menuTab!=='home'){event.preventDefault();openMenuTab('home');focusMenuTab();}
    return;
  }
  if(event.code==='Space'||key===' '){
    if(typing||menuTab==='home')return;
    event.preventDefault();
    openMenuTab('home');focusMenuTab();
    return;
  }
  if(key==='Enter'&&!event.repeat){
    if(target.matches?.('input[type=checkbox]')){event.preventDefault();target.click();}
    else if(target.matches?.('select')&&target.showPicker){event.preventDefault();try{target.showPicker();}catch{}}
    else if(target===document.body&&menuTab==='home'){event.preventDefault();byId('startRaceButton').click();}
    return;
  }
  const onTab=menuButtons.includes(target);
  const step=key==='PageUp'||key==='PageLeft'||onTab&&key==='ArrowLeft'?-1
    :key==='PageDown'||key==='PageRight'||onTab&&key==='ArrowRight'?1:0;
  let next=null;
  if(step){
    const here=menuButtons.findIndex(button=>button.dataset.menuTab===menuTab);
    next=menuButtons[(here+step+menuButtons.length)%menuButtons.length];
  }else if(!typing&&/^[1-9]$/.test(key)&&menuButtons[Number(key)-1])next=menuButtons[Number(key)-1];
  if(next){event.preventDefault();openMenuTab(next.dataset.menuTab);next.focus({preventScroll:true});return;}
  const direction={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'}[key];
  if(direction&&!arrowBelongsToControl(target,key)){event.preventDefault();moveMenuFocus(direction);}
}
function leaveRace(){
  if(duel){byId('duelExit').click();return;}
  if(bestRun){exitBestRace();return;}
  returnToMenu('home');
}
function handleRaceEscape(){
  const racing=running&&!finished;
  if(duel){if(racing&&!duel.result)byId('duelExit').focus({preventScroll:true});else leaveRace();return;}
  if(racing)togglePause();else leaveRace();
}
document.addEventListener('keydown',event=>{
  if(tourStartedAt!==null&&event.key==='Escape'){event.preventDefault();endTrackTour();return;}
  if(menuOpen){handleMenuKey(event);return;}
  if(event.key==='Escape'&&!event.repeat){event.preventDefault();handleRaceEscape();return;}
  if(!event.repeat&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!duel&&(paused||finished||!running)){
    const letter=event.key.toLowerCase();
    if(letter==='r'){byId('resetButton').click();return;}
    if(letter==='q'||letter==='backspace'){event.preventDefault();leaveRace();return;}
  }
  if(event.code==='KeyM'&&!event.repeat){minimap.toggle();return;}
  if(['Space','Enter'].includes(event.code)&&(event.target===byId('duelExit')||(finished&&event.target===byId('resetButton'))))return;
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.code))event.preventDefault();
  if((event.code==='Space'||event.code==='ArrowUp')&&!event.repeat)startDriving();
  if(event.code==='ArrowDown'&&!event.repeat)startBraking();
  if(['ArrowLeft','KeyA'].includes(event.code))setSteering('left',true);
  if(['ArrowRight','KeyD'].includes(event.code))setSteering('right',true);
  if(duel&&['Digit1','Digit2','Digit3','Digit4'].includes(event.code)&&!event.repeat)sendCall(Number(event.code.slice(5))-1);
  if(event.key.toLowerCase()==='p'&&!event.repeat)togglePause();
  if(event.key==='Enter'&&finished&&!duel&&!event.repeat)resetRace();
});
document.addEventListener('keyup',event=>{
  if(['ArrowLeft','KeyA'].includes(event.code))setSteering('left',false);
  if(['ArrowRight','KeyD'].includes(event.code))setSteering('right',false);
  if(event.code==='Space'||event.code==='ArrowUp')stopDriving();
  if(event.code==='ArrowDown')stopBraking();
});window.addEventListener('blur',releaseDriveInputs);window.addEventListener('resize',resize);
customsUI=bindCustoms(document.querySelector('.customs-panel'),customs,{
  preview:previewCustoms,testNitro:testCustomsNitro,feedback:cue=>gameAudio.play(cue),
  carInfo:()=>({name:showroomCars[selectedCar]?.name||garageNames[garageColor],paintable:!showroomCars[selectedCar]}),
  stats:()=>({units:settings.units,top:MAX_SPEED,acceleration:ACCELERATION,duration:COASTAL_NITRO_MS/1000}),
});
byId('finishShopButton').addEventListener('click',returnToCustoms);
bindSettings(byId('gameSettings'),settings,applySettings);
const gameStatus=byId('gameStatus');
renderer.domElement.addEventListener('webglcontextlost',()=>{
  releaseDriveInputs();
  if(tourStartedAt!==null)endTrackTour();
  if(running&&!paused)togglePause();
  gameAudio.stopEngine();
  byId('gameStatusTitle').textContent='Graphics connection interrupted';
  byId('gameStatusMessage').textContent='Waiting for WebGL to recover. Reload the game if this message stays visible.';
  gameStatus.hidden=false;
});
renderer.domElement.addEventListener('webglcontextrestored',()=>{
  lastFrame=0;
  applySettings('graphics');
  gameStatus.hidden=true;
});
duelUI=bindDuel(document.querySelector('.duel-panel'),{
  car:duelCarSample,look:duelLook,onState:receiveDuel,onLost:endDuel,onRetry:()=>{if(duel)duel.retrying=true;},
  throttle:()=>Boolean(duel&&!duel.result&&accelerating&&!braking),
  call:()=>duel?.call??null,
  carName:look=>showroomCars[look?.car]?.name||garageNames[look?.car]||'Garage GT',
});
try{
  const saved=JSON.parse(localStorage.getItem(EQUIP_KEY)||'{}');
  if(Object.hasOwn(garageNames,saved.garage))selectedCar=garageColor=viewedGarage=saved.garage;
  if(Object.hasOwn(showroomCars,saved.car)&&!showroomCars[saved.car].locked){pendingShowroomCar=saved.car;loadShowroomCar(saved.car);}
}catch{}
document.body.classList.add('menu-open');applySettings();syncEventPanel();openMenuTab(duelUI.invited?'multiplayer':'home');updateShowroomSelection();
byId('homeMenu').inert=false;
gameStatus.hidden=true;
requestAnimationFrame(frameLoop);

// Keep the replay module optional so the main menu and racing never wait for it.
import('./race/ghost.js?v=open-road-v1').then(module=>{
  replayModule=module;
}).catch(error=>{
  replayUnavailable=true;console.warn('Personal-best replay unavailable:',error);
}).finally(syncBestRaceOption);
