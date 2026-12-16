'use strict';

// Public prices can select the next read, never a listing, quantity or order.
// No page in this module can reach checkout. All probes borrow the single
// collector clock and give back the same catalog cursor.
globalThis.RotomMarketPriority=(()=>{
  const pos=n=>Number.isSafeInteger(n)&&n>0;
  const normalize=s=>globalThis.RotomGuide.normalize(s);
  const age=120000;
  // The collector inserts history after seven reads, independently of us.
  // A/B = preferred/other Pokémon currency, S = summary, D = detail, K = catalog.
  const slots='SADBAKABASABDAABAASBADABAABA';
  function references(sales,now){
    const buckets=new Map(),out=new Map();
    for(const r of sales){
      if(r.kind!=='item'||r.auction||!r.itemName||!['Coins','Gemas'].includes(r.currency)||
        !pos(r.at)||r.at>=now||now-r.at>7*86400000||!Number.isFinite(r.unitPrice)||r.unitPrice<=0)continue;
      const key=r.currency+'|'+normalize(r.itemName);
      if(!buckets.has(key))buckets.set(key,{prices:[],daily:0});
      const b=buckets.get(key);
      b.prices.push(r.unitPrice);
      if(now-r.at<=86400000)b.daily++;
    }
    for(const [key,b] of buckets)if(b.prices.length>=6){
      b.prices.sort((a,b)=>a-b);
      out.set(key,{low:b.prices[Math.floor((b.prices.length-1)/4)],daily:b.daily});
    }
    return out;
  }
  function create(){
    let priceAfter=0;
    let owner,step,prices,queue,seen,report,swap,loan,turns;
    function reset(id){
      owner=id;step=0;swap=null;loan=false;turns={gold:0,orb:0};
      prices=new Map();queue=new Map();seen=new Map();
      report={summaries:0,items:0,drops:0,details:0,cheap:0,last:0,delay:null};
    }
    reset(null);
    function focus(radar){
      const mode=radar?.marketFocus?.();
      if(!mode?.id){if(owner)reset(null);return null;}
      if(mode.id!==owner)reset(mode.id);
      return mode;
    }
    function record(rows,names,sales,mode,now){
      if(!mode||mode.id!==owner||!Array.isArray(rows)||rows.length>10000)return;
      const ref=references(sales,now),next=new Map(),pending=[];
      for(const r of rows){
        if(!pos(r?.itemId))continue;
        for(const currency of ['gold','orb']){
          const price=r[currency],coin=currency==='gold';
          if(!pos(price))continue;
          const key=currency+'|'+r.itemId;
          next.set(key,price);
          if(coin?price>mode.cap:!mode.gems)continue;
          const before=prices.get(key),old=queue.get(key),last=seen.get(key);
          const name=names.get(r.itemId),market=name&&ref.get((coin?'Coins':'Gemas')+'|'+normalize(name));
          const drop=before>price||!before&&prices.size>0;
          // Unit estimates are only for ordering probes. The full lot must
          // later pass actual turnover, competing asks, fees and wallet checks.
          const gain=market?Math.floor(market.low*.85)-price:0;
          const viable=market?.daily>=2&&gain*100>=price*15;
          if(!drop&&!viable&&old?.price!==price)continue;
          if(!drop&&last?.price===price&&now-last.at<300000)continue;
          if(drop)report.drops++;
          const at=old?.price===price&&now-old.at<age?old.at:now;
          pending.push({key,itemId:r.itemId,currency,price,at,drop:drop||old?.price===price&&old.drop,
            viable,profit:Math.max(0,gain),daily:market?.daily||0,discount:before>price?1-price/before:0});
        }
      }
      if(!next.size){queue.clear();return;}
      prices=next;
      for(const [k,v] of seen)if(now-v.at>=300000||!next.has(k))seen.delete(k);
      // Compare like currencies only. Real Coins take precedence over alerts.
      pending.sort((a,b)=>Number(b.currency==='gold')-Number(a.currency==='gold')||
        Number(b.viable)-Number(a.viable)||Number(b.drop)-Number(a.drop)||a.at-b.at||
        b.profit-a.profit||b.daily-a.daily||b.discount-a.discount||a.itemId-b.itemId);
      queue=new Map(pending.slice(0,24).map(r=>[r.key,r]));
      report.items=rows.length;report.last=now;report.summaries++;
    }
    function select(previous,cursor,radar,now,ids=[]){
      const mode=focus(radar);
      if(!mode||!cursor||cursor.warmup||cursor.probe||cursor.gemReview||cursor.kind==='history-page'||
         previous?.kind==='history-page'||previous?.warmup)return null;
      for(const [key,p] of queue)if(now<p.at||now-p.at>=age||
        (p.currency==='gold'?p.price>mode.cap:!mode.gems))queue.delete(key);
      const probe={probe:true,priorityRead:true,resumeTask:cursor};
      let slot=slots[step];
      step=(step+1)%slots.length;
      // Pull the first detail forward. Return the displaced Pokémon read
      // in the detail slot. Never borrow two consecutive catalog slots.
      if(previous?.summary&&queue.size&&slot!=='D'&&!swap){swap=slot;slot='D';}
      else if(slot==='D'&&swap){slot=swap;swap=null;}
      if(slot==='S')return {...probe,kind:'items-catalog',summary:true};
      if(slot==='K'){
        if(!queue.size||loan){loan=false;return cursor;}
        loan=true;slot='D';
      }
      if(slot==='D'){
        const p=queue.values().next().value;
        if(!p){
          const pick=radar.itemTask?.(ids);
          const {itemId,currency}=typeof pick==='number'?{itemId:pick,currency:'orb'}:pick||{};
          return ids.includes(itemId)&&['gold','orb'].includes(currency)
            ?{...probe,kind:'item-page',itemId,currency}:cursor;
        }
        queue.delete(p.key);seen.set(p.key,{at:now,price:p.price});
        return {...probe,kind:'item-page',itemId:p.itemId,currency:p.currency,signalAt:p.at};
      }
      if(!radar.priority?.()&&!mode.pokemon)return cursor;
      const dual=radar.gems?.(),gemsFirst=dual&&radar.armed?.()&&radar.orderCurrency?.()==='Gemas';
      const currency=dual&&(slot==='A'?gemsFirst:!gemsFirst)?'orb':'gold';
      if(cursor.kind==='pokemon-page'&&cursor.page===0&&cursor.currency===currency)return cursor;
      return {...probe,kind:'pokemon-page',page:0,currency};
    }
    function deferPrice(now){priceAfter=now+300000;}
    function order(task,now=Date.now()){
      if(now<priceAfter||!task?.probe||task.kind!=='pokemon-page'||task.page!==0||task.order)return task;
      return ++turns[task.currency]%4===0?{...task,order:'price'}:task;
    }
    function received(task,now){
      if(task.order==='price')report.cheap++;
      if(task.signalAt&&now>=task.signalAt){
        report.details++;report.delay=now-task.signalAt;
      }
    }
    return {focus,record,select,order,deferPrice,received,reset,metrics:()=>({...report,pending:queue.size})};
  }
  return {create,references};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomMarketPriority;
