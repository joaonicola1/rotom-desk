'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const F=require('../hubzy/farm-core'),feed=require('../hubzy/farm-feed');
const now=1797204246000;
const base={nick:'Teste',slug:'marshtomp',name:'Marshtomp',level:650,bike:'none',bonus:[100,100,50]};
const kill={type:'kill',xp:300,mon:400,gold:200,drops:[]};
function setup(){
  let at=now;
  const book=F.load(null,now),track=F.track(),facts=[];
  const main=feed(r=>{facts.push(r);if(r)track.read(book,r,base.nick,at);else track.stop();},()=>at);
  main.read({t:'welcome',estado:{nick:base.nick,huntSlug:base.slug,noCentro:false,bicicleta:{equipadaRar:null},
    evento:{terminaEm:now+30000,xpTreinadorPct:100,xpPokemonPct:100,farmPct:50}},
    catalogoBolas:[{id:1,priceGold:10}],itensNossos:[{id:2,name:'Potion',npcPrice:100}],
    hunts:[{slug:base.slug,nivel:650,especies:[{nome:'Marshtomp'}]}]});
  return {book,main,facts,send:(...ev)=>{at+=3000;main.read({t:'batalha',ev});}};
}
const death={k:'morte',quem:'selvagem',xpTreinador:300,xpPokemon:400,ouro:200,drops:[{nome:'Rock Stone',qtd:3}]};
test('passive farm measures completed intervals, prices actual consumption and never stores raw frames',()=>{
  const {book,send,facts}=setup();
  send(death);
  send({k:'bola',ballId:1},{k:'cura',itemId:2},{k:'capturado',vendidoAuto:130,pokemon:{nome:'Private',id:42,shiny:true}});
  send(death);
  const [r]=book.entries;
  assert.deepEqual([r.xp,r.mon,r.gold,r.cost,r.ms,r.kills,r.caught,r.shiny,r.auto],[300,400,200,110,6000,1,1,1,1]);
  assert.equal(r.drops[0].qty,3);assert.equal(F.rate(r,'net'),54000);
  assert.doesNotMatch(JSON.stringify(facts),/Private|priceGold|nickname|vendidoAuto/);
  send({k:'revive',itemId:3},death);
  assert.equal(F.rate(r,'net'),null);
});
test('base potions and revives use the public shop catalog even when omitted from welcome',()=>{
  const {book,send}=setup();
  send(death);
  for(const [id,price] of [[200,50],[201,150],[202,400],[203,800],[204,1500],[205,600],[206,5000]]){
    const before=book.entries[0]?.cost||0;
    send({k:id>=205?'revive':'cura',itemId:id},death);
    assert.equal(book.entries[0].cost-before,price);
  }
  assert.equal(book.entries[0].unknown,0);
  send({k:'cura',itemId:81000},death);
  assert.equal(F.rate(book.entries[0],'net'),null);
  const at=book.entries[0].at+1000;
  const next=F.load(book,at),track=F.track();
  for(const time of [at,at+5000])track.read(next,{...base,at:time,fact:kill},base.nick,time);
  const totals=F.totals(next.entries,at+5000);
  assert.equal(totals.length,2);
  assert.equal(F.rate(totals[0],'net'),144000);
  assert.equal(F.rate(totals[1],'net'),null);
});
test('switching conditions, reconnecting, pausing or changing trainer does not bridge intervals',()=>{
  const {book,main,send}=setup();
  send(death);send(death);
  main.read({t:'estado',estado:{bicicleta:{equipadaRar:'comum'}}});
  send(death);send(death);assert.equal(book.entries.length,2);
  main.read({t:'estado',estado:{evento:null}});send(death);send(death);
  assert.equal(book.entries.length,3);
  main.read({t:'estado',estado:{noCentro:true}});send(death);send(death);
  main.read({t:'estado',estado:{noCentro:false}});send(death);
  book.paused=true;send(death);book.paused=false;send(death);
  main.read({t:'estado',estado:{nick:'Outro'}});send(death);send(death);
  assert.equal(book.entries.reduce((n,r)=>n+r.kills,0),3);
  assert.equal(F.load(book,now+9*86400000).entries.length,0);
});
test('rates are weighted by measured duration and only like conditions compete',()=>{
  const book=F.load(null,now),track=F.track();
  let at=now;
  function measure(param,n,ms,gold){
    for(let i=0;i<=n;i++){
      at+=ms;track.read(book,{...base,...param,at,fact:{...kill,gold}},base.nick,at);
    }
    track.stop();
  }
  measure({},20,15000,100);measure({},5,20000,100);
  measure({slug:'barboach'},20,18000,300);measure({slug:'other'},1,5000,900);
  measure({bonus:null},30,12000,800);measure({bike:'comum'},30,12000,900);
  const rows=F.totals(book.entries,at);
  const ref=rows.find(r=>F.tag(r)===F.tag(base));
  assert.equal(F.rate(ref,'net'),22500);
  assert.equal(F.rank(rows,ref,'net').winner.slug,'barboach');
  assert.equal(F.rank(rows,ref,'xp').winner.slug,base.slug);
  assert.equal(F.rank(rows,ref,'caught').winner,null);
  assert.equal(F.rank(rows,rows[0],'net').winner,null);
  const n=book.entries.length;
  measure({slug:'idle'},5,100000,100);assert.equal(book.entries.length,n);
});
test('resale only uses comparable local sales and never adds estimates to farm profit',()=>{
  const {book,send}=setup();
  send(death);send(death);
  const row=book.entries[0],sales=Array.from({length:8},(_,i)=>({
    at:now-60000*(i+1),kind:'item',itemName:'Rock Stone',currency:'Coins',quantity:1,unitPrice:100}));
  assert.equal(F.value(row,sales,now)[0].money.Coins.net,255);
  assert.deepEqual(F.value(row,sales.slice(0,2),now)[0].money,{});
  assert.equal(row.gold,200);
});
test('balanced score normalizes four hourly rates, never comparing different conditions or incomplete runs',()=>{
  const ref={...base,ms:600000,kills:40,drops:[],caught:0,xp:100,gold:80,cost:30,unknown:0};
  const other={...ref,name:'Barboach',slug:'barboach',ms:300000,xp:25,gold:55,drops:[{qty:2}],caught:1};
  const both=F.optimize([ref,other],ref);
  assert.deepEqual(both.map(x=>[x.row.name,x.score]),[['Barboach',88],['Marshtomp',50]]);
  for(const patch of [{ms:299999},{kills:19},{unknown:1},{bonus:null},{bike:'rara'}])
    assert.deepEqual(F.optimize([ref,{...other,...patch}],ref),[]);
  assert.equal(F.optimize([ref,{...other,caught:0,drops:[]}],ref)[0].score,100);
});
