'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Protocol = require('../extension/src/global-market-protocol.js');
const Scheduler = require('../extension/src/global-market-scheduler.js');

class DetailEvent extends Event { constructor(type, init = {}) { super(type); this.detail = init.detail; } }

function setup(values,RotomRadar,hubzy=false) {
  const timers = new Map(), delays = new Map(); let timerId = 0, changed;
  const chrome = { runtime: { lastError: null }, storage: { local: {
    get(keys, cb) { const result = {}; for (const key of (Array.isArray(keys) ? keys : [keys])) if (key in values) result[key] = structuredClone(values[key]); cb(result); },
    set(patch, cb) { Object.assign(values, structuredClone(patch)); cb?.(); },
    remove(keys, cb) { for (const key of keys) delete values[key]; cb?.(); },
    getBytesInUse(_keys, cb) { cb(Buffer.byteLength(JSON.stringify(values))); },
  }, onChanged: { addListener(cb) { changed = cb; } } } };
  const window = new EventTarget(), emitted = [];
  window.addEventListener('feira-lab:global-task', event => emitted.push(JSON.parse(event.detail)));
  const context = vm.createContext({ window, chrome, performance, RotomRadar, document: { querySelector: () => window.marketOpen || null },
    CustomEvent: DetailEvent, Event, Blob, TextEncoder, crypto: globalThis.crypto,
    setTimeout: (cb, ms) => { const id = ++timerId; timers.set(id, cb); delays.set(id,ms); return id; },
    clearTimeout: id => timers.delete(id), Date, structuredClone, console });
  context.globalThis = context;
  if(hubzy){
    context.RotomMarketCache=require('../hubzy/market-cache');
    context.RotomMarketPriority=require('../hubzy/market-priority');
  }
  const src = path.join(__dirname, '../extension/src');
  for (const file of ['global-market-protocol.js','global-market-scheduler.js','global-market-collector.js'])
    vm.runInContext(fs.readFileSync(path.join(src, file), 'utf8'), context, { filename: file });
  const collector = context.__FeiraLabGlobalCollector;
  async function fire() {
    assert.equal(timers.size, 1, 'exactly one scheduled action');
    const [[id, cb]] = timers;
    timers.delete(id);
    await cb();
    await new Promise(resolve=>setImmediate(resolve));
  }
  return {collector,window,timers,emitted,fire,delay:()=>delays.get([...timers.keys()][0]),changed,api:chrome.storage.local};
}

for(const currency of ['gold','orb'])for (const migrated of [true,false]) test(currency+' '+(migrated?'migrated':'explicit')+' history persists sanitized sales and resumes the offer cursor', async () => {
  const values = {
    'feiraLab:global-enabled': true,
    'feiraLab:history-enabled': true,
    'feira-lab:history:v1:index': { ids: [], pages: { pokemon: 1, item: 0 }, seq: -4,
      turns: 0, pagesRead: 0, errors: 0, gaps: 0, noId: 0, duplicates: 0, bytes: 0,
      enabled: true, typeCursor: 1, started: { pokemon: true, item: false }, recheckNext: { pokemon: true, item: false } },
    'feira-lab:global:v1:index': { ids: [], species: {}, pages: {}, itemIds: [], warmupDone: true,
      cursor: { kind: 'history-page', type: 'pokemon', currency, page: 0, seq: -5,
        recheck: true, cursorBefore: { typeCursor: 1, pages: { pokemon: 1, item: 0 },
          started: { pokemon: true, item: false }, recheckNext: { pokemon: true, item: false } },
        resumeTask: { kind: 'pokemon-page', currency: 'gold', page: 9 } } },
  };
  if(migrated) delete values['feiraLab:history-enabled'];
  const {collector,window,timers,emitted} = setup(values);
  await collector.exportHistoryRows();
  assert.equal(values['feiraLab:history-enabled'],true);
  window.dispatchEvent(new DetailEvent('feira-lab:bridge-status', { detail: JSON.stringify({ state: 'ready' }) }));
  const scheduled = [...timers.values()].at(-1); await scheduled();
  const task = emitted.at(-1);
  assert.equal(task.kind, 'history-page');
  assert.equal(task.seq, -5);
  const sale = Protocol.sanitizeResponse(task, { t: 'market.historicoGlobal', aba: 'historicoGlobal',
    pagina: 0, seq: -5, total: 1, porPagina: 30, temMais: false,
    linhas: [{ tipo: 'pokemon', em: Math.floor(Date.now()/1000), moeda: currency, bruto: 500, qtd: 1,
      comprador: 'PRIVATE BUYER', vendedor: 'PRIVATE SELLER', ficha: { nome: 'Garchomp', speciesId: 445,
        level: 100, potencia: 3, iv: 120, nota: 3.5, quality: 1.7 } }] });
  // The sale is hashed asynchronously. The collector leaves its querying state
  // only after saving the resume cursor or reporting a failure.
  const querying = collector.status().state;
  const completed = new Promise(resolve => {
    window.addEventListener('feira-lab:collector-status', ({ detail }) => {
      if (detail.state !== querying) resolve(detail);
    });
  });
  window.dispatchEvent(new DetailEvent('feira-lab:market-result', { detail: JSON.stringify({ task, data: sale, receivedAt: Date.now() }) }));
  const status = await completed;
  assert.equal(status.errors, 0, status.detail);
  const rows = await collector.exportHistoryRows();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, 'pokemon');
  assert.equal(rows[0].currency,currency==='orb'?'Gemas':'Coins');
  if(currency==='orb'){
    assert.equal(values['feira-lab:history:v1:index'].pages.pokemonOrb,0);
    assert.equal(values['feira-lab:history:v1:index'].pages.pokemon,1);
  }
  assert.equal(JSON.stringify(values).includes('PRIVATE'), false);
  assert.equal(values['feira-lab:global:v1:index'].cursor.kind, 'pokemon-page');
  assert.equal(values['feira-lab:global:v1:index'].cursor.page, 9);
  assert.ok(Object.keys(values).some(key => key.startsWith('feira-lab:history:v1:sale:')));
});

const preference = 'feiraLab:history-enabled';
const historyKey = 'feira-lab:history:v1:index';
const globalKey = 'feiraLab:global-enabled';
const oldHistory = {ids:['one'],enabled:true,pagesRead:72,turns:6,pages:{item:8,pokemon:9},itemCount:1,pokemonCount:0};
for (const [name,old,explicit,expected] of [
  ['new profile',undefined,undefined,false],
  ['old profile',oldHistory,undefined,true],
  ['old disabled',{...oldHistory,enabled:false},undefined,false],
  ['explicit pause',oldHistory,false,false],
  ['explicit opt-in',{...oldHistory,enabled:false},true,true],
  ['invalid index',{enabled:true},undefined,false],
  ['index without decision',{ids:[]},undefined,false],
]){
  test('sales preference · '+name,async()=>{
    const values={[globalKey]:true};
    if(old)values[historyKey]=structuredClone(old);
    if(explicit!==undefined)values[preference]=explicit;
    const {collector}=setup(values);
    await collector.exportHistoryRows();
    assert.equal(collector.status().history.enabled,expected);
    assert.equal(values[preference],explicit ?? (expected?true:undefined));
    assert.deepEqual(values[historyKey],old);
    await collector.toggle(false);await collector.toggle(true);
    assert.equal(collector.status().history.enabled,expected);
  });
}

test('restored collector respects a later pause across reloads and does not resume global collection',async()=>{
  const values={[globalKey]:false,[historyKey]:structuredClone(oldHistory)};
  const first=setup(values);
  await first.collector.exportHistoryRows();
  assert.equal(first.collector.status().enabled,false);
  assert.equal(first.timers.size,0);
  await first.collector.toggleHistory(false);
  const next=setup(values);
  await next.collector.exportHistoryRows();
  assert.equal(next.collector.status().history.enabled,false);
  assert.deepEqual(values[historyKey].ids,['one']);
});

test('front-page priority keeps the catalog cursor and clocks each request',async()=>{
  const timings=[];
  let armed=true;
  const {collector,window,timers,emitted}=setup({[globalKey]:true,[preference]:false,
    'feira-lab:global:v1:index':{ids:[],species:{},pages:{},itemIds:[],warmupDone:true}},
    {priority:()=>true,armed:()=>armed,observe:(_,t)=>timings.push(t)});
  await collector.exportRows();
  window.dispatchEvent(new DetailEvent('feira-lab:bridge-status',{detail:'{"state":"ready"}'}));
  for(const page of [0,1,0,2,3,0,4]){
    if(page===2)armed=false;
    await [...timers.values()].at(-1)();
    const task=emitted.at(-1);
    assert.equal(task.page,page);
    const data=Protocol.sanitizeResponse(task,{aba:'vitrine',pagina:page,total:240,linhas:[]});
    window.dispatchEvent(new DetailEvent('feira-lab:market-result',{detail:JSON.stringify({task,data})}));
    await new Promise(resolve=>setImmediate(resolve));
    const timing=timings.at(-1);
    assert.equal(timing.page,page);
    assert.ok(timing.requestedAt<=timing.receivedAt);
  }
});

test('closing the manual RMT resumes Coins first without discarding the catalog cursor',async()=>{
  const {collector,window,timers,emitted}=setup({[globalKey]:true,[preference]:false,
    'feira-lab:global:v1:index':{ids:[],species:{},pages:{},itemIds:[],warmupDone:true,
      cursor:{kind:'pokemon-page',currency:'gold',page:9}}},{priority:()=>true,observe(){}});
  await collector.exportRows();
  window.dispatchEvent(new DetailEvent('feira-lab:bridge-status',{detail:'{"state":"ready"}'}));
  const advance=()=>[...timers.values()].at(-1)();
  window.marketOpen=true;await advance();assert.equal(emitted.length,0);
  window.marketOpen=false;await advance();
  const task=emitted.at(-1);
  assert.equal(task.page,0);
  assert.equal(task.currency,'gold');
  const data=Protocol.sanitizeResponse(task,{aba:'vitrine',pagina:0,total:2400,linhas:[]});
  window.dispatchEvent(new DetailEvent('feira-lab:market-result',{detail:JSON.stringify({task,data})}));
  await new Promise(resolve=>setImmediate(resolve));
  await advance();
  assert.equal(emitted.at(-1).page,9);
});

const listKey = 'feira-lab:global:v1:index';
const bridge = (win, state, extra={}) => win.dispatchEvent(new DetailEvent('feira-lab:bridge-status',
  {detail:JSON.stringify({state,...extra})}));
async function runningPage() {
  const cursor={kind:'pokemon-page',currency:'orb',page:372};
  const values={[globalKey]:true,[preference]:true,[listKey]:{ids:[],species:{},pages:{},itemIds:[],warmupDone:true,cursor}};
  const reads=[];
  const runner=setup(values,{observe:(_,timing)=>reads.push(timing)});
  await runner.collector.exportRows();
  bridge(runner.window,'ready');
  return {...runner,values,reads};
}
function respond(runner) {
  const task=runner.emitted.at(-1);
  const data=Protocol.sanitizeResponse(task,{aba:'vitrine',moeda:'orb',pagina:task.page,total:15000,porPagina:24,
    linhas:[{id:135,preco:150,moeda:'orb',ficha:{nome:'Garchomp'}}]});
  runner.window.dispatchEvent(new DetailEvent('feira-lab:market-result',{detail:JSON.stringify({task,data})}));
}

test('a synchronous bridge cooldown retries the exact page, then advances once',async()=>{
  const runner=await runningPage();
  const {window,emitted,fire,delay,reads,values}=runner;
  // dispatchEvent delivers the bridge rejection before the send call returns.
  window.addEventListener('feira-lab:global-task',()=>{
    if(emitted.length<=2)bridge(window,'rate-limited',{retryInMs:emitted.length===1?1:12000});
  });
  await fire();
  assert.equal(delay(),7000);
  await fire();
  assert.equal(delay(),12000);
  await fire();
  assert.equal(delay(),27000);
  assert.equal(reads.length,0);
  assert.deepEqual(emitted.map(t=>t.page),[372,372,372]);
  respond(runner);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(reads.length,1);
  assert.equal(values[listKey].cursor.page,373);
  assert.equal(delay(),7000);
  await fire();
  assert.equal(emitted.at(-1).page,373);
});

test('an unchanged enable preference cannot replace the pending response deadline',async()=>{
  const r=await runningPage();
  await r.fire();
  r.changed({'feiraLab:config':{newValue:{enabled:true}}},'local');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(r.delay(),27000);
  await r.fire();
  assert.equal(r.collector.status().errors,1);
  assert.equal(r.emitted.length,1);
  await r.fire();
  assert.equal(r.emitted.length,2);
});

test('manual pause after a synchronous cooldown prevents further reads',async()=>{
  const r=await runningPage();
  r.window.addEventListener('feira-lab:global-task',()=>bridge(r.window,'rate-limited',{retryInMs:10}));
  await r.fire();
  await r.collector.toggle(false);
  bridge(r.window,'ready');
  assert.equal(r.timers.size,0);
  assert.equal(r.values[globalKey],false);
  assert.equal(r.emitted.length,1);
});

test('pausing and resuming while saving never forwards the old response to the sniper',async()=>{
  const r=await runningPage();
  await r.fire();
  const save=r.api.set;
  let unblock;
  r.api.set=(patch,cb)=>{
    if(!unblock&&Object.keys(patch).some(k=>k.includes(':listing:')))unblock=()=>save(patch,cb);
    else save(patch,cb);
  };
  respond(r);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(typeof unblock,'function');
  await r.collector.toggle(false);
  await r.collector.toggle(true);
  unblock();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(r.reads.length,0);
  await r.fire();
  assert.equal(r.emitted.at(-1).page,372);
  respond(r);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(r.reads.length,1);
});

test('synchronous connection failure waits for the bridge before retrying',async()=>{
  const r=await runningPage();
  r.window.addEventListener('feira-lab:global-task',()=>bridge(r.window,'error'),{once:true});
  await r.fire();
  assert.equal(r.delay(),15000);
  await r.fire();
  assert.equal(r.emitted.length,1);
  bridge(r.window,'ready');
  await r.fire();
  assert.deepEqual(r.emitted.map(t=>t.page),[372,372]);
});

test('a lost cache callback defers the page and a late reply cannot trigger the sniper',async()=>{
  const r=await runningPage();
  await r.fire();
  const original=r.api.getBytesInUse;
  let late;
  r.api.getBytesInUse=(_,cb)=>{late=cb;};
  respond(r);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(r.delay(),30000);
  await r.fire();
  assert.equal(r.collector.status().errors,1);
  assert.equal(r.values[globalKey],true);
  r.api.getBytesInUse=original;
  late(0);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(r.reads.length,0);
  await r.fire();
  assert.equal(r.emitted.at(-1).page,372);
  respond(r);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(r.reads.length,1);
});

test('cache cleanup retains current species, expires old ones and avoids redundant scans',async()=>{
  const prefix='feira-lab:global:v1:listing:';
  const ids=Array.from({length:1200},(_,i)=>String(i+1));
  const values={[globalKey]:true,[listKey]:{ids,species:{},pages:{},itemIds:[],warmupDone:true}};
  const now=Date.now();
  for (const id of ids)values[prefix+id]={kind:'pokemon',species:'Garchomp',lastSeenAt:now,seenCount:1};
  values[prefix+'1']={kind:'pokemon',species:'Barboach',lastSeenAt:now-8*86400000};
  const r=setup(values);
  const get=r.api.get;
  let scanned=0;
  r.api.get=(keys,cb)=>{if(keys.length>1)scanned+=keys.length;get(keys,cb);};
  await r.collector.exportHistoryRows();
  assert.equal(values[prefix+'1'],undefined);
  assert.deepEqual(values[listKey].species,{Garchomp:true});
  assert.equal(values[listKey].ids.length,1199);
  assert.equal(scanned,1200);
  bridge(r.window,'ready');
  for(let i=0;i<50;i++){
    await r.fire();
    const task=r.emitted.at(-1);
    const data=Protocol.sanitizeResponse(task,{aba:'vitrine',moeda:task.currency,pagina:task.page,total:5000,porPagina:24,linhas:[]});
    r.window.dispatchEvent(new DetailEvent('feira-lab:market-result',{detail:JSON.stringify({task,data})}));
    await new Promise(resolve=>setImmediate(resolve));
  }
  assert.equal(r.emitted.length,50);
  assert.equal(r.collector.status().errors,0);
  assert.equal(scanned,1200);
});

test('bridge readiness during startup waits for the persisted cursor',async()=>{
  const cursor={kind:'pokemon-page',currency:'orb',page:372};
  const r=setup({[globalKey]:true,[listKey]:{ids:['1'],warmupDone:true,cursor}});
  let unblock;
  const get=r.api.get;
  r.api.get=(keys,cb)=>{unblock=()=>get(keys,cb);};
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(typeof unblock,'function');
  bridge(r.window,'ready');
  assert.equal(r.timers.size,1,'only the pending cache operation has a timer');
  assert.equal(r.delay(),30000);
  unblock();
  await r.collector.exportHistoryRows();
  await r.fire();
  assert.deepEqual(r.emitted,[cursor]);
});

test('Hubzy shares recent quotes without rescanning and still exports the older catalog',async()=>{
  const prefix='feira-lab:global:v1:listing:',now=Date.now();
  const cursor={kind:'pokemon-page',currency:'orb',page:372};
  const values={[globalKey]:true,[listKey]:{ids:['1','2'],species:{},pages:{},gemReads:{7:now},itemIds:[],warmupDone:true,cursor},
    [prefix+'1']:{listingId:'1',kind:'pokemon',lastSeenAt:now},
    [prefix+'2']:{listingId:'2',kind:'pokemon',lastSeenAt:now-3*3600000},
    [historyKey]:{ids:['old'],itemCount:1,pokemonCount:0},
    'feira-lab:history:v1:sale:old':{kind:'item',currency:'Coins',at:now,quantityInferred:true,itemName:'3x Revive',gross:30}};
  const r=setup(values,undefined,true),c=r.collector;
  const reads=[],get=r.api.get;
  r.api.get=(keys,cb)=>{reads.push(...keys);get(keys,cb);};
  await Promise.all([c.recentRows(),c.exportHistoryRows(),c.exportHistoryRows()]);
  assert.equal((await c.exportHistoryRows())[0].quantity,3);
  assert.equal(reads.filter(k=>k.startsWith(prefix)).length,2);
  assert.equal(reads.filter(k=>k.startsWith('feira-lab:history:v1:sale:')).length,1);
  assert.equal(c.gemReads()[7],now);
  assert.equal((await c.recentRows()).length,1);
  assert.equal((await c.exportRows()).length,2);
  bridge(r.window,'ready');await r.fire();respond(r);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal((await c.recentRows()).some(x=>x.listingId==='135'),true);
  const count=reads.length;
  await Promise.all([c.recentRows(),c.exportHistoryRows(),c.recentRows()]);
  assert.equal(reads.length,count);
  r.changed({[prefix+'1']:{oldValue:values[prefix+'1']}},'local');
  assert.equal((await c.recentRows()).some(x=>x.listingId==='1'),false);
});

for (const reclaim of [true,false]) test('Hubzy storage pressure preserves private state and preferences · '+reclaim,async()=>{
  const prefix='feira-lab:global:v1:listing:',now=Date.now();
  const values={[globalKey]:true,[preference]:true,'rotom:restockProgress:test':{pending:5},
    [listKey]:{ids:['4','5'],species:{},pages:{},itemIds:[],warmupDone:true,cursor:{kind:'pokemon-page',currency:'orb',page:372}},
    [prefix+4]:{lastSeenAt:now-(reclaim?86400000:0)},[prefix+5]:{lastSeenAt:now}};
  const r=setup(values,null,true);
  await r.collector.exportRows();
  r.api.getBytesInUse=(_,cb)=>cb(values[prefix+4]?52431900:1000);
  bridge(r.window,'ready');await r.fire();respond(r);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(Boolean(values[prefix+4]),!reclaim);
  assert.ok(values[prefix+5]);
  assert.equal(Boolean(values[prefix+135]),reclaim);
  assert.equal(values[globalKey],true);assert.equal(values[preference],true);
  assert.equal(values['rotom:restockProgress:test'].pending,5);
  assert.equal(r.delay(),reclaim?7000:60000);
  await r.collector.toggle(false);assert.equal(values[globalKey],false);
});

test('Hubzy sales window compacts by sale time, refuses replay and keeps preferences',async()=>{
  const now=Date.now(),prefix='feira-lab:history:v1:sale:';
  const ids=Array.from({length:20000},(_,i)=>String(i));
  const values={[globalKey]:true,[preference]:true,[historyKey]:{...oldHistory,ids,turns:0,bytes:1234},
    [listKey]:{ids:[],species:{},pages:{},itemIds:[],warmupDone:true,cursor:{kind:'history-page',type:'pokemon',
      currency:'gold',page:0,seq:-5,resumeTask:{kind:'pokemon-page',currency:'orb',page:5}}}};
  for(const id of ids)values[prefix+id]={at:now-60000-Number(id)*1000,kind:'item',currency:'Coins',gross:100,quantity:1};
  const r=setup(values,null,true);
  await r.collector.exportRows();bridge(r.window,'ready');await r.fire();
  const task=r.emitted.at(-1);
  const data=Protocol.sanitizeResponse(task,{t:'market.historicoGlobal',aba:'historicoGlobal',pagina:0,seq:-5,
    total:2,porPagina:30,temMais:false,linhas:[now-5000,now-86400000].map(at=>({tipo:'pokemon',em:Math.floor(at/1000),
      moeda:'gold',bruto:500,qtd:1,ficha:{nome:'Garchomp',level:100,potencia:3,iv:120,nota:3.5,quality:1.7}}))});
  r.window.dispatchEvent(new DetailEvent('feira-lab:market-result',{detail:JSON.stringify({task,data})}));
  for(let i=0;i<100&&r.collector.status().state==='consultando';i++)await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(r.collector.status().history.records,18001,r.collector.status().detail);
  assert.equal(r.collector.status().history.itemCount,18000);
  assert.ok(values[prefix+0]);assert.equal(values[prefix+19999],undefined);
  assert.equal(values[preference],true);
});

test('armed dual sniper preserves its catalog cursor across both priority item reads on a single clock',async()=>{
  const values={[globalKey]:true,[preference]:false,[listKey]:{ids:[],species:{},pages:{},itemIds:[12],
    warmupDone:true,cursor:{kind:'pokemon-page',currency:'gold',page:9}}};
  const next=['orb','gold'];
  const r=setup(values,{priority:()=>true,armed:()=>true,gems:()=>true,orderCurrency:()=>'Gemas',
    itemTask:()=>next.length?{itemId:12,currency:next.shift()}:null,observe(){}},true);
  await r.collector.exportRows();bridge(r.window,'ready');
  for(let i=0;i<30;i++){
    await r.fire();
    const task=r.emitted.at(-1);
    const data=Protocol.sanitizeResponse(task,task.kind==='item-page'?
      {aba:'item',itemId:12,moeda:task.currency,linhas:[]}:
      {aba:'vitrine',pagina:task.page,total:3000,moeda:task.currency,linhas:[]});
    r.window.dispatchEvent(new DetailEvent('feira-lab:market-result',{detail:JSON.stringify({task,data})}));
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(r.delay(),7000);
  }
  assert.deepEqual(r.emitted.filter(t=>t.gemReview).map(t=>t.currency),['orb','gold']);
  const ages=r.collector.lastReads();
  for(const kind of ['pokemon','item'])for(const unit of ['gold','orb'])assert.ok(ages[kind+'-page:'+unit]);
  assert.ok(r.emitted.some(t=>t.page>10));
  assert.equal(r.emitted.length,30);
});

test('summary shares the history clock, never enters observe and advances a discounted item without displacing the catalog',async()=>{
  const values={[globalKey]:true,[preference]:true,[listKey]:{ids:[],species:{},pages:{},itemIds:[12],
    warmupDone:true,cursor:{kind:'pokemon-page',currency:'gold',page:9}}};
  const mode={id:{},cap:1000000,gems:true,pokemon:true},observed=[];
  const r=setup(values,{priority:()=>true,armed:()=>true,gems:()=>true,orderCurrency:()=>'Gemas',
    marketFocus:()=>mode,observe:(_,t)=>observed.push(t)},true);
  await r.collector.exportRows();bridge(r.window,'ready');
  for(let i=0;i<64;i++){
    await r.fire();
    const t=r.emitted.at(-1),data=Protocol.sanitizeResponse(t,t.summary?
      {aba:'itens',resumo:{12:{minGold:20000-i}}}:t.kind==='history-page'?
      {aba:'historicoGlobal',pagina:t.page,seq:t.seq,linhas:[]}:t.kind==='item-page'?
      {aba:'item',itemId:t.itemId,moeda:t.currency,linhas:[]}:
      {aba:'vitrine',pagina:t.page,total:3000,moeda:t.currency,linhas:[]});
    r.window.dispatchEvent(new DetailEvent('feira-lab:market-result',{detail:JSON.stringify({task:t,data})}));
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(r.delay(),7000);
  }
  const all=r.emitted,stats=r.collector.priorityStats();
  assert.equal(all.length,64);assert.equal(all.filter(t=>t.kind==='history-page').length,8);
  assert.equal(stats.summaries,6);assert.ok(stats.details>=4);
  const second=all.map((t,i)=>t.summary?i:-1).filter(i=>i>=0)[1];
  assert.equal(all[second+1].itemId,12);assert.equal(all[second+1].currency,'gold');
  assert.equal(observed.length,64-8-6);assert.ok(observed.some(t=>t.order==='price'));
  assert.ok(all.some(t=>t.page>10));assert.equal(r.collector.status().errors,0);
});

test('an unanswered price sort immediately yields the clock to its cursor and defers further price probes',async()=>{
  const cursor={kind:'pokemon-page',currency:'gold',page:19};
  const task={kind:'pokemon-page',currency:'orb',page:0,order:'price',probe:true,resumeTask:cursor};
  const values={[globalKey]:true,[preference]:false,[listKey]:{ids:[],warmupDone:true,cursor:task}};
  const r=setup(values,{priority:()=>true,gems:()=>true,observe(){}},true);
  await r.collector.exportRows();bridge(r.window,'ready');
  await r.fire();assert.equal(r.emitted[0].order,'price');
  await r.fire();assert.equal(r.delay(),7000);
  for(let i=0;i<18;i++){
    await r.fire();const t=r.emitted.at(-1);
    if(!i)assert.deepEqual(t,cursor);
    assert.equal(t.order,undefined);
    const data=Protocol.sanitizeResponse(t,{aba:'vitrine',pagina:t.page,total:3000,moeda:t.currency,linhas:[]});
    r.window.dispatchEvent(new DetailEvent('feira-lab:market-result',{detail:JSON.stringify({task:t,data})}));
    await new Promise(resolve=>setImmediate(resolve));
  }
});
