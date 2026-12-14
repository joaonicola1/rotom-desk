'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../hubzy/sniper-core');
const {estimate,find,matrix}=require('../mcp/combat.cjs');
const team=['Venusaur','Tyranitar','Garchomp','Charizard','Lucario'].map((name,i)=>({
  id:String(i+1),name,level:[1435,621,357,403,1005][i],pvp:[32869,11279,4459,3245,14283][i]
}));
const c={v:1,nick:'Teste',enabled:true,slots:['3','4'],gain:15,limit:35000000,team};
const p={species:'Dragonite',level:1091,power:3,quality:1.577,note:3.61,ivTotal:133,
  individualIVs:{hp:31,atk:27,def:14,spatk:3,spdef:29,speed:29},shiny:false,refinement:0,zMove:false,aoeTm:false};
const env={find,estimate,nick:c.nick,level:1430,balance:68000000,now:9000000,matrix};
const row={listingId:'101',kind:'pokemon',price:18000000,currency:'Coins',observedState:'aberto',
  pokemon:p,at:env.now,retainedUntil:env.now+60000};
const score=(r={},config={},view={})=>S.score({...c,...config},{...row,...r},{...env,...view});
test('recognizes a retained lead and measures gain on the five active PvP members',()=>{
  const h=score();assert.equal(h.pvp,30039);assert.equal(h.delta,26794);assert.equal(h.base,66135);
  assert.equal(h.out.name,'Charizard');assert.equal(h.reach,1);assert.equal(h.oldReach,3);
  assert.equal(score({},{slots:['3']}),null); // loses two offensive types
  assert.equal(score({price:35000000}).price,35000000);
  assert.equal(score({},{gain:41}),null);
  for(const extra of [9919,9920,9921]){
    const hit=score({}, {},{estimate:()=>({pvp:3245+extra})});
    assert.equal(!!hit,extra===9921);
  }
});
test('rejects old, uncertain, foreign and unaffordable rows',()=>{
  for(const data of [{own:true},{auction:true},{price:35000001},{price:0},{quantity:2},{currency:'Gemas'},
    {kind:'item'},{listingId:'bad'},{observedState:'vendido'},{at:env.now+1},{at:env.now-S.lifetime},
    {retainedUntil:'1'},{pokemon:{...p,ivTotal:132}},{pokemon:{...p,refinement:1}},{pokemon:{...p,zMove:true}},
    {pokemon:{...p,individualIVs:null}},{pokemon:{...p,aoeTm:null}}])assert.equal(score(data),null);
  for(const view of [{balance:17999999},{balance:null},{level:1090},{nick:'Outra'}])assert.equal(score({},{},view),null);
  for(const config of [{team:team.slice(1)},{enabled:false},{slots:[]},{slots:['10']},{gain:0},{limit:0}])
    assert.equal(score({},config),null);
});
test('prioritizes lower cost per point, verifies exact traits and invalidates scope changes',()=>{
  const hit=score();
  assert.ok(S.rank(hit,{price:15000000,delta:11000})<0);
  assert.ok(S.matches(hit,row));
  for(const r of [{currency:'Gemas'},{listingId:'202'},{price:17000000},{pokemon:{...p,power:1}},
    {pokemon:{...p,ivTotal:152}},{pokemon:{...p,quality:1.578}}])assert.ok(!S.matches(hit,{...row,...r}));
  const a={...c,order:{token:'once',scope:S.fingerprint(c),listing:null}};
  assert.ok(!S.armed(c));assert.ok(S.armed(a));
  assert.ok(S.armed({...a,team:team.map(t=>({...t,level:t.level+1}))}));
  for(const patch of [{disabled:true,enabled:false},{slots:['4']},{limit:35000001},{gain:10},
    {nick:'Outra'},{team:team.map(t=>({...t,id:'9'+t.id}))}])assert.ok(!S.armed({...a,...patch}));
  assert.equal(S.consume(a,'previous',hit,env.now),null);
  const done=S.consume(a,'once',hit,env.now);
  assert.ok(done.enabled);assert.ok(!S.armed(done));assert.equal(done.receipt.listingId,'101');
  assert.equal(S.consume(done,'once',hit,env.now),null);
});

test('measures Coins front-page latency separately from cadence and remaining retention',()=>{
  const meter=S.meter(),h=score();
  meter.record({page:0,requestedAt:0,receivedAt:55},80,[h],env.now);
  meter.record({page:1,requestedAt:7000,receivedAt:7500},7600,[h],env.now+7500);
  meter.record({page:0,requestedAt:14500,receivedAt:14600},14720,[h],env.now+14720);
  assert.deepEqual(meter.report(),{median:80,p90:220,n:2,gap:14500,hits:1,early:1,
    last:{name:'Dragonite',at:env.now,lead:60000,elapsed:80}});
  meter.record({},0,[{...h,price:1}],env.now+61000);
  assert.equal(meter.report().last.lead,-1000);
  assert.equal(meter.report().early,1);
  for(let i=1;i<=70;i++)meter.record({page:0,requestedAt:i*30000,receivedAt:i*30000+5},i*30000+20,[],env.now);
  assert.equal(meter.report().n,60);
  assert.equal(meter.report().p90,20);
});

test('reserves the final seconds for an eligible order and never schedules an unknown listing',()=>{
  const order={listing:null},now=env.now,lead=score(),tried=new Set();
  const plan=(left,overrides={},auth=order)=>S.queue([{...lead,retainedUntil:now+left,...overrides}],auth,tried,now);
  assert.deepEqual(plan(60000),{ready:null,wake:42000,priority:false});
  assert.deepEqual(plan(20500),{ready:null,wake:2500,priority:true});
  assert.equal(plan(18000,{observedState:'retido'}).ready.listingId,'101');
  assert.equal(plan(0,{observedState:'desconhecido'}).ready,null);
  assert.equal(plan(0,{observedState:'retido',retainedUntil:null}).ready,null);
  assert.equal(plan(0,{},null).priority,false);
  assert.equal(plan(0,{},{listing:'999'}).priority,false);
  tried.add('101');
  assert.equal(plan(0).ready,null);
});

test('local stage timing separates wait time from reaction and never stores account or seller',()=>{
  let now=80;
  const t=S.trace({...score(),seller:'PRIVATE'},{requestedAt:5,receivedAt:75},env.now,{now:()=>now});
  now=42080;t.mark('queue');now+=12;t.mark('team');now+=45;t.mark('search');
  now+=9;t.mark('power');now=60080;t.mark('release');now+=3;t.mark('save');now+=2;t.mark('submit');
  const entry=t.finish('Enviada',true);
  assert.equal(entry.reaction,5);
  assert.equal(entry.lead,60000);
  assert.equal(entry.total,60005);
  assert.deepEqual(entry.stages,{request:70,analysis:5,queue:42000,team:12,search:45,power:9,release:17934,save:3,submit:2});
  assert.doesNotMatch(JSON.stringify(entry),/PRIVATE|Teste|token|balance|individualIVs/);
  const manual=S.trace(score(),{manual:true},env.now,{now:()=>now}).finish('Aba oculta.');
  assert.equal(manual.manual,true);
  assert.deepEqual(manual.stages,{});
  assert.equal(manual.reaction,null);
});

test('journal stores only the last twenty outcomes per trainer, without replaying repeated observations',async()=>{
  require('../hubzy/sniper-history');
  const data={},db={get:async key=>({[key]:data[key]}),set:async patch=>Object.assign(data,patch)};
  const journal=RotomSniperHistory.create(db,()=>{});
  journal.load('Teste',[]);
  for(let i=1;i<=22;i++){
    const h={...score(),listingId:String(i)};
    journal.track([h],undefined,env.now);
    journal.track([h],undefined,env.now);
    journal.get(h).blocked='Janela aberta.';
    journal.track([],undefined,env.now);
  }
  journal.load('Outra',[]);
  await new Promise(r=>setImmediate(r));
  const saved=data[S.historyKey('Teste')];
  assert.equal(saved.length,20);
  assert.equal(saved[0].listingId,'22');
  assert.equal(saved.at(-1).listingId,'3');
  assert.ok(saved.every(e=>!e.sent&&e.reason==='Janela aberta.'));
  assert.equal(data[S.historyKey('Outra')],undefined);
});

test('a saúde usa a última coleta automática e distingue sessão, foco e RMT manual',()=>{
  const live={now:200000,enabled:true,since:100,lastAuto:199900};
  assert.equal(S.connection(live),null);
  for(const [patch,short] of [[{taken:true,offline:true},'Jogo pausado'],[{offline:true},'Sem conexão'],
    [{enabled:false},'Coleta pausada'],[{hidden:true},'Aba oculta'],[{manual:true},'RMT manual'],
    [{lastAuto:80000},'Sem leituras'],[{lastAuto:0,since:190000},'Iniciando'],
    [{lastAuto:0,since:100},'Sem leituras']]){
    assert.equal(S.connection({...live,...patch}).short,short);
  }
});

test('Gemas require an independent cap and a visible balance, without a Coins fallback',()=>{
  const r={currency:'Gemas',price:30},dual={gemLimit:30},wallet={balance:null,gems:30};
  const hit=score(r,dual,wallet);
  assert.equal(hit.pvp,score().pvp);
  assert.equal(hit.currency,'Gemas');
  assert.equal(score(r,{},wallet),null);
  for(const gemLimit of [0,29,-1,1.5,'30',null,NaN])assert.equal(score(r,{gemLimit},wallet),null);
  for(const gems of [0,29,null,undefined,'30'])assert.equal(score(r,dual,{gems}),null);
  assert.equal(score({...r,currency:'Points'},dual,wallet),null);
  assert.equal(score({},dual,{balance:null,gems:70000000}),null);
  assert.equal(score({},dual,{gems:null}).currency,'Coins');
  assert.ok(S.matches(hit,{...row,...r}));
  assert.ok(!S.matches(hit,{...row,price:30}));
  assert.notEqual(S.opportunity(hit),S.opportunity({...hit,currency:'Coins'}));
  assert.match(S.connection({enabled:true,now:300000,since:1,currency:'Gemas'}).detail,/Gemas/);
});

test('a one-shot order never transfers between currencies, even at the same price and listing id',()=>{
  const config={...c,gemLimit:30};
  const coin=score({price:25},config),gem=score({currency:'Gemas',price:25},config,{gems:100});
  const legacy={token:'old',scope:JSON.stringify([c.nick,S.signature(team),c.slots,c.limit,c.gain]),listing:null};
  assert.ok(S.armed({...c,order:legacy}));
  assert.ok(!S.armed({...config,order:legacy}));
  assert.equal(S.consume({...c,order:legacy},'old',gem,env.now),null);
  for(const [allowed,other] of [[gem,coin],[coin,gem]]){
    const currency=allowed.currency,order={token:'once',currency,listing:null,scope:S.fingerprint(config,currency)};
    const armed={...config,order};
    assert.ok(S.armed(armed));
    assert.ok(!S.armed({...armed,order:{...order,currency:other.currency}}));
    assert.ok(!S.armed({...armed,gemLimit:31}));
    assert.ok(!S.armed({...armed,limit:1}));
    const queue=leads=>S.queue(leads,order,new Set(),env.now+60000);
    assert.equal(queue([other]).priority,false);
    assert.equal(queue([other,allowed]).ready,allowed);
    assert.equal(S.consume(armed,'once',other,env.now),null);
    assert.equal(S.consume(armed,'once',{...allowed,price:S.cap(config,currency)+1},env.now),null);
    const done=S.consume(armed,'once',allowed,env.now);
    assert.equal(done.receipt.currency,currency);
    assert.equal(S.consume(done,'once',allowed,env.now),null);
    assert.equal(S.trace(allowed,{},env.now).finish('ok').currency,currency);
  }
});

test('unselected PvP slots can trigger an alert but cannot enter or consume an order',()=>{
  const config={...c,slots:['3']};
  const order={listing:null,token:'once',scope:S.fingerprint(config)};
  config.order=order;
  assert.equal(S.score(config,row,env),null);
  const extra=S.alternative(config,row,env);
  assert.ok(extra.advisory);
  assert.equal(extra.out.name,'Charizard');
  assert.equal(S.queue([extra],order,new Set(),env.now+60000).ready,null);
  assert.equal(S.consume(config,order.token,extra,env.now),null);
  assert.equal(S.consume(config,order.token,{...extra,advisory:false},env.now),null);
  assert.equal(S.alternative(config,row,{...env,now:env.now+S.lifetime}),null);
  assert.equal(S.alternative(config,row,{...env,nick:'Outro'}),null);
  const I=require('../hubzy/upgrade-intel');
  const rows=[{...row,lastSeenAt:env.now}];
  assert.equal(I.analyze(rows,[],config,env).good.length,0);
  assert.equal(I.analyze(rows,[],config,{...env,allSlots:true}).good[0].advisory,true);
});
test('alert log separates currencies, bounds history and omits seller and checkout data',()=>{
  const hit={...score(),seller:'PRIVATE',token:'SECRET'};
  const first=S.alerts([], [hit], true);
  assert.doesNotMatch(JSON.stringify(first),/PRIVATE|SECRET|individualIVs/);
  const next=S.alerts(first,[{...hit,at:hit.at+1},{...hit,currency:'Gemas'}],false);
  assert.equal(next.length,2);assert.equal(next[0].manual,false);
  const many=S.alerts(next,Array.from({length:50},(_,i)=>({...hit,listingId:String(i+1),at:i+1})),true);
  assert.equal(many.length,40);assert.equal(many.at(-1).at,13);
  assert.notEqual(S.alertsKey('a'),S.alertsKey('b'));
});
