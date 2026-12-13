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
  assert.ok(data.dex.every(x=>!('xp' in x || 'outland' in x || 'level' in x)));
  assert.ok(data.dex.every(p=>p.stats.length===6 && p.moves.length && p.types.length && p.stats.every(x=>x>0)));
});
test('o confronto de tipos considera os dois tipos do defensor no PvP',()=>{
  assert.equal(G.matchup(plant,rock,data.matrix),4);
  assert.equal(G.matchup(p('Diglett'),p('Gyarados'),data.matrix),0);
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

test('o menor teto prevalece por moeda nas regras ativas, incluindo as antigas',()=>{
  const row={...offer,pokemon:{...offer.pokemon,power:5,note:4}};
  const global={anyPokemon:true,shiny:true,power:5,note:4,ceilings:{Coins:1500000,Gemas:12}};
  const gem={...row,currency:'Gemas',price:12};
  const check=(r,rules)=>G.watch([r],rules).alerts;
  assert.equal(check(row,[rule,global]).length,0);
  assert.equal(check(row,[global,rule]).length,0);
  assert.equal(check(row,[{...global,paused:true},rule])[0].limit,2000000);
  assert.equal(check({...row,price:1500000},[global,rule])[0].limit,1500000);
  assert.equal(check(gem,[global,rule])[0].total,12);
  assert.equal(check(gem,[{...global,ceilings:{Coins:1500000}}]).length,0);
  assert.equal(check(gem,[{anyPokemon:true,ceilings:{Gemas:12}}]).length,0);
  assert.equal(check(gem,[{...global,note:4.1}]).length,0);
  assert.equal(check(offer,[global]).length,0);
});

test('filtros de IV, nível, extras e origem exigem informação positiva',()=>{
  const criteria={anyPokemon:true,minIV:150,minLevel:100,aoe:true,zMove:true,excludeOutland:true,ceilings:{Coins:2100000}};
  const pokemon={...offer.pokemon,ivTotal:150,level:100,aoeTm:true,zMove:true,outland:false};
  const matches=fields=>G.matches({...offer,pokemon:{...pokemon,...fields}},criteria);
  assert.ok(matches({}));
  for(const bad of [{ivTotal:149},{level:99},{aoeTm:false},{zMove:null},{outland:true},{outland:undefined}])
    assert.equal(matches(bad),false);
  assert.equal(G.matches({...offer,kind:'item',itemName:'Leaf Stone',pokemon:null},criteria),false);
});

test('simulação aplica o menor limite de unidades, sem presumir estoque desconhecido',()=>{
  const r={name:'Leaf Stone',ceilings:{Gemas:12},maxUnits:4};
  const sale={listingId:'9',currency:'Gemas',kind:'item',itemName:r.name,price:11,quantity:7};
  const check=fields=>G.watch([{...sale,...fields}],[r,{...r,maxUnits:6}]).alerts[0];
  assert.equal(check({}).total,44);
  assert.equal(check({quantity:2}).total,22);
  assert.equal(check({quantityKnown:false}).total,null);
  assert.equal(check({quantity:-1}).total,null);
  assert.equal(check({price:0}),undefined);
});

test('catálogo separa moedas, ignora vencidos e considera o último estado por anúncio',()=>{
  const now=Date.now(),item={listingId:'1',kind:'item',currency:'Coins',itemName:'Leaf Stone',lastPrice:55000,lastSeenAt:now-1000};
  const rows=[item,{...item,lastPrice:100,lastSeenAt:now-2000},
    {...item,listingId:'2',lastPrice:53000},{...item,listingId:'3',currency:'Gemas',lastPrice:8},
    {...item,listingId:'4'},{...item,listingId:'4',lastSeenAt:now,observedState:'retirado'},
    {...item,listingId:'5',lastSeenAt:now-86400000},{...item,listingId:'6',lastSeenAt:now+1},
    {...offer,lastSeenAt:now}];
  const [leaf]=G.catalog(rows,{category:'Pedras',name:'léaf'},now);
  assert.deepEqual(leaf.Coins.map(o=>o.price),[53000,55000]);
  assert.equal(leaf.Gemas[0].price,8);
  assert.deepEqual(G.catalog(rows,{shiny:true},now).map(g=>g.name),['Magneton']);
  assert.deepEqual(G.catalog(rows,{power:5},now),[]);
});

test('reposição só abaixo do mínimo, por prioridade, sem gastar a reserva',()=>{
  const {replenish}=require('../extension/src/guide/radar');
  const ball={name:'Ultra Ball',stock:1,min:2,target:5,price:130};
  const potion={name:'Small Potion',stock:0,min:1,target:5,price:50};
  const {plan,cost,left}=replenish([ball,potion],1000,365);
  assert.deepEqual(plan.map(r=>r.units),[4,2]);assert.equal(cost,620);assert.equal(left,380);
  assert.equal(replenish([{...ball,stock:2}],2000,0).cost,0);
  assert.equal(replenish([ball],90,100).cost,0);
  for(const bad of [{target:1},{price:0},{stock:null},{min:-1},{target:4.2}])
    assert.equal(replenish([{...ball,...bad}],2000,0),null);
  assert.equal(replenish([ball],null,0),null);
});

test('teste de regra pausada usa os demais tetos e não altera o estado do radar',()=>{
  const {replay}=require('../extension/src/guide/radar');
  const now=Date.now();
  const paused={...rule,paused:true};
  const rules=[paused,{anyPokemon:true,shiny:true,ceilings:{Coins:1500000}}];
  const snapshot=structuredClone(rules);
  const rows=[offer,{...offer,listingId:'2',price:1400000},{...offer,listingId:'3',price:800000}]
    .map(o=>({...o,lastSeenAt:now}));
  const [report]=replay(rows,paused,rules,now);
  assert.equal(report.count,2);assert.equal(report.best.price,800000);
  assert.deepEqual(rules,snapshot);
  assert.equal(G.watch(rows,[paused]).alerts.length,0);
  assert.equal(G.watch(rows,rules).alerts.length,2);
});

test('a origem Outland só é aceita como booleana na ficha pública',()=>{
  const protocol=require('../extension/src/global-market-protocol');
  const read=outland=>protocol.sanitizeLine({id:2,tipo:'pokemon',preco:10,
    ficha:{nome:'Magneton',outland}},'gold').pokemon.outland;
  assert.equal(read(true),true);
  assert.equal(read(false),false);
  for(const raw of [undefined,'false',null,0,1,{}])assert.equal(read(raw),undefined);
});
