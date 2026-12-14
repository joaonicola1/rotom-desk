'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const A=require('../hubzy/arena-core'),M=require('../hubzy/market-book');
const moves=require('../mcp/moves.json'),{find,matrix}=require('../mcp/combat.cjs');
const lab=A.engine({find,matrix,moves});
const now=1797196354724;
const p={name:'Barboach',level:120,iv:120,quality:1.8,shiny:false,power:4,role:'project'};
const zeros=[0,0,0,0,0];
test('refining charges only incremental levels for five stats with a per-stat ceiling',()=>{
  assert.equal(A.cost(zeros,[1,0,0,0,0]),500);
  assert.equal(A.cost([2,1,0,0,0],[1,1,0,0,0]),13000);
  for(const bad of [[1,2],[-1,0,0,0,0],[1.5,0,0,0,0],[10000,0,0,0,0],[0,0,0,0,0,1]])
    assert.equal(A.cost(zeros,bad),null);
  assert.equal(A.cost([9999,0,0,0,0],[1,0,0,0,0]),null);
  assert.equal(lab.simulate(p,{add:[1,0,0,0,0]}).total,500);
});
test('evolution compares actual base stats and rejects incorrect routes and IV sums',()=>{
  assert.deepEqual(lab.paths(p),['Whiscash']);
  assert.deepEqual(lab.paths({name:'Buizel'}),['Floatzel']);
  assert.ok(lab.paths({name:'Eevee'}).length>2);
  assert.equal(lab.simulate(p,{target:'Lucario'}),null);
  assert.equal(lab.simulate(p,{ivs:[20,20,20,20,20,21]}),null);
  assert.equal(lab.simulate(p,{target:'Whiscash'}).pvp.perPoint,null);
  const result=lab.simulate(p,{target:'Whiscash',expense:90000,add:[2,0,0,0,0]});
  assert.equal(result.total,94000);assert.equal(result.pvp.delta,325);
  assert.equal(result.pvp.perPoint,94000/325);
  assert.equal(lab.projects({collection:{rows:[{...p,role:'review'},p]}}).length,1);
});
const pokemon={species:'Whiscash',speciesId:340,note:3.75,level:125,ivTotal:120,quality:1.8,shiny:false,power:4,
  individualIVs:{hp:20,atk:20,def:20,spatk:20,spdef:20,speed:20},zMove:false,aoeTm:false,refinement:0,
  attributesComplete:true,extrasKnown:true};
const offer={listingId:'1',kind:'pokemon',price:60000,currency:'Coins',pokemon,
  lastSeenAt:now-1000,quantity:1,quantityKnown:true,observedState:'aberto'};
const wallet={at:now,coins:65000,gems:5,level:500};
test('ready alternatives require fresh balance, tradable cards and comparable power',()=>{
  const result=lab.simulate(p,{target:'Whiscash',expense:90000});
  const compare=(change={},sales=[],w=wallet)=>lab.compare(result,{now,view:{wallet:w},
    groups:M.index([{...offer,...change}],sales,null,now)});
  assert.equal(compare().price,60000);
  for(const change of [{own:true},{lastSeenAt:now-900000},{retainedUntil:now+1},{price:66000},
    {pokemon:{...pokemon,speciesId:339}},{pokemon:{...pokemon,level:50}},{currency:'Gemas'}])
    assert.equal(compare(change),null);
  assert.equal(compare({},[{...offer,at:now-1,unitPrice:60000}]),null);
  assert.equal(compare({},[],{...wallet,at:now-900000}),null);
});
const names=['Venusaur','Charizard','Lucario','Garchomp','Tyranitar'];
test('match deduplication, data minimization and damage from losses only',async()=>{
  const match={em:new Date(now-1).toISOString(),venci:false,delta:-3,oponente:{nick:'Rival',id:'SECRET'},
    eu:{pks:names.map(nome=>({nome,id:'SECRET'}))},ele:{golpes:[{tipo:'WATER',dano:40},{tipo:'WATER',dano:3},{tipo:'???',dano:4}]}};
  const rows=A.history([], [match,match,{...match,em:now-2,venci:true,delta:10},
    {...match,em:now+1},{...match,em:now-7*86400000}],now);
  const result=A.performance(rows,now);
  assert.equal(rows.length,2);assert.equal(result.formations[0].rate,50);assert.equal(result.formations[0].pr,7);
  assert.deepEqual(result.damage,[{name:'Água',count:1,damage:43}]);
  assert.deepEqual(result.opponents,[{name:'Rival',wins:1,losses:1}]);
  assert.doesNotMatch(JSON.stringify(rows),/SECRET/);
  const data={},db={get:async()=>data,set:async d=>Object.assign(data,d)};
  await A.record(db,'A',[match],now);await A.record(db,'B',[],now);
  assert.equal(data[A.key('A')].length,1);assert.equal(data[A.key('B')].length,0);
});
test('each event uses its own bench, expiry and lock',()=>{
  const team=names.map(name=>({name,power:10,level:100}));
  const b={team,edition:5,stale:false,power:50,start:now+6000000,lock:now+2400000};
  const book={edition:5,benchAt:now,bench:[{name:'Lucario',power:1200,level:150}]};
  const boards=[{...b,mode:'showdown'},{...b,mode:'amador',lock:now},{...b,mode:'mundial'}];
  const view={wallet,at:now,teams:{boards},sniper:{units:[]}};
  const results=lab.advice({view,now,offers:[],sales:[]},{showdown:book,amador:book,mundial:{...book,edition:4}});
  assert.match(A.replacement(results[0].swap.entry,results[0].swap.out),/Lucario · Nv. 100 → Nv. 150/);
  assert.equal(results[0].swap.delta,1190);assert.match(results[1].reason,/travou/);
  assert.ok(!results[2].available);assert.ok(!results[2].swap);
});

test('latest complete quintet is per trainer, ephemeral, deduplicated and independent of row order',async()=>{
  const data={},db={get:async()=>data,set:async d=>Object.assign(data,d)};
  const pks=names.map((nome,i)=>({nome,dano:i*10,recebido:9,abates:1,caiu:i===2,id:'SECRET'}));
  const m={em:now-4,venci:true,delta:2,eu:{pks}};
  const incomplete=pks.map((p,i)=>i? p:{...p,caiu:null});
  await A.record(db,'A',[m,m,{...m,em:now-3,eu:{pks:[...pks].reverse()}},
    {...m,em:now-2,eu:{pks:incomplete}},{...m,em:now-1,eu:{pks:Array(5).fill(pks[0])}}],now);
  const info=A.recent('A',now);
  assert.equal(info.count,2);
  assert.deepEqual(info.players.find(p=>p.name===names[2]),{name:names[2],damage:40,taken:18,kos:2,alive:0});
  assert.equal(info.players.find(p=>p.name===names[1]).alive,2);
  assert.doesNotMatch(JSON.stringify(data),/alive|taken|kos|SECRET/);
  assert.equal(A.recent('B',now),null);
  assert.equal(A.recent('A',now+3600000),null);
  await A.record(db,'A',[{...m,eu:{pks:incomplete}}],now);
  assert.equal(A.recent('A',now),null);
});
