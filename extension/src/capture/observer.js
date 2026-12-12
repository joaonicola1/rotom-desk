'use strict';

// Strip the game frames in MAIN. Only the weekly score, anonymous cut and hunt facts
// cross into the extension. This observer has no reference to a socket.
globalThis.RotomCatchObserver = function createObserver(emit, clock=Date.now) {
  let until=0, player='', level=0, hunt='', special=true, areaUntil=0, combatUntil=0;
  let catalog=null, lastState=0, skew=0, lastStatus='', lastPulse=0;
  let ballsAt=0,flags={},ultra=null,autoThrow=null,wave=null,engaged=null;
  const week=s=>typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=9999999;
  const active=()=>until>clock();
  function reset(){
    ballsAt=until=level=lastState=areaUntil=combatUntil=skew=lastPulse=0;
    lastStatus=hunt=player=''; catalog=null; special=true;flags={};ultra=autoThrow=wave=engaged=null;
  }
  function pulse(force=false){
    if(!active())return;
    const status={hunt,level,special,combatUntil,areaUntil,ultra,autoThrow};
    const tag=JSON.stringify(status);
    if(force||tag!==lastStatus||clock()-lastPulse>=3000){
      emit('status',{...status,at:lastState,ballsAt});
      lastStatus=tag;lastPulse=clock();
    }
  }
  function state(s) {
    if(!s || typeof s!=='object')return;
    if(typeof s.nick==='string' && s.nick){
      if(player && player!==s.nick){reset();emit('reset',{});return;}
      player=s.nick;
    }
    if(count(s.level))level=s.level;
    if(s.automation){
      const a=s.automation;
      autoThrow=!!(a.autoBallAteCapturar||a.autoBallSemParar||a.autoBall);
    }
    if(s.balls && catalog?.ultraId){
      ballsAt=clock();
      const n=s.balls[catalog.ultraId];
      ultra=Number.isSafeInteger(n)&&n>=0?n:null;
    }
    if('huntSlug' in s){
      const next=typeof s.huntSlug==='string'?s.huntSlug.slice(0,96):'';
      if(hunt!==next){
        areaUntil=clock()+10000;
        wave=engaged=null;
      }
      hunt=next;
    }
    if(Number.isSafeInteger(s.servidorAgora))skew=clock()-s.servidorAgora;
    if('centroLivreEm' in s && Number.isSafeInteger(s.centroLivreEm)){
      combatUntil=Math.max(combatUntil,s.centroLivreEm+skew);
      lastState=clock();
    }
    // The map also admits a new wave before its first hit. Trust only a
    // newer snapshot from the game and still let the map check the click.
    if(count(s.combateOndaSeq))engaged=s.combateOndaSeq;
    if(count(s.ondaSeq)&&s.ondaSeq!==wave){
      wave=s.ondaSeq;
      if(engaged!==null&&engaged<wave&&lastState)combatUntil=clock();
    }
    for(const k of ['torre','safari','boss','mistico','noCentro']){
      if(k in s)flags[k]=!!(k==='safari'?s.safari?.dentro:k==='boss'?s.boss?.arena:s[k]);
    }
    special=flags.noCentro===undefined || Object.values(flags).some(Boolean);
    // Idle waves often have delta packets without a new combat timer.
    // A fresh hunt or wave snapshot is evidence of activity, not exit permission.
    if(lastState && (s.servidorAgora||'huntSlug' in s||count(s.ondaSeq)||count(s.combateOndaSeq)))lastState=clock();
    pulse();
  }
  function welcome(m){
    const ball=m.catalogoBolas?.find?.(b=>b?.nome==='Ultra Ball');
    const rate=ball?.catchRate;
    const c=m.captura||{};
    const hunts=[];
    for(const h of Array.isArray(m.hunts)?m.hunts.slice(0,5000):[]){
      const id=h?.especies?.[0]?.pokeId;
      if(h?.especies?.length!==1||!count(id)||!id||!count(h.nivel)||typeof h.slug!=='string')continue;
      const region=h.regiao||(id<=151?'kanto':id<=251?'johto':id<=386?'hoenn':id<=493?'sinnoh':
        id<=649?'unova':id<=721?'kalos':id<=809?'alola':id<=905?'galar':id<=1025?'paldea':'');
      const species=String(h.especies[0].nome||'').slice(0,60);
      hunts.push({id,level:h.nivel,slug:h.slug.slice(0,96),name:String(h.nome||h.slug).slice(0,60),species,region});
    }
    const factors=[20,40,100].map(k=>Number(c.porDegrau?.[k])||null);
    catalog={hunts,ultraId:Number(ball?.id)||null,rate:Number(rate)||null,base:Number(c.base)||null,
      min:Number(c.piso)||null,max:Number(c.teto)||null,factors};
    state(m.estado);
    if(active() && catalog)emit('catalog',catalog);
  }
  function read(m){
    if(m.t==='welcome')return welcome(m);
    if(m.t==='estado')return state(m.estado);
    if(!active())return;
    if(m.t==='topCatch' && week(m.s) && count(m.n) && Array.isArray(m.e)){
      const ids=m.e.slice(0,5000).map(row=>Number(row?.[0])).filter(id=>count(id)&&id>0);
      if(ids.length===m.e.length)emit('list',{week:m.s,score:m.n,ids,initial:!!m.ini});
    }
    if(m.t==='ranking' && m.aba==='capturas' && Array.isArray(m.linhas)){
      const rows=m.linhas.slice(0,100);
      const values=rows.map(r=>Number(r?.valor));
      const valid=values.length===100 && values.every((v,i)=>count(v)&&(!i||v<=values[i-1]));
      const pos=player?rows.findIndex(r=>r?.nick===player)+1:0;
      emit('rank',{week:week(m.semana)?m.semana:null,cut:valid?values[99]:null,position:pos||null});
    }
    if(m.t!=='batalha' || !Array.isArray(m.ev))return;
    for(const e of m.ev){
      if(!e)continue;
      if(e.k==='topCatchNova'&&week(e.s)&&count(e.n)&&e.pontua===true && count(Number(e.chave))&&Number(e.chave)>0)
        emit('point',{week:e.s,id:Number(e.chave),score:e.n});
      if(e.k==='bola')emit('throw',{id:Number(e.ballId),slot:String(e.slot),ok:e.sucesso});
      if(e.k==='xpPerdido'||(e.k==='morte'&&e.quem==='jogador'))emit('danger',{});
      if(e.k==='hunt')areaUntil=Math.max(clock()+10000,Number(e.trocaLivreEm)+skew||0);
      if(e.k==='ataque'||e.k==='dano')combatUntil=Math.max(combatUntil,clock()+3000);
      if(e.k==='morte' && e.quem==='selvagem' && !special && hunt && !e.safari){
        if(lastState)lastState=clock();
        emit('ko',{hunt,xp:Number(e.xpPokemon??e.xp)||0});
      }
    }
    pulse();
  }
  return {read,reset,active,enable(){
    until=clock()+95000;
    if(catalog)emit('catalog',catalog);
    pulse(true);
  },stop(){until=0;}};
};
