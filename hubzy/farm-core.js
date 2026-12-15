'use strict';

// An observation spans two consecutive wild knockouts. Never join intervals
// across a reconnect, trainer, bonus, bike or area change.
globalThis.RotomFarm=(()=>{
  const G=globalThis.RotomGuide??require('../extension/src/guide/engine');
  const V=globalThis.RotomValuation??require('../extension/src/guide/valuation');
  const goals={net:'Coins líquidos',xp:'XP do treinador',mon:'XP do Pokémon',caught:'Capturas',kills:'Abates'};
  const bikes={none:'A pé',comum:'Bike comum',incomum:'Bike incomum',rara:'Bike rara',mitica:'Bike mítica',
    lendaria:'Bike lendária',unknown:'Bike não verificada'};
  const key=nick=>'rotom:farm:v1:'+encodeURIComponent(nick);
  const ttl=7*86400000;
  const safe=n=>Number.isSafeInteger(n)&&n>=0;
  const line=s=>typeof s==='string'&&s.length>0&&s.length<=96;
  const tag=r=>JSON.stringify([r.slug,r.level,r.bonus,r.bike,!!r.incomplete]);
  const context=r=>JSON.stringify([r.bonus,r.bike,!!r.incomplete]);
  const valid=r=>r&&line(r.slug)&&line(r.name)&&safe(r.level)&&Object.hasOwn(bikes,r.bike)&&
    (r.bonus===null||Array.isArray(r.bonus)&&r.bonus.length===3&&r.bonus.every(safe));
  const totalKeys=['xp','mon','gold','cost','unknown','caught','auto','shiny','bola','cura','revive','kills','ms'];
  const zero=()=>({...Object.fromEntries(totalKeys.map(k=>[k,0])),drops:[],kept:[]});
  function load(data,now){
    const entries=Array.isArray(data?.entries)?data.entries.filter(r=>valid(r)&&safe(r.at)&&r.at<=now&&now-r.at<ttl&&
      totalKeys.every(k=>safe(r[k]))&&r.ms>0&&Array.isArray(r.drops)&&Array.isArray(r.kept)).slice(0,96):[];
    // Keep sessions with missing purchase prices visible without suppressing
    // all future net measurements for the same hunt after a reconnect.
    return {entries:entries.map(r=>r.unknown?{...r,incomplete:true}:r),
      paused:data?.paused===true,goal:Object.hasOwn(goals,data?.goal)?data.goal:'net'};
  }
  function add(bucket,d){
    for(const k of totalKeys)bucket[k]+=d[k];
    for(const x of d.drops){
      const prior=bucket.drops.find(y=>x.name===y.name);
      if(prior)prior.qty+=x.qty;
      else if(bucket.drops.length<64)bucket.drops.push({...x});
    }
    bucket.kept=[...d.kept,...bucket.kept].slice(0,24);
  }
  function project(p){
    if(!line(p?.species)||!safe(p.level)||!p.level||!safe(p.power)||p.power<1||p.power>5||
       !Number.isFinite(p.quality)||p.quality<=0||typeof p.shiny!=='boolean'||!G.validIVs(p))return null;
    if(!p.shiny&&p.power!==5&&!(p.level>=50&&p.note>=3.5))return null;
    return {species:p.species,level:p.level,power:p.power,quality:p.quality,shiny:p.shiny,ivTotal:p.ivTotal,
      note:Number.isFinite(p.note)?p.note:null,individualIVs:Object.fromEntries(G.ivStats.map(k=>[k,p.individualIVs[k]])),
      refinement:0,zMove:false,aoeTm:false};
  }
  // One rolling slot per hour. Only the current hour is rewritten on a kill.
  // Never derive minutes from the pre-2.7 daily aggregates.
  const hour=3600000,minute=60000;
  const hourKey=(nick,at)=>'rotom:farm:minutes:v1:'+encodeURIComponent(nick)+':'+Math.floor(at/hour)%169;
  function hourKeys(nick,from,to){
    const keys=[];
    for(let at=Math.floor(from/hour)*hour;at<to&&keys.length<169;at+=hour)keys.push(hourKey(nick,at));
    return keys;
  }
  function recordMinute(rows,r,d){
    const {name,slug,level,bonus,bike,at}=r;
    if(!Array.isArray(rows)||Math.floor(rows[0]?.at/hour)!==Math.floor(at/hour))rows=[];
    const prior=rows[0];
    const same=prior&&Math.floor(at/minute)===Math.floor(prior.at/minute)&&tag(prior)===tag(r);
    const row=same?prior:{name,slug,level,bonus,bike,first:at,...zero()};
    row.at=at;add(row,{...d,kept:[]});
    if(!same)rows.unshift(row);
    return rows.slice(0,360);
  }
  function track(onInterval,onKill){
    let prev=null,pending=zero();
    function stop(){prev=null;pending=zero();}
    function read(book,r,nick,now){
      if(!valid(r)||!nick||r.nick!==nick||book.paused||!safe(r.at)||r.at>now||now-r.at>10000||!r.fact){stop();return false;}
      const f=r.fact;
      if(prev&&(prev.nick!==r.nick||tag(prev)!==tag(r)||r.at<prev.at||r.at-prev.at>90000))stop();
      if(f.type==='kill'){
        if(![f.xp,f.mon,f.gold].every(safe)||!Array.isArray(f.drops)){stop();return false;}
        onKill?.(r);
      }
      if(!prev){if(f.type==='kill')prev=r;return false;}
      if(f.type==='use'&&['bola','cura','revive'].includes(f.kind)){
        pending[f.kind]++;
        if(!safe(f.cost)||!f.cost)pending.unknown++;
        else pending.cost+=f.cost;
      }else if(f.type==='catch'){
        pending.caught++;if(f.shiny)pending.shiny++;
        if(f.auto)pending.auto++;
        else{
          const p=project(f.pokemon);
          if(p&&pending.kept.length<24)pending.kept.push(p);
        }
      }else if(f.type==='kill'){
        pending.kills++;pending.xp+=f.xp;pending.mon+=f.mon;pending.gold+=f.gold;
        for(const d of f.drops)if(line(d?.name)&&safe(d.qty)&&d.qty>0)pending.drops.push({name:d.name,qty:d.qty});
        pending.ms=r.at-prev.at;
        if(!pending.ms)return false;
        const {name,slug,level,bonus,bike,at}=r;
        const day=Math.floor((at-10800000)/86400000);
        const row=book.entries.find(s=>s.day===day&&tag(s)===tag(r))||{name,slug,level,bonus,bike,day,...zero()};
        row.at=at;add(row,pending);
        book.entries=[row,...book.entries.filter(s=>s!==row&&at-s.at<ttl)].slice(0,96);
        onInterval?.(r,pending);
        prev=r;pending=zero();
        return true;
      }
      return false;
    }
    return {read,stop};
  }
  const rate=(r,k)=>!r.ms||k==='net'&&r.unknown?null:(k==='net'?r.gold-r.cost:r[k])*3600000/r.ms;
  function totals(entries,now){
    const by=new Map();
    for(const r of entries){
      if(now-r.at>=ttl||now<r.at)continue;
      const id=tag(r);
      if(!by.has(id))by.set(id,{...r,...zero()});
      const sum=by.get(id);sum.at=Math.max(sum.at,r.at);add(sum,r);
    }
    return [...by.values()].sort((a,b)=>b.at-a.at);
  }
  const ready=r=>r.ms>=300000&&r.kills>=20;
  function rank(rows,ref,goal){
    const ordered=rows.filter(r=>context(r)===context(ref)&&ready(r)&&rate(r,goal)!==null)
      .sort((a,b)=>rate(b,goal)-rate(a,goal));
    const winner=ordered.length>=2&&ref.bike!=='unknown'&&rate(ordered[0],goal)>rate(ordered[1],goal)?ordered[0]:null;
    return {ordered,winner};
  }
  // Compare rates under like conditions. A metric with no observations in
  // any hunt (e.g. no captures) cannot decide the ranking.
  function optimize(rows,ref){
    const eligible=rows.filter(r=>context(r)===context(ref)&&ready(r)&&!r.unknown&&r.bike!=='unknown');
    if(!ready(ref)||eligible.length<2)return [];
    const scores=eligible.map(row=>({row,score:0,rates:{
      xp:rate(row,'xp'),net:rate(row,'net'),caught:rate(row,'caught'),
      drops:row.drops.reduce((sum,d)=>sum+d.qty,0)*3600000/row.ms
    }}));
    let used=0;
    for(const key of ['xp','net','caught','drops']){
      const scale=Math.max(...scores.map(s=>Math.abs(s.rates[key])));
      if(!scale)continue;
      for(const s of scores)s.score+=s.rates[key]/scale;
      used++;
    }
    for(const s of scores)s.score=used?Math.round(100*s.score/used):0;
    return scores.sort((a,b)=>b.score-a.score||b.row.ms-a.row.ms);
  }
  function value(row,sales,now){
    const results=[];
    const quotes=[...row.drops.map(d=>({kind:'item',name:d.name,quantity:d.qty})),
      ...row.kept.map(p=>({...p,kind:'pokemon',name:p.species,quantity:1}))];
    for(const q of quotes){
      const report=V.evaluate(q,sales,[],now);
      const money={};
      for(const c of ['Coins','Gemas']){
        const v=report[c];
        if(c==='Coins'&&q.shiny||!v.prices||!['alta','média'].includes(v.confidence))continue;
        const est=V.proceeds({kind:q.kind,currency:c,quantity:q.quantity,price:v.prices[1],days:1});
        if(est)money[c]={net:est.liquid,count:v.count,pension:est.pension};
      }
      results.push({name:q.name,quantity:q.quantity,money});
    }
    return results;
  }
  return {key,load,track,rate,tag,context,ready,rank,optimize,totals,value,goals,bikes,hourKey,hourKeys,recordMinute};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomFarm;
