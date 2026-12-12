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
test('practice blocks spending and a fixed goal ends at home without a ranking',()=>{
  const {v}=setup();
  v.config={goal:10,practice:true};
  assert.equal(P.begin(v).kind,'stop');
  v.config={goal:10};v.rank=null;
  const s=P.begin(v);
  assert.equal(s.kind,'start');
  v.list.score=10;v.list.ids=Array.from({length:10},(_,i)=>i+1);
  assert.match(P.step(s,v).message,/Meta pessoal atingida/);
  assert.equal(P.begin(v).kind,'stop');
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
  v.now+=13000;v.status.at=v.now;assert.equal(step().kind,'wait');
  v.now+=63000;v.status.at=v.now;assert.equal(step().kind,'stop');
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
  assert.equal(step().kind,'wait');
  v.now+=61000;assert.equal(step().kind,'stop');
});
test('pending survives late waves and needs independent proof to move on',()=>{
  for(const mode of ['no-debit','debit','ack']){
    const {s,v,ready,step}=setup();ready();
    v.now+=14000;assert.equal(step().kind,'wait');
    v.status.at=v.now;v.session={kills:{'@char':{at:v.now}}};
    if(mode!=='no-debit'){v.stock--;v.status.ultra--;}
    assert.equal(step().kind,'wait');assert.ok(s.pending);
    v.status.ballsAt=v.now;
    if(mode==='debit'){
      assert.equal(step().kind,'wait');assert.ok(s.pending);
      v.list.ids.push(4);v.list.score++;v.list.at=v.now;
    }
    if(mode==='ack')P.confirm(s,{id:3,slot:'2',ok:false});
    step();assert.equal(s.pending,null);assert.equal(s.stock,v.stock);
    assert.equal(s.spent,1);assert.equal(s.seen[4],1);
  }
});
test('restart in an eligible hunt prioritizes the current target',()=>{
  const {v}=setup();
  v.status.hunt='squirtle';
  const s=P.begin(v);
  assert.equal(P.step(s,v).dest.slug,'squirtle');
});

test('time is conditional on success within the remaining cap, with a separate time to exhaustion',()=>{
  const {s,v}=setup();
  s.target={...v.rows[0],p:0.5};s.here='char';s.stock=302;
  const kills={'@char':{n:4,ms:8000,at:v.now}};
  const f=P.forecast(s,v.now,kills);
  assert.equal(f.attempts,2);assert.equal(f.probability,.75);
  assert.ok(Math.abs(f.mean-8000/3)<1e-6);assert.equal(f.untilLimit,4000);
  P.sent(s,v.now,'1',1);
  const pending=P.forecast(s,v.now,kills);
  assert.equal(pending.attempts,2);
  assert.equal(pending.untilLimit,2000);
  assert.equal(pending.source,'abates');
  s.pending.ok=true;assert.equal(P.forecast(s,v.now,kills),null);
});
test('ETA prefers measured throw speed, without borrowing another target cadence or overstating remaining tries',()=>{
  const {v,s}=setup();
  s.target={...v.rows[0],p:.1};s.here='char';
  assert.equal(P.forecast(s,v.now).mean,null);
  for(let i=0;i<4;i++){P.sent(s,v.now+i*1500,'1',1);s.pending=null;s.stock--;}
  const now=v.now+4500;
  s.seen[4]=48;
  let f=P.forecast(s,now);
  assert.equal(f.source,'lançamentos');assert.equal(f.untilLimit,3000);
  assert.equal(f.attempts,2);
  s.spent=499;f=P.forecast(s,now);
  assert.equal(f.attempts,1);assert.equal(f.mean,1500);
  assert.equal(P.forecast(s,now+31000).mean,null);
  s.target={...v.rows[1],p:.05};s.here='squirtle';
  assert.equal(P.forecast(s,now).mean,null);
  s.moving={slug:'onix'};assert.equal(P.forecast(s,now),null);
});

test('oldest eligible body gets the next Ultra even during the last six seconds',()=>{
  const q=P.createQueue();
  const rows=[{slot:'a',remaining:22000},{slot:'b',remaining:3000,ending:true},
    {slot:'c',remaining:300,ending:true}];
  const first=q.scan(rows,10000,9000);
  assert.equal(first.row.slot,'b');
  first.entry.sent=true;
  const next=q.scan(rows,11300,9000);
  assert.equal(next.row.slot,'a');
  next.entry.sent=true;
  assert.equal(q.scan(rows,12600,12500),null);
  assert.equal(q.observed,3);
});
test('a new DOM element alone never reopens a slot, a new KO with a reset timer does',()=>{
  const q=P.createQueue();
  const scan=(remaining,at,ko)=>q.scan([{slot:'1',remaining,el:{}}],at,ko);
  scan(15000,10000,9900).entry.sent=true;
  assert.equal(scan(14000,11000,10900),null);
  assert.equal(scan(29000,12000,9900),null);
  const replacement=scan(28900,12100,12000);
  assert.equal(replacement.row.slot,'1');
  replacement.entry.sent=true;
  assert.equal(scan(28100,12900,12000),null);
  assert.equal(q.observed,2);
});
test('hidden list with a reused fresh slot needs a new kill and a new lifetime',()=>{
  const q=P.createQueue(),r={slot:'same',remaining:29900};
  q.scan([r],10000,9900).entry.sent=true;
  q.scan([],11000,9900);
  assert.equal(q.scan([r],11800,9900),null);
  q.scan([],12500,9900);
  assert.ok(q.scan([r],15400,15200));
  assert.equal(q.observed,2);
});
