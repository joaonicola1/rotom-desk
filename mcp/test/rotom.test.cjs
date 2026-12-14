'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { ClassicLevel } = require('classic-level');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { InMemoryTransport } = require('@modelcontextprotocol/sdk/inMemory.js');
const { createServer } = require('../server.cjs');
const { snapshot, extensionId, locate, reader } = require('../source.cjs');
const { estimate } = require('../combat.cjs');

const now = Date.UTC(2026, 11, 13, 20);
const mon = {
  species: 'Lucario', level: 1005, power: 1, note: 3.704, quality: 1.8,
  ivTotal: 140, individualIVs: { hp: 22, atk: 18, def: 30, spatk: 21, spdef: 18, speed: 31 },
  shiny: false, refinement: 0, zMove: false, aoeTm: false
};
const offer = {
  listingId: '40', kind: 'pokemon', currency: 'Coins', pokemon: mon, lastPrice: 90000000,
  lastSeenAt: now - 120000, seller: 'PRIVATE'
};
const sale = {
  kind: 'pokemon', at: now - 60000, currency: 'Coins', pokemon: { ...mon, aoeTm: undefined, tmAoe: false },
  gross: 90000000, unitPrice: 90000000, quantity: 1, buyer: 'PRIVATE'
};
const state = { offers: [offer], sales: [], readAt: now, enabled: true, collectedAt: now - 4000 };
const equipe = ['Venusaur','Tyranitar','Charizard','Garchomp','Gyarados'].map((nome,i) => ({
  nome, nivel: [1433,620,402,356,460][i]
}));
async function session(t, data = state) {
  const server = createServer(typeof data === 'function' ? data : async () => data);
  const client = new Client({ name: 'test', version: '1' });
  const [a,b] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(a), client.connect(b)]);
  t.after(async () => { await client.close(); await server.close(); });
  return {
    client, async call(name, args = {}) {
      const r = await client.callTool({ name, arguments: args });
      assert.ok(!r.isError, r.content[0].text);
      assert.deepEqual(JSON.parse(r.content[0].text), r.structuredContent);
      assert.ok(!JSON.stringify(r).includes('PRIVATE'));
      return r.structuredContent;
    }
  };
}
async function temp(t) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'rotom-test-'));
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  return folder;
}

test('read-only MCP has seven bounded tools and rejects extra properties before reading', async t => {
  let calls = 0;
  const {client, call} = await session(t, async () => { calls++; return state; });
  const {tools} = await client.listTools();
  assert.deepEqual(tools.map(t => t.name).sort(), ['rotom_conta','rotom_estrategia','rotom_ofertas','rotom_revenda_itens','rotom_status','rotom_upgrades','rotom_vendas']);
  assert.ok(tools.every(x => x.annotations.readOnlyHint && !x.annotations.openWorldHint));
  for (const args of [{path:'/tmp'}, {inicio:-1}, {limite:41}, {minutos:10081}, {tipo:'item',ivMin:100},
    {moeda:'USDT'}, {nivelMin:5,nivelMax:4}, {tipo:'item',ordem:'pvp'}]) {
    assert.equal((await client.callTool({ name:'rotom_ofertas', arguments:args })).isError, true);
  }
  for (const args of [{}, {saldo: -1}, {saldo: 600, retornoMin: 1}, {saldo: 700, comprar: true}]) {
    assert.equal((await client.callTool({name:'rotom_revenda_itens',arguments:args})).isError, true);
  }
  assert.equal(calls, 0);
  assert.equal((await call('rotom_status')).coletaRecente,true);
});

test('item resale uses the last Gemas page, rejects stale quotes and projects no private fields', async t => {
  const item = {kind:'item',currency:'Gemas',itemId:70080,itemName:'Common Bicycle',
    listingId:'123',quantityKnown:true,quantity:1,observedState:'aberto',lastSeenAt:now-1000,price:600,seller:'PRIVATE'};
  const sales = Array.from({length:8},(_,i)=>({kind:'item',currency:'Gemas',itemName:'Common Bicycle #000'+i,
    quantity:1,unitPrice:900,gross:900,saleId:String(i+1),at:now-60000*(i+1),buyer:'PRIVATE'}));
  const data = {...state,sales,gemReads:{70080:item.lastSeenAt},offers:[item,
    {...item,price:500,listingId:'124',lastSeenAt:now-2000},{...item,listingId:'125',price:851}]};
  const {call}=await session(t,data);
  const scan=args=>call('rotom_revenda_itens',{saldo:600,...args});
  const args={tipo:'item',moeda:'Gemas',nome:'Common Bicycle'};
  const result=await scan();
  assert.equal(result.total,1);
  assert.equal(result.resultados[0].anuncio,'123');
  assert.equal(result.resultados[0].estimativa.lucro,122);
  assert.equal(result.resultados[0].equilibrioUnitario,706);
  assert.equal((await scan({saldo:599})).total,0);
  assert.equal((await scan({nome:'Uncommon Bicycle'})).total,0);
  assert.equal((await call('rotom_ofertas',args)).total,2);
  data.readAt+=900000;
  assert.equal((await scan()).total,0);
  assert.equal((await scan({incluirDescartes:true})).resultados[0].motivoDescarte,'Leitura antiga');
  data.gemReads[70080]=data.readAt;
  assert.equal((await scan({incluirDescartes:true})).total,0);
  assert.equal((await call('rotom_ofertas',args)).total,0);
  assert.equal((await call('rotom_ofertas',{...args,anuncio:'124'})).total,1);
});

test('copies a locked database without changing it or exporting unrelated keys, then sees new data', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'rotom-test-'));
  const db = new ClassicLevel(dir, { valueEncoding:'json' });
  t.after(async () => {
    await db.close();
    await fs.rm(dir, { recursive: true, force: true });
  });
  await db.open();
  const collected = Date.now() - 1000;
  const list = 'feira-lab:global:v1:', history = 'feira-lab:history:v1:';
  await db.put('unrelated', 'PRIVATE');
  await db.put(list+'index', {ids:['40'],lastSuccessAt:collected});
  await db.put(list+'listing:40', {...offer,lastSeenAt:collected});
  await db.put(list+'listing:41', {...offer,listingId:'41',lastSeenAt:collected});
  await db.put(history+'index', {ids:['a']});
  await db.put(history+'sale:a', {...sale,at:collected-60000});
  const files = async () => {
    const names = (await fs.readdir(dir)).sort();
    return Promise.all(names.map(n => fs.readFile(path.join(dir,n))));
  };
  const before = await files();
  const read = reader(async () => dir);
  const {call} = await session(t,read);
  const a = await call('rotom_ofertas');
  assert.equal(a.total, 1);
  assert.equal(a.resultados[0].anuncio, '40');
  assert.equal(a.resultados[0].precoUnitario, 90000000);
  const snapshot1 = await read();
  assert.equal(snapshot1.offers.length,1);
  assert.equal(snapshot1.sales.length,1);
  assert.deepEqual(await files(), before);
  await db.put(list+'listing:40', {...offer,lastSeenAt:Date.now()-5,lastPrice:80000000});
  const b = await call('rotom_ofertas');
  assert.equal(b.resultados[0].precoUnitario,80000000);
  assert.equal(await db.get('unrelated'),'PRIVATE');
});

test('selects only this unpacked extension and refuses ambiguous accounts and symlinked files', async t => {
  const root = await temp(t);
  const id = extensionId(path.join(root,'Rotom Desk','Hubzy'));
  const account = name => path.join(root,'Hubzy','Partitions',name,'Local Extension Settings',id);
  for (const name of ['acc_x','acc_y','twitch']) await fs.mkdir(account(name),{recursive:true});
  await assert.rejects(locate(root,''),/Mais de uma/);
  assert.equal(await locate(root,'acc_x'),await fs.realpath(account('acc_x')));
  await assert.rejects(locate(root,'../acc_x'),/ausente/);
  await fs.symlink(process.execPath,path.join(account('acc_x'),'CURRENT'));
  await assert.rejects(snapshot(account('acc_x')),/incompatíveis/);
});

test('listing filters, sorting, pagination and freshness distinguish absence from old data', async t => {
  const offers = [offer,{...offer,listingId:'42',lastPrice:50000000,lastSeenAt:now-7200000},
    ...[{auction:true},{own:true},{retainedUntil:now+1},{observedState:'vendido'}, {lastSeenAt:now+1},
      {currency:'Gemas'},{pokemon:{...mon,species:'Mega Lucario'}}].map((v,i)=>({...offer,listingId:String(i+100),...v}))];
  const {call} = await session(t,{...state,offers,collectedAt:now-7200000});
  const args = {nome:'lucário',nivelMin:1000,potencia:1,shiny:false,ivMin:140,notaMin:3.7,limite:1};
  const first = await call('rotom_ofertas',args);
  assert.equal(first.total,2);
  assert.equal(first.coletaRecente,false);
  assert.equal(first.resultados[0].anuncio,'42');
  assert.equal((await call('rotom_ofertas',{...args,inicio:first.proximoInicio})).resultados[0].anuncio,'40');
  assert.equal((await call('rotom_ofertas',{...args,minutos:60})).total,1);
  assert.equal((await call('rotom_ofertas',{...args,ivMin:141})).total,0);
  assert.equal((await call('rotom_ofertas',{...args,moeda:'Gemas'})).total,1);
});

test('sale matching considers all IVs, time, currency, extras and price', async t => {
  const data = {...state,sales:[sale]};
  const {call} = await session(t,data);
  assert.equal((await call('rotom_ofertas')).total,0);
  const result = await call('rotom_ofertas',{incluirVendasCompativeis:true});
  assert.equal(result.resultados[0].vendaCompativelPosterior,new Date(sale.at).toISOString());
  assert.equal((await call('rotom_vendas',{nome:'Lucario'})).total,1);
  for (const patch of [{at:offer.lastSeenAt},{at:now+1},{unitPrice:1},{currency:'Gemas'},
    {pokemon:{...mon,zMove:true}},{pokemon:{...mon,individualIVs:undefined}},
    {pokemon:{...mon,individualIVs:{...mon.individualIVs,atk:17,hp:23}}}]) {
    data.sales = [{...sale,...patch}];
    assert.equal((await call('rotom_ofertas')).total,1);
  }
});

test('unit price of item lots and weighted sale average are independent of pagination', async t => {
  const item = { kind:'item',currency:'Coins',itemName:'Water Stone',quantity:2 };
  const sales = [{...item,at:now-10,gross:100,unitPrice:50},{...item,at:now-20,gross:200,unitPrice:200,quantity:1}];
  const {call} = await session(t,{...state,sales,offers:[{...offer,...item,lastPrice:80}]});
  const args={tipo:'item',nome:'Water Stone',limite:1};
  const batch = await call('rotom_vendas',args);
  assert.equal(batch.total,2);
  assert.equal(batch.mediaPorUnidade,100);
  assert.equal(batch.quantidade,3);
  const listing = (await call('rotom_ofertas',args)).resultados[0];
  assert.equal(listing.precoUnitario,80);
  assert.equal(listing.quantidade,2);
  assert.equal(listing.pokemon,undefined);
});

test('several affordable listings of one species survive and a compatible sale removes only one',async t=>{
  const data = {...state,offers:[offer,{...offer,listingId:'50',lastPrice:95000000}]};
  const {call} = await session(t,data);
  const args={equipe,nivelTreinador:1428,saldo:100000000,vagas:['Gyarados']};
  const a=await call('rotom_upgrades',args);
  assert.equal(a.total,2);
  assert.equal(a.especies,1);
  assert.deepEqual(a.atual,{ataque:16,defesa:16});
  assert.equal(a.resultados[0].ataque,18);
  assert.equal(a.resultados[0].defesa,18);
  assert.equal(a.resultados[0].saldoDepois,10000000);
  assert.equal((await call('rotom_upgrades',{...args,saldo:89999999})).total,0);
  data.sales=[sale];
  const b=await call('rotom_upgrades',args);
  assert.equal(b.total,1);
  assert.equal(b.resultados[0].anuncio,'50');
});

test('power matches the in-game readouts, missing information returns no estimate',()=>{
  assert.deepEqual(estimate(mon),{nivelPvP:353,pvp:14283,pve:930746});
  assert.deepEqual(estimate({...mon,species:'Emboar',level:1172,ivTotal:120,
    individualIVs:{hp:30,atk:29,def:20,spatk:5,spdef:9,speed:27}}),{nivelPvP:378,pvp:25704,pve:2354879});
  for(const patch of [{ivTotal:139},{individualIVs:null},{species:'???'},{shiny:null},{refinement:1},{zMove:true}])
    assert.equal(estimate({...mon,...patch}),null);
});

test('account MCP requires explicit per-trainer consent, isolates concurrent reads and projects only summaries',async t=>{
  const A=require('../../hubzy/account-core');
  const dir=await temp(t);
  const db=new ClassicLevel(dir,{valueEncoding:'json'});
  await db.open();
  t.after(()=>db.close());
  const read=reader(async()=>dir,'Exato');
  const {client,call}=await session(t,read);
  const key=A.key('Exato'),at=Date.now();
  const args={treinador:'Exato'};
  const record=A.record(null,{at,coins:1900,gems:17});
  const rejected=async params=>assert.equal((await client.callTool({name:'rotom_conta',arguments:params})).isError,true);
  await db.put(key,record);
  await rejected(args);
  await db.put(key,{...record,share:true,token:'PRIVATE'});
  await db.put('rotom:sniper:alerts:v1:Exato',[{name:'Tyranitar',price:17,currency:'Gemas',seller:'PRIVATE'}]);
  const [r]=await Promise.all([call('rotom_conta',args),rejected({treinador:'exato'}),rejected({...args,comprar:true})]);
  assert.equal(r.saldo.gems,17);
  assert.equal(r.sniper.alerts[0].price,17);
  assert.equal(r.pvp,null);
  for(const area of ['pvp','farm','patrimonio','sniper']){
    assert.deepEqual(Object.keys(await call('rotom_conta',{...args,area})),[area]);
  }
  await db.put(key,record);
  await rejected(args);
});

test('server binds one local trainer even with two consenting accounts in the same profile',async t=>{
  const A=require('../../hubzy/account-core'),C=require('../../hubzy/collection-core'),T=require('../../hubzy/competition-core');
  const dir=await temp(t),db=new ClassicLevel(dir,{valueEncoding:'json'});
  await db.open();
  t.after(()=>db.close());
  const at=Date.now()-100;
  for(const [name,coins] of [['Azul',3000],['Verde',200]]){
    const team=equipe.map(({nome,nivel},i)=>({id:String(i+1),name:nome,level:nivel,pvp:1000+i}));
    await db.put(A.key(name),A.record(null,{at,coins,gems:60,level:1200,team,share:true,strategy:true}));
    const species=name==='Azul'?'Barboach':'PRIVATE';
    const card={name:species,level:40,power:4,ivTotal:140,quality:1.8,note:3.7,shiny:false,token:'PRIVATE'};
    await db.put(C.key(name),{collection:{at,rows:[card],count:1}});
    await db.put(C.plans(name),{[C.identity(card)]:'project'});
    await db.put(T.key(name),{amador:{edition:3,start:at+3600000,at,seed:10,count:512,
      team:team.map(p=>({...p,power:p.pvp,token:'PRIVATE'})),extra:'PRIVATE'}});
  }
  const read=reader(async()=>dir,'Azul');
  const {call,client}=await session(t,read);
  const denied=async(name,args)=>assert.equal((await client.callTool({name,arguments:args})).isError,true);
  for(const name of ['rotom_conta','rotom_estrategia']){
    await denied(name,{treinador:'Verde'});
    await denied(name,{treinador:'azul'});
    await denied(name,{treinador:'Azul',particao:'acc_outra'});
  }
  const unpaired=reader(async()=>{throw Error('must not touch data');},'');
  await assert.rejects(unpaired('Azul'),/ROTOM_TRAINER/);
  await assert.rejects(unpaired('',{area:'diario'}),/ROTOM_TRAINER/);
  const [local,green,report,boxes]=await Promise.all([call('rotom_conta'),reader(async()=>dir,'Verde')(''),
    call('rotom_estrategia'),call('rotom_estrategia',{area:'colecao',funcao:'project',nome:'Barboach'})]);
  assert.equal(local.saldo.coins,3000);assert.equal(green.assets.balances[0].coins,200);
  assert.equal(report.saldo.coins,3000);assert.equal(report.times.boards[1].edition,3);
  assert.equal(boxes.resultados[0].plan,'Planejar evolução');assert.equal(boxes.proximoInicio,null);
  for(const area of ['farm','times','sniper','oportunidades']){
    assert.ok((await call('rotom_estrategia',{area}))[area]);
  }
  for(const args of [{de:1},{ate:Date.now()+100000},{area:'investimento'},{orcamento:-2},{comprar:true},{area:'diario',nome:'X'}]){
    await denied('rotom_estrategia',args);
  }
  const list='feira-lab:global:v1:';
  await db.put(list+'index',{ids:['40'],lastSuccessAt:at});
  await db.put(list+'listing:40',{...offer,quantity:1,observedState:'aberto',lastSeenAt:at,lastPrice:1500});
  const investment=await call('rotom_estrategia',{area:'investimento',orcamento:5000});
  assert.equal(investment.investimento.budget,3000);
  const old=await db.get(A.key('Azul'));
  await db.put(A.key('Azul'),{...old,strategy:false});
  await denied('rotom_estrategia',{});
  assert.equal((await call('rotom_conta')).saldo.coins,3000);
  await db.put(A.key('Azul'),{...old,share:false});
  await denied('rotom_estrategia',{});
  await denied('rotom_conta',{});
  assert.equal((await call('rotom_status')).ofertas.Coins.pokemon.quantidade,1);
});
