'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../hubzy/sniper-core'),I=require('../hubzy/upgrade-intel');
const U=require('../extension/src/guide/upgrades');
const {estimate,find,matrix}=require('../mcp/combat.cjs');
const team=['Venusaur','Tyranitar','Garchomp','Charizard','Lucario'].map((name,i)=>({
  id:String(i+1),name,level:[1438,630,366,410,1005][i],pvp:[33196,11443,4538,3296,14283][i]
}));
const c={v:1,nick:'Teste',enabled:true,slots:['3','4'],gain:15,limit:60000000,team};
const env={find,estimate,nick:c.nick,level:1438,balance:74000000,now:1800000000000,matrix};
const pokemon={species:'Dragonite',level:1091,power:3,quality:1.577,note:3.61,ivTotal:133,
  individualIVs:{hp:31,atk:27,def:14,spatk:3,spdef:29,speed:29},shiny:false,refinement:0,zMove:false,aoeTm:false};
const offer={listingId:'101',kind:'pokemon',currency:'Coins',price:18000000,pokemon,
  observedState:'aberto',lastSeenAt:env.now};
const analyze=(rows,params={},config=c,sales)=>I.analyze(rows,sales,config,{...env,...params});
const empty={good:[],excluded:[]};

test('PvP and sniper agree on the slot, base and gain, independently of purchase permission',()=>{
  const config={...c,order:{scope:S.fingerprint(c),token:'only-once',listing:null}};
  const {good,excluded}=analyze([offer],{},config);
  const scored=S.score(config,{...offer,at:env.now},env);
  assert.equal(excluded.length,0);assert.equal(good.length,1);
  assert.equal(good[0].out.name,'Charizard');
  for(const k of ['base','delta','pvp','out','price'])assert.equal(good[0][k],scored[k]);
  assert.ok(good[0].others[0].blocked.includes('attack'));
  assert.deepEqual(good,analyze([offer]).good);
  assert.ok(S.armed(config));assert.equal(good[0].order,undefined);
});

test('Brave Venusaur gains enough power but loses two types and duplicates a teammate’s types',()=>{
  const r={...offer,price:37917164,pokemon:{...pokemon,species:'Brave Venusaur',level:795,power:2,
    note:3.867,quality:1.796,ivTotal:141,individualIVs:{hp:26,atk:30,def:22,spatk:25,spdef:22,speed:16}}};
  const {good,excluded:[h]}=analyze([r]);
  assert.equal(good.length,0);assert.equal(h.pvp,13782);
  assert.ok(h.delta/h.base>.15);
  assert.deepEqual(h.minus,['Lutador']);assert.deepEqual(h.unsafe,['Terra']);
  assert.deepEqual(h.duplicateTypes,['Venusaur']);
  assert.deepEqual(h.blocked,['attack','defense']);
  assert.equal(I.advice(h.price,null,h).grade,'Dispensável');
  assert.equal(S.score(c,{...r,at:env.now},env),null);
});

test('old readings are advisory, rank after fresh ones and disappear after a compatible sale or one hour',()=>{
  const old={...offer,listingId:'102',price:100,lastSeenAt:env.now-S.lifetime};
  assert.deepEqual(analyze([old,offer]).good.map(r=>r.listingId),['101','102']);
  assert.equal(S.score(c,{...old,at:old.lastSeenAt},env),null);
  assert.deepEqual(analyze([{...old,lastSeenAt:env.now-U.TTL}]),empty);
  const sales=U.indexSales([{...old,at:env.now-100,unitPrice:old.price}],env.now);
  assert.deepEqual(analyze([old],{},c,sales),empty);
  assert.equal(analyze([{...old,lastSeenAt:env.now}],{},c,sales).good.length,1);
});

test('explains price, missing estimates, insufficient gain, trainer level and uncertain state',()=>{
  const blocked=(patch,context)=>analyze([{...offer,...patch}],context).excluded[0].blocked;
  assert.deepEqual(blocked({lastPrice:80000000}),['limit','balance']);
  assert.deepEqual(blocked({},{level:1000}),['level']);
  assert.deepEqual(blocked({},{estimate:()=>({pvp:4000})}),['gain']);
  assert.deepEqual(blocked({pokemon:{...pokemon,individualIVs:null}}),['unknown']);
  assert.deepEqual(blocked({observedState:'desconhecido'}),['state']);
  assert.deepEqual(analyze([offer],{estimate:()=>({pvp:100})}),empty);
  assert.deepEqual(analyze([offer],{nick:'Outra'}),empty);
  assert.deepEqual(analyze([offer],{},{...c,enabled:false}),empty);
  for(const patch of [{currency:'Gemas'},{kind:'item'},{own:true},{auction:true},{lastSeenAt:env.now+1},
    {listingId:'?'},{observedState:'vendido'},{pokemon:null}])assert.deepEqual(analyze([null,{}, {...offer,...patch}]),empty);
});

test('grade requires matching sales, enough confidence and a suitable team',()=>{
  const sales=Array.from({length:7},(_,i)=>({...offer,saleId:String(i+1),at:env.now-60000*(i+1),
    unitPrice:100,quantity:1}));
  const report=U.report(pokemon,sales,env.now);
  assert.equal(report.reference,100);assert.equal(report.confidence,'média');
  const grade=(n,options)=>I.advice(n,report,options).grade;
  assert.equal(grade(90),'Excelente');assert.equal(grade(91),'Interessante');
  assert.equal(grade(110),'Interessante');assert.equal(grade(111),'Caro');
  assert.equal(grade(50,{risk:true}),'Interessante');
  assert.equal(grade(50,{blocked:['limit']}),'Caro');
  assert.equal(grade(150,{blocked:['limit','gain']}),'Dispensável');
  for(const v of [null,U.report(pokemon,sales.slice(0,4),env.now),U.report(pokemon,sales.slice(0,5),env.now)]){
    assert.equal(I.advice(1,v).grade,'Interessante');
    assert.equal(I.advice(300,v).grade,'Interessante');
  }
});

test('PvP filters, sales and price references stay in the observed currency',()=>{
  const config={...c,gemLimit:30},wallet={gems:35};
  const gem={...offer,listingId:'202',currency:'Gemas',price:25};
  const both=analyze([gem,offer],wallet,config);
  assert.deepEqual(both.good.map(h=>h.currency),['Coins','Gemas']);
  assert.deepEqual(analyze([gem],wallet,c),empty);
  assert.deepEqual(analyze([gem],{},config),empty);
  assert.deepEqual(analyze([{...gem,price:36}],wallet,config).excluded[0].blocked,['limit','balance']);
  const sales=['Gemas','Coins'].flatMap(currency=>Array.from({length:7},(_,i)=>({
    kind:'pokemon',currency,at:env.now-(i+1)*60000,quantity:1,pokemon,
    saleId:currency+i,unitPrice:currency==='Gemas'?40:24000000})));
  assert.equal(U.report(pokemon,sales,env.now,'Gemas').reference,40);
  assert.equal(U.report(pokemon,sales,env.now).reference,24000000);
  const sold=U.indexSales([{...gem,at:env.now-100,unitPrice:25}],env.now);
  const seen=env.now-500;
  const result=analyze([{...gem,lastSeenAt:seen},{...offer,lastSeenAt:seen,price:25}],wallet,config,sold);
  assert.deepEqual(result.good.map(h=>h.currency),['Coins']);
});

const smaller={...offer,pokemon:{...pokemon,level:400},at:env.now};
test('a 2.5% team gain can matter in a single slot and stays out of a real order',()=>{
  const cfg={...c,order:{token:'one',listing:null,scope:S.fingerprint(c)}};
  const seen=I.liveCache()(cfg,smaller,env);
  assert.equal(seen.lead,null);
  assert.equal(seen.other,null);
  const hit=seen.review;
  assert.equal(hit.advisory,true);
  assert.equal(hit.out.name,'Charizard');
  assert.deepEqual(hit.blocked,['gain']);
  assert.ok(hit.fit.slot>50&&hit.delta/hit.base<.03);
  assert.deepEqual(hit.after.safe.length,18);
  assert.equal(S.queue([hit],cfg.order,new Set(),env.now).ready,null);
  assert.equal(S.consume(cfg,'one',hit,env.now),null);
  assert.equal(S.armed(cfg),true);
  assert.equal(S.score(cfg,smaller,env),null);
  const board=analyze([smaller],{allSlots:true});
  assert.equal(board.good.length,0);
  assert.equal(board.excluded.filter(I.near)[0].out.id,hit.out.id);
  for(const patch of [{own:true},{auction:true},{price:c.limit+1},{currency:'Gemas'},
    {observedState:'desconhecido'},{observedState:'retido'},{at:env.now-S.lifetime},
    {pokemon:{...smaller.pokemon,note:null}},{pokemon:{...smaller.pokemon,level:300}}])
    assert.ok(!I.liveCache()(cfg,{...smaller,...patch},env).review,JSON.stringify(patch));
  assert.ok(!I.liveCache()(cfg,smaller,{...env,level:399}).review);
  assert.ok(!I.liveCache()(cfg,smaller,{...env,balance:999}).review);
  assert.ok(!I.liveCache()(cfg,smaller,{...env,nick:'other'}).review);
  assert.equal(I.near({...hit,after:{...hit.after,attack:hit.after.attack.slice(1)}}),true);
  assert.equal(I.near({...hit,after:{...hit.after,attack:hit.after.attack.slice(2)}}),false);
});
test('same five, seven days, losses only, three with typed damage before offering matchup advice',()=>{
  const loss={team:team.map(t=>t.name).reverse(),at:env.now-1,win:false,damage:{Gelo:500,Fada:200}};
  const unrelated={...loss,damage:{Fada:9000}};
  const rows=[loss,{...loss,at:env.now-2},{...unrelated,team:loss.team.slice(1)},
    {...unrelated,win:true},{...unrelated,at:env.now-604800000},{...unrelated,at:env.now+5},{...unrelated,damage:{}}];
  const profile=()=>({...c,evidence:I.evidence(team,rows,env.now)});
  assert.equal(analyze([offer],{},profile()).good[0].fit.threat,null);
  rows.push({...loss,at:env.now-3});
  const hit=analyze([offer],{},profile()).good[0];
  assert.deepEqual(hit.fit.threat,{name:'Gelo',losses:3,before:1,after:4});
  assert.match(I.describe(hit.fit),/Alcance menor.*4× de Gelo.*3 ou mais.*Gelo/);
  assert.ok(I.fitOrder(hit,{...hit,fit:{priority:1},price:c.limit})>0);
  assert.equal(S.fingerprint(profile()),S.fingerprint(c));
});
test('live scoring is reused only for the same observation, context and filters, never for checkout',()=>{
  const inspect=I.liveCache(),row={...offer,at:env.now};
  let calls=0;
  const context={...env,estimate:p=>{calls++;return estimate(p);}};
  for(let i=0;i<90;i++)assert.ok(inspect(c,row,{...context,now:env.now+1000*i}).lead);
  assert.equal(calls,1);
  assert.equal(inspect(c,row,{...context,balance:100}).lead,null);
  assert.equal(inspect(c,row,{...context,level:8}).lead,null);
  assert.ok(inspect(c,row,context).lead);
  assert.ok(inspect(c,{...row},context).lead);
  assert.ok(inspect({...c,gain:80},row,context).review);
  assert.equal(calls,4);
  assert.equal(inspect(c,row,{...context,now:env.now+120000}).lead,undefined);
  assert.ok(S.score(c,row,context));
  assert.equal(calls,5);
});

test('archive screens 1–24 h, latest price and subsequent sales without checkout eligibility',()=>{
  const old={...offer,lastSeenAt:env.now-U.TTL,price:70000000,lastPrice:18000000};
  const run=(rows,sales=[])=>{
    const a=I.archive(c,env,sales);
    rows.forEach(a.visit);return a.list();
  };
  const [h]=run([old,{...old,listingId:'135',lastPrice:20000000}]);
  assert.equal(h.listingId,'101');assert.equal(h.price,18000000);
  assert.ok(h.advisory);assert.equal(S.score(c,h,env),null);
  assert.equal(S.queue([h],{currency:'Coins'},new Set(),env.now).ready,null);
  assert.deepEqual(run([offer,{...old,lastSeenAt:env.now-24*U.TTL},{...old,lastPrice:c.limit+1},
    {...old,own:true},{...old,auction:true}]),[]);
  assert.deepEqual(run([old],[{...old,unitPrice:h.price,at:env.now-500}]),[]);
});
test('same-species alerts require full coverage and range without lowering the purchase threshold',()=>{
  const h={name:'Lucario',out:{name:'Lucario',pvp:100},base:1000,delta:20,reach:2,oldReach:2,
    after:{attack:Array(18),safe:Array(18)},blocked:['gain']};
  assert.ok(I.slotAlert(h));assert.ok(I.slotAlert({...h,delta:15,base:500}));
  for(const change of [{delta:19},{name:'Dragonite'},{blocked:['limit']},{reach:1},
    {after:{...h.after,safe:Array(17)}}])assert.ok(!I.slotAlert({...h,...change}));
});

test('expanded Coins alerts leave both signatures and the one-shot queue untouched',()=>{
  const wallet={...env,balance:250000000,gems:300};
  for(const currency of ['Gemas','Coins']){
    const cfg={...c,gemLimit:100};
    cfg.order={currency,token:'once',listing:null,scope:S.fingerprint(cfg,currency)};
    const snapshot=structuredClone(cfg),inspect=I.liveCache(),row={...offer,at:env.now,price:200000000};
    assert.equal(inspect(cfg,row,wallet).other,null);
    const {lead,other}=inspect(cfg,row,wallet,true);
    assert.equal(lead,null);
    assert.ok(other.extended&&other.advisory);
    assert.equal(S.queue([other],cfg.order,new Set(),env.now).ready,null);
    assert.equal(S.consume(cfg,'once',other,env.now),null);
    assert.equal(S.score(cfg,row,wallet),null);
    assert.equal(inspect(cfg,row,wallet,false).other,null);
    for(const patch of [{price:200000001},{currency:'Gemas',price:101},{own:true},{auction:true},{observedState:'desconhecido'}]){
      const result=inspect(cfg,{...row,...patch},wallet,true);
      assert.ok(!result.lead&&!result.other&&!result.review);
    }
    const reader={...cfg,wide:true};
    assert.ok(I.analyze([row],[],reader,wallet).good[0].advisory);
    const archive=I.archive(reader,wallet,[]);
    archive.visit({...row,lastSeenAt:env.now-U.TTL});
    assert.ok(archive.list()[0].extended);
    assert.deepEqual(cfg,snapshot);
    assert.ok(S.armed(cfg));
    assert.ok(inspect(cfg,{...row,currency,price:currency==='Coins'?c.limit:100},wallet,true).lead);
  }
});
test('strictly above 40% in a slot flags even a different species below the team goal, with coverage warnings',()=>{
  const h={name:'Dragonite',out:{name:'Lucario',pvp:100},delta:40,base:1000,
    after:{attack:Array(17),safe:Array(17)},blocked:['gain','attack','defense']};
  assert.ok(!I.slotAlert(h));
  assert.ok(I.slotAlert({...h,delta:41}));
  for(const reason of ['duplicate','limit','balance','level','unknown','state'])
    assert.ok(!I.forReview({...h,delta:41,blocked:[reason]}));
  const row={...smaller,price:95000000};
  const {lead,review}=I.liveCache()(c,row,{...env,balance:100000000},true);
  assert.ok(!lead&&review.extended&&I.major(review));
  assert.ok(I.slotAlert(review));
  assert.equal(review.out.name,'Charizard');
  assert.ok(review.delta/review.base<.15);
  const [alert]=S.alerts([], [review],false);
  assert.equal(alert.slotPower,review.out.pvp);
  assert.equal(alert.extended,true);
});

test('Charizard P4 at level 1406 is highlighted at +59% in the slot despite only +9.8% in the team',()=>{
  const lineup=team.map((t,i)=>({...t,pvp:[44000,44000,42000,33777,39877][i]}));
  const cfg={...c,team:lineup,slots:['4','5'],gemLimit:100};
  cfg.order={currency:'Gemas',token:'once',listing:null,scope:S.fingerprint(cfg,'Gemas')};
  const row={...offer,at:env.now,price:50000000,pokemon:{...pokemon,species:'Charizard',level:1406,
    power:4,ivTotal:147,quality:1.707,note:4.364,individualIVs:{hp:25,atk:28,def:9,spatk:32,spdef:24,speed:29}}};
  const {lead,review}=I.liveCache()(cfg,row,env,true);
  assert.equal(lead,null);
  assert.equal(review.pvp,53694);
  assert.equal(review.out.name,'Charizard');
  assert.equal(Math.round(review.fit.slot),59);
  assert.equal((100*review.delta/review.base).toFixed(1),'9.8');
  assert.ok(I.major(review)&&review.advisory&&S.armed(cfg));
  assert.deepEqual(review.blocked,['gain']);
});
