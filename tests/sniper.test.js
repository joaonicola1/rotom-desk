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
