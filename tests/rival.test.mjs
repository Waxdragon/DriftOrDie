import assert from 'node:assert/strict';
import test from 'node:test';
import {createCoastalCircuit} from '../circuit.js';
import {SPRINT_PROFILES,createSoloRival,createSprintProfilePicker,soloRaceResult} from '../rival.js';

const {length,sectors}=createCoastalCircuit();
function runBot(laps,mode,dt=1/60){
  const bot=createSoloRival(length,sectors,laps,mode),usedLanes=new Set([bot.lane]);
  for(let i=0;i<200/dt&&bot.finishTime===null;i++){
    bot.step(dt);usedLanes.add(bot.lane);
  }
  return {bot,usedLanes};
}

test('starts alongside, reacts after the start, and takes its own lanes',()=>{
  const bot=createSoloRival(length,sectors,5,'coastal');
  assert.equal(bot.distance,0);
  bot.step(.47);
  assert.equal(bot.distance,0);
  bot.step(.02);
  assert.ok(bot.distance>0);
  const race=runBot(5,'coastal');
  assert.deepEqual([...race.usedLanes],[2,3]);
  assert.equal(race.bot.distance,5*length);
  assert.equal(race.bot.speed,0);
});

for(const [mode,laps] of [['coastal',5],['nitro',3]]){
  test(`${mode}: a stock full-throttle player can win, but falling behind can lose`,()=>{
    const {bot}=runBot(laps,mode);
    // Baseline player: acceleration 17 m/s², grid launch 8 m/s, 52 m/s top, no nitro.
    const launch=(52-8)/17,launchDistance=(8+52)*launch/2;
    const cleanTime=launch+(length*laps-launchDistance)/52;
    assert.ok(bot.finishTime>cleanTime+5&&bot.finishTime<cleanTime+30);
    assert.equal(soloRaceResult(cleanTime,bot.finishTime),'win');
    assert.equal(soloRaceResult(cleanTime+31,bot.finishTime),'loss');
    assert.equal(soloRaceResult(cleanTime,null),'win');
    const coarse=runBot(laps,mode,1/20).bot;
    assert.ok(Math.abs(coarse.finishTime-bot.finishTime)<.15);
  });
}

test('the default sprint shuffles all four styles before reusing one',()=>{
  for(const random of [()=>0,()=>.999,Math.random]){
    const next=createSprintProfilePicker(random);
    const draws=Array.from({length:24},()=>next());
    draws.forEach((profile,index)=>assert.notEqual(profile,draws[index-1]));
    for(let i=0;i<draws.length;i+=4)assert.deepEqual(new Set(draws.slice(i,i+4)),new Set(SPRINT_PROFILES));
  }
});

function runSprint(profile,dt){
  const bot=createSoloRival(length,sectors,5,'coastal',profile);
  const lanes=new Set(),laps=[];
  let top=0;
  while(bot.elapsed<130&&bot.finishTime===null){
    const previous=bot.speed;
    bot.step(dt);lanes.add(bot.lane);top=Math.max(top,bot.speed);
    assert.ok(bot.speed-previous<=17*1.35*dt+1e-6,'no instantaneous acceleration');
    assert.ok(previous-bot.speed<=15*dt+1e-6,'no instantaneous braking');
    if(laps.length<4&&bot.distance>=length*(laps.length+1))laps.push(bot.elapsed);
  }
  assert.ok(bot.finishTime!==null);
  assert.ok(top>70&&top<=52*1.65);
  assert.deepEqual(lanes,new Set([2,3]));
  const {finishTime,visualDistance}=bot;
  bot.step(1);
  assert.equal(bot.distance,length*5);
  assert.equal(bot.finishTime,finishTime);
  assert.ok(bot.visualDistance>visualDistance,'keeps rolling after crossing without changing the result');
  return {finishTime,laps};
}

test('sprint styles produce genuine wins and losses at the same stock player pace',()=>{
  // Approximate times measured through the game with stock throttle held: 94.3 s
  // in the starting lane, or 86.2 s when switching lanes to collect every pickup.
  const outcomes=new Set();
  for(const profile of SPRINT_PROFILES){
    const {finishTime,laps}=runSprint(profile,1/60);
    const coarse=runSprint(profile,1/15);
    assert.ok(Math.abs(coarse.finishTime-finishTime)<.15);
    outcomes.add(soloRaceResult(94.3,finishTime));
    assert.equal(soloRaceResult(86.2,finishTime),'win');
    if(profile==='lateCharge')assert.ok(laps[0]-(finishTime-laps[3])>3,'saves the best pace for the end');
  }
  assert.deepEqual(outcomes,new Set(['win','loss']));
});

test('uses crossing times, including a dead heat within 10 ms',()=>{
  assert.equal(soloRaceResult(50,50.004),'tie');
  assert.equal(soloRaceResult(49.901,50),'win');
  assert.equal(soloRaceResult(50.12,50),'loss');
});
