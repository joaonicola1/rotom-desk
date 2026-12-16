'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const F=require('../hubzy/fair-core'),M=require('../hubzy/market-book');
const source=fs.readFileSync(require.resolve('../hubzy/fair.js'),'utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const item=(id,name='Leaf Stone')=>({listingId:String(id),kind:'item',itemName:name,itemId:id,
  price:10000,quantity:7,quantityKnown:true,currency:'Coins',observedState:'aberto'});

// Exercise the actual panel with a controlled clock, real valuations and a
// fake checkout. No game client or network. The 1s watchdog never fires.
async function setup(){
  let now=1797196354724,seq=0,watch;
  const nick='Teste',key=F.key(nick),timers=new Map(),offers=new Map();
  const data={[key]:F.initial(nick,2,'all','grant',now-1000)};
  const s={free:true,priority:false,denied:0,opened:[],sent:[],reads:0,
    now:()=>now,wallet:()=>data[key],timers};
  const sandbox={
    RotomFair:F,RotomBook:M,RotomMoves:{},Date:{now:s.now},performance:{now:s.now},
    setTimeout(fn,ms){timers.set(++seq,{at:now+ms,fn});return seq;},
    clearTimeout(id){timers.delete(id);},setInterval(){},
    document:{hidden:false,getElementById:id=>id==='desafio-humano'&&s.challenge,
      querySelector:()=>s.free?null:{classList:{contains:()=>s.free}}},
    MutationObserver:class{constructor(fn){watch=fn;} observe(){} disconnect(){watch=null;}},
    chrome:{storage:{onChanged:{addListener(){}}}},window:{addEventListener(){}},
    navigator:{onLine:true,locks:{request:(_,fn)=>fn()}},
    RotomBuyDOM:{account:()=>nick,balance:()=>90000000},
    RotomBuyer:{priority:()=>s.priority,canReserve:()=>!s.restock,async exclusive(_,fn){
      if(s.denied){s.denied--;return;}
      await s.beforeLock?.();
      await fn(()=>true);
    }},
    RotomSniperDOM:{taken:()=>false,trainer:()=>1430,free:()=>s.free,operation:valid=>({
      valid,release:()=>true,async prepareItem(h){
        s.opened.push(h.listingId);
        await s.prepare?.();
        return {plan:{units:h.quantity,total:h.cost,currency:'Coins'}};
      },
      submitItem(h){s.sent.push(h.listingId);return true;}
    })}
  };
  vm.runInNewContext(source,sandbox);
  const panel=sandbox.RotomFairPanel.create({
    db:{async get(keys){return Object.fromEntries([keys].flat().map(k=>[k,data[k]]));},
      async set(patch){Object.assign(data,patch);}},
    collector:{status:()=>({enabled:true,history:{enabled:true}})},paused:()=>!!s.paused,badge(){},
    async readMarket(){
      s.reads++;
      const list=[...offers.values()];
      return [list,list.flatMap(r=>Array.from({length:8},(_,i)=>({...r,saleId:r.listingId+'-'+i,
        unitPrice:s.unitPrice??20000,at:now-(i+1)*120000})))];
    }
  });
  s.see=async(...rows)=>{
    for(const r of rows){
      const current={...r,lastSeenAt:now};
      offers.set(r.listingId,current);
      data['feira-lab:global:v1:listing:'+r.listingId]=current;
    }
    panel.observe(rows,{currency:'Coins'});
    await flush();
  };
  s.close=()=>{s.free=true;watch?.();};
  s.advance=async ms=>{
    const end=now+ms;
    for(let guard=0;guard<100;guard++){
      const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!next||next[1].at>end){now=end;return;}
      timers.delete(next[0]);now=next[1].at;next[1].fn();await flush();
    }
    assert.fail('Unbounded retry loop');
  };
  await flush();
  return s;
}

test('a human verification prompt clears the queue and only a fresh observation can restart it',async()=>{
  const s=await setup();
  s.free=false;
  await s.see(item(1));
  s.challenge=true;s.close();await s.advance(500);
  await s.see(item(2));
  s.challenge=false;await s.advance(500);
  assert.deepEqual(s.opened,[]);
  assert.equal(F.available(s.wallet(),'Teste'),5000000);
  await s.see(item(3,'Water Stone'));
  assert.deepEqual(s.sent,['3']);
});

test('temporary lock denial does not consume the offer or debit, then retries once with fresh prices',async()=>{
  const s=await setup();
  s.denied=1;await s.see(item(1));
  assert.equal(s.wallet().orders.length,0);assert.equal(s.timers.size,1);
  await s.advance(79);assert.deepEqual(s.opened,[]);
  await s.advance(1);assert.deepEqual(s.sent,['1']);assert.equal(s.reads,2);
  await s.see(item(1));await s.advance(1000);
  assert.equal(s.wallet().orders.length,1);assert.equal(s.timers.size,0);
  const cheaper=await setup();
  cheaper.denied=1;await cheaper.see(item(1));cheaper.unitPrice=10000;
  await cheaper.advance(80);
  assert.deepEqual(cheaper.opened,[]);assert.equal(cheaper.reads,2);
});

test('release, PvP priority and closing the modal use one timer and never check out early',async()=>{
  const s=await setup();
  s.priority=true;
  await s.see({...item(1),retainedUntil:s.now()+45});
  await s.advance(44);assert.deepEqual(s.opened,[]);
  await s.advance(1);assert.equal(s.reads,1);assert.equal(s.timers.size,1);
  s.priority=false;s.free=false;
  await s.advance(80);assert.equal(s.reads,1);assert.deepEqual(s.opened,[]);
  s.close();await s.advance(0);assert.deepEqual(s.sent,['1']);
  assert.equal(s.timers.size,0);
});

test('a busy restock avoids repeated price scans, then releases the lot to the fair',async()=>{
  const s=await setup();
  s.restock=true;await s.see(item(1));await s.advance(240);
  assert.equal(s.reads,0);assert.deepEqual(s.opened,[]);
  s.restock=false;await s.advance(320);
  assert.equal(s.reads,1);assert.deepEqual(s.sent,['1']);
});

test('a second arrival drains after the first wallet write, never concurrently',async()=>{
  const s=await setup();
  let finish;
  s.prepare=()=>new Promise(resolve=>{finish=resolve;});
  await s.see(item(1));await s.see(item(2,'Water Stone'));
  assert.deepEqual(s.opened,['1']);assert.equal(s.timers.size,0);
  s.prepare=null;finish();await flush();await s.advance(0);
  assert.deepEqual(s.sent,['1','2']);assert.equal(F.available(s.wallet(),'Teste'),4860000);
  assert.equal(s.timers.size,0);
});

test('replacement during lock acquisition invalidates the candidate before opening the RMT',async()=>{
  const s=await setup();
  s.beforeLock=async()=>{await s.see({...item(1),price:2000000});};
  await s.see(item(1));await flush();await s.advance(500);
  assert.deepEqual(s.opened,[]);assert.equal(s.timers.size,0);
});

test('paused and expired queues never resume after the screen becomes available',async()=>{
  for(const paused of [true,false]){
    const s=await setup();
    s.free=false;await s.see(item(1));s.paused=paused;
    for(let i=0;i<12;i++)await s.advance(10000);
    s.paused=false;s.close();await s.advance(500);
    assert.equal(s.timers.size,0);assert.deepEqual(s.opened,[]);assert.equal(s.reads,0);
  }
});

test('a held lot opens 1.5 s early but reprices and reserves only on release',async()=>{
  const s=await setup(),release=s.now()+5000;
  await s.see({...item(1),retainedUntil:release});
  await s.advance(3499);assert.deepEqual(s.opened,[]);
  await s.advance(1);assert.deepEqual(s.opened,['1']);
  await s.advance(1499);assert.deepEqual(s.sent,[]);assert.equal(s.wallet().orders.length,0);
  await s.advance(1);assert.deepEqual(s.sent,['1']);assert.equal(s.reads,3);
  const [o]=s.wallet().orders;
  assert.equal(o.openedAt,release-1500);assert.equal(o.detectedAt,release-5000);
  assert.equal(o.at,release);assert.equal(o.sentAt,release);assert.equal(o.analysisMs,0);
  await s.advance(10000);assert.equal(s.wallet().orders.length,1);
});

test('a change during preopening cancels without a debit, send or repeat',async()=>{
  for(const change of [s=>s.unitPrice=11000,s=>s.priority=true,s=>s.paused=true,
    s=>s.wallet().enabled=false,s=>s.see({...item(1),price:2000})]){
    const s=await setup(),held={...item(1),retainedUntil:s.now()+4000};
    await s.see(held);await s.advance(2500);assert.deepEqual(s.opened,['1']);
    await change(s);await s.advance(1500);
    s.priority=false;s.paused=false;await s.see(held);await s.advance(500);
    assert.deepEqual(s.sent,[]);assert.deepEqual(s.opened,['1']);
    assert.equal(s.wallet().orders.length,0);
  }
});

test('competing releases prefer greater net profit and do not open a low-margin lot early',async()=>{
  const s=await setup(),held={retainedUntil:s.now()+5000};
  await s.see({...item(1),...held},{...item(2,'Water Stone'),...held,price:5000},
    {...item(3,'Metal Stone'),...held,price:19000});
  await s.advance(3500);assert.deepEqual(s.opened,['2']);
  await s.advance(1500);assert.deepEqual(s.sent,['2','1']);
  assert.deepEqual(s.opened,['2','1']);
});
