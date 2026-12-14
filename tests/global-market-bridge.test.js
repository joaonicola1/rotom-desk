'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class DetailEvent extends Event { constructor(type, init = {}) { super(type); this.detail = init.detail; } }
class FakeSocket extends EventTarget {
  static OPEN = 1; static CONNECTING = 0; static CLOSING = 2; static CLOSED = 3;
  constructor(url) { super(); this.url = url; this.readyState = 1; this.sent = []; FakeSocket.instances.push(this); }
  send(value) { this.sent.push(value); }
}
FakeSocket.instances = [];

function setupBridge(book=false) {
  const timers = new Map(); let timerId = 0;
  const window = new EventTarget(); window.WebSocket = FakeSocket;
  const context = vm.createContext({ window, document:{querySelector:()=>window.marketOpen}, WebSocket: FakeSocket, URL, location: { protocol: 'https:', host: 'pokeidle.io' },
    CustomEvent: DetailEvent, Event, MessageEvent,
    setTimeout: callback => { const id = ++timerId; timers.set(id, callback); return id; },
    clearTimeout: id => timers.delete(id) });
  const root = path.join(__dirname, '../extension/src');
  for (const file of ['global-market-protocol.js', 'capture/observer.js', ...(book?['../../hubzy/market-book.js','../../hubzy/sniper-feed.js']:[]), 'global-market-bridge.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  }
  return window;
}

test('bridge sends only one fixed market read and sanitizes its matching response', () => {
  const window = setupBridge();
  const seen = [];
  window.addEventListener('feira-lab:market-result', event => seen.push(JSON.parse(event.detail)));
  const socket = new window.WebSocket('wss://pokeidle.io');
  socket.dispatchEvent(new Event('open'));
  const task = { kind: 'pokemon-page', currency: 'gold', page: 0 };
  window.dispatchEvent(new DetailEvent('feira-lab:global-task', { detail: JSON.stringify(task) }));
  assert.equal(socket.sent.length, 1);
  const sent = JSON.parse(socket.sent[0]);
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), {
    t: 'market.atualizar', pedidos: [{ t: 'market.listar', tipo: 'pokemon', moeda: 'gold', busca: '', ordem: 'recentes',
      criterios: [], elementos: [], tiposUnidos: true, categoria: '', soShiny: false, soP5: false, soMega: false,
      soLendario: false, soTmElemental: false, soTmAoe: false, semOutland: false, pagina: 0, especieId: 0 }],
  });
  window.dispatchEvent(new DetailEvent('feira-lab:global-task', { detail: JSON.stringify(task) }));
  assert.equal(socket.sent.length, 1, 'no overlapping query');
  socket.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ t: 'chat', nick: 'PRIVATE', message: 'private' }) }));
  assert.equal(seen.length, 0, 'non-market traffic ignored');
  socket.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ t: 'market', aba: 'vitrine', pagina: 0,
    total: 0, porPagina: 24, linhas: [{ id: 123, preco: 99, moeda: 'gold', vendedor: { nick: 'PRIVATE' }, ficha: { nome: 'Bulbasaur' } }] }) }));
  assert.equal(seen.length, 1);
  assert.equal(JSON.stringify(seen[0]).includes('PRIVATE'), false);
  assert.equal(seen[0].data.lines[0].listingId, '123');
});

test('bridge refuses other origins, malformed tasks, and trading protocol shapes', () => {
  const window = setupBridge();
  const wrong = new window.WebSocket('wss://pokeidle.io.attacker.example');
  wrong.dispatchEvent(new Event('open'));
  window.dispatchEvent(new DetailEvent('feira-lab:global-task', { detail: JSON.stringify({ kind: 'purchase', listingId: 1 }) }));
  assert.equal(wrong.sent.length, 0);
  const valid = new window.WebSocket('wss://pokeidle.io'); valid.dispatchEvent(new Event('open'));
  window.dispatchEvent(new DetailEvent('feira-lab:global-task', { detail: JSON.stringify({ kind: 'item-page', itemId: -1, currency: 'gold' }) }));
  assert.equal(valid.sent.length, 0);
});

for(const currency of ['gold','orb'])test('sequenced public history · '+currency, () => {
  const window = setupBridge(), socket = new window.WebSocket('wss://pokeidle.io'), seen = [];
  socket.dispatchEvent(new Event('open'));
  window.addEventListener('feira-lab:market-result', event => seen.push(JSON.parse(event.detail)));
  const task = { kind: 'history-page', type: 'item', currency, page: 3, seq: -1 };
  window.dispatchEvent(new DetailEvent('feira-lab:global-task', { detail: JSON.stringify(task) }));
  assert.deepEqual(JSON.parse(socket.sent[0]), { t: 'market.historicoGlobal', pagina: 3, seq: -1, tipo: 'item', moeda: currency });
  socket.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ t: 'market.historicoGlobal', aba: 'historicoGlobal', pagina: 2, seq: -1, linhas: [] }) }));
  assert.equal(seen.length, 0, 'wrong page is ignored');
  socket.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ t: 'market.historicoGlobal', aba: 'historicoGlobal', pagina: 3, seq: -1, temMais: false, linhas: [] }) }));
  assert.equal(seen.length, 1);
  assert.equal(seen[0].data.kind, 'history-page');
  assert.equal(JSON.stringify(seen[0]).includes('market.atualizar'), false);
});

test('monthly read is isolated, rate limited and exposes no other players', () => {
  const w = setupBridge(), ws = new w.WebSocket('wss://pokeidle.io/app'), results=[];
  w.addEventListener('feira-lab:monthly-result', e => results.push(JSON.parse(e.detail)));
  for(const page of [-1,0.2,'1',501,{t:'other'},19,20]) {
    w.dispatchEvent(new DetailEvent('feira-lab:monthly-read',{detail:JSON.stringify(page)}));
  }
  assert.deepEqual(ws.sent.map(v=>JSON.parse(v)),[{t:'pvp.mensal',pagina:19}]);
  const reply = m=>ws.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(m)}));
  const msg={t:'pvpMensal',mes:'2026-12',eu:{pontos:1234,validas:20},tabela:{
    pagina:19,total:3000,linhas:[[2000,1988,'PRIVATE',9999]]}};
  reply({...msg,t:'pvpMensalPremio'});
  reply({...msg,tabela:null});
  assert.equal(results.length,0);
  reply(msg);
  assert.equal(results[0].cutoff,null);
  assert.equal(results[0].player,1234);
  msg.tabela.linhas=[[2015,2000,'PRIVATE',9800]];
  reply(msg);
  assert.equal(results[1].cutoff,9800);
  assert.ok(!JSON.stringify(results).includes('PRIVATE'));
});

test('weekly reads are opt-in, limited and anonymized, and never send a game action',()=>{
  const w=setupBridge(), ws=new w.WebSocket('wss://pokeidle.io/mock'), seen=[];
  const cmd=detail=>w.dispatchEvent(new DetailEvent('feira-lab:weekly-read',{detail}));
  const frame=m=>ws.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(m)}));
  w.addEventListener('feira-lab:weekly-result',e=>seen.push(JSON.parse(e.detail)));
  const s='2026-12-06';
  const rank={t:'ranking',aba:'capturas',semana:s,linhas:Array.from({length:100},(_,i)=>({nick:'PRIVATE'+i,valor:180-i}))};
  frame({t:'welcome',estado:{nick:'PRIVATE4',level:40,huntSlug:'a',noCentro:false,centroLivreEm:0},
    catalogoBolas:[{nome:'Ultra Ball',catchRate:5}],hunts:[
      {nome:'A',slug:'a',nivel:10,especies:[{pokeId:1}]},
      {nome:'B',slug:'b',nivel:10,especies:[{pokeId:2},{pokeId:3}]}]});
  frame(rank);cmd('hunt.select');assert.deepEqual(ws.sent,[]);assert.equal(seen.length,0);
  cmd('refresh');cmd('refresh');
  assert.deepEqual(ws.sent.map(x=>JSON.parse(x)),[{t:'topcatch.pedir'},{t:'ranking.pedir',aba:'capturas'}]);
  assert.equal(seen[0].data.hunts.length,1);
  frame(rank);assert.deepEqual(seen.at(-1).data,{week:s,cut:81,position:5});
  frame({...rank,linhas:rank.linhas.slice(0,99)});assert.equal(seen.at(-1).data.cut,null);
  frame({t:'topCatch',s,n:1,e:[['2',200]],campeoes:['PRIVATE']});
  assert.deepEqual(seen.at(-1).data.ids,[2]);
  frame({t:'batalha',ev:[{k:'topCatchNova',n:2,s,chave:'3',pontua:true},{k:'topCatchNova',s,n:3,chave:'4',pontua:false}]});
  assert.equal(seen.filter(r=>r.type==='point').length,1);
  assert.ok(!JSON.stringify(seen).includes('PRIVATE'));
  cmd('stop');const n=seen.length;frame(rank);assert.equal(seen.length,n);
  assert.equal(ws.sent.length,2);
});

test('Hubzy reads only one requested personal page without sending any socket commands',()=>{
  const window=setupBridge(true),ws=new window.WebSocket('wss://pokeidle.io');
  const results=[];
  window.addEventListener('feira-lab:book-result',e=>results.push(e.detail));
  const send=aba=>ws.dispatchEvent(new MessageEvent('message',{data:JSON.stringify({
    t:'market',aba,linhas:[{id:1,tipo:'item',vendedor:'PRIVATE',nome:'Fire Stone',preco:10,moeda:'gold'}]})}));
  send('meus');
  window.dispatchEvent(new DetailEvent('feira-lab:book-read',{detail:'meus'}));
  send('historico');send('meus');send('meus');
  assert.equal(results.length,1);
  assert.match(results[0],/Fire Stone/);
  assert.doesNotMatch(results[0],/PRIVATE/);
  assert.deepEqual(ws.sent,[]);
});

test('Hubzy projects individual public Coins and Gemas cards while browsing without advancing the query or leaking sellers',()=>{
  for(const hubzy of [true,false]){
    const window=setupBridge(hubzy),socket=new window.WebSocket('wss://pokeidle.io');
    const pages=[],tasks=[];
    window.addEventListener('feira-lab:sniper-page',e=>pages.push(JSON.parse(e.detail)));
    window.addEventListener('feira-lab:market-result',e=>tasks.push(JSON.parse(e.detail)));
    const card={id:123,preco:18000000,moeda:'gold',tipo:'pokemon',vendedor:'PRIVATE',
      ficha:{nome:'Dragonite',level:1091,potencia:3,ivTotal:133,quality:1.577,nota:3.61}};
    const send=(extra={})=>socket.dispatchEvent(new MessageEvent('message',{data:JSON.stringify({
      t:'market',aba:'vitrine',pagina:2,linhas:[card,{...card,moeda:'orb'},{...card,moeda:null},
        {...card,tipo:'item'},{...card,leilao:true},{...card,meu:true},{...card,ficha:null}],...extra})}));
    send();
    window.marketOpen=true;
    send({aba:'meus'});send({erro:true});
    assert.equal(pages.length,0);
    const task={kind:'pokemon-page',currency:'gold',page:0};
    window.dispatchEvent(new DetailEvent('feira-lab:global-task',{detail:JSON.stringify(task)}));
    send();
    assert.equal(tasks.length,0);
    send({pagina:0,linhas:[card]});
    assert.equal(tasks.length,1);
    assert.equal(pages.length,hubzy?1:0);
    if(hubzy){
      assert.deepEqual(pages[0].rows.map(r=>r.currency),['Coins','Gemas']);
      assert.equal(pages[0].rows[0].pokemon.species,'Dragonite');
      assert.doesNotMatch(JSON.stringify(pages),/PRIVATE/);
    }
    assert.equal(socket.sent.length,1);
  }
});
