'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const F=require('../hubzy/fair-core'),M=require('../hubzy/market-book');
const {find}=require('../mcp/combat.cjs'),moves=require('../mcp/moves.json');
const now=1797196354724;
const p=F.initial('Teste',2,'all','token',now-90000);
const env={now,balance:90000000,level:1430,nick:'Teste',find,moves};
const pokemon={species:'Dragonite',speciesId:149,level:1091,power:3,quality:1.577,note:3.61,ivTotal:133,
  individualIVs:{hp:31,atk:27,def:14,spatk:3,spdef:29,speed:29},shiny:false,refinement:0,zMove:false,
  aoeTm:false,extrasKnown:true,attributesComplete:true};
const mon={listingId:'11',kind:'pokemon',pokemon,currency:'Coins',price:1000000,lastSeenAt:now-1000,
  observedState:'aberto',quantity:1};
const item={listingId:'12',kind:'item',itemName:'Leaf Stone',itemId:49,price:10000,quantity:100,
  quantityKnown:true,currency:'Coins',lastSeenAt:now-900,observedState:'aberto'};
const sales=(r,value)=>Array.from({length:8},(_,i)=>({...r,saleId:String(i+1),unitPrice:value,at:now-(i+1)*120000}));
function select(r,price=r.price*2,grant=p,ctx=env,history=sales(r,price),row=r){
  return F.choose(grant,[r],{...ctx,groups:M.index([row],history,null,now)});
}
test('only separate trainer consent for the exact Coins scope can authorize real trades',()=>{
  assert.equal(F.available(p,'Teste'),5000000);
  assert.equal(F.available(p,'Outra'),0);
  for(const c of [null,{},RotomEconomy.wallet(null,'Coins'),{...p,currency:'Gemas'},{...p,margin:10},
    {...p,cap:1100000},{...p,budget:5000001},{...p,token:''},{...p,enabled:false},{...p,pending:true}])
    assert.equal(F.available(c,'Teste'),0);
  assert.equal(select(mon,2000000,F.initial('Teste',2,'item','id',now-1500)),null);
  assert.equal(select(item,20000,F.initial('Teste',2,'pokemon','id',now-1500)),null);
  assert.equal(select(mon,2000000,p,{...env,balance:1099999}),null);
});
test('whole lot must fit; freshness and evidence apply independently to both categories',()=>{
  const a=select(mon),b=select(item);
  assert.equal(a.pvp,30039);assert.equal(a.profit,600000);assert.equal(a.pension,100000);
  assert.equal(b.profit,700000);assert.equal(b.quantity,100);
  for(const r of [mon,item]){
    for(const change of [{currency:'Gemas'},{price:r.price+1},{lastSeenAt:now-90001},{lastSeenAt:now+1},
      {own:true},{auction:true},{retainedUntil:now+1},{quantity:0},{listingId:'bad'},{observedState:'retido'}])
      assert.equal(select({...r,...change}),null);
    assert.equal(select(r,2*r.price,p,env,sales(r,2*r.price).slice(0,5)),null);
    assert.equal(select(r,2*r.price,p,env,undefined,{...r,price:r.price-1}),null);
    assert.equal(select(r,r.price),null);
  }
  assert.equal(select({...item,quantity:101}),null);
  assert.equal(select({...item,quantityKnown:false}),null);
  for(const change of [{shiny:true},{note:3.4},{level:1431},{speciesId:1},{individualIVs:null},{extrasKnown:false}])
    assert.equal(select({...mon,pokemon:{...pokemon,...change}}),null);
  assert.equal(select(mon,1470588),null);
  assert.equal(select(mon,1470589).profit,150000);
});
test('debit survives interrupted confirmation, cannot replay, never reinvests or exceeds 5M',()=>{
  const s=select(mon);
  assert.equal(F.debit(p,'outro',s,env),null);
  assert.equal(F.debit(p,'token',{...s,profit:s.profit+1},env),null);
  let state=p;
  for(let i=0;i<5;i++){
    const h={...s,listingId:String(50+i)};
    const reserved=F.debit(state,'token',h,env);
    assert.equal(F.available(JSON.parse(JSON.stringify(reserved)),'Teste'),0);
    assert.equal(F.available(F.finish(reserved,false),'Teste'),0);
    state=F.finish(reserved,true);
    assert.equal(F.debit(state,'token',h,env),null);
    assert.equal(F.available(state,'Teste'),(4-i)*1000000);
  }
  assert.equal(state.enabled,false);assert.equal(F.debit(state,'token',s,env),null);
  const once=F.initial('Teste',0,'pokemon','one',now-5000);
  assert.equal(F.finish(F.debit(once,'one',s,env),true).enabled,false);
});

test('a dismissed Metal Stone lot spends nothing, stays excluded and never resets previous debits',()=>{
  const stones={...item,itemName:'Metal Stone',price:23999,quantity:2};
  const hit=select(stones,39059);
  assert.equal(hit.cost,47998);
  const first=F.finish(F.debit(p,p.token,select(mon),env),true);
  const held=F.debit(first,p.token,hit,env);
  const skipped=JSON.parse(JSON.stringify(F.skip(held,'Total divergente')));
  assert.equal(F.available(skipped,'Teste'),4000000);
  assert.equal(skipped.token,p.token);
  assert.equal(skipped.orders.at(-1).status,'skipped');
  assert.equal(skipped.orders.at(-1).reason,'Total divergente');
  assert.equal(F.eligible(skipped,stones,env),false);
  assert.equal(F.eligible(skipped,{...stones,listingId:'13'},env),true);
  const sent=F.finish(F.debit(skipped,p.token,{...hit,listingId:'13'},env),true);
  assert.equal(F.available(sent,'Teste'),3952002);
  assert.equal(F.available(sent,'Outra'),0);
  assert.equal(F.available(held,'Teste'),0);
  assert.equal(F.available(F.finish(held,false),'Teste'),0);
  assert.throws(()=>F.skip(sent,'Não converter envio em recusa'));
  assert.throws(()=>F.skip(held,''));
  const once=F.initial('Teste',0,'item','one',now-5000);
  assert.equal(F.skip(F.debit(once,once.token,hit,env),'Total divergente').enabled,false);
});

function submitted(grant=p,hit=select({...item,price:50000,quantity:1})){
  const next=F.finish(F.debit(grant,grant.token,hit,env),true);
  next.orders.at(-1).sentAt=now+1;
  return next;
}
test('a release draw frees only the matching reservation, never its potential gain or another order',()=>{
  const first=submitted(),row=first.orders[0],both=submitted(first,select(mon));
  assert.deepEqual(F.totals(both,p.nick),{balance:3950000,confirmed:0,reserved:1050000,released:0});
  const paid=F.resolve(both,p.nick,p.token,both.orders[1],'delivered','draw',now+3000);
  assert.equal(F.available(paid,p.nick),3950000);
  const lost=JSON.parse(JSON.stringify(F.resolve(paid,p.nick,p.token,row,'lost','draw',now+4000)));
  assert.deepEqual(F.totals(lost,p.nick),{balance:4000000,confirmed:1000000,reserved:0,released:50000});
  assert.equal(F.eligible(lost,item,env),false);
  for(const resolved of lost.orders)for(const value of ['lost','delivered'])
    assert.equal(F.resolve(lost,p.nick,p.token,resolved,value,'review',now+100000),null);
  assert.equal(F.available({...lost,orders:[...lost.orders,row]},p.nick),0);
  const broken={...lost,orders:[{...lost.orders[0],source:'toast'}]};
  assert.equal(F.available(broken,p.nick),0);
});
test('stale, ambiguous, cross-account and inconsistent results cannot return spending capacity',()=>{
  const s=submitted(),row=s.orders[0];
  for(const patch of [{listingId:'42'},{at:now-1},{sentAt:now},{name:'Rock Stone'},{quantity:2},{cost:1},{kind:'pokemon'}])
    assert.equal(F.resolve(s,p.nick,p.token,{...row,...patch},'lost','draw',now+3000),null);
  for(const state of [{...s,pending:true},{...s,nick:'Outra'},{...s,token:'other'},{...s,currency:'Gemas'},
      {...s,orders:[row,row]},...['pending','blocked','skipped'].map(status=>({...s,orders:[{...row,status}]}))])
    assert.equal(F.resolve(state,p.nick,p.token,row,'lost','draw',now+3000),null);
  for(const [outcome,source,ts] of [['lost','draw',now],['lost','draw',now+13000],['lost','review',now+100],
      ['lost','expired',now+3000],['unknown','draw',now+3000],['win','draw',now+3000]])
    assert.equal(F.resolve(s,p.nick,p.token,row,outcome,source,ts),null);
  assert.equal(F.available(s,p.nick),4950000);
  const reviewed=F.resolve(s,p.nick,p.token,row,'lost','review',now+86400000);
  assert.equal(F.available(reviewed,p.nick),5000000);
  assert.equal(F.eligible(reviewed,item,env),false);
  const legacy={...s,orders:[{...row,sentAt:undefined}]};
  assert.equal(F.available(legacy,p.nick),4950000);
  assert.equal(F.resolve(legacy,p.nick,p.token,row,'lost','review',now+86400000),null);
});
test('late draw never reactivates a stopped, single-use or exhausted grant',()=>{
  let all=p;
  for(let i=0;i<5;i++)all=submitted(all,{...select(mon),listingId:String(80+i)});
  for(const s of [all,{...submitted(),enabled:false},submitted(F.initial(p.nick,0,'item','single',now-1500))]){
    const row=s.orders.at(-1);
    assert.equal(F.resolve(s,p.nick,s.token,row,'lost','review',now+100000),null);
    const result=F.resolve(s,p.nick,s.token,row,'lost','draw',now+5000);
    assert.equal(result.enabled,false);
    assert.equal(F.available(result,p.nick),0);
  }
});

test('preparation excludes future competitors, never debits, and requires the same live release and price',()=>{
  const held={...mon,retainedUntil:now+20000};
  const ctx={...env,groups:M.index([held,{...held,listingId:'182',price:1}],sales(mon,2000000),null,now)};
  const before=JSON.stringify(held),plan=F.preview(p,held,ctx);
  assert.equal(plan.profit,600000);
  assert.equal(JSON.stringify(held),before);
  assert.equal(F.debit(p,p.token,plan,env),null);
  assert.equal(F.choose(p,[held],ctx),null);
  assert.equal(F.preview(p,{...held,retainedUntil:now+30000},ctx),null);
  assert.equal(F.preview(p,{...held,price:900000},ctx),null);
  assert.equal(F.preview(p,{...held,retainedUntil:now+120000},ctx),null);
  assert.equal(F.preview(p,held,{...ctx,groups:M.index([held],[],null,now)}).reason,'confidence');
  assert.equal(F.preview(p,held,{...ctx,groups:M.index([held],sales(mon,2000000).map(x=>({...x,at:x.at-90000000})),null,now)}).reason,'liquidity');
  assert.equal(F.choose(p,[held],{...ctx,now:now+20000}),null);
  assert.equal(F.choose(p,[held],{...ctx,now:now+20000,groups:M.index([held],sales(mon,2000000),null,now)}).cost,mon.price);
});

test('scoped pricing keeps all competitors and comparable sales and matches full decisions',()=>{
  const bike={...item,listingId:'27',itemName:'Bicicleta Comum'};
  const others=[{...item,listingId:'14',itemName:'LEAF STÓNE',price:18000},
    {...item,listingId:'15',itemName:'Earth Stone'},{...mon,listingId:'16',currency:'Gemas'},
    {...item,listingId:'17',price:1},{...item,listingId:'18',lastSeenAt:now-7200000},
    {...item,listingId:'19',auction:true},{...item,listingId:'20',own:true}];
  const offers=[item,...others,mon,bike];
  const history=offers.flatMap(r=>sales(r===bike?{...r,itemName:'Bicicleta Comum #123'}:r,r.price*2));
  const book={own:{rows:[{listingId:'17'}]}},full=M.index(offers,history,book,now);
  for(const rows of [[],[mon],[item],[bike],[item,mon,bike]]){
    const scoped=M.index(offers,history,book,now,rows);
    assert.deepEqual(scoped,new Map(rows.map(r=>[M.group(r),full.get(M.group(r))])));
    assert.deepEqual(F.choose(p,rows,{...env,groups:scoped}),F.choose(p,rows,{...env,groups:full}));
  }
  assert.equal(full.get(M.group(bike)).sales.length,8);
  assert.deepEqual(full.get(M.group(item)).offers.map(r=>r.listingId),['12','14']);
});

test('ranking weighs net gain, turnover and limited time left on an observation',()=>{
  const a={profit:100,liquidity:'médio',lastSeenAt:now};
  assert.ok(F.score({...a,liquidity:'alto'},now)>F.score({...a,profit:110},now));
  assert.ok(F.score({...a,lastSeenAt:now-90000},now)>F.score({...a,profit:110},now));
  assert.ok(F.score({...a,profit:160},now)>F.score({...a,liquidity:'alto',lastSeenAt:now-F.age+1},now));
});
