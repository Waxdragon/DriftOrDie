const CODE=/^[23456789A-HJ-NP-Z]{8}$/;
const titleFor=seat=>seat===0?'Host':'Guest';
const endpoint=new URL('./api/duel',location.href);
const cleanCode=value=>value.toUpperCase().replace(/[^0-9A-Z]/g,'').slice(0,8);
export const duelResults={
  finish:state=>state.winner===state.seat?'You win the duel!':'Your friend wins the duel.',
  left:()=> 'Your friend left the race.',
  timeout:()=> 'Time is up — neither driver finished.',
};

export function bindDuel(panel,{car,look=()=>null,onState,onLost,onRetry}){
  const ui=name=>panel.querySelector(`[data-duel-${name}]`);
  const invite=new URL(location.href);
  const invitedCode=cleanCode(invite.searchParams.get('room')||'');
  ui('code').value=invitedCode;
  let session=null,state=null,timer=0,pending=null,busy=false,generation=0,controller;
  let statusNote='',networkNote='',lastHeard=0;

  function shareUrl(){
    const url=new URL('./',location.href);
    url.searchParams.set('room',session.code);
    return url.href;
  }
  function setText(name,value){const el=ui(name);if(el.textContent!==value)el.textContent=value;}
  function render(){
    const inRoom=Boolean(session),both=Boolean(state?.peer),forming=state?.phase==='lobby'||state?.phase==='result';
    ui('entry').hidden=inRoom;ui('lobby').hidden=!inRoom;
    ui('create').disabled=ui('join').disabled=!inRoom&&busy;
    ui('replay').disabled=!ui('replay').hasAttribute('data-ready')||Boolean(busy||inRoom);
    if(inRoom&&state){
      setText('room-code',session.code);
      if(!ui('link').value||!ui('link').value.endsWith(`room=${session.code}`))ui('link').value=shareUrl();
      setText('you',`${titleFor(state.seat)} · You${state.ready?' · Ready':''}`);
      setText('peer',both?`${titleFor(1-state.seat)} · Friend${state.peer.ready?' · Ready':''}`:'Waiting for a friend');
      ui('ready').disabled=!forming||!both||Boolean(pending);
      ui('ready').setAttribute('aria-pressed',String(state.ready));
      setText('ready',state.ready?'Cancel Ready':state.phase==='result'?'Ready for Rematch':'Ready');
      ui('start').hidden=state.seat!==0;
      ui('start').disabled=!forming||!state.ready||!state.peer?.ready||Boolean(pending);
      setText('start',state.phase==='result'?'Start Rematch':'Start Duel');
    }
    setText('status',networkNote||statusNote||(!state
      ?invitedCode?'Invite received. Select Join Lobby to take the second seat.':'Host a lobby, or enter your friend’s code.'
      :state.phase==='result'?(duelResults[state.reason]?.(state)||'Race finished.')+(both?' Ready up to race again.':' Share the invite for another race.')
      :state.phase==='countdown'?'Both drivers are on the grid.'
      :!both?'Share the invite link or room code with your friend.'
      :state.ready&&state.peer.ready?'Both drivers ready. The host can start the duel.'
      :'Both drivers must select Ready before the host can start.'));
  }

  async function request(payload,options={}){
    const response=await fetch(endpoint,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),...options});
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
    session=state=pending=null;busy=false;lastHeard=0;networkNote=statusNote='';render();
    return previous;
  }
  function leave(message='You left the lobby.'){
    const previous=reset();
    if(previous)request({...previous,action:'leave'},{keepalive:true}).catch(()=>{});
    statusNote=message;render();
  }
  function schedule(delay){clearTimeout(timer);timer=setTimeout(sync,delay);}
  function accept(data,sent){
    lastHeard=performance.now();networkNote='';state=data;
    // Estimate the server time at the response midpoint; do not compare wall clocks.
    const localServerNow=(sent+lastHeard)/2;
    onState(state,{startAt:localServerNow+state.start-state.now,sampleAt:localServerNow+(state.peer?.at??state.now)-state.now});
  }
  async function sync(){
    if(!session||busy)return;
    const id=generation,command=pending||{action:'poll',round:state.round,car:car()};
    const sent=performance.now();
    controller=new AbortController();const abort=setTimeout(()=>controller?.abort(),3000);
    busy=true;
    try{
      const data=await request({...session,...command,look:look()},{signal:controller.signal});
      if(id!==generation)return;
      if(command===pending)pending=null;
      accept(data,sent);
    }catch(error){
      if(id!==generation)return;
      if(command===pending)pending=null;
      if(error.status===410||performance.now()-lastHeard>12_000){
        const reason=error.status===410?error.message:'Connection to the duel was lost. Reopen or rejoin a lobby.';
        leave(reason);onLost(reason);return;
      }
      if(error.status===409||error.status===400)statusNote=error.message;
      else{networkNote='Connection interrupted. Retrying…';onRetry();}
    }finally{
      clearTimeout(abort);
      if(id===generation){
        busy=false;controller=null;render();
        const interval=state?.phase==='race'?80:state?.phase==='countdown'?100:650;
        if(session)schedule(pending?0:Math.max(0,interval-(performance.now()-sent)));
      }
    }
  }
  async function enter(action,code){
    if(busy||session)return;
    if(action==='join'&&!CODE.test(code)){statusNote='Enter the 8-character code from your friend.';render();ui('code').focus();return;}
    const id=++generation,sent=performance.now();busy=true;statusNote='Connecting…';render();
    controller=new AbortController();const abort=setTimeout(()=>controller?.abort(),7000);
    try{
      const {token,...data}=await request({action,code},{signal:controller.signal});
      if(id!==generation)return;
      if(typeof token!=='string'||!data.code)throw new Error('Invalid lobby response.');
      session={token,code:data.code};statusNote='';accept(data,sent);schedule(650);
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
  ui('copy').addEventListener('click',async()=>{
    if(!session)return;
    const url=shareUrl();
    try{await navigator.clipboard.writeText(url);statusNote='Invite link copied. Send it to your friend.';}
    catch{ui('link').focus();ui('link').select();statusNote='Copy the selected link and send it to your friend.';}
    render();
  });
  ui('ready').addEventListener('click',()=>command('ready',{ready:!state.ready}));
  ui('start').addEventListener('click',()=>command('start'));
  ui('leave').addEventListener('click',()=>{leave();ui('create').focus();});
  window.addEventListener('pagehide',()=>{if(session)leave('This lobby was closed when you left the page.');});
  render();
  return {invited:CODE.test(invitedCode),leave,active:()=>Boolean(session||busy)};
}
