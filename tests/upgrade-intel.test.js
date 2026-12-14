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
