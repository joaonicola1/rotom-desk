'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const T=require('../extension/src/capture/top-catch');
const now=Date.parse('2026-12-12T22:50:00-03:00');
const week=T.weekAt(now);
function model(){
  const session=T.newSession(week,411);
  const status={level:100,at:now,hunt:'other',areaUntil:now-1,combatUntil:now-1};
  const catalog={rate:5,hunts:[
    {id:1,slug:'bulba',name:'Bulbasaur',level:20},{id:3,slug:'venu',name:'Venusaur',level:80},
    {id:4,slug:'char',name:'Charmander',level:20},{id:7,slug:'locked',level:300},
    {id:144,slug:'excluded',level:1},{id:1,slug:'duplicate',level:40},{id:903,slug:'unknown',level:1}]};
  return {now,stock:411,status,catalog,session,list:{score:1,ids:[4],week,at:now},rank:{cut:2,week,at:now}};
}
test('Sunday rollover uses Brazilian time even on UTC machines',()=>{
  assert.equal(week,'2026-12-06');
  const next=Date.parse('2026-12-13T03:00Z');
  assert.equal(T.weekAt(next-1),week);assert.equal(T.weekAt(next),'2026-12-13');
  assert.match(T.plan({...model(),now:next}).reason,/Virada/);
});
test('route excludes caught, locked, legendary, unknown and duplicate species',()=>{
  const a=model(),r=T.plan(a);
  assert.deepEqual(r.rows.map(r=>r.slug),['bulba','venu']);
  assert.equal(r.budget,100);assert.equal(r.gap,4);assert.equal(r.goal,5);
  assert.equal(r.reach,0);
  assert.ok(r.rows[0].p>r.rows[1].p);
  assert.equal(T.plan({...a,stock:351}).budget,51);
  assert.equal(T.plan({...a,stock:100}).rows.length,0);
  assert.equal(T.plan({...a,config:{limit:75,perTarget:5}}).rows[0].cap,5);
});
test('debits survive replenishment and session reload, limits bound all routes',()=>{
  const a=model();
  T.observeStock(a.session,391,'bulba');T.observeStock(a.session,1000,'bulba');
  a.session=JSON.parse(JSON.stringify(a.session));a.stock=1000;
  assert.equal(T.plan(a).budget,80);
  assert.deepEqual(T.plan(a).rows.map(h=>h.slug),['venu']);
  a.status.hunt='bulba';assert.equal(T.plan(a).rows[0].slug,'venu');
  T.observeStock(a.session,910,'bulba');assert.equal(T.plan(a).budget,0);
});
test('new weekly score must increase once and match a new key before suggesting a change',()=>{
  const a=model(),apply=(id,score,w=week)=>T.point(a.session,a.list,{week:w,id,score});
  assert.equal(apply(1,2,'2026-11-29'),false);
  assert.equal(apply(1,1),false);
  assert.equal(apply(1,2),true);
  assert.equal(apply(1,2),false);
  assert.match(T.plan(a).suggestion,/Após o ponto.*Venusaur/);
  assert.equal(apply(3,4),false);
  assert.equal(T.plan(a).rows.length,0);
});
test('partial, stale or mismatched evidence and both locks suppress switch suggestions',()=>{
  for(const patch of [{cut:null},{week:'2026-11-29'},{at:now-120001}]){
    const a=model();Object.assign(a.rank,patch);
    assert.equal(T.plan(a).goal,undefined);
  }
  for(const patch of [{special:true},{combatUntil:now+100},{areaUntil:now+100},{at:now-10001},{hunt:''}]){
    const a=model();Object.assign(a.status,patch);assert.equal(T.plan(a).suggestion,undefined);
  }
  const a=model();a.rank.cut=0;a.config={buffer:1};assert.match(T.plan(a).reason,/atingida/);
});
test('fixed goal and practice work with no cut or balance, locked regions stay out',()=>{
  const a=model();
  a.config={goal:10,practice:true};a.rank=null;a.stock=null;
  a.catalog.hunts.push({id:495,level:1,slug:'snivy'});
  const r=T.plan(a);
  assert.equal(r.goal,10);assert.equal(r.budget,100);assert.equal(r.timed,false);
  assert.equal(r.rows.some(x=>x.id===495),false);
  a.status.level=5000;
  assert.equal(T.plan(a).rows.some(x=>x.id===495),true);
  assert.equal(T.chance(1025,a.catalog),null);
  assert.equal(T.chance(1026,a.catalog),null);
});
test('forecast skips exhausted species, respects time and never invents a cadence',()=>{
  const s=T.newSession(week,100);
  const route=[{p:.000000001,cap:1},{p:1,cap:2}];
  const r=T.forecast(route,2,1,now,s);
  assert.equal(r.reach,1);assert.equal(r.meanCost,2);assert.equal(r.median,null);
  assert.equal(T.forecast(route,1,1,now,s).reach,0);
  s.kills['@test']={ms:6000,n:3,at:now};
  assert.equal(T.forecast(route,2,1,now,s).median,24);
  const last=Date.parse('2026-12-12T23:59:59-03:00');
  s.kills['@test'].at=last;
  assert.equal(T.forecast(route,2,1,last,s).reach,0);
});
test('speed only affects ordering with enough data for every eligible target',()=>{
  const a=model();
  for(let i=0;i<=3;i++)T.recordKill(a.session,'venu',50,now+i*1300);
  assert.equal(T.plan(a).measured,false);
  for(let i=0;i<=3;i++)T.recordKill(a.session,'bulba',90,now+i*20000);
  const r=T.plan(a);assert.equal(r.measured,true);assert.equal(r.rows[0].slug,'venu');
});
