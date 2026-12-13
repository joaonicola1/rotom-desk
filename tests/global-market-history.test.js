'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Protocol = require('../extension/src/global-market-protocol.js');
const Scheduler = require('../extension/src/global-market-scheduler.js');

class DetailEvent extends Event { constructor(type, init = {}) { super(type); this.detail = init.detail; } }

function setup(values,RotomRadar) {
  const timers = new Map(); let timerId = 0;
  const chrome = { runtime: { lastError: null }, storage: { local: {
    get(keys, cb) { const result = {}; for (const key of (Array.isArray(keys) ? keys : [keys])) if (key in values) result[key] = structuredClone(values[key]); cb(result); },
    set(patch, cb) { Object.assign(values, structuredClone(patch)); cb?.(); },
    remove(keys, cb) { for (const key of keys) delete values[key]; cb?.(); },
    getBytesInUse(_keys, cb) { cb(Buffer.byteLength(JSON.stringify(values))); },
  }, onChanged: { addListener() {} } } };
  const window = new EventTarget(), emitted = [];
  window.addEventListener('feira-lab:global-task', event => emitted.push(JSON.parse(event.detail)));
  const context = vm.createContext({ window, chrome, performance, RotomRadar, document: { querySelector: () => window.marketOpen || null },
    CustomEvent: DetailEvent, Event, Blob, TextEncoder, crypto: globalThis.crypto,
    setTimeout: (cb) => { const id = ++timerId; timers.set(id, cb); return id; },
    clearTimeout: id => timers.delete(id), Date, structuredClone, console });
  context.globalThis = context;
  const src = path.join(__dirname, '../extension/src');
  for (const file of ['global-market-protocol.js','global-market-scheduler.js','global-market-collector.js'])
    vm.runInContext(fs.readFileSync(path.join(src, file), 'utf8'), context, { filename: file });
  const collector = context.__FeiraLabGlobalCollector;
  return {collector,window,timers,emitted};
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
