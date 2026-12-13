'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const U=require('../extension/src/guide/upgrades');
const {dex,matrix}=require('../extension/data/dex.json');
const find=name=>dex.find(s=>s.name===name);
const team=U.lineup(['Venusaur','Tyranitar','Charizard','Garchomp','Gyarados'].map((name,i)=>({name,level:[1400,600,390,350,455][i]})),find);
const now=1700000000000;
const p={species:'Lucario',power:1,note:3.704,quality:1.8,level:1005,ivTotal:140,shiny:false};
const row={listingId:'123',kind:'pokemon',pokemon:p,price:90000000,currency:'Coins',lastSeenAt:now};
const check=(rows,options={})=>U.scan({rows,matrix,team,find,now,settings:U.defaults,balance:126000000,level:1419,...options});
test('defaults are off and the best affordable swap covers both gaps without spending resale proceeds',()=>{
  assert.equal(U.defaults.enabled,false);
  assert.notEqual(U.key('A'),U.key('a'));
  const c=check([row]);
  assert.deepEqual(c.slots,['garchomp','gyarados']);
  assert.equal(c.results.length,1);
  const [r]=c.results;
  assert.equal(r.out.name,'Gyarados');assert.equal(r.left,36000000);
  assert.equal(r.after.attack.length,18);assert.equal(r.after.safe.length,18);assert.equal(r.reach,2);
  assert.equal(c.current.safe.length,16);
  const other=check([row],{settings:{...U.defaults,slots:['garchomp']}}).results[0];
  assert.equal(other.out.name,'Garchomp');assert.equal(other.after.attack.length,15);
  assert.equal(other.after.safe.length,18);assert.ok(other.minus.length>0);
  assert.ok(check([row],{settings:{...U.defaults,slots:['absent']}}).warning);
  assert.equal(team[4].name,'Gyarados');
});
test('filters currency, freshness, maximum cost, level, traits, conflicts and malformed data',()=>{
  for(const patch of [{kind:'item'},{listingId:null},{currency:'Gemas'},{lastSeenAt:now+1},{lastSeenAt:now-U.TTL},
    {retainedUntil:now+1},{own:true},{auction:true},{price:0},{lastPrice:100000001},{price:Infinity},{observedState:'vendido'},
    {observedState:'retencao'},{pokemon:null},...[{species:'Sem ficha'},{species:'Venusaur'},{level:1420},
    {level:799},{level:null},{ivTotal:99},{power:0},{ivTotal:194},{note:3.499},{note:null}].map(q=>({pokemon:{...p,...q}}))]){
    assert.equal(check([{...row,...patch}]).results.length,0,JSON.stringify(patch));
  }
  assert.equal(check([row],{balance:89999999}).results.length,0);
  assert.equal(check([row],{balance:90000000}).results[0].left,0);
  for(const state of [{team:team.slice(0,4)},{level:0},{balance:null},{settings:{...U.defaults,limit:-1}}])
    assert.ok(check([row],state).warning);
});
test('latest observation replaces a withdrawn or repriced listing and species are grouped by best cost',()=>{
  const prev={...row,lastSeenAt:now-1};
  assert.equal(check([{...row,observedState:'retirado'},prev]).results.length,0);
  const r=check([row,{...row,listingId:'999',price:85000000}]);
  assert.equal(r.results.length,1);assert.equal(r.results[0].price,85000000);
});
const offer={...row,lastSeenAt:now-120000,price:60000000,pokemon:{
  species:'Infernape',level:856,power:3,note:3.535,quality:1.587,ivTotal:124,
  individualIVs:{hp:29,atk:2,def:30,spatk:10,spdef:31,speed:22},
  shiny:false,refinement:0,zMove:false,aoeTm:false
}};
const saleOf=r=>({kind:'pokemon',currency:'Coins',at:now-10000,unitPrice:r.lastPrice??r.price,
  pokemon:{...r.pokemon,aoeTm:undefined,tmAoe:r.pokemon.aoeTm}});
test('vendas posteriores tiram Infernape e Roserade do radar e uma nova leitura restaura a oferta',()=>{
  const rose={...offer,listingId:'124',lastPrice:71500000,pokemon:{...offer.pokemon,
    species:'Roserade',level:1000,power:2,note:3.678,quality:1.764,ivTotal:127,
    individualIVs:{hp:1,atk:25,def:31,spatk:31,spdef:7,speed:32}}};
  const rows=[offer,rose],sales=U.indexSales([],now);
  const names=()=>check(rows,{sales}).results.map(item=>item.name);
  assert.deepEqual(names(),['Infernape','Roserade']);
  U.indexSales([saleOf(offer)],now,U.TTL,sales);
  assert.deepEqual(names(),['Roserade']);
  U.indexSales([saleOf(rose),{...saleOf(offer),at:now-200000}],now,U.TTL,sales);
  assert.deepEqual(names(),[]);
  assert.equal(check(rows,{sales}).hidden,2);
  rows.push({...offer,lastSeenAt:now});
  assert.deepEqual(names(),['Infernape']);
  assert.equal(check(rows,{sales}).hidden,1);
});
test('a venda só oculta a ficha exata antes de escolher o melhor preço por espécie',()=>{
  const sale=saleOf(offer),mon=sale.pokemon;
  const other={...offer,listingId:'456',price:offer.price+1};
  const sales=U.indexSales([sale],now);
  assert.deepEqual(check([offer,other],{sales}).results.map(x=>x.listingId),['456']);
  for(const patch of [{at:offer.lastSeenAt},{at:now+1},{currency:'Gemas'},{kind:'item'},{auction:true},
    {unitPrice:sale.unitPrice+1},...[{level:857},{power:2},{note:3.534},{quality:1.588},{shiny:true},
      {zMove:true},{tmAoe:true},{tmElemental:'Fogo'},{refinement:1},{individualIVs:null},{ivTotal:125},
      {individualIVs:{...mon.individualIVs,hp:28,atk:3}}].map(p=>({pokemon:{...mon,...p}}))]){
    const index=U.indexSales([{...sale,...patch}],now);
    assert.equal(check([offer],{sales:index}).results.length,1,JSON.stringify(patch));
  }
  assert.equal(check([{...offer,pokemon:{...offer.pokemon,individualIVs:null}}],{sales}).results.length,1);
  assert.equal(U.indexSales([{...sale,at:now-U.TTL}],now).size,0);
});
test('no extrapolated resale from thin samples, 15% commission and one day of boarding on supported values',()=>{
  const sales=Array.from({length:5},(_,i)=>({...row,at:now-60000*(i+1),unitPrice:40000000,quantity:1}));
  assert.equal(U.report(p,sales.slice(0,4),now).net,null);
  assert.equal(U.report(p,sales,now).net,33900000);
  assert.equal(U.report({...p,quality:undefined},sales,now).incomplete,true);
  assert.equal(U.report(p,sales.map(s=>({...s,currency:'Gemas'})),now).count,0);
});
test('official Coins CSV import strips identities, unusable quotes, other currencies and old records',()=>{
  const header='Data;Tipo;Item;Quantidade;Moeda;Valor total;Valor unitário;Vendedor;Comprador;Nível;Shiny;Nota;IV total;Potência;Qualidade';
  const line='2026-12-13 14:40;Pokemon;Lucario Nv 1005;1;Coins;90000000;90000000;name1;name2;1005;;3,704;140;1;1,8';
  const t=Date.parse('2026-12-13T17:45Z');
  const csv=[header,line,line.replace('Coins','Gemas'),line.replace('12-13','11-12'),line.replace('3,704','erro')].join('\r\n');
  const list=U.parseCsv('\uFEFF'+csv,t);
  assert.equal(list.length,1);assert.equal(list[0].species,'Lucario');
  assert.equal(list[0].at,t-300000);assert.equal(list[0].note,3.704);
  assert.ok(!JSON.stringify(list).includes('name'));
  assert.equal(U.parseCsv('wrong header\n'+line,t).length,0);
});

test('optional per-listing analysis keeps variants, respects its time window and leaves panel defaults intact',()=>{
  const older={...row,listingId:'124',lastSeenAt:now-U.TTL,price:80000000};
  const duplicate={...row,price:91000000,lastSeenAt:now-1};
  const input=[row,older,duplicate];
  assert.deepEqual(check(input).results.map(r=>r.listingId),['123']);
  assert.deepEqual(check(input,{windowMs:2*U.TTL}).results.map(r=>r.listingId),['124']);
  const all=check(input,{windowMs:2*U.TTL,perListing:true}).results;
  assert.deepEqual(all.map(r=>[r.listingId,r.price]),[['124',80000000],['123',90000000]]);
  for(const windowMs of [0,NaN,Infinity,7*24*U.TTL+1])assert.ok(check(input,{windowMs}).warning);
});
