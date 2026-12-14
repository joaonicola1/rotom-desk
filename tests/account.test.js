'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const A=require('../hubzy/account-core');
const nick='Treinador',hour=3600000,now=Date.UTC(2026,11,13,22);
const team=['Lucario','Tyranitar','Venusaur','Charizard','Garchomp']
  .map((name,i)=>({name,id:String(i+1),level:1010,pvp:12000+i}));
const [key,market,sniper,alerts,farm,pvp]=A.keys(nick,now);
test('wallet snapshots replace the hour and keep the latest visible groups without confusing zero with unknown',()=>{
  const items=[{name:'Ultra Ball',source:'Consumo',stock:0}];
  let book=A.record(null,{at:now,coins:0,gems:12,items});
  assert.equal(book.share,false);
  book=A.record(book,{at:now+1,coins:9,gems:0});
  assert.equal(book.balances.length,1);
  assert.equal(book.balances[0].coins,9);
  book=A.record(book,{at:now+hour,coins:null,gems:3,share:true});
  assert.equal(book.balances.length,1);
  assert.equal(book.groups.Consumo.rows[0].stock,0);
  for(let i=1;i<=180;i++)book=A.record(book,{at:now+i*hour,coins:i,gems:1});
  assert.equal(book.balances.length,168);
  assert.equal(book.share,true);
  assert.deepEqual(book.groups,{});
  const data={[key]:book};
  assert.equal(A.report(data,'Else',now+180*hour).assets.balances.length,0);
});
test('match windows start at an explicit read, preserve rereads and separate new individuals of one species',()=>{
  let book=A.record(null,{at:now-3000,team});
  book=A.record(book,{at:now-2000,team:team.slice().reverse()});
  book=A.record(book,{at:now-1000,team:team.map((x,i)=>i===1?{...x,id:'12',pvp:36000}:x)});
  const data={[key]:book,[sniper]:{nick,enabled:true,team,slots:['1']},
    [pvp]:{fetchedAt:now,gaps:[{}],matches:[-3001,-3000,-2000,-1000,0,1000].map(d=>({
      at:now+d,win:d>=-1000,delta:d>=-1000?12:-6}))}};
  const result=A.report(data,nick,now);
  assert.equal(result.pvp.gaps,1);
  assert.deepEqual(result.pvp.windows.map(t=>[t.wins,t.losses,t.pr]),[[2,0,24],[0,2,-12]]);
  assert.equal(result.pvp.windows[0].power,84009);
  assert.equal(result.sniper.aligned,false);
  assert.deepEqual(A.report({...data,[key]:{}},nick,now).pvp.windows,[]);
});
test('account summary only includes projected fields and keeps uncollected values unknown',()=>{
  const data={[key]:A.record(null,{at:now,team}),[market]:{at:now,own:{rows:[
    {name:'Water Stone',quantity:2,price:500,currency:'Coins',seller:'PRIVATE'}]}},
    [alerts]:[{name:'Pokemon',currency:'Gemas',price:7,token:'PRIVATE'}],
    [sniper]:{nick,team,enabled:true,slots:['2'],order:{scope:'PRIVATE',token:'PRIVATE'}},
    [farm]:{entries:[]}};
  const r=A.report(data,nick,now);
  assert.deepEqual(r.assets.balances,[]);
  assert.equal(r.assets.listings[0].price,500);
  assert.deepEqual(r.sniper.priority,['Tyranitar']);
  assert.equal(r.sniper.alerts[0].price,7);
  assert.equal(r.sniper.aligned,true);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE|token|seller|"id"|Treinador/);
});
