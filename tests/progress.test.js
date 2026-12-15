'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const F=require('../hubzy/farm-core'),P=require('../hubzy/progress-core');
const at=Date.parse('2026-12-14T18:00:00-03:00'),hour=3600000;
const actor={name:'Venusaur',id:'venusaur|2|162|1.6|0'};
const bar={name:'Barboach',slug:'barboach',bike:'comum',level:500,at,bonus:null};
const mars={...bar,name:'Marshtomp',slug:'marshtomp',level:650};
const sample={ms:300000,kills:100,xp:15000000};

test('cubic trainer XP validates partial XP and uses an upper bound if hidden',()=>{
  const title='Faltam 13.247.533 xp para o nível 1.486 (96.791.167 / 110.038.700 xp)';
  assert.equal(P.xp(1),0);
  assert.equal(P.xp(1500),56025424800);
  const value=P.current(1485,title);
  assert.equal(value,96791167);
  assert.equal(P.current(1484,title),null);
  assert.equal(P.current(1485,title.replace('13.247','13.246')),null);
  assert.equal(P.current(1485,'100 / 200 xp'),null);
  const eta=P.forecast(1485,value,1500,177921790);
  assert.ok(eta.exact&&Math.abs(eta.ms/hour-8.82)<.01);
  assert.equal(P.elapsed(eta.ms),'8h 50 min');
  assert.equal(P.forecast(1485,null,1500,177921790).exact,false);
  for(const t of [1484,1485,NaN,100000,2000.3])assert.equal(P.forecast(1485,value,t,50),null);
  assert.equal(P.forecast(1485,value,1500,0),null);
});

test('only a consistent starter card confirms Ao2, estimates stop on a different active Pokémon',()=>{
  const card='Habilidades do Inicial 91.699 abates como pokemon ativo faltam 58.301 para Ao2';
  const s=P.load(null,at);
  assert.equal(P.starter(card),91699);
  assert.equal(P.starter(card.replace('58.301','58.300')),null);
  assert.equal(P.starter(card.slice(24)),null);
  P.confirm(s,actor,149998,at);
  P.signal(s,at+5,null);
  P.signal(s,at+10,{...actor,id:'different'});
  P.signal(s,at+20,actor);P.signal(s,at+20,actor);
  assert.equal(s.initial.extra,1);
  P.signal(s,at+30,actor);P.signal(s,at+50,actor);
  assert.equal(s.initial.extra,2);
  assert.equal(s.initial.count,149998);
  P.confirm(s,actor,P.starter('HABILIDADES DO INICIAL 150.001 abates como Pokémon ativo'),at+100);
  assert.equal(s.initial.extra,0);
  assert.equal(s.initial.count,150001);
  assert.equal(P.load(s,at+8*24*hour).initial,null);
  assert.notEqual(P.key('João'),P.key('Jo%C3%A3o'));
});

test('bonus hours stay separate and disabled boosts and unrelated text are ignored',()=>{
  const panel='Agora cada abate paga +129,1% de XP. VIP Assinatura da Loja +50% acaba em 23d 8h '+
    'XP Boost +50% desligado XP Boost Pokemon +50% desligado '+
    'Bônus Twitch +15% acaba em 1d 10h Bônus na Kick +15% acaba em 22m 5s Guild no ranking +5% valendo';
  assert.deepEqual(P.timers(panel,at),[
    {name:'VIP',end:at+(23*24+8)*hour},{name:'Bônus Twitch',end:at+34*hour},
    {name:'Bônus na Kick',end:at+1325000}]);
  assert.equal(P.timers('VIP +50% acaba em 2m',at),null);
  assert.deepEqual(P.timers('Agora cada abate paga +0% VIP desligado',at),[]);
});

test('gap is a lack of observations, distinct from manual pause, disconnect and session takeover',()=>{
  const s=P.load(null,at);
  P.signal(s,at);
  assert.equal(P.status(s,at+90000,{}),'');
  assert.match(P.status(s,at+100000,{}),/Sem abates/);
  assert.match(P.status(s,at+100000,{paused:true}),/Medição/);
  assert.match(P.status(s,at+100000,{offline:true}),/Conexão/);
  assert.match(P.status(s,at+100000,{taken:true}),/Sessão/);
  P.signal(s,at+100000);
  assert.deepEqual(s.gaps,[{from:at,to:at+100000}]);
  assert.equal(P.status(s,at+100000,{}),'');
  assert.equal(P.load(s,at+8*24*hour).gaps.length,0);
});

test('recommendations require matching active, bike, bonus, event and Ao2 stage',()=>{
  const s=P.load(null,at);
  P.confirm(s,actor,95000,at);
  const ctx=P.context(s,bar,actor,12910);
  assert.equal(P.context(s,bar,null,12910),'');
  assert.equal(P.context(s,bar,actor,null),'');
  assert.equal(P.context(s,{...bar,bike:'unknown'},actor,12910),'');
  P.measure(s,bar,sample,ctx);
  const faster={...sample,xp:20000000,kills:80};
  const read=()=>P.suggest(s,ctx,bar.slug,at,actor);
  for(const other of [P.context(s,bar,actor,10000),P.context(s,{...bar,bike:'none'},actor,12910),
    P.context(s,{...bar,bonus:[20,20,0]},actor,12910),P.context(s,bar,{...actor,id:'other'},12910)]){
    P.measure(s,mars,faster,other);
    assert.equal(read().winner,null);
  }
  P.measure(s,mars,{...faster,ms:299999},ctx);
  assert.equal(read().winner,null);
  P.measure(s,mars,{ms:1,kills:1,xp:2},ctx);
  assert.equal(read().metric,'kills');
  assert.equal(read().winner.slug,'barboach');
  P.confirm(s,actor,150001,at);
  const updated=P.context(s,bar,actor,12910);
  assert.notEqual(ctx,updated);
  assert.equal(P.suggest(s,updated,bar.slug,at,actor).winner,null);
  P.measure(s,bar,sample,updated);P.measure(s,mars,faster,updated);
  assert.equal(P.suggest(s,updated,bar.slug,at,actor).winner.slug,'marshtomp');
  assert.equal(P.suggest(s,updated,bar.slug,at+8*24*hour,actor).winner,null);
});

test('daily rates use Brasília midnight and omit profit with missing costs',()=>{
  const midnight=Date.parse('2026-12-15T03:00:00Z');
  const r={...sample,at:midnight,gold:200,cost:30};
  const days=P.daily([r,{...r,at:midnight-1,unknown:1},r],
    [{at:midnight,level:101},{at:midnight+10000,level:103}],midnight+10000);
  assert.equal(days.length,2);
  assert.deepEqual(days[0].levels,[101,103]);
  assert.equal(days[0].net,340);
  assert.equal(days[1].net,null);
  assert.equal(F.rate(days[0],'xp'),180000000);
});

test('malformed and foreign samples cannot advance the starter',()=>{
  let count=0;
  const t=F.track(null,()=>count++),b=F.load(null,at);
  const row={...bar,nick:'A',fact:{type:'kill',xp:1,mon:1,gold:1,drops:[]}};
  for(const invalid of [{...row,fact:{type:'kill'}},{...row,nick:'B'},{...row,at:at-90000}])t.read(b,invalid,'A',at);
  assert.equal(count,0);
  t.read(b,row,'A',at);
  assert.equal(count,1);
  assert.equal(b.entries.length,0);
});

test('backfill uses only real minute boundaries for this trainer over the past day',()=>{
  const key=F.hourKey('A',at);
  const early={first:at,at:at+5000};
  const late={first:at+180000,at:at+200000};
  const data={[key]:[late,early,{at:at+100000},{...early,at:at+90000}],
    [F.hourKey('B',at)]:[{first:at+100000,at:at+110000}]};
  assert.deepEqual(P.gaps(data,'A',at+hour),[{from:early.at,to:late.first}]);
  assert.deepEqual(P.gaps(data,'A',at+26*hour),[]);
});
