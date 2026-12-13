'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../hubzy/buyer-core');
const r={name:'Magneton',ceilings:{Coins:1000,Gemas:12},power:5,shiny:true};
const p={mode:'market',account:'Teste',rules:[r],index:0,currency:'Coins',units:1,budget:1000,reserve:500,start:100};
const row={kind:'pokemon',listingId:'3',seller:'Outro',observedState:'aberto',price:1000,currency:'Coins',
  pokemon:{species:'Magneton',power:5,shiny:true}};
test('somente inteiros exatos com a formatação do jogo',()=>{
  for(const [text,n] of [['0',0],['1.020',1020],['1.000.000',1000000],['9',9]])assert.equal(C.amount(text),n);
  for(const invalid of ['1.2M','3,5','1.00','01.010','000','-1','7e5','9007199254740992',null,'','1 mil'])assert.equal(C.amount(invalid),null);
});
test('uma autorização exige nome ou filtro, moeda, quantidade, reserva e orçamento explícitos',()=>{
  assert.equal(C.validate(p),'');
  for(const bad of [{mode:null},{currency:'Diamantes'},{account:''},{units:0},{budget:NaN},{reserve:null},{reserve:-1},
    {units:1.1},{rules:[]},{paused:true},{rules:[{...r,paused:true}]},{rules:[{...r,excludeOutland:true}]},
    {rules:[{...r,name:'',power:null,shiny:false,anyPokemon:true}]},{rules:[{...r,maxUnits:1}],units:2}])
    assert.equal(C.plan({...p,...bad},row,99999),null);
});
test('não compra por preço, ficha ou identidade incompatível, oferta própria, encerrada ou retida',()=>{
  assert.equal(C.plan(p,row,1500).left,500);
  for(const bad of [{seller:'teste'},{seller:''},{price:1001},{price:0},{currency:'Gemas'},
    {pokemon:{...row.pokemon,power:4}},{pokemon:{...row.pokemon,species:'Brave Magneton'}},
    {observedState:'retencao'},{observedState:'desconhecido'},{retainedUntil:1},{listingId:''}])
    assert.equal(C.plan(p,{...row,...bad},99999),null);
  for(const balance of [1499,0,-1,null,NaN,Infinity])assert.equal(C.plan(p,row,balance),null);
  assert.equal(C.plan({...p,budget:999},row,99999),null);
  assert.equal(C.plan({...p,rules:[r,{anyPokemon:true,shiny:true,ceilings:{Coins:950}}]},row,99999),null);
});
test('o lote em Gemas é limitado pelo saldo, reserva, orçamento, quantidade e oferta',()=>{
  const item={...row,kind:'item',pokemon:null,itemName:'Leaf Stone',price:12,quantity:11,currency:'Gemas'};
  const a={...p,rules:[{name:item.itemName,ceilings:{Gemas:12}}],currency:'Gemas',units:9,budget:100,reserve:40};
  assert.equal(C.plan(a,item,100).units,5);
  assert.equal(C.plan(a,item,500).units,8);
  assert.equal(C.plan({...a,budget:150},item,500).units,9);
  assert.equal(C.plan(a,{...item,quantity:2},500).total,24);
  assert.equal(C.plan(a,{...item,quantityKnown:false},500),null);
});
const ball={name:'Ultra Ball',category:0,min:200,goal:1000};
const shop={account:'Teste',mode:'shop',items:[ball]};
const stock={kind:'shop',name:ball.name,currency:'Coins',price:130,stock:199};
test('reposição usa só mínimo e alvo, com uma opção por categoria',()=>{
  const potion={name:'Golden Potion',category:1,min:50,goal:300};
  const revive={name:'Max Revive',category:2,min:10,goal:50};
  assert.equal(C.validate({...shop,items:[ball,potion,revive]}),'');
  for(const items of [null,[],[null],[ball,ball],[{...ball,category:3}],[{...ball,min:0}],
    [{...ball,goal:199}],[{...ball,goal:1.5}],[{...ball,min:null}],[{...ball,goal:Infinity}]])
    assert.ok(C.validate({...shop,items}));
  assert.equal(C.plan(shop,row,5000),null);
});
test('só abaixo do mínimo, exatamente até o alvo, pelo preço da loja',()=>{
  assert.equal(C.refill(ball,stock,200000).units,801);
  assert.equal(C.refill(ball,{...stock,price:140},200000).total,112140);
  assert.equal(C.refill(ball,{...stock,stock:0},130000).units,1000);
  for(const bad of [{stock:200},{stock:201},{stock:null},{stock:-1},{price:0},{price:1.5},
    {kind:'item'},{currency:'Gemas'},{name:'Super Ball'}])assert.equal(C.refill(ball,{...stock,...bad},200000),null);
  for(const funds of [null,0,104129,Infinity])assert.equal(C.refill(ball,stock,funds),null);
  assert.equal(C.refill(ball,stock,104130).left,0);
});
test('o limite nativo divide lotes grandes, sem reiniciar o ciclo acima do mínimo',()=>{
  const bulk={...ball,goal:11000};
  assert.equal(C.refill(bulk,stock,2000000).units,9999);
  const partial={...stock,stock:10198};
  assert.equal(C.refill(bulk,partial,2000000),null);
  assert.equal(C.refill(bulk,partial,2000000,true).units,802);
  assert.equal(C.refill(bulk,{...stock,stock:11000},2000000,true),null);
});
test('reposição continua em segundo plano e sem prazo só na mesma conta online',()=>{
  const v={now:10**12,account:p.account,online:true,visible:false};
  assert.equal(C.allowed(shop,v),true);
  assert.equal(C.allowed(shop,{...v,account:'Outra'}),false);
  assert.equal(C.allowed(shop,{...v,online:false}),false);
});
test('RMT perde a autorização ao trocar de conta, ficar oculto ou offline ou atingir o prazo',()=>{
  const v={now:p.start+1,account:p.account,online:true,visible:true};
  assert.equal(C.allowed(p,v),true);
  for(const bad of [{account:'Outra'},{visible:false},{online:false},{now:99},{now:p.start+900000}])
    assert.equal(C.allowed(p,{...v,...bad}),false);
});
test('a prévia preserva a reserva e mostra quanto cabe pelo preço máximo',()=>{
  const draft={price:12,units:6,reserve:110};
  assert.deepEqual(C.estimate(draft,150),{spend:40,left:110,atLimit:3});
  assert.deepEqual(C.estimate(draft,500),{spend:72,left:428,atLimit:6});
  assert.deepEqual(C.estimate({...draft,budget:30},500),{spend:30,left:470,atLimit:2});
  assert.deepEqual(C.estimate(draft,100),{spend:0,left:100,atLimit:0});
  for(const bad of [{units:0},{reserve:null},{price:0},{price:Number.MAX_SAFE_INTEGER},{budget:0}]){
    assert.equal(C.estimate({...draft,...bad},500),null);
  }
  assert.equal(C.estimate(draft,null),null);
});
test('compra avulsa exige nome, respeita moeda, tipo e o menor teto dos alertas',()=>{
  const direct={name:'Magneton',ceilings:{Coins:1200}};
  const a={...p,rules:[],direct,price:1100};
  assert.equal(C.plan(a,row,1500).units,1);
  for(const bad of [{direct:{...direct,name:'  '}},{direct:{...direct,kind:'item'}},
      {direct:{...direct,anyPokemon:true}},{direct:{...direct,name:'Outro'}},{direct:{...direct,power:4}},
      {rules:null},{paused:true},{rules:[{...r,ceilings:{Coins:900}}]},{price:999},{price:1201},{price:0}])
    assert.equal(C.plan({...a,...bad},row,1500),null);
  assert.equal(C.plan({...p,price:900},row,1500),null);
  assert.equal(C.plan({...p,price:1001},row,1500),null);
});
test('limite de quantidade mais baixo continua valendo na compra direta de item',()=>{
  const direct={name:'Leaf Stone',ceilings:{Coins:100}};
  const a={...p,direct,units:5,rules:[{...direct,maxUnits:2}]};
  const item={...row,kind:'item',pokemon:null,itemName:direct.name,price:90,quantity:10};
  assert.equal(C.plan(a,item,1500).units,2);
  assert.equal(C.plan({...a,rules:[]},item,1500).units,5);
});
test('só retoma uma ativação explícita do mesmo treinador e com itens do catálogo',()=>{
  const catalog=[['Bolas',{'Ultra Ball':130}],['Poções',{'Golden Potion':2500}],['Revives',{'Max Revive':2500}]];
  const saved={v:1,id:'sessao',enabled:true,account:'Teste',items:[ball]};
  assert.deepEqual(C.restore(saved,'Teste',catalog),shop);
  for(const change of [{v:0},{id:''},{enabled:false},{enabled:1},{account:'Outra'},{items:[]},
    {items:[{...ball,category:1}]},{items:[{...ball,min:0}]},{items:[{...ball,name:'Inexistente'}]}])
    assert.equal(C.restore({...saved,...change},'Teste',catalog),null);
  for(const legacy of [null,[ball],{items:[ball]},p])assert.equal(C.restore(legacy,'Teste',catalog),null);
});
test('ao reabrir, espera a entrega pendente e preserva lotes divididos da mesma ativação',()=>{
  const bulk={...ball,goal:15000},jobs=[{before:10}];
  assert.deepEqual(C.resumeJobs([ball],'a',{id:'a',jobs}),[{item:ball,pending:{before:10,more:false}}]);
  assert.deepEqual(C.resumeJobs([bulk],'a',{id:'a',jobs}),[{item:bulk,pending:{before:10,more:true}}]);
  assert.deepEqual(C.resumeJobs([bulk],'a',{id:'a',jobs:[{filling:true}]}),[{item:bulk,filling:true}]);
  assert.deepEqual(C.resumeJobs([ball],'a',{id:'a',jobs:[null]}),[{item:ball}]);
  for(const record of [null,{}, {id:'b',jobs},{id:'a',jobs:[]},{id:'a',jobs:[{before:-1}]},
      {id:'a',jobs:[{before:1000}]},{id:'a',jobs:[{filling:true}]}])assert.equal(C.resumeJobs([ball],'a',record),null);
});
