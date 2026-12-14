import assert from 'node:assert/strict';
import test from 'node:test';
import {createCoastalCircuit} from '../circuit.js';
import {createSoloRival,soloRaceResult} from '../rival.js';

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

test('uses crossing times, including a dead heat within 10 ms',()=>{
  assert.equal(soloRaceResult(50,50.004),'tie');
  assert.equal(soloRaceResult(49.901,50),'win');
  assert.equal(soloRaceResult(50.12,50),'loss');
});
