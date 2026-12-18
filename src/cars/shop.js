import {defaultLivery,liveryBases,liveryStripes,liveryStyles,rimFinishes,validLivery} from './customs-paint.js?v=studio-v1';
const storageKey='beachside-customs-v1';
const coinCap=9999999;
export const flames=Object.freeze({
  blue:{name:'Coastal Blue',colors:['#15aaff','#22d9ff','#d9fbff'],glow:'#2bcfff'},
  amber:{name:'Sunset Amber',colors:['#ff531a','#ffae28','#fff2c0'],glow:'#ff831e'},
  violet:{name:'Ultraviolet',colors:['#8b38fa','#e171ff','#f5daff'],glow:'#d34eff'},
  mint:{name:'Sea Glass',colors:['#09b27b','#50ffb5','#dbfff2'],glow:'#31ffab'},
});
const items=[
  {id:'factory',slot:'paint',name:'Factory Paint',price:0,tag:'GARAGE GT',swatch:'linear-gradient(140deg,#278cde,#13294e)',detail:'Use the paint you selected in Garage.'},
  {id:'marina',slot:'paint',name:'Marina Motors Livery',price:300,tag:'GARAGE GT',swatch:'linear-gradient(133deg,#13968f 42%,#fffcdf 42% 58%,#13968f 58%)',detail:'Teal race paint, ivory stripes, and a door number from 0 to 99.'},
  {id:'gold',slot:'paint',name:'Gold Runner Finish',price:900,tag:'GARAGE GT',swatch:'linear-gradient(141deg,#ffdf87,#bc8225 64%,#141a24 65%)',detail:'Brushed-gold bodywork with black accents for any Garage GT.'},
  {id:'studio',slot:'paint',name:'Livery Studio',price:450,tag:'GARAGE GT',swatch:'conic-gradient(from 210deg,#1274d6,#e0443a,#f0c050,#1f9d55,#8a4bd6,#1274d6)',detail:'Design your own: pick a body color, stripe color and pattern, plus a door number from 0 to 99.'},
  {id:'stock-wheels',slot:'wheels',name:'Factory Wheels',price:0,tag:'COSMETIC',swatch:'radial-gradient(circle,#c8d1d8 28%,#1b2128 30% 62%,#c8d1d8 64%)',detail:'The original rims.'},
  {id:'rim-kit',slot:'wheels',name:'Wheel Finish Kit',price:350,tag:'GARAGE GT',swatch:'radial-gradient(circle,#d9a640 28%,#1b2128 30% 62%,#d9a640 64%)',detail:'Refinish the rims in gloss black, gold, bronze, white, red, or teal. No change to speed.'},
  {id:'stock-flame',slot:'flame',name:'Factory Exhaust',price:0,tag:'COSMETIC',swatch:'linear-gradient(120deg,#1343a4,#8af4ff)',detail:'The original blue twin-exhaust flames.'},
  {id:'turbo-flame',slot:'flame',name:'Turbo Flame Kit',price:400,tag:'COSMETIC',swatch:'linear-gradient(115deg,#ffb039,#ed6bde,#65ffb1)',detail:'Choose amber, violet, or mint twin-exhaust flames. No change to speed.'},
  {id:'stock',slot:'tune',name:'Stock Setup',price:0,tag:'BALANCED',swatch:'linear-gradient(135deg,#466081,#202d43)',detail:'Original acceleration, top speed, and nitro. Always free to equip.'},
  {id:'sprint',slot:'tune',name:'Sprint Tune',price:500,tag:'LAUNCH',swatch:'linear-gradient(135deg,#ed623e,#6d2727)',detail:'Gain speed faster after braking; give up a little speed on straights.',tune:{acceleration:1.08,top:.97}},
  {id:'long',slot:'tune',name:'Long Gear Set',price:550,tag:'TOP SPEED',swatch:'linear-gradient(135deg,#426bfa,#18245e)',detail:'More top speed once you get there, but a slower launch.',tune:{acceleration:.94,top:1.05}},
  {id:'overdrive',slot:'tune',name:'Overdrive Kit',price:600,tag:'NITRO',swatch:'linear-gradient(135deg,#ad4ae9,#362065)',detail:'Nitro lasts longer, with a lower peak speed while boosted.',tune:{duration:1.2,peak:.92}},
];
const catalog=new Map(items.map(item=>[item.id,item]));
const starter={coins:500,owned:[],paint:'factory',flame:'stock-flame',wheels:'stock-wheels',tune:'stock',flameColor:'amber',number:27,rimColor:'black',livery:{...defaultLivery}};
const hasFlame=key=>key!=='blue'&&Object.prototype.hasOwnProperty.call(flames,key);
const costs=coins=>`${coins.toLocaleString()} coins`;
const stockTune={acceleration:1,top:1,duration:1,peak:1};
export const tuneFor=id=>({...stockTune,...catalog.get(id)?.tune});
export const rewardFor=event=>event==='nitro'?150:event==='island'?320:200;

export function loadCustoms(){
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(storageKey))||{};}catch{}
  const owned=Array.isArray(saved.owned)?[...new Set(saved.owned.filter(id=>catalog.get(id)?.price>0))]:[];
  const state={...starter,livery:{...defaultLivery},owned};
  if(Number.isSafeInteger(saved.coins)&&saved.coins>=0)state.coins=Math.min(saved.coins,coinCap);
  if(Number.isInteger(saved.number)&&saved.number>=0&&saved.number<=99)state.number=saved.number;
  if(hasFlame(saved.flameColor))state.flameColor=saved.flameColor;
  if(Object.hasOwn(rimFinishes,saved.rimColor))state.rimColor=saved.rimColor;
  if(validLivery(saved.livery))state.livery={base:saved.livery.base,stripe:saved.livery.stripe,style:saved.livery.style};
  for(const slot of ['paint','flame','wheels','tune']){
    const item=catalog.get(saved[slot]);
    if(item?.slot===slot&&(item.price===0||owned.includes(item.id)))state[slot]=item.id;
  }
  return state;
}
const save=state=>{try{localStorage.setItem(storageKey,JSON.stringify(state));}catch{}};
export function awardCustomsCoins(state,event){
  const coins=Math.min(rewardFor(event),coinCap-state.coins);
  state.coins+=coins;save(state);return coins;
}
export function outfitFor(state){
  return {paint:state.paint,number:state.number,flame:state.flame==='turbo-flame'?state.flameColor:'blue',
    livery:{...state.livery},rims:state.wheels==='rim-kit'?state.rimColor:'stock'};
}

export function bindCustoms(panel,state,{preview,testNitro,feedback,carInfo,stats}){
  const get=name=>panel.querySelector(`[data-customs-${name}]`);
  const cards=new Map(),list=get('list'),picker=get('picker'),buy=get('buy'),equip=get('equip'),notice=get('notice');
  const number=get('number'),flame=get('flame'),rim=get('rim'),designer={base:get('base'),stripe:get('stripe'),style:get('pattern')};
  const fill=(select,choices)=>select.replaceChildren(...Object.entries(choices).map(([id,[name]])=>new Option(name,id)));
  fill(designer.base,liveryBases);fill(designer.stripe,liveryStripes);fill(designer.style,liveryStyles);fill(rim,rimFinishes);
  let category='style',selection='studio',showPreview=true,draftNumber=state.number,draftFlame=state.flameColor,draftRim=state.rimColor,draftLivery={...state.livery};
  // Paint and wheel finishes only fit the Garage GT shell.
  const needsShell=item=>item.slot==='paint'||item.slot==='wheels';
  const owns=item=>item.price===0||state.owned.includes(item.id);
  const available=item=>item.price===0||!needsShell(item)||carInfo().paintable;
  const active=item=>item.id===state[item.slot]&&!(needsShell(item)&&!available(item));
  const shown=item=>category==='performance'?item.slot==='tune':item.slot!=='tune';
  const current=()=>catalog.get(selection);
  const accentFor=()=>showPreview&&current().slot==='flame'?(selection==='turbo-flame'?draftFlame:'blue'):outfitFor(state).flame;

  function compare(item){
    const table=get('compare');table.hidden=item.slot!=='tune';
    if(table.hidden)return;
    const base=stats(),equipped=tuneFor(state.tune),candidate=tuneFor(item.id);
    const values=tune=>{
      const speed=tune.top*base.top,unit=base.units==='mph'?'mph':'km/h',factor=unit==='mph'?2.236936:3.6;
      const speedText=v=>`${(v*factor).toFixed(1)} ${unit}`;
      return [`${(base.acceleration*tune.acceleration).toFixed(1)} m/s²`,speedText(speed),
        `${(base.duration*tune.duration).toFixed(2)} s`,speedText(speed*1.65*tune.peak)];
    };
    const before=values(equipped),after=values(candidate);
    for(const [i,row] of [...table.tBodies[0].rows].entries()){
      row.cells[1].textContent=before[i];row.cells[2].textContent=after[i];
      const a=parseFloat(after[i]),b=parseFloat(before[i]);row.cells[2].dataset.delta=a===b?'same':a>b?'gain':'loss';
    }
  }
  function render(){
    const item=current(),canUse=available(item),owned=owns(item),isActive=active(item);
    const sameLivery=['base','stripe','style'].every(key=>draftLivery[key]===state.livery[key]);
    const edited=item.id==='marina'&&draftNumber!==state.number||item.id==='turbo-flame'&&draftFlame!==state.flameColor
      ||item.id==='studio'&&(draftNumber!==state.number||!sameLivery)||item.id==='rim-kit'&&draftRim!==state.rimColor;
    for(const button of panel.querySelectorAll('[data-customs-category]'))
      button.setAttribute('aria-pressed',String(button.dataset.customsCategory===category));
    for(const button of panel.querySelectorAll('[data-customs-view]'))
      button.setAttribute('aria-pressed',String((button.dataset.customsView==='preview')===showPreview));
    const info=carInfo();
    get('balance').textContent=costs(state.coins);
    get('car').textContent=info.name;
    get('status').textContent=showPreview?'ITEM PREVIEW':'AS EQUIPPED';
    get('fit').textContent=info.paintable?'Paint, wheels, and exhaust preview on your car.':'Liveries and wheel finishes fit Garage GT cars. Exhaust effects and tunes fit this car.';
    const options=[];
    for(const [id,{button,badge}] of cards){
      const other=catalog.get(id);button.hidden=!shown(other);button.setAttribute('aria-pressed',String(id===selection));
      badge.textContent=!available(other)?'GARAGE GT ONLY':active(other)?'EQUIPPED':owns(other)?'OWNED':costs(other.price);
      if(shown(other))options.push(new Option(`${other.name} · ${badge.textContent}`,id));
    }
    picker.replaceChildren(...options);picker.value=selection;
    get('name').textContent=item.name;get('tag').textContent=item.tag;
    get('description').textContent=item.detail;
    get('number-field').hidden=!['marina','studio'].includes(item.id)||!canUse;
    get('livery-field').hidden=item.id!=='studio'||!canUse;
    get('rim-field').hidden=item.id!=='rim-kit'||!canUse;
    for(const [key,select] of Object.entries(designer))select.value=draftLivery[key];
    rim.value=draftRim;
    get('flame-field').hidden=item.id!=='turbo-flame';
    number.value=String(draftNumber);flame.value=draftFlame;
    buy.hidden=owned;buy.disabled=!canUse||state.coins<item.price;
    buy.textContent=`Buy · ${costs(item.price)}`;
    equip.hidden=!owned;equip.disabled=!canUse||(isActive&&!edited);
    equip.textContent=isActive?(edited?'Apply changes':'Equipped'):'Equip';
    get('rule').textContent=!canUse?'Select a Garage GT to preview or equip this part.':!owned&&state.coins<item.price
      ?`Earn ${costs(item.price-state.coins)} more to buy this.`:item.slot==='tune'?'One tune at a time. Stock is always free.':'Previewing does not buy or equip anything.';
    compare(item);
    const outfit=outfitFor(state);
    if(!info.paintable){outfit.paint='factory';outfit.rims='stock';}
    else if(showPreview&&item.slot==='paint'){
      outfit.paint=item.id;outfit.number=draftNumber;
      if(item.id==='studio')outfit.livery={...draftLivery};
    }else if(showPreview&&item.slot==='wheels')outfit.rims=item.id==='rim-kit'?draftRim:'stock';
    outfit.flame=accentFor();
    preview(outfit);
  }
  function select(id){
    selection=id;showPreview=true;notice.textContent='';feedback('tab');render();
  }
  for(const item of items){
    const button=document.createElement('button'),swatch=document.createElement('i'),name=document.createElement('strong'),badge=document.createElement('small');
    button.className='customs-item';button.type='button';button.dataset.item=item.id;
    swatch.style.background=item.swatch;swatch.setAttribute('aria-hidden','true');name.textContent=item.name;
    button.append(swatch,name,badge);list.append(button);cards.set(item.id,{button,badge});
    button.addEventListener('click',()=>select(item.id));
  }
  picker.addEventListener('change',()=>select(picker.value));
  for(const button of panel.querySelectorAll('[data-customs-category]'))button.addEventListener('click',()=>{
    if(category===button.dataset.customsCategory)return;
    category=button.dataset.customsCategory;
    select(category==='style'?'studio':state.tune);
  });
  for(const button of panel.querySelectorAll('[data-customs-view]'))button.addEventListener('click',()=>{
    showPreview=button.dataset.customsView==='preview';render();
  });
  number.addEventListener('change',()=>{
    if(Number.isFinite(number.valueAsNumber))draftNumber=Math.max(0,Math.min(99,Math.round(number.valueAsNumber)));
    showPreview=true;render();
  });
  flame.addEventListener('change',()=>{if(hasFlame(flame.value))draftFlame=flame.value;showPreview=true;render();});
  rim.addEventListener('change',()=>{if(Object.hasOwn(rimFinishes,rim.value))draftRim=rim.value;showPreview=true;render();});
  for(const [key,select] of Object.entries(designer))select.addEventListener('change',()=>{
    const next={...draftLivery,[key]:select.value};
    if(validLivery(next))draftLivery=next;showPreview=true;render();
  });
  get('test').addEventListener('click',()=>testNitro());
  buy.addEventListener('click',()=>{
    const item=current();
    if(owns(item)||!available(item)||state.coins<item.price)return;
    state.coins-=item.price;state.owned.push(item.id);save(state);
    feedback('select');notice.textContent=`${item.name} purchased. Equip it to use it in a race.`;render();equip.focus();
  });
  equip.addEventListener('click',()=>{
    const item=current();
    if(!owns(item)||!available(item))return;
    state[item.slot]=item.id;
    if(item.id==='marina'||item.id==='studio')state.number=draftNumber;
    if(item.id==='studio')state.livery={...draftLivery};
    if(item.id==='rim-kit')state.rimColor=draftRim;
    if(item.id==='turbo-flame')state.flameColor=draftFlame;
    save(state);showPreview=false;
    feedback('select');notice.textContent=`${item.name} equipped for the next race.`;render();
    (picker.getClientRects().length?picker:cards.get(item.id).button).focus();
  });
  return {open(){draftNumber=state.number;draftFlame=state.flameColor;draftRim=state.rimColor;draftLivery={...state.livery};showPreview=true;notice.textContent='';render();},refresh:render};
}
