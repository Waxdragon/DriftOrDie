// Optional local foley samples with a synthesized fallback. No playback before a user gesture.
const foleyRoot=new URL('../media/coastal-foley/4-real-plus-code-mix/',import.meta.url);
const revRoot=new URL('../media/coastal-foley/menu/',import.meta.url);
// Filename, fallback pitch, fallback filter scale, fallback duration scale.
const revs={
  blue:['lotus-throttle',1,1,1],red:['sunset-gt',.76,.80,1.24],green:['emerald-gt',.90,.88,1.08],
  orange:['orange-gt',1.14,1.12,.92],purple:['purple-gt',1.33,1.20,1.15],
  lambo:['aventador-sv',1.46,1.32,1.16],ferrari288:['ferrari-288-gto',.98,.86,1.28],
  roma:['ferrari-roma',1.08,.95,1.04],worksFerrari:['ferrari-f40',1.21,1.13,1.28],
  nissan:['nissan-gtr-gt3',.94,1.20,1.38],
};
const sampleCues={
  tab:['menu-select',.27],select:['menu-select',.41],grid:['grid',.60],
  lane:['lane-swish',.48],boost:['nitro',.66],lap:['lap',.57],finish:['finish',.64],shift:['gear-shift',.34],
};
const raceFiles=['engine-loop','grid','coastal-wind','surf','lane-swish','nitro','gear-shift','lap','finish'];
const preferenceKey='beachside-sound-muted';
const limit=(value,min,max)=>Math.max(min,Math.min(max,value));
const note=semitones=>440*2**(semitones/12);
const cues={
  tab:[[630,0,.055,.065]],
  select:[[700,0,.07,.1],[932,.045,.105,.085]],
  grid:[[note(-5),0,.12,.13],[note(2),.11,.13,.12],[note(7),.23,.22,.16]],
  lap:[[note(0),0,.11,.15],[note(4),.085,.13,.12],[note(9),.16,.19,.13]],
  finish:[[note(-5),0,.14,.14],[note(0),.10,.14,.15],[note(4),.20,.18,.15],[note(7),.32,.38,.17],[note(0),.34,.34,.08],[note(4),.37,.31,.085]],
  pause:[[540,0,.075,.1],[365,.055,.09,.09]],
  resume:[[365,0,.075,.09],[540,.055,.09,.1]],
  denied:[[230,0,.16,.12],[170,.11,.18,.11]],
};

export function createRaceAudio(){
  let muted=false;
  try{muted=localStorage.getItem(preferenceKey)==='1';}catch{}
  let visible=!document.hidden,context=null,master=null,motorBus=null,fxBus=null,noise=null,engine=null,resuming=false,unavailable=false;
  let engineMode='off',lastDriveUpdate=-Infinity,carPitch=1,masterLevel=1,motorLevel=1,fxLevel=1;
  let previewVoice=null,previewRequest=null,previewTicket=0,lastGear=0,lastShift=-Infinity,downloading=0,racePrepared=false;
  const buffers=new Map(),requests=new Map(),queue=[],ambience=new Map();

  function requestSample(name){
    if(!requests.has(name)){
      requests.set(name,new Promise(resolve=>queue.push({name,resolve})));
      pumpDownloads();
    }
    return requests.get(name);
  }
  function loadSamples(...names){
    if(!context||muted||!visible)return;
    for(const name of names)requestSample(name);
  }
  function pumpDownloads(){
    while(visible&&!muted&&downloading<3&&queue.length){
      const {name,resolve}=queue.shift(),abort=new AbortController();
      const deadline=setTimeout(()=>abort.abort(),6500);
      const url=new URL(`${name}.wav`,foleyRoot);
      downloading++;
      fetch(url,{signal:abort.signal})
        .then(response=>{if(!response.ok)throw Error(`Audio HTTP ${response.status}`);return response.arrayBuffer();})
        .then(data=>context.decodeAudioData(data))
        .then(buffer=>buffers.set(name,buffer)).catch(()=>{})
        .finally(()=>{clearTimeout(deadline);resolve();downloading--;pumpDownloads();});
    }
  }
  function cancelPreviewRequest(){
    if(previewRequest){previewRequest.abort.abort();previewRequest=null;}
  }
  function loadPreview(name){
    if(buffers.has(name))return Promise.resolve();
    if(previewRequest?.name===name)return previewRequest.done;
    cancelPreviewRequest();
    const abort=new AbortController(),request={abort,name};
    previewRequest=request;
    const deadline=setTimeout(()=>abort.abort(),1700);
    request.done=fetch(new URL(`${name}.mp3?v=1`,revRoot),{signal:abort.signal})
      .then(response=>{if(!response.ok)throw Error(`Rev HTTP ${response.status}`);return response.arrayBuffer();})
      .then(data=>context.decodeAudioData(data))
      .then(buffer=>{if(!abort.signal.aborted)buffers.set(name,buffer);}).catch(()=>{})
      .finally(()=>{clearTimeout(deadline);if(previewRequest===request)previewRequest=null;});
    return request.done;
  }
  function prepareRace(weather){
    if(!context||muted||!visible)return;
    if(!racePrepared){racePrepared=true;loadSamples(...raceFiles);}
    if(weather==='rain')loadSamples('rain');
  }
  function sample(name,bus,level,rate=1,pan=0,loop=false){
    const buffer=buffers.get(name);
    if(!buffer)return null;
    const source=context.createBufferSource(),volume=context.createGain();
    const panner=pan&&context.createStereoPanner?context.createStereoPanner():null;
    source.buffer=buffer;source.loop=loop;source.playbackRate.value=rate;volume.gain.value=level;
    source.connect(volume);
    if(panner){panner.pan.value=pan;volume.connect(panner).connect(bus);}else volume.connect(bus);
    source.onended=()=>{source.disconnect();volume.disconnect();panner?.disconnect();};
    source.start();return {source,volume};
  }

  function unlock(){
    if(muted||!visible||unavailable)return;
    if(!context){
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio){unavailable=true;return;}
      try{context=new Audio();}catch{unavailable=true;return;}
      master=context.createGain();master.gain.value=masterLevel*.65;
      motorBus=context.createGain();motorBus.gain.value=motorLevel;
      fxBus=context.createGain();fxBus.gain.value=fxLevel;
      motorBus.connect(master);fxBus.connect(master);
      const limiter=context.createDynamicsCompressor();
      limiter.threshold.value=-15;limiter.knee.value=14;limiter.ratio.value=4;
      master.connect(limiter).connect(context.destination);
      loadSamples('menu-select');
      loadPreview(revs.blue[0]);
    }
    pumpDownloads();
    if(context.state!=='running'&&!resuming){
      resuming=true;
      context.resume().catch(()=>{}).finally(()=>{resuming=false;});
    }
  }
  function canPlay(){return Boolean(context&&visible&&!muted);}
  function updateMaster(){if(master)master.gain.setTargetAtTime(visible&&!muted ? masterLevel*.65 : 0,context.currentTime,.018);}
  function setMix(total,motor,fx){
    masterLevel=limit(total,0,1);motorLevel=limit(motor,0,1);fxLevel=limit(fx,0,1);
    updateMaster();
    if(context){
      motorBus.gain.setTargetAtTime(motorLevel,context.currentTime,.025);
      fxBus.gain.setTargetAtTime(fxLevel,context.currentTime,.025);
    }
  }
  function setMuted(next){
    muted=next;
    try{localStorage.setItem(preferenceKey,muted?'1':'0');}catch{}
    if(!muted)unlock();else stopEngine();
    updateMaster();
  }
  function setVisible(next){
    visible=next;
    if(!visible)stopEngine();else pumpDownloads();
    updateMaster();
  }
  function hold(param,time){
    if(typeof param.cancelAndHoldAtTime==='function')param.cancelAndHoldAtTime(time);
    else{const value=param.value;param.cancelScheduledValues(time);param.setValueAtTime(value,time);}
  }
  function target(param,value,now,seconds=.065){
    param.cancelScheduledValues(now);param.setTargetAtTime(value,now,seconds);
  }

  function getEngine(){
    if(engine)return engine;
    const motor=context.createOscillator(),idle=context.createOscillator();
    // A harmonic-rich combustion pulse and a quieter crankshaft rumble below it.
    const amplitudes=[0,1,.72,.21,.59,.28,.19,.08,.25,.11,.09,.06,.08,.045,.04,.03,.045];
    const real=new Float32Array(amplitudes.length),imag=new Float32Array(amplitudes.length);
    for(let k=1;k<amplitudes.length;k++){
      const phase=k*.29+(k%3)*.17;
      real[k]=amplitudes[k]*Math.cos(phase);imag[k]=amplitudes[k]*Math.sin(phase);
    }
    motor.setPeriodicWave(context.createPeriodicWave(real,imag));motor.frequency.value=45;
    idle.type='triangle';idle.frequency.value=23;
    const rumble=context.createGain();rumble.gain.value=.32;
    const filter=context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=310;filter.Q.value=.65;
    const volume=context.createGain();volume.gain.value=0;
    const synth=context.createGain();
    motor.connect(synth);idle.connect(rumble).connect(synth);synth.connect(filter);
    filter.connect(volume).connect(motorBus);
    motor.start();idle.start();
    engine={motor,idle,filter,volume,synth,bed:null};return engine;
  }
  function stopPreview(now){
    if(!previewVoice)return;
    target(previewVoice.volume.gain,0,now,.018);
    previewVoice.source.stop(now+.08);previewVoice=null;
  }
  function stopEngine(){
    cancelPreviewRequest();
    if(!context||engineMode==='off')return;
    previewTicket++;
    const now=context.currentTime;
    stopPreview(now);
    if(engine){
      for(const param of [engine.motor.frequency,engine.idle.frequency,engine.filter.frequency,engine.volume.gain])hold(param,now);
      engine.volume.gain.setTargetAtTime(0,now,.040);
      if(engine.bed){engine.bed.source.stop(now+.18);engine.bed=null;}
    }
    for(const layer of ambience.values()){
      target(layer.volume.gain,0,now,.045);
      layer.source.stop(now+.25);
    }
    ambience.clear();
    engineMode='off';lastDriveUpdate=-Infinity;lastGear=0;lastShift=-Infinity;
  }
  function rev(car='blue'){
    if(!canPlay())return;
    const [name,pitch,tone,length]=Object.hasOwn(revs,car)?revs[car]:revs.blue;
    const ticket=++previewTicket,now=context.currentTime;
    stopPreview(now);
    if(engine)target(engine.volume.gain,0,now,.035);
    if(previewRequest?.name!==name)cancelPreviewRequest();
    engineMode='preview';
    const playRev=()=>{
      if(ticket!==previewTicket||engineMode!=='preview'||!canPlay())return;
      previewVoice=sample(name,motorBus,.90);
      if(!previewVoice)synthRev(pitch,tone,length,context.currentTime);
    };
    // Play just the latest selection. Missing assets fall back without touching race audio.
    if(buffers.has(name))playRev();else loadPreview(name).then(playRev);
  }
  function synthRev(pitch,tone,length,now){
    const {motor,idle,filter,volume,synth}=getEngine();
    synth.gain.setValueAtTime(1,now);
    for(const param of [motor.frequency,idle.frequency,filter.frequency,volume.gain])hold(param,now);
    const stages=[
      // Seconds, combustion frequency, open-throttle filter, volume.
      [.045,46,370,.20],[.16,71,650,.25],[.33,130,1210,.35],
      [.42,118,950,.30],[.56,142,1320,.31],[.73,83,600,.19],[1.05,46,295,0],
    ];
    for(const [seconds,hz,cutoff,gain] of stages){
      const at=now+seconds*length;
      motor.frequency.linearRampToValueAtTime(hz*pitch,at);
      idle.frequency.linearRampToValueAtTime(hz*pitch*.5,at);
      filter.frequency.linearRampToValueAtTime(cutoff*tone,at);
      volume.gain.linearRampToValueAtTime(gain,at);
    }
  }
  function updateAmbience(now,pace,weather){
    for(const [name,gain] of [['coastal-wind',.20+pace*.24],['surf',.24/(1+pace*.8)],['rain',weather==='rain'?.46:0]]){
      if(gain>0&&!ambience.has(name)){
        const loop=sample(name,fxBus,0,1,0,true);
        if(loop)ambience.set(name,loop);
      }
      if(ambience.has(name))target(ambience.get(name).volume.gain,gain,now,.22);
    }
  }
  function drive(active,speed,throttle,boost,braking,weather){
    if(!canPlay()||!active){stopEngine();return;}
    const now=context.currentTime;
    if(now-lastDriveUpdate<.032)return;
    lastDriveUpdate=now;
    prepareRace(weather);
    const {motor,idle,filter,volume,synth}=getEngine();
    if(engineMode!=='race'){
      for(const param of [motor.frequency,idle.frequency,filter.frequency,volume.gain])hold(param,now);
      engineMode='race';
    }
    const pace=limit(speed,0,1.8),power=throttle?1:0;
    const gear=Math.min(3,Math.floor(pace/.33));
    const hz=(42+pace*78-gear*9+power*8+boost*7)*carPitch;
    if(!engine.bed)engine.bed=sample('engine-loop',filter,0,hz/60,0,true);
    if(engine.bed){
      target(engine.bed.source.playbackRate,hz/60,now);
      target(engine.bed.volume.gain,2.7+power*.55,now,.10);
      target(synth.gain,.55,now,.10);
    }else target(synth.gain,1,now);
    target(motor.frequency,hz,now);target(idle.frequency,hz*.5,now);
    target(filter.frequency,370+pace*550+power*280+boost*230,now);
    target(volume.gain,.061+pace*.063+power*.069+boost*.042-(braking ? .023 : 0),now);
    if(gear>lastGear&&throttle&&now-lastShift>.4){lastShift=now;play('shift');}
    lastGear=gear;
    updateAmbience(now,pace,weather);
  }

  function tone(hz,delay,length,gain,type='triangle',sweep=hz){
    const start=context.currentTime+delay,end=start+length;
    const oscillator=context.createOscillator(),volume=context.createGain();
    oscillator.type=type;oscillator.frequency.setValueAtTime(hz,start);
    oscillator.frequency.exponentialRampToValueAtTime(sweep,end);
    volume.gain.setValueAtTime(.0001,start);
    volume.gain.linearRampToValueAtTime(gain,start+.012);
    volume.gain.exponentialRampToValueAtTime(.0001,end);
    oscillator.connect(volume).connect(fxBus);
    oscillator.start(start);oscillator.stop(end+.015);
    oscillator.onended=()=>{oscillator.disconnect();volume.disconnect();};
  }
  function rush(length,gain,from,to,pan=0){
    if(!noise){
      noise=context.createBuffer(1,Math.ceil(context.sampleRate*.55),context.sampleRate);
      const samples=noise.getChannelData(0);
      for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    }
    const now=context.currentTime,source=context.createBufferSource(),filter=context.createBiquadFilter(),volume=context.createGain();
    source.buffer=noise;
    filter.type='bandpass';filter.Q.value=.8;filter.frequency.setValueAtTime(from,now);filter.frequency.exponentialRampToValueAtTime(to,now+length);
    volume.gain.setValueAtTime(.0001,now);volume.gain.linearRampToValueAtTime(gain,now+.026);volume.gain.exponentialRampToValueAtTime(.0001,now+length);
    source.connect(filter).connect(volume);
    const panner=pan&&context.createStereoPanner?context.createStereoPanner():null;
    if(panner){panner.pan.value=pan;volume.connect(panner).connect(fxBus);}else volume.connect(fxBus);
    source.start(now);source.stop(now+length);
    source.onended=()=>{source.disconnect();filter.disconnect();volume.disconnect();panner?.disconnect();};
  }
  function play(cue,level=0){
    if(!canPlay())return;
    const mapped=sampleCues[cue];
    if(mapped){
      const [name,gain]=mapped;
      loadSamples(name);
      const rate=cue==='boost'?1+level*.07:cue==='tab'?.93:1;
      if(sample(name,fxBus,gain,rate,cue==='lane'?level*.57:0))return;
    }
    if(cue==='shift'){rush(.08,.095,330,930);return;}
    if(cue==='lane'){rush(.15,.115,490,1040,level*.57);return;}
    if(cue==='boost'){
      const lift=1+level*.085;
      rush(.4,.26,410,3800);
      tone(425*lift,0,.28,.14,'triangle',1250*lift);
      tone(890*lift,.15,.22,.09,'sine',1440*lift);
      if(level>=3)tone(610*lift,.09,.32,.11,'triangle',1780*lift);
      return;
    }
    for(const entry of cues[cue]||[])tone(...entry);
  }
  return {unlock,setMuted,setVisible,setMix,play,rev,drive,prepareRace,stopEngine,setCarPitch:pitch=>{carPitch=pitch;},get muted(){return muted;}};
}
