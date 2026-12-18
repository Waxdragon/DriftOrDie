import {ROAD_MARKERS,rivalSteering,steerCar} from './driving.js?v=open-road-v1';
// The solo rival chooses its own pace, then uses the same continuous steering as the player.
// Pickup order: Beach, Marina, S-bends exit, Lighthouse, Finish straight.
const pickupIds='BMSLF';
const sprintProfiles={
  quickStart:{reaction:.18,cruise:51.8,corner:3,plans:['BMSLF','BMLF','BMLF','BMF','BLF']},
  smoothLine:{reaction:.36,cruise:51,corner:4,plans:['ML','BMLF','BML','MLF','BML']},
  lateCharge:{reaction:.56,cruise:52,corner:2,plans:['BLF','BMLF','BMSLF','BMSLF','BMSLF']},
  hardCharger:{reaction:.26,cruise:52,corner:1.6,plans:['BMSLF','BMSLF','BMLF','BMSLF','BMSLF']},
};
export const SPRINT_PROFILES=Object.freeze(Object.keys(sprintProfiles));

// Deal each style once per shuffle, without a repeat when starting a new shuffle.
export function createSprintProfilePicker(random=Math.random){
  let deck=[],previous;
  return ()=>{
    if(!deck.length){
      deck=[...SPRINT_PROFILES];
      for(let i=deck.length-1;i>0;i--){
        const j=Math.floor(random()*(i+1));
        [deck[i],deck[j]]=[deck[j],deck[i]];
      }
      if(deck.at(-1)===previous)[deck[0],deck[deck.length-1]]=[deck.at(-1),deck[0]];
    }
    return previous=deck.pop();
  };
}

export function coastalPickups(length,{beach,marina,lighthouse}){
  return [[beach+40,0,'boost'],[marina+32,1,'nitro'],[marina+185,0,'boost'],[lighthouse+160,1,'nitro'],[length-92,0,'boost']];
}

const unit=x=>Math.max(0,Math.min(1,x));
function smooth(x){const t=unit(x);return t*t*(3-2*t);}
function cornerLoad(distance,start,end){
  return smooth((distance-start+40)/40)*smooth((end+40-distance)/40);
}
const racingLine=(distance,length)=>2+Math.sin(distance/length*Math.PI*8)*7+Math.sin(distance/length*Math.PI*18)*3;
function followLine(car,line,span,other,length){
  let gap=Infinity;
  if(other){
    gap=other.distance-(car.visualDistance??car.distance);
    gap-=Math.round(gap/length)*length;
  }
  Object.assign(car,steerCar(car,rivalSteering(car,line,other?.x,gap),car.speed,span));
}

// A circuit may bring its own pickups and a list of [from,to,weight] slow zones; West Bay uses the built-in ones.
function createSprintRival(length,sectors,laps,profileId,layout){
  const {reaction,cruise,corner,plans}=sprintProfiles[profileId];
  const goal=length*laps,{beach,marina,lighthouse}=sectors;
  const gates=[],pickups=layout?.pickups||coastalPickups(length,sectors);
  for(let lap=0;lap<laps;lap++)for(const [index,[at,lane,kind]] of pickups.entries()){
    if(plans[lap%plans.length].includes(pickupIds[index]))gates.push({at:lap*length+at,lane:lane+2,duration:kind==='nitro'?4.2:1.45});
  }
  let next=0,boostAt=0,boostEnd=0;
  const car={profile:profileId,distance:0,visualDistance:0,speed:0,lane:2,x:ROAD_MARKERS[2],vel:0,boost:0,elapsed:0,finishTime:null,step};
  function rollOut(dt){
    const moving=Math.min(dt,car.speed/15),previous=car.speed;
    car.speed=Math.max(0,previous-15*moving);
    car.visualDistance+=(previous+car.speed)*.5*moving;
  }
  function step(dt,other){
    const tickStart=car.elapsed;
    car.elapsed+=dt;
    if(car.finishTime!==null){car.vel=0;rollOut(dt);return;}
    // Small substeps keep launch, braking, and pickup crossings stable even at low FPS.
    let now=Math.max(tickStart,reaction);
    while(now<car.elapsed&&car.finishTime===null){
      const span=Math.min(car.elapsed-now,1/60),gate=gates[next],distance=car.distance%length;
      const approach=gate&&gate.at-car.distance<125;
      if(approach)car.lane=gate.lane;
      car.boost=unit((now-boostAt)/.32)*unit((boostEnd-now)/.62);
      const load=layout?Math.max(0,...layout.slow.map(([from,to,weight])=>weight*cornerLoad(distance,from,to)))
        :Math.max(.45*cornerLoad(distance,beach,marina),.75*cornerLoad(distance,marina,marina+218),cornerLoad(distance,lighthouse,lighthouse+177));
      const target=(cruise-corner*load)*(1+.65*car.boost);
      const previous=car.speed;
      car.speed=Math.max(previous-15*span,Math.min(target,previous+17*(1+.35*car.boost)*span));
      const travel=(previous+car.speed)*.5*span;
      followLine(car,approach?ROAD_MARKERS[gate.lane]:racingLine(distance,length),span,other,length);
      if(gate&&car.distance+travel>=gate.at){
        if(Math.abs(car.x-ROAD_MARKERS[gate.lane])<=4.5){
          const crossedAt=now+span*(gate.at-car.distance)/travel;
          if(crossedAt>=boostEnd)boostAt=crossedAt;
          boostEnd=Math.max(boostEnd,crossedAt+gate.duration);
        }
        next++;
      }
      if(car.distance+travel>=goal){
        const fraction=(goal-car.distance)/travel;
        car.finishTime=now+span*fraction;
        car.distance=car.visualDistance=goal;car.boost=0;
        car.speed=previous+(car.speed-previous)*fraction;
        rollOut(car.elapsed-car.finishTime);
      }else car.visualDistance=car.distance+=travel;
      now+=span;
    }
  }
  return car;
}

export function createSoloRival(length,sectors,laps,mode,profile,layout){
  if(mode==='coastal'&&Object.hasOwn(sprintProfiles,profile))return createSprintRival(length,sectors,laps,profile,layout);
  const goal=length*laps,launchDelay=.48,nitro=mode==='nitro';
  const car={distance:0,speed:0,lane:2,x:ROAD_MARKERS[2],vel:0,elapsed:0,finishTime:null,step};
  function step(dt,other){
    const tickStart=car.elapsed;
    car.elapsed+=dt;
    const start=Math.max(tickStart,launchDelay),activeDt=car.elapsed-start;
    if(car.finishTime!==null||activeDt<=0)return;

    const lap=Math.floor(car.distance/length),distance=car.distance%length;
    // Pick a line before each complex, and ease off before the tightest turns.
    const beachTurn=distance>=sectors.beach-22&&distance<sectors.marina-22;
    const marinaTurns=distance>=sectors.marina-22&&distance<sectors.marina+210;
    const hairpin=distance>=sectors.lighthouse-28&&distance<sectors.lighthouse+164;
    const straight=distance>=sectors.marina+235&&distance<sectors.lighthouse-28;
    car.lane=marinaTurns||distance>=length-115?3:2;
    const load=layout?Math.max(0,...layout.slow.map(([from,to,weight])=>weight*cornerLoad(distance,from,to))):0;
    const target=(layout?48-load*5:hairpin?40:marinaTurns?43:beachTurn?46:48)+(nitro?(layout?(load<.25?6:1):straight?6:1):0)-(lap%3===1?.7:0);
    car.speed=car.speed<target?Math.min(target,car.speed+14*activeDt):Math.max(target,car.speed-17*activeDt);
    followLine(car,racingLine(distance,length),activeDt,other,length);
    const travelled=car.speed*activeDt;
    if(car.distance+travelled>=goal){
      car.finishTime=start+(goal-car.distance)/car.speed;
      car.distance=goal;car.speed=0;
    }else car.distance+=travelled;
  }
  return car;
}

export function soloRaceResult(playerTime,rivalTime){
  if(rivalTime===null)return 'win';
  if(Math.abs(playerTime-rivalTime)<.01)return 'tie';
  return playerTime<rivalTime?'win':'loss';
}
