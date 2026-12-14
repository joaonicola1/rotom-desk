'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../hubzy/competition-core');
const {find,matrix}=require('../mcp/combat.cjs');
const team=['Venusaur','Charizard','Lucario','Garchomp','Tyranitar'].map((name,i)=>({
  name,level:1000+i,power:500+i*50
}));
const labels=team.map(t=>t.name+' · Nv '+t.level+' → luta como 150 · ⚔ '+t.power);
const text='Inscrições abertas 📅 16/12/2026 SHOWDOWN #10 1.100 INSCRITOS Elim. dupla ✔ INSCRITO Sua seed #42 '+
  'SUA EQUIPE DO SHOWDOWN ⚔ 3.000 5/5 no tabuleiro Usando a sua equipe do PvP Ranqueado. SEED #1 PRIVATE';
const parse=(s=text,l=labels)=>C.event({text:s,labels:l},find,1);
test('only a registered, identified edition imports its five exact tournament ratings',()=>{
  const e=parse();
  assert.equal(e.mode,'showdown');
  assert.equal(e.seed,42);
  assert.equal(e.count,1100);
  assert.equal(e.inherited,true);
  assert.equal(e.lock,Date.parse('2026-12-16T20:00:00-03:00'));
  assert.deepEqual(e.team,team);
  assert.doesNotMatch(JSON.stringify(e),/PRIVATE/);
  assert.equal(parse(text.replace('Sua seed','seed')),null);
  assert.equal(parse(text.replace('1.100','8')),null);
  assert.equal(parse(text.replace('16/12','32/12')),null);
  assert.equal(parse(text.replace('3.000','3.100')).team.length,0);
  assert.equal(parse(text,labels.slice(0,4)).team.length,0);
  const normal=labels.map(x=>x.replace(' → luta como 150',''));
  assert.equal(parse(text,normal).team.length,0);
  const a=parse(text.replace('16/12','15/12').replaceAll('SHOWDOWN','CAMPEONATO AMADOR'),normal);
  assert.equal(a.lock,Date.parse('2026-12-14T23:00:00-03:00'));
  assert.deepEqual(a.team,team);
  assert.notEqual(C.key('a'),C.key('b'));
});
test('rejects prohibited Pokémon, unknown names and unmatched level caps',()=>{
  const s='🗡️ Gyarados Nv 452 → 150 · equipe ⚔ 659 WATER FLYING P3 IV 122';
  const read=t=>C.member(t,'showdown',find);
  assert.deepEqual(read(s),{name:'Gyarados',level:452,power:659});
  assert.equal(read(s.replace(' → 150','')),null);
  for(const value of [' 🚫 Outland',' P5',' shiny',' AoE',' Z-Move'])assert.equal(read(s+value),null);
  assert.equal(read(s.replace('Gyarados','Desconhecido')),null);
  assert.equal(C.member(s.replace(' → 150',''),'amador',find).power,659);
});
test('a stronger individual with worse coverage is a trade-off, not an automatic upgrade',()=>{
  const [hit]=C.swaps(team,[{name:'Gyarados',level:485,power:800}],find,matrix).filter(h=>h.out.name==='Lucario');
  assert.equal(hit.after.attack.length,16);
  assert.equal(hit.after.safe.length,16);
  assert.equal(hit.delta,200);
  assert.equal(hit.better,false);
  const alt=C.swaps(team,[{name:'Tyranitar',level:1100,power:900}],find,matrix);
  assert.equal(alt.length,1);assert.equal(alt[0].better,true);
  assert.equal(team[4].power,700);
});
test('double elimination with one grand final conserves probability with or without byes',()=>{
  for(let n=2;n<=35;n++){
    const results=Array.from({length:n},(_,i)=>C.chances(n,i+1,.5));
    assert.equal(results.reduce((v,r)=>v+r.title,0),1);
    assert.equal(results.reduce((v,r)=>v+r.final,0),2);
    assert.equal(results.filter(r=>r.bye).length,2**Math.ceil(Math.log2(n))-n);
  }
  assert.equal(C.chances(8,1,.5).title,.125);
  assert.equal(C.chances(7,1,.5).bye,true);
  assert.equal(C.chances(7,2,.5).bye,false);
  assert.equal(C.chances(7,3,1).title,1);
  assert.equal(C.chances(7,3,0).title,0);
  for(const args of [[3,5,.5],[1,1,.5],[3,2,1.01],[3,2,NaN],[65537,2,.5]])assert.equal(C.chances(...args),null);
});
const moves=require('../mcp/moves.json');
const {tournamentPower}=require('../hubzy/combat');
const pokemon={species:'Lucario',speciesId:448,power:4,level:358,shiny:false,aoeTm:false,zMove:false,
  refinement:0,quality:1.463,ivTotal:124,note:3.719,attributesComplete:true,extrasKnown:true,
  individualIVs:{hp:22,atk:29,def:31,spatk:3,spdef:28,speed:11}};
test('tournament ratings cap the level only in Showdown and reject uncertain or prohibited listings',()=>{
  const rate=(patch,mode='showdown')=>tournamentPower({...pokemon,...patch},mode,find,moves);
  assert.equal(rate({}),640);
  assert.equal(rate({},'amador'),3036);
  assert.equal(rate({level:150},'pvp'),640);
  for(const patch of [{power:5},{shiny:true},{outland:true},{aoeTm:true},{zMove:true},{refinement:3},
    {speciesId:99},{extrasKnown:false},{species:'Mewtwo',speciesId:150},{species:'Ancient Pupitar',speciesId:2033}])
    assert.equal(rate(patch),null);
  assert.equal(rate({shiny:true},'amador'),null);
  assert.ok(rate({power:5},'pvp')>3036);
});
test('market simulation checks currency, freshness, budget, trainer level and the previous board',()=>{
  const env={level:1000,now:6000000,balance:12,currency:'Gemas',limit:11,find,matrix,moves};
  const offer={lastSeenAt:env.now-30000,kind:'pokemon',currency:'Gemas',price:11,observedState:'aberto',
    listingId:'123',quantity:1,pokemon};
  const scan=(r={},params={},sales=[])=>C.market(team,'showdown',[{...offer,...r}],sales,{...env,...params});
  const [hit]=scan();
  assert.equal(hit.out,'Lucario');
  assert.equal(hit.delta,40);
  for(const patch of [{currency:'Coins'},{price:12},{lastSeenAt:1},{retainedUntil:env.now+1},{own:true},
    {quantity:2},{auction:true},{observedState:'retido'}])assert.deepEqual(scan(patch),[]);
  for(const patch of [{level:100},{balance:10},{limit:10}])assert.deepEqual(scan({},patch),[]);
  assert.deepEqual(scan({},{},[{...offer,at:env.now-1,unitPrice:11}]),[]);
});
