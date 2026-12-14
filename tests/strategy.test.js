'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../hubzy/strategy-core'),A=require('../hubzy/account-core'),T=require('../hubzy/competition-core');
const F=require('../hubzy/farm-core'),S=require('../hubzy/sniper-core'),C=require('../hubzy/collection-core');
const {find,matrix}=require('../mcp/combat.cjs'),moves=require('../mcp/moves.json');
const now=Date.parse('2026-12-14T11:00:00Z'),nick='Jogador',minute=60000,hour=60*minute;
const run=(data,from=now-hour,to)=>R.report(data,nick,now,R.period(now,from,to));
const team=['Venusaur','Charizard','Lucario','Garchomp','Tyranitar'].map((name,i)=>({
  name,level:1000+i,pvp:500+i*50,id:String(i+1),secret:'PRIVATE'
}));
const board=team.map(t=>({name:t.name,level:t.level,power:t.pvp}));
test('Brasília midnight, exclusive end and bounded minute queries',()=>{
  assert.equal(R.midnight(now),now-8*hour);
  for(const [from,to] of [[now+minute],[now-1],[now-8*24*hour],[now,now],[now-hour,now+1],[now,Infinity]])
    assert.equal(R.period(now,from,to),null);
  assert.equal(new Set(F.hourKeys(nick,now-7*24*hour,now+1)).size,169);
  assert.equal(R.period(now,now-hour).to,now+1);
});
test('minute intervals survive reload, separate conditions, no backfill from older summaries',()=>{
  const data={},book=F.load(null,now),store=(r,d)=>{
    const k=F.hourKey(nick,r.at);
    data[k]=F.recordMinute(structuredClone(data[k]),r,d);
  };
  const base={nick,name:'Barboach',slug:'barboach',level:500,bike:'none',bonus:null};
  const kill={type:'kill',xp:10,mon:20,gold:100,drops:[{name:'Water Stone',qty:1}]};
  const tick=(at,fact=kill,opts={})=>track.read(book,{...base,at,fact,...opts},nick,at);
  let track=F.track(store);
  const t=now-hour;
  tick(t-5000);tick(t-2000);tick(t-1500,{type:'use',kind:'bola',cost:30});
  tick(t);tick(t+1000,{type:'catch',auto:true});tick(t+5000);
  track=F.track(store);tick(t+7000);tick(t+10000);
  tick(t+15000,kill,{bike:'comum'});tick(t+20000,kill,{bike:'comum'});
  tick(t+minute,kill,{bike:'comum'});
  const f=run(data,t,t+minute).farm;
  assert.deepEqual([f.kills,f.trainerXp,f.pokemonXp,f.ms,f.net,f.catches,f.autoSold],[4,40,80,15000,370,1,1]);
  assert.equal(f.hunts.length,2);assert.equal(f.drops[0].qty,4);
  assert.equal(run(data,t-minute,t+minute).farm.net,470);
  assert.equal(run({[F.key(nick)]:book}).farm.net,null);
  tick(t+minute+1000,{type:'use',kind:'cura'},{bike:'comum'});tick(t+minute+5000,kill,{bike:'comum'});
  assert.equal(run(data,t).farm.net,null);
  assert.equal(R.report(data,'Outro',now,R.period(now)).farm.ms,0);
});
test('boards separate scheduled, stale and completed tournaments, aggregate repeated formations by signature',()=>{
  const data={},other=team.map(p=>({...p,id:p.id+'0'}));
  for(const [offset,players] of [[40,team],[30,other],[20,team]]){
    data[A.key(nick)]=A.record(data[A.key(nick)],{at:now-offset*minute,team:players});
  }
  data[A.keys(nick,now)[5]]={matches:[50,39,29,19,18].map(k=>({win:k!==29,delta:3,at:now-k*minute}))};
  const e={at:now-2*minute,team:board,edition:5,seed:42,count:512,lock:now+hour,start:now+2*hour};
  data[T.key(nick)]={amador:e,showdown:{...e,at:now-30*hour},mundial:{...e,start:now-26*hour}};
  data[C.lineKey(nick,'amador')]={scope:'5/'+T.signature(board),ids:board.map(T.identity)};
  const result=run(data),v=result.teams;
  assert.deepEqual(v.formations.map(t=>[t.wins,t.losses]),[[3,0],[0,1]]);
  assert.equal(v.unassigned,1);assert.equal(v.boards.length,3);
  assert.equal(v.boards[2].stale,true);assert.deepEqual(v.boards[1].planned,board);
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE|secret|"id"|sig"/);
});
test('idle, hidden and per-currency diagnostics never infer health from a configured sniper',()=>{
  const config={enabled:true,nick,limit:1000,gemLimit:20};
  const pulse={enabled:true,watching:true,at:now,since:now-hour,lastAuto:{Coins:now-10000,Gemas:now-hour}};
  const inspect=p=>run({[S.key(nick)]:config,[S.healthKey(nick)]:p}).sniper.units.map(u=>u.status);
  assert.equal(inspect(null)[0],'Sem sinal recente');
  assert.equal(inspect({...pulse,at:now-90000})[0],'Sem sinal recente');
  assert.deepEqual(inspect(pulse),['Recebendo fichas','Sem leituras']);
  for(const [key,value,status] of [['hidden',true,'Aba oculta'],['offline',true,'Sem conexão'],['taken',true,'Jogo pausado'],
      ['manual',true,'RMT manual'],['enabled',false,'Coleta pausada']])
    assert.equal(inspect({...pulse,[key]:value})[0],status);
});
test('never rank submissions, duplicate notices, recent offers or retained notices as missed',()=>{
  const alert={at:now-5*minute,price:75,currency:'Gemas',level:400,name:'Lucario',slot:'Gyarados',delta:10,base:100,
    seller:'PRIVATE',secret:'PRIVATE'};
  const data={[S.alertsKey(nick)]:['1','1','2','3'].map(listingId=>({...alert,listingId})).concat(
    [{...alert,listingId:'4',retainedUntil:now+1},{...alert,listingId:'5',at:now}]),
    [S.historyKey(nick)]:[{...alert,listingId:'3',sent:true},{...alert,listingId:'2',sent:false,delta:35,reason:'PRIVATE'}]};
  const rows=run(data).opportunities;
  assert.deepEqual(rows.map(x=>x.gain),[35,10]);assert.doesNotMatch(JSON.stringify(rows),/PRIVATE|listingId/);
});
test('investment respects wallet, budget, market age and tournament lock without touching authorization',()=>{
  const e={at:now,team:board,edition:3,seed:12,count:512,lock:now+hour,start:now+2*hour};
  const pokemon={species:'Lucario',speciesId:448,power:4,level:358,shiny:false,aoeTm:false,zMove:false,
    refinement:0,quality:1.463,ivTotal:124,note:3.719,attributesComplete:true,extrasKnown:true,
    individualIVs:{hp:22,atk:29,def:31,spatk:3,spdef:28,speed:11}};
  const offer={lastSeenAt:now-minute,kind:'pokemon',currency:'Gemas',price:11,observedState:'aberto',
    listingId:'123',quantity:1,pokemon,seller:'PRIVATE'};
  const data={[A.key(nick)]:A.record(null,{at:now,coins:0,gems:12,level:1000}),
    [S.key(nick)]:{order:{token:'PRIVATE'}},[T.key(nick)]:{showdown:e}};
  const before=structuredClone(data);
  const scan=(params={},override={},b=data)=>R.invest(run(b),{offers:[{...offer,...override}],sales:[],find,matrix,moves},
    {mode:'showdown',currency:'Gemas',limit:60,...params});
  assert.equal(scan().budget,12);assert.equal(scan().options[0].delta,40);assert.equal(scan().options[0].balanceAfter,1);
  assert.doesNotMatch(JSON.stringify(scan()),/PRIVATE|token|seller/);
  assert.deepEqual(scan({limit:10}).options,[]);
  for(const patch of [{price:13},{lastSeenAt:now-15*minute},{own:true},{retainedUntil:now+1}])assert.deepEqual(scan({},patch).options,[]);
  assert.deepEqual(scan({}, {}, {...data,[T.key(nick)]:{showdown:{...e,lock:now}}}).options,[]);
  assert.deepEqual(data,before);
});
