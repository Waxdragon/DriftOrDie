const storageKey='beachside-settings-v1';
export const defaultSettings=Object.freeze({
  camera:'close',graphics:'balanced',motion:'system',units:'kmh',autoThrottle:false,
  masterVolume:100,engineVolume:100,effectsVolume:100,
});
const choices={camera:['close','wide','high'],graphics:['performance','balanced','quality'],motion:['system','reduced','full'],units:['kmh','mph']};

function normalize(key,value){
  if(choices[key])return choices[key].includes(value)?value:defaultSettings[key];
  if(key==='autoThrottle')return value===true;
  return Number.isFinite(value)?Math.round(Math.max(0,Math.min(100,value))):defaultSettings[key];
}
export function loadSettings(){
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(storageKey))||{};}catch{}
  return Object.fromEntries(Object.keys(defaultSettings).map(key=>[key,normalize(key,saved[key])]));
}
export function bindSettings(form,settings,apply){
  const note=form.querySelector('[data-settings-status]');
  function save(){try{localStorage.setItem(storageKey,JSON.stringify(settings));}catch{}}
  function sync(control){
    const value=settings[control.name];
    if(control.type==='checkbox')control.checked=value;
    else control.value=value;
    const output=form.querySelector(`[data-setting-value="${control.name}"]`);
    if(output)output.textContent=`${value}%`;
  }
  const controls=[...form.querySelectorAll('[data-setting]')];
  controls.forEach(sync);
  form.addEventListener('input',event=>{
    const control=event.target;
    if(!controls.includes(control))return;
    const key=control.name;
    const value=control.type==='checkbox'?control.checked:control.type==='range'?control.valueAsNumber:control.value;
    settings[key]=normalize(key,value);
    sync(control);save();apply(key);
    note.textContent='';
  });
  form.addEventListener('submit',event=>event.preventDefault());
  form.querySelector('[data-settings-reset]').addEventListener('click',()=>{
    Object.assign(settings,defaultSettings);
    controls.forEach(sync);save();apply();
    note.textContent='Defaults restored.';
  });
}
