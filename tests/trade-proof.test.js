'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../hubzy/trade-proof');
const D=require('../hubzy/negotiation-core');
const now=Date.parse('2026-12-10T15:15:35Z');
const sample='Charizard Nv 342 P1 IV 129 Q 1,800 N 3,599 10/12/2026, 12:15 30.000.000 Seller';
const buy={...P.purchase(sample,'Coins',now),code:'876'};
const hit={name:'Charizard',listingId:'123',currency:'Coins',kind:'pokemon',price:30000000,pokemon:{level:342},retainedUntil:now-110};
const attempt=P.attempt('PvP',hit,now,buy.code);
test('only a single labelled identity and complete purchase record are accepted',()=>{
  assert.equal(P.code('anúncio #123'),null);
  assert.equal(P.code('Identidade #876 Identidade #543'),null);
  assert.equal(P.code('IDENTIDADE #876 CAPTURADO EM'),'876');
  assert.equal(P.purchase(sample,'Unknown',now),null);
  assert.equal(P.purchase(sample,'Coins',now-60000),null);
  assert.equal(P.purchase(sample+sample,'Coins',now),null);
  assert.equal(P.purchase(sample.replace('30.000.000','30M'),'Coins',now),null);
  assert.deepEqual(buy,{name:'Charizard',level:342,code:'876',at:now-35000,gross:30000000,currency:'Coins'});
  assert.notEqual(P.key('A'),P.key('B'));
});
test('evidence separates entry, winner and actual delivery and discards other nicknames',()=>{
  assert.equal(attempt.lag,110);
  assert.equal(P.evidence('Saldo de 68.000.000 Coins','123','Teste'),null);
  assert.deepEqual(P.evidence('Sorteio · Você entrou · 32 participantes · Outro · Teste','123','Teste'),{entered:true,participants:32});
  assert.deepEqual(P.evidence('Sorteio · Vencedor: Teste','123','Teste'),{result:'win'});
  assert.deepEqual(P.evidence('Disputa · Você não foi sorteado','123','Teste'),{result:'loss'});
  assert.deepEqual(P.evidence('Compra realizada com sucesso','123','Teste'),{delivered:true});
  assert.equal(P.evidence('Sorteio · Vencedor: TesteX','123','Teste'),null);
  assert.deepEqual(P.evidence('Sorteio · Vencedor: TesteX','123','Teste',true),{result:'loss'});
  assert.equal(P.evidence('Anúncio #124 · Entrega confirmada','123','Teste'),null);
});
test('only an exact unique receipt can settle, without adding duplicate costs or resurrecting a loss',()=>{
  const book={attempts:[attempt],receipts:[]};
  const ok=P.record(book,buy);
  assert.equal(ok.attempts[0].delivered,true);
  assert.equal(P.record(ok,buy),ok);
  assert.equal(P.record({...book,attempts:[attempt,attempt]},buy).attempts[0].delivered,undefined);
  for(const diff of [{code:'55'},{currency:'Gemas'},{gross:100},{at:now-61000},{level:341}])
    assert.equal(P.record(book,{...buy,...diff}).attempts[0].delivered,undefined);
  assert.equal(P.record({...book,attempts:[{...attempt,result:'loss'}]},buy).attempts[0].delivered,undefined);
});
test('individual basis survives training, counts extras once, and rejects conflicts and ambiguous rebuy',()=>{
  const current={name:'Charizard',level:418};
  const b=P.basis([],[buy],current,buy.code);
  assert.equal(D.equilibrium(b.buy,'Coins',null),35411765);
  assert.equal(D.result(b.buy,{gross:26900000,currency:'Coins'},null).profit,-7235000);
  const log=[{...buy,type:'Compra'},{...current,type:'Evolução',code:buy.code,currency:'Coins',gross:400000,at:now}];
  assert.equal(P.basis(log,[buy],current,buy.code).extra,400000);
  assert.equal(P.basis(log,[buy],current,'55'),null);
  assert.equal(P.basis(log,[buy],current,null).source,'Possível');
  assert.equal(P.basis(log,[{...buy,gross:10}],current,buy.code),null);
  assert.equal(P.basis(log,[buy,{...buy,gross:10}],current,buy.code),null);
  assert.equal(P.basis([...log,{...log[1],type:'Venda'}],[buy],current,buy.code),null);
});
