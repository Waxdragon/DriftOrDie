// The solo rival runs its own race in lanes 3 and 4. It never reads player progress.
export function createSoloRival(length,sectors,laps,mode){
  const goal=length*laps,launchDelay=.48,nitro=mode==='nitro';
  const car={distance:0,speed:0,lane:2,elapsed:0,finishTime:null,step};
  function step(dt){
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
    const target=(hairpin?40:marinaTurns?43:beachTurn?46:48)+(nitro?(straight?6:1):0)-(lap%3===1?.7:0);
    car.speed=car.speed<target?Math.min(target,car.speed+14*activeDt):Math.max(target,car.speed-17*activeDt);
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
