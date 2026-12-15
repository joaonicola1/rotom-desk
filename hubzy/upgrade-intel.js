'use strict';

// Advisory only. No order, token, queue or checkout lives in the catalog.
globalThis.RotomUpgradeIntel=(()=>{
  const G=globalThis.RotomGuide??require('../extension/src/guide/engine');
  const U=globalThis.RotomUpgrades??require('../extension/src/guide/upgrades');
  const S=globalThis.RotomSniperCore??require('./sniper-core');
  // This preference belongs to the reader. Never put it in the signed order.
  const wideKey=nick=>'rotom:sniper:wide:v1:'+encodeURIComponent(nick);
  const wideCap=200000000;
  const alertCap=(c,unit)=>c.wide&&unit==='Coins'?Math.max(c.limit,wideCap):S.cap(c,unit);
  const view=c=>({...c,order:null,limit:alertCap(c,'Coins')});
  const extended=(c,r)=>r.currency==='Coins'&&r.price>c.limit&&r.price<=alertCap(c,'Coins');
  function advice(price,report,{blocked=[],risk=false}={}){
    const ref=report?.reference;
    const delta=ref?(price-ref)/ref:null;
    const reliable=ref&&['média','alta'].includes(report.confidence);
    const costly=blocked.includes('limit')||blocked.includes('balance');
    const fails=blocked.some(reason=>reason!=='limit'&&reason!=='balance');
    if(fails)return {grade:'Dispensável',delta};
    if(costly||reliable&&delta>.1)return {grade:'Caro',delta};
    if(!risk&&reliable&&delta<=-.1)return {grade:'Excelente',delta};
    return {grade:'Interessante',delta};
  }
  function overlaps(mon,others){
    return others.filter(p=>p&&p.types.length===mon.types.length&&p.types.every(t=>mon.types.includes(t))).map(p=>p.name);
  }
  const lost=(before,after)=>before.filter(t=>!after.includes(t));
  function slotOrder(a,b){
    return Number(!!a.blocked.length)-Number(!!b.blocked.length)||
      Number(a.blocked.includes('duplicate'))-Number(b.blocked.includes('duplicate'))||
      b.delta-a.delta||a.blocked.length-b.blocked.length;
  }
  // Match on the five species (the Tracker has no individual IDs).
  function evidence(team,rows,now){
    const five=JSON.stringify(team.map(t=>t.name).sort()),damage=new Map();
    let losses=0;
    for(const r of Array.isArray(rows)?rows:[]){
      if(r?.win!==false||!Number.isSafeInteger(r.at)||now<r.at||now-r.at>=604800000||
        !Array.isArray(r.team)||JSON.stringify([...r.team].sort())!==five)continue;
      const entries=Object.entries(r.damage||{}).filter(([name,n])=>G.types.includes(name)&&Number.isSafeInteger(n)&&n>0);
      if(!entries.length)continue;
      losses++;
      for(const [name,n] of entries)damage.set(name,(damage.get(name)||0)+n);
    }
    return {losses,top:[...damage].sort((a,b)=>b[1]-a[1])[0]?.[0]};
  }
  function fit(hit,c,{find,matrix}){
    const old=find(hit.out.name),mon=find(hit.name),rest=c.team.filter(t=>t.id!==hit.out.id).map(t=>find(t.name));
    const factor=(p,i)=>p.types.reduce((n,t)=>n*matrix[i][t],1);
    const weak=[],crowded=[],relief=[];
    for(const [i,name] of G.types.entries()){
      const before=factor(old,i),after=factor(mon,i);
      if(after>=4&&after>before)weak.push(name);
      const count=rest.filter(t=>factor(t,i)>1).length;
      if(count>=2&&after>1&&before<=1)crowded.push(name);
      if(count>=2&&before>1&&after<=1)relief.push(name);
    }
    const {top,losses}=c.evidence||{},i=G.types.indexOf(top);
    const threat=i>=0&&losses>=3?{name:top,losses,before:factor(old,i),after:factor(mon,i)}:null;
    const risks=[];
    if(hit.after&&(hit.after.attack.length<18||hit.after.safe.length<18))risks.push('Cobertura incompleta');
    if(hit.reach<hit.oldReach)risks.push('Alcance menor');
    if(weak.length)risks.push('Recebe 4× de '+weak.join(', '));
    if(crowded.length)risks.push('3 ou mais vulneráveis a '+crowded.join(', '));
    if(overlaps(mon,rest).length)risks.push('Tipos repetidos');
    if(threat&&threat.after>threat.before)risks.push('Piora contra '+top);
    const improves=!!threat&&threat.after<threat.before||relief.length>0;
    return {risks,relief,threat,priority:risks.length?1+risks.length:improves?0:1,
      slot:hit.delta===null?null:100*hit.delta/hit.out.pvp};
  }
  function describe(f){
    const t=f.threat;
    const verdict=f.risks.length>1?'Rever a vaga':'Cautela';
    return [f.risks.length?verdict+' · '+f.risks.join(' · '):'Sem alertas de alcance ou tipos',
      f.relief.length?'Reduz fraqueza coletiva a '+f.relief.join(', '):'',
      t?`${t.name} liderou o dano somado nas ${t.losses} derrotas com dados · ${t.before}× → ${t.after}× na vaga`:''].filter(Boolean).join(' · ');
  }
  const fitOrder=(a,b)=>a.fit.priority-b.fit.priority||S.rank(a,b);
  // A second, read-only shortlist. A lower threshold can never create a lead.
  function near(h){
    return h.blocked.length>0&&h.blocked.every(k=>k==='gain'||k==='attack'||k==='defense')&&
      h.delta>0&&(100*h.delta>=3*h.base||5*h.delta>=h.out.pvp)&&
      h.after.attack.length+h.after.safe.length>=35;
  }
  const major=h=>h.out.pvp>0&&5*h.delta>2*h.out.pvp&&
    (!h.blocked||h.blocked.every(k=>['gain','attack','defense'].includes(k)));
  const forReview=h=>near(h)||major(h);
  const reviewOrder=(a,b)=>Number(major(b))-Number(major(a))||b.after.attack.length+b.after.safe.length-a.after.attack.length-a.after.safe.length||fitOrder(a,b);
  function screen(c,row,env){
    if(row.price>alertCap(c,row.currency)||row.price>S.funds(env,row.currency)||row.pokemon?.level>env.level||
      !(row.observedState==='aberto'||row.retainedUntil&&['retido','retencao'].includes(G.normalize(row.observedState))))return null;
    const all={...view(c),slots:c.team.map(t=>t.id)};
    const options=S.review(all,row,env);
    const extra=extended(c,row);
    const pass=extra&&options.filter(h=>!h.blocked.length).sort(slotOrder)[0];
    if(pass)return {...pass,extended:true,advisory:true};
    return options.filter(forReview).map(h=>({...h,extended:extra,advisory:true,fit:fit(h,c,env)}))
      .sort(reviewOrder)[0]||null;
  }
  function slotAlert(h){
    return major(h)||h.name===h.out.name&&h.blocked.every(k=>k==='gain')&&h.reach>=h.oldReach&&
      h.after.attack.length===18&&h.after.safe.length===18&&
      (h.delta*5>=h.out.pvp||100*h.delta>=3*h.base);
  }
  // Keep the strongest affordable swap per species, currency and slot. This
  // pass has no permissions, timer, recent-offer map or scoring for checkout.
  function archive(c,env,sales){
    const best=new Map(),scope={...view(c),slots:c.team.map(t=>t.id)};
    const minimum=Math.min(...c.team.map(t=>t.pvp));
    const index=U.indexSales(sales,env.now,24*U.TTL);
    function visit(r){
      const age=env.now-r.lastSeenAt,price=r.lastPrice??r.price;
      if(!Number.isSafeInteger(r.lastSeenAt)||age<U.TTL||age>=24*U.TTL||r.kind!=='pokemon'||
        r.own||r.auction||r.observedState!=='aberto'||price>alertCap(c,r.currency)||
        price>S.funds(env,r.currency)||r.pokemon?.level>env.level||U.laterSale(r,index))return;
      const power=env.estimate(r.pokemon);
      if(!(power?.pvp>minimum))return;
      const row={...r,price,at:r.lastSeenAt};
      const h=S.review(scope,row,{...env,estimate:()=>power}).filter(x=>slotAlert(x)||!x.blocked.length)
        .sort(slotOrder)[0];
      if(!h)return;
      const key=[h.currency,h.name,h.out.id].join('|');
      if(!best.has(key)||S.rank(h,best.get(key))<0)best.set(key,{...h,extended:extended(c,row),advisory:true});
    }
    const list=()=>S.units(c).flatMap(unit=>[...best.values()].filter(x=>x.currency===unit)
      .sort((a,b)=>Number(slotAlert(b))-Number(slotAlert(a))||S.rank(a,b)).slice(0,6));
    return {visit,list};
  }
  function liveCache(){
    let data=new WeakMap(),last,context;
    return (c,row,env,wide=false)=>{
      if(env.now-row.at>=S.lifetime||env.now<row.at)return {};
      const key=[env.nick,env.level,env.balance,env.gems,wide].join('|');
      if(last!==c||key!==context){last=c;context=key;data=new WeakMap();}
      if(!data.has(row)){
        let calculated=false,power;
        const local={...env,estimate:p=>{
          if(!calculated){power=env.estimate(p);calculated=true;}
          return power;
        }};
        const lead=S.score(c,row,local),other=lead?null:S.alternative(c,row,local);
        // Avoid computing 5 coverage matrices when even the weakest slot
        // cannot improve. The cached observation is replaced on each page.
        const useful=power?.pvp>0&&c.team.some(t=>t.pvp<power.pvp);
        // Only the original profile above can supply a lead. Extended prices
        // go through review(), even when every other filter would pass.
        const reader={...c,wide};
        const pick=lead||other||!(useful||extended(reader,row))?null:screen(reader,row,local);
        const extra=pick&&pick.blocked.length===0;
        data.set(row,{lead,other:extra?pick:other,review:extra?null:pick});
      }
      return data.get(row);
    };
  }
  function analyze(rows,sales,c,env){
    const {find,matrix,now}=env;
    const good=[],excluded=[];
    if(!c?.enabled||!S.valid(c,env.nick,find))return {good,excluded};
    const current=G.coverage(c.team.map(t=>find(t.name)),matrix);
    const scope={...view(c),slots:env.allSlots?c.team.map(t=>t.id):c.slots};
    const cheapestSlot=Math.min(...c.team.filter(t=>scope.slots.includes(t.id)).map(t=>t.level));
    for(const r of rows){
      if(!Number.isSafeInteger(r?.lastSeenAt)||now-r.lastSeenAt>=U.TTL||U.laterSale(r,sales))continue;
      const row={...r,price:r.lastPrice??r.price,at:r.lastSeenAt};
      const options=S.review(scope,row,env).map(hit=>({...hit,extended:extended(c,row),advisory:extended(c,row)||!c.slots.includes(hit.out.id)}))
        .sort((a,b)=>!a.blocked.length&&!b.blocked.length&&a.advisory!==b.advisory?
          Number(a.advisory)-Number(b.advisory):slotOrder(a,b));
      if(!options.length)continue;
      if(options[0].blocked.length&&env.allSlots){
        const nearOptions=options.filter(forReview);
        if(nearOptions.length){
          const candidate=nearOptions.map(h=>({...h,fit:fit(h,c,env)})).sort(reviewOrder)[0];
          const index=options.findIndex(h=>h.out.id===candidate.out.id);
          options.unshift(...options.splice(index,1));
        }
      }
      const [best,...others]=options;
      // Keep positive alternatives (even below the gain target), and flag
      // unscorable high-level listings the user could reasonably investigate.
      if(best.delta===null?row.pokemon.level<cheapestSlot||row.price>S.funds(env,row.currency):best.delta<=0)continue;
      const blocked=[...best.blocked];
      if(row.observedState!=='aberto'&&!(['retido','retencao'].includes(G.normalize(row.observedState))&&row.retainedUntil))
        blocked.push('state');
      const duplicateTypes=overlaps(find(best.name),c.team.filter(t=>t.id!==best.out.id).map(t=>find(t.name)));
      const item={...best,blocked,others,duplicateTypes,fit:fit(best,c,env),
        minus:lost(current.attack,best.after.attack),unsafe:lost(current.safe,best.after.safe)};
      (blocked.length?excluded:good).push(item);
    }
    const stale=h=>Number(now-h.at>=S.lifetime);
    good.sort((a,b)=>stale(a)-stale(b)||fitOrder(a,b));
    excluded.sort((a,b)=>Number(a.blocked.includes('balance'))-Number(b.blocked.includes('balance'))||
      Number(a.blocked.includes('limit'))-Number(b.blocked.includes('limit'))||b.delta-a.delta||b.at-a.at);
    return {good,excluded};
  }
  return {wideKey,wideCap,alertCap,major,forReview,slotAlert,archive,analyze,overlaps,advice,fit,describe,fitOrder,evidence,near,liveCache};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomUpgradeIntel;
