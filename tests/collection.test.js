'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../hubzy/collection-core');
const now=1800000000000;
const mon=(name,props={})=>({name,level:120,power:1,note:3.51,quality:1.42,ivTotal:110,shiny:false,...props});
const farm=['Venusaur','Charizard','Gyarados','Tyranitar','Garchomp'].map(name=>mon(name));
const team=['Lucario','Garchomp','Tyranitar','Venusaur','Charizard'].map(name=>mon(name,{level:999}));
const box=rows=>({rows,at:now});
const base=(rows,depot=[])=>({ranked:{seen:now,team},inventory:{farm:box(farm),collection:box(rows),depot:box(depot)}});
const better=mon('Barboach',{level:135,power:4,note:3.73,ivTotal:133,quality:1.8});
const other=mon('Barboach');
const role=(b,i=0)=>C.review(b,now).rows[5+i].role;
test('farm, ranked board and tournament use their own level of the same species',()=>{
  const b=base([mon('Lucario',{level:999}),mon('Lucario',{level:358,power:4})]);
  b.book={showdown:{at:now,start:now+2000,team:team.map((p,i)=>i?p:{...p,level:358})}};
  const view=C.review(b,now);
  assert.ok(view.rows.slice(0,5).every(r=>r.role==='active'));
  assert.deepEqual(view.rows[5].tags,['PvP']);assert.deepEqual(view.rows[6].tags,['Showdown']);
  assert.ok(view.rows.every(r=>!C.candidate(r)));
});
test('a changed level keeps the competition visible without assigning a copy',()=>{
  const b=base([other,better]);
  b.book={amador:{at:now,start:now+2000,team:[mon('Venusaur',{level:119}),mon('Barboach',{level:114}),...team.slice(0,3)]}};
  const {rows}=C.review(b,now);
  assert.match(rows[0].why,/Farm.*Conferir PvP .*999.* e Amador .*119/);
  for(const row of rows.slice(5)){
    assert.match(row.why,/Conferir Amador .*114/);
    assert.equal(row.role,'reserve');
    assert.deepEqual(row.tags,[]);
  }
});
test('idle reviews expire as soon as the oldest required reading turns a day old',()=>{
  const b=base([other,better]);
  b.ranked.seen=now-86400000+50;
  assert.equal(C.review(b,now).expires,now+50);
  assert.equal(role(b),'sale');
  const after=C.review(b,now+50);
  assert.deepEqual(after.reasons,['PvP']);
  assert.equal(after.rows[5].role,'review');
  assert.equal(after.expires,now+86400000);
});
test('stronger copy must dominate every dimension and have a strictly higher note',()=>{
  assert.equal(role(base([other,better])),'sale');
  assert.equal(role(base([{...other,note:1.5},better])),'discard');
  for(const patch of [{power:3},{level:136},{ivTotal:135},{quality:1.81},{note:3.73}]){
    const b=base([{...other,...patch},{...better,power:2}]);
    assert.ok(!C.review(b,now).rows.some(C.candidate));
  }
  assert.equal(role(base([other])),'hold');
  assert.equal(role(base([{...other,level:49},better])),'hold');
});
test('do not treat unknown, ambiguous or outdated observations as disposable',()=>{
  const b=base([other,better]);
  for(const patch of [{partial:true},{at:now+1},{at:now-86400000},{rows:[{name:'???'}]}]){
    const data={...b,inventory:{...b.inventory,depot:{...box([]),...patch}}};
    assert.equal(role(data),'review');
  }
  assert.equal(role({...b,ranked:null}),'review');
  assert.equal(role({...b,book:{amador:{start:now+3000,at:now,team:[]}}}),'review');
  assert.equal(role(base([other,better],[{...other,level:60}])),'review');
  assert.equal(role(base([{...other,note:null},better])),'review');
  assert.equal(role(base([{...other,ivTotal:0},better])),'review');
});
test('manual projects survive leveling and transfer without overriding a starter',()=>{
  const choices={[C.identity(other)]:'project',[C.identity(farm[0])]:'reserve'};
  const b={...base([better],[{...other,level:121}]),choices};
  const rows=C.review(b,now).rows;
  assert.equal(rows[6].role,'project');assert.equal(rows[0].role,'active');
  assert.notEqual(C.plans('a/b'),C.plans('a%2Fb'));
  assert.notEqual(C.key('A'),C.key('a'));
  assert.notEqual(C.key('A'),C.plans('A'));
  assert.notEqual(C.identity(other),C.identity({...other,quality:1.43}));
});
test('prior teams, drafts, high potential and special cards are guarded',()=>{
  for(const key of ['drafts','prior','reference'])
    assert.equal(role({...base([other,better]),[key]:[{name:other.name,level:95}]}),'reserve');
  for(const patch of [{xp:true},{shiny:true},{special:true},{power:5},{power:4,quality:.9}])
    assert.equal(role(base([{...other,...patch},better])),'hold');
  assert.equal(role(base([better])),'project');
  assert.equal(role(base([mon('Magikarp',{ivTotal:156})])),'project');
  assert.equal(role(base([mon('Tyranitar',{level:1195,power:3,ivTotal:132,note:3.575}),
    mon('Tyranitar',{level:1310,ivTotal:150,note:3.774})])),'reserve');
});
