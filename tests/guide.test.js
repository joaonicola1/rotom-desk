'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {runInNewContext} = require('node:vm');
const fs = require('node:fs');
const G = require('../extension/src/guide/engine.js');
const data = require('../extension/data/dex.json');
const p = name => data.dex.find(d=>d.name===name);
const plant=p('Venusaur'), rock=p('Onix');
const rule={name:'Magneton',currency:'Coins',limit:2000000,note:3,shiny:true};
const offer={listingId:'92',kind:'pokemon',currency:'Coins',price:2000000,
  pokemon:{species:'Magneton',shiny:true,note:3.1}};

test('catálogo e matriz de tipos completos',()=>{
  assert.equal(data.matrix.length,18);
  assert.ok(data.matrix.every(row=>row.length===18 && row.every(n=>[0,.5,1,2].includes(n))));
  assert.equal(new Set(data.dex.map(x=>x.name)).size,1248);
  assert.equal(data.dex.filter(x=>x.level>0).length,1031);
  assert.ok(data.dex.every(p=>p.stats.length===6 && p.moves.length && p.types.length && p.stats.every(x=>x>0)));
});
test('efetividade dupla é amplificada apenas na hunt',()=>{
  assert.equal(G.matchup(plant,rock,data.matrix),4);
  assert.equal(G.matchup(plant,rock,data.matrix,true),5.5);
  assert.equal(G.matchup(p('Diglett'),p('Gyarados'),data.matrix,true),0);
});
test('nível e shiny filtram alvos antes da classificação',()=>{
  assert.equal(G.hunts([plant],data,59,'xp','Onix').length,0);
  assert.equal(G.hunts([plant],data,60,'xp','ONIX')[0].q.name,'Onix');
  assert.ok(G.hunts([plant],data,150,'xp').some(r=>r.q.outland));
  assert.ok(!G.hunts([plant],data,150,'shiny').some(r=>r.q.outland));
});
test('um shiny por tentativa é distinto de captura, respeita boost e área',()=>{
  const input={minutes:60,xp:300,coins:-100,attempts:1};
  const r=G.sample(input,false);
  assert.equal(r.coins,-100);
  assert.ok(Math.abs(r.chance-1/24000)<1e-10);
  assert.ok(Math.abs(G.sample({...input,boost:true},false).chance-1/12000)<1e-10);
  assert.equal(G.sample(input,true).chance,0);
  assert.equal(G.sample({...input,minutes:0},false),null);
  assert.equal(G.sample({...input,attempts:0.5},false),null);
});
test('alcance por espécie respeita limites de 1, 25 e 50 pontos',()=>{
  for(const [gap,range] of [[0,1],[1,2],[24,2],[25,3],[49,3],[50,4]])
    assert.equal(G.range({stats:[80,60,10,80+gap]}),range);
});
test('time de cinco sem duplicação e treino reproduzível',()=>{
  const pool=[plant,rock,p('Magneton'),p('Gyarados'),p('Arcanine'),p('Alakazam')];
  const rivals=[p('Charizard'),p('Blastoise')];
  const {team,attack}=G.squad(pool,data.matrix,rivals);
  assert.equal(new Set(team).size,5);
  assert.ok(attack.length>5);
  assert.throws(()=>G.squad(Array(13).fill(plant),data.matrix),RangeError);
  assert.equal(G.duel(team,[],data.matrix),null);
  const result=G.duel(team,rivals,data.matrix);
  assert.deepEqual(result,G.duel(team,rivals,data.matrix));
  assert.equal(result.rounds,200);
  assert.ok(result.wins+result.draws<=result.rounds);
});
test('radar filtra moeda, estado, preço, shiny, nota e deduplica',()=>{
  const rows=[offer,offer,{...offer,listingId:'1',currency:'Gemas'},
    {...offer,listingId:'2',price:2000001},{...offer,listingId:'3',observedState:'vendido'},
    {...offer,listingId:'4',pokemon:{...offer.pokemon,shiny:null}},
    {...offer,listingId:'5',pokemon:{...offer.pokemon,note:2}}];
  const result=G.watch(rows,[rule]);
  assert.equal(result.alerts.length,1);
  assert.equal(G.watch(rows,[rule],result.seen).alerts.length,0);
  assert.equal(G.watch([{...offer,price:1000}],[rule],result.seen).alerts.length,1);
});
test('radar de itens em Gemas compara por unidade',()=>{
  const r={kind:'item',itemName:'Leaf Stone',listingId:'123',price:10,quantity:40,currency:'Gemas'};
  const out=G.watch([r],[{name:'leaf stone',limit:10,currency:'Gemas'}]);
  assert.equal(out.alerts[0].price,10);
});
test('14 dias excluem vendas futuras, antigas e em outra moeda',()=>{
  const now=Date.now();
  const clean={...offer,at:now,unitPrice:30};
  const r=G.prices([clean,{...clean,unitPrice:10},{...clean,currency:'Gemas'},
    {...clean,at:now+10},{...clean,at:now-14*86400000}],rule,now);
  assert.equal(r.count,2);assert.equal(r.median,20);assert.equal(r.daily[13],20);
  assert.equal(G.prices([],rule,now).median,null);
});
test('comissões progressivas e pensão separada',()=>{
  assert.deepEqual(G.net(500,'Gemas',true,2),{after:435,pension:200000});
  assert.equal(G.net(5000,'Gemas',true).after,4485);
  assert.equal(G.net(6000,'Gemas',true).after,5410);
  assert.deepEqual(G.net(61000,'Coins',false),{after:51850,pension:0});
  assert.equal(G.net(100,'Gemas',false).after,85);
  assert.equal(G.net(-10,'Coins',true),null);
});
test('apoio voluntário só aparece com perfil HTTPS aprovado',()=>{
  const source=fs.readFileSync(require.resolve('../extension/support.js'),'utf8');
  const check=url=>{
    const a={hidden:true};
    runInNewContext(source.replace(/const supportURL = .*?;/,'const supportURL = '+JSON.stringify(url)+';'),
      {document:{getElementById:()=>a}});
    return a;
  };
  for(const url of ['','http://livepix.gg/test','https://livepix.gg.example.com/test','https://livepix.gg/../test'])
    assert.ok(check(url).hidden);
  assert.equal(check('https://livepix.gg/test').hidden,false);
});
test('manifesto e página de privacidade no pacote público',()=>{
  const m=require('../extension/manifest.json');
  assert.ok(m.description.length<=132);
  for(const name of ['guide.html','privacy.html','popup.html','support.js'])
    assert.ok(fs.existsSync(require.resolve('../extension/'+name)));
});
