'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const P=require('../hubzy/pilot-core');
function setup(){
  const week='2026-12-06',now=100000,stock=950;
  const home={id:95,slug:'onix',region:'kanto',species:'Onix',level:40};
  const a={id:4,slug:'char',region:'kanto',species:'Charmander',level:20};
  const b={id:7,slug:'squirtle',region:'kanto',species:'Squirtle',level:20};
  const v={account:'tester',manual:true,week,now,ready:true,stock,
    rank:{cut:1,week,at:now},list:{week,score:1,ids:[95],at:now},
    catalog:{hunts:[home,a,b],ultraId:3},status:{at:now,autoThrow:false,level:200,ultra:stock,hunt:'onix',combatUntil:0,areaUntil:0},
    rows:[a,b]};
  const s=P.begin(v);
  const step=()=>P.step(s,v);
  const ready=()=>{
    assert.equal(step().dest.slug,'char');s.moving={slug:'char',at:now};
    v.status.hunt='char';assert.equal(step().kind,'wait');v.now+=1600;
    assert.equal(step().kind,'aim');
    P.sent(s,v.now,'2',v.list.score);
  };
  return {v,s,step,ready};
}
test('manual start refuses native auto mode, wrong week, missing inventory, partial data or unsafe area',()=>{
  const {v}=setup();
  for(const change of [{manual:false},{status:{...v.status,autoThrow:true}},{week:'2026-12-13'},{stock:300},{stock:940},
    {list:{...v.list,partial:true}},{status:{...v.status,special:true}},{rank:{...v.rank,cut:null}}])
    assert.equal(P.begin({...v,...change}).kind,'stop');
});
test('single flight waits for outcome, both stock observations and unique point before switching',()=>{
  const {v,s,ready,step}=setup();ready();
  assert.equal(step().kind,'wait');
  assert.equal(P.confirm(s,{id:9,slot:'2',ok:true}),false);
  assert.equal(P.confirm(s,{id:3,slot:'2',ok:true}),true);
  assert.equal(P.confirm(s,{id:3,slot:'2',ok:true}),false);
  v.now+=1400;v.stock--;assert.equal(step().kind,'wait');
  v.status.ultra--;assert.equal(step().kind,'wait');
  v.list.ids.push(4);v.list.score++;
  v.status.combatUntil=v.now+500;assert.equal(step().kind,'wait');
  v.now+=700;v.status.areaUntil=v.now+100;assert.equal(step().kind,'wait');
  v.now+=200;assert.equal(step().dest.slug,'squirtle');
});
test('failed throw waits at least 1.3 seconds and never retries without evidence',()=>{
  const {v,s,ready,step}=setup();ready();
  P.confirm(s,{id:3,slot:'2',ok:false});v.stock--;v.status.ultra--;
  v.now+=1200;assert.equal(step().kind,'wait');
  v.now+=200;assert.equal(step().kind,'aim');
  P.sent(s,v.now,'3',1);
  v.now+=13000;v.status.at=v.now;assert.equal(step().kind,'stop');
});
test('budget and reserve return home, species limit skips further spending on that species',()=>{
  for(const why of ['reserve','budget','species']){
    const {v,s,ready,step}=setup();ready();
    s.spent=why==='budget'?500:50;s.seen[4]=50;
    P.confirm(s,{id:3,slot:'2',ok:false});
    if(why==='reserve')s.stock=301;
    v.status.ultra=v.stock=s.stock-1;v.now+=1400;
    const action=step();
    assert.equal(action.kind,'travel');
    assert.equal(action.dest.slug,why==='species'?'squirtle':'onix');
  }
});
test('home watch resumes only below the cushion, stop on unexpected movement or stale evidence',()=>{
  const {s,v,step}=setup();
  v.list.ids=[95,10,11,12,13,14];v.list.score=6;
  assert.equal(step().kind,'wait');v.rank.cut++;assert.equal(step().kind,'travel');
  v.status.hunt='elsewhere';assert.equal(step().kind,'stop');
  v.status.hunt=s.home.slug;v.now+=130000;assert.equal(step().kind,'stop');
});
test('manual intervention, external consumption or delayed move halt the pilot',()=>{
  for(const why of ['account','stock','manual','move','area']){
    const {s,v,step}=setup();
    if(why==='account')v.account='other';
    if(why==='stock')v.stock--;
    if(why==='manual')v.manual=false;
    if(why==='area')v.status.special=true;
    if(why==='move')s.moving={at:v.now-10001,slug:'char'};
    assert.equal(step().kind,'stop');
  }
});

test('a late wave pauses actions without ending the run and never clears an exit lock',()=>{
  const {v,step}=setup();
  v.now+=11000;
  assert.equal(step().kind,'wait');
  v.status.at=v.now;
  v.status.combatUntil=v.now+500;
  assert.equal(step().kind,'wait');
  v.now+=501;
  assert.equal(step().kind,'travel');
  v.now+=31000;
  assert.equal(step().kind,'stop');
});
test('restart in an eligible hunt prioritizes the current target',()=>{
  const {v}=setup();
  v.status.hunt='squirtle';
  const s=P.begin(v);
  assert.equal(P.step(s,v).dest.slug,'squirtle');
});
