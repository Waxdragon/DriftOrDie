import {DUEL_VERSION,TEAM_SIZE,estimateDuelClock} from './duel-sync.js?v=open-road-v1';

const CODE=/^[23456789A-HJ-NP-Z]{8}$/;
const NAME_KEY='beachside-callsign-v1';
const TEAM_TITLES=['TEAM TIDE','TEAM FLARE'];
const endpoint=new URL('./api/duel',location.href);
const cleanCode=value=>value.toUpperCase().replace(/[^0-9A-Z]/g,'').slice(0,8);
const cleanName=value=>Array.from(value.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} _.\-]/gu,'').trim().replace(/ +/g,' ')).slice(0,20).join('').trim();
function rememberName(name){try{localStorage.setItem(NAME_KEY,name);}catch{}}
const percent=value=>`${Math.round((value||0)*100)}%`;
export const formatDuelTime=ms=>{const n=Math.round(Math.max(0,ms)/100);return `${Math.floor(n/600)}:${((n%600)/10).toFixed(1).padStart(4,'0')}`;};
export const duelResults={
  finish:state=>state.winner===state.team?'Your team wins!':`${TEAM_TITLES[state.winner]??'The other team'} wins.`,
  left:state=>state.winner===state.team?'A rival driver left — your team wins.':state.winner===null?'The race was cancelled when a driver left.':'Your team forfeited when a driver left.',
  timeout:()=> 'Time is up — nobody crossed the line.',
};

export function bindDuel(panel,{car,look=()=>null,throttle=()=>false,call=()=>null,carName=()=> 'Car',onState,onLost,onRetry}){
  const ui=name=>panel.querySelector(`[data-duel-${name}]`);
  const invite=new URL(location.href);
  const invitedCode=cleanCode(invite.searchParams.get('room')||'');
  ui('code').value=invitedCode;
  try{ui('name').value=cleanName(localStorage.getItem(NAME_KEY)||'');}catch{}
  let session=null,state=null,timer=0,pending=null,busy=false,generation=0,controller,nudged=false;
  let statusNote='',networkNote='',lastHeard=0,rtt=0;
  const clockReadings=[];
  let boardKey='',recapKey='';
  const callsign=()=>cleanName(ui('name').value).trim();

  function shareUrl(){
    const url=new URL('./',location.href);
    url.searchParams.set('room',session.code);
    return url.href;
  }
  function setText(name,value){const el=ui(name);if(el.textContent!==value)el.textContent=value;}
  function element(tag,className,text){
    const node=document.createElement(tag);
    if(className)node.className=className;
    if(text!==undefined)node.textContent=text;
    return node;
  }
  const forming=()=>state?.phase==='lobby'||state?.phase==='result';
  function seat(member,team){
    const you=member.id===state.you;
    const row=element('li',`team-seat${you?' you':''}${member.ready?' ready':''}`);
    row.append(element('span','seat-role',member.captain?'🏁':'⚡'));
    const body=element('span','seat-body');
    const name=element('strong','',member.name);name.dir='auto';body.append(name);
    const tags=[member.captain?'CAPTAIN · STEERS + PEDALS':'CREW · PEDALS'];
    if(member.host)tags.push('HOST');
    if(you)tags.push('YOU');
    body.append(element('small','',tags.join(' · ')));
    row.append(body);
    const ping=element('span','seat-ping',member.rtt?`${member.rtt} ms`:'');
    ping.dataset.ping=String(member.id);row.append(ping);
    if(state.captain&&!member.captain&&!you&&forming()&&state.team===team){
      const pass=element('button','seat-action','GIVE WHEEL');
      pass.type='button';pass.dataset.wheel=String(member.id);
      pass.setAttribute('aria-label',`Give the wheel to ${member.name}`);
      row.append(pass);
    }
    row.append(element('span','seat-ready',member.ready?'READY':'…'));
    return row;
  }
  function renderBoard(){
    const board=ui('board');
    const key=JSON.stringify([state.team,state.captain,forming(),state.teams.map(team=>[team.look,team.members.map(({id,name,ready,host,captain})=>[id,name,ready,host,captain])])]);
    if(boardKey===key){
      for(const member of state.teams.flatMap(team=>team.members)){
        const ping=board.querySelector(`[data-ping="${member.id}"]`);
        if(ping)ping.textContent=member.rtt?`${member.rtt} ms`:'';
      }
      return;
    }
    boardKey=key;
    const active=document.activeElement;
    const focus=board.contains(active)?(active.dataset.wheel!==undefined?`[data-wheel="${active.dataset.wheel}"]`:`[data-team="${active.dataset.team}"]`):null;
    board.replaceChildren(...state.teams.map((team,index)=>{
      const column=element('section',`team-column team-${index}${index===state.team?' mine':''}`);
      const head=element('header','team-head');
      head.append(element('strong','',TEAM_TITLES[index]),element('span','team-count',`${team.members.length} / ${TEAM_SIZE}`));
      column.append(head);
      if(team.members.length){
        column.append(element('p','team-car',`Car · ${carName(team.look)}`),element('p','team-car',`Pedals needed · all ${team.members.length}`));
      }
      const list=element('ol','team-seats');
      for(const member of team.members)list.append(seat(member,index));
      for(let i=team.members.length;i<TEAM_SIZE;i++)list.append(element('li','team-seat open',i===0?'Waiting for a captain…':'Open seat'));
      column.append(list);
      if(forming()&&index!==state.team&&team.members.length<TEAM_SIZE){
        const join=element('button','team-join',`SWITCH TO ${TEAM_TITLES[index]}`);
        join.type='button';join.dataset.team=String(index);
        column.append(join);
      }
      return column;
    }));
    if(focus)(board.querySelector(focus)||ui('ready')).focus({preventScroll:true});
  }
  function renderRecap(){
    const recap=ui('recap'),show=state.phase==='result'&&['finish','timeout'].includes(state.reason);
    recap.hidden=!show;
    if(!show){recapKey='';return;}
    const key=JSON.stringify([state.round,state.reason,state.winner,state.teams.map(team=>team.members.map(({id,name})=>[id,name]))]);
    if(recapKey===key)return;
    recapKey=key;
    const winner=state.teams[state.winner];
    const best=state.teams.flatMap((team,index)=>team.members.map(member=>({...member,index}))).filter(m=>m.uptime>0).sort((a,b)=>b.uptime-a.uptime)[0];
    const children=[element('strong','recap-title',state.winner===null?'RACE RECAP':`${TEAM_TITLES[state.winner]} WINS${winner?.finish?` · ${formatDuelTime(winner.finish)}`:''}`)];
    for(const [index,team] of state.teams.entries()){
      const row=element('div',`recap-team team-${index}`);
      const done=team.finish?formatDuelTime(team.finish):`${Math.round(team.p*100)}% of the race`;
      row.append(element('b','',`${TEAM_TITLES[index]} · ${done}`));
      for(const member of team.members)row.append(element('span','',`${member.name}${member.captain?' 🏁':''} · pedal ${percent(member.uptime)}`));
      children.push(row);
    }
    if(best)children.push(element('p','recap-mvp',`⚡ Most dependable pedal: ${best.name} (${percent(best.uptime)})`));
    recap.replaceChildren(...children);
  }
  function hint(){
    if(!state)return invitedCode?'Invite received. Enter your username and select Join Lobby.':'Host a lobby, or enter your friend’s code.';
    if(state.phase==='result')return (duelResults[state.reason]?.(state)||'Race finished.')+' Ready up to race again.';
    if(state.phase==='countdown')return 'Everyone is on the grid.';
    if(!state.teams.every(team=>team.members.length))return 'Share the invite. Each team needs at least one player.';
    if(!state.startable)return 'Everyone selects Ready. The host starts the race.';
    return state.host?'Everyone is ready. Start the race!':'Everyone is ready. Waiting for the host to start.';
  }
  function render(){
    const inRoom=Boolean(session);
    ui('entry').hidden=inRoom;ui('lobby').hidden=!inRoom;
    ui('create').disabled=ui('join').disabled=!inRoom&&busy;
    ui('replay').disabled=!ui('replay').hasAttribute('data-ready')||Boolean(busy||inRoom);
    if(inRoom&&state){
      setText('room-code',session.code);
      if(!ui('link').value||!ui('link').value.endsWith(`room=${session.code}`))ui('link').value=shareUrl();
      const sizes=state.teams.map(team=>team.members.length);
      setText('format',`${sizes[0]} v ${sizes[1]} · ${state.laps} ${state.laps===1?'lap':'laps'}`);
      ui('lap-control').hidden=!state.host;
      ui('laps').value=String(state.laps);ui('laps').disabled=!forming()||Boolean(pending);
      ui('save-name').disabled=!forming()||Boolean(pending);
      if(forming()){renderBoard();renderRecap();}
      const both=state.teams.every(team=>team.members.length);
      ui('ready').disabled=!forming()||!both||Boolean(pending);
      ui('ready').setAttribute('aria-pressed',String(state.ready));
      setText('ready',state.ready?'Cancel Ready':state.phase==='result'?'Ready for Rematch':'Ready');
      ui('start').hidden=!state.host;
      ui('start').disabled=!forming()||!state.startable||Boolean(pending);
      setText('start',state.phase==='result'?'Start Rematch':'Start Race');
    }
    setText('status',networkNote||statusNote||hint());
  }

  async function request(payload,options={}){
    const response=await fetch(endpoint,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,version:DUEL_VERSION}),...options});
    if(!response.headers.get('content-type')?.startsWith('application/json')){
      const error=new Error('Online lobbies are unavailable. Use the shared game link or run server.py. Solo racing still works.');
      error.offline=true;
      throw error;
    }
    const data=await response.json();
    if(!response.ok)throw Object.assign(new Error(data.error||'Lobby request failed.'),{status:response.status});
    return data;
  }
  function reset(){
    ++generation;clearTimeout(timer);timer=0;controller?.abort();controller=null;
    const previous=session;
    session=state=pending=null;busy=false;lastHeard=0;clockReadings.length=0;boardKey=recapKey='';networkNote=statusNote='';render();
    return previous;
  }
  function leave(message='You left the lobby.'){
    const previous=reset();
    if(previous)request({...previous,action:'leave'},{keepalive:true}).catch(()=>{});
    statusNote=message;render();
  }
  function schedule(delay){clearTimeout(timer);timer=setTimeout(sync,delay);}
  function accept(data,sent){
    lastHeard=performance.now();rtt=Math.round(lastHeard-sent);networkNote='';state=data;
    const offset=estimateDuelClock(clockReadings,sent,lastHeard,state.now);
    onState(state,{startAt:state.start+offset});
  }
  async function sync(){
    if(!session||busy)return;
    const id=generation;
    const racing=state.phase==='race'||state.phase==='countdown';
    const command=pending||{action:'poll',round:state.round,car:car(),throttle:racing?throttle():undefined,call:call(),rtt};
    const sent=performance.now();nudged=false;
    controller=new AbortController();const abort=setTimeout(()=>controller?.abort(),3000);
    busy=true;
    try{
      const data=await request({...session,...command,look:look()},{signal:controller.signal});
      if(id!==generation)return;
      if(command===pending)pending=null;
      accept(data,sent);
      if(command.action==='name'){
        rememberName(command.name);
        ui('name').value=command.name;
        ui('lobby-name').value=data.teams[data.team].members.find(member=>member.id===data.you).name;
        statusNote='Username updated.';
      }
    }catch(error){
      if(id!==generation)return;
      if(command===pending)pending=null;
      if(error.status===410||error.status===426||performance.now()-lastHeard>12_000){
        const reason=error.status===410||error.status===426?error.message:'Connection to the lobby was lost. Reopen or rejoin a lobby.';
        leave(reason);onLost(reason);return;
      }
      if(error.status===409||error.status===400)statusNote=error.message;
      else{networkNote='Connection interrupted. Retrying…';onRetry();}
    }finally{
      clearTimeout(abort);
      if(id===generation){
        busy=false;controller=null;render();
        const interval=state?.phase==='race'?80:state?.phase==='countdown'?100:650;
        if(session)schedule(pending||nudged?0:Math.max(0,interval-(performance.now()-sent)));
      }
    }
  }
  async function enter(action,code){
    if(busy||session)return;
    if(action==='join'&&!CODE.test(code)){statusNote='Enter the 8-character code from your friend.';render();ui('code').focus();return;}
    const id=++generation,sent=performance.now();busy=true;statusNote='Connecting…';render();
    const name=callsign();
    rememberName(name);
    controller=new AbortController();const abort=setTimeout(()=>controller?.abort(),7000);
    try{
      const {token,...data}=await request({action,code,name,look:look()},{signal:controller.signal});
      if(id!==generation)return;
      if(data.version!==DUEL_VERSION)throw Object.assign(new Error('This lobby server needs the latest game update.'),{status:426});
      if(typeof token!=='string'||!data.code)throw new Error('Invalid lobby response.');
      session={token,code:data.code};statusNote='';accept(data,sent);schedule(650);
      ui('lobby-name').value=data.teams[data.team].members.find(member=>member.id===data.you).name;
      ui('lobby').hidden=false;ui('copy').focus({preventScroll:true});
    }catch(error){
      if(id===generation)statusNote=error.offline||error.status?error.message:'Could not reach the lobby server. Check your connection and try again.';
    }finally{
      clearTimeout(abort);
      if(id===generation){busy=false;controller=null;render();}
    }
  }
  function command(action,values){
    if(!session||pending)return;
    statusNote='';pending={action,...values};render();
    if(!busy)schedule(0);
  }
  ui('create').addEventListener('click',()=>enter('create'));
  ui('form').addEventListener('submit',event=>{event.preventDefault();enter('join',cleanCode(ui('code').value));});
  ui('code').addEventListener('input',()=>{ui('code').value=cleanCode(ui('code').value);});
  ui('laps').addEventListener('change',()=>command('laps',{laps:Number(ui('laps').value)}));
  ui('name-form').addEventListener('submit',event=>{
    event.preventDefault();command('name',{name:cleanName(ui('lobby-name').value)});
  });
  ui('copy').addEventListener('click',async()=>{
    if(!session)return;
    const url=shareUrl();
    try{await navigator.clipboard.writeText(url);statusNote='Invite link copied. Send it to your friends.';}
    catch{ui('link').focus();ui('link').select();statusNote='Copy the selected link and send it to your friends.';}
    render();
  });
  ui('board').addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button||!state||!forming())return;
    if(button.dataset.team!==undefined)command('team',{team:Number(button.dataset.team)});
    else if(button.dataset.wheel!==undefined)command('wheel',{target:Number(button.dataset.wheel)});
  });
  ui('ready').addEventListener('click',()=>command('ready',{ready:!state.ready}));
  ui('start').addEventListener('click',()=>command('start'));
  ui('leave').addEventListener('click',()=>{leave();ui('create').focus();});
  window.addEventListener('pagehide',()=>{if(session)leave('This lobby was closed when you left the page.');});
  render();
  return {
    invited:CODE.test(invitedCode),leave,active:()=>Boolean(session||busy),
    // Send a throttle change right away instead of waiting for the next scheduled poll.
    nudge(){if(!session)return;nudged=true;if(!busy&&state?.phase!=='lobby')schedule(0);},
  };
}
