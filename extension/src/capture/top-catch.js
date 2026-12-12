'use strict';

const TopCatch = (() => {
  const defaults={reserve:300,limit:100,perTarget:20,buffer:3};
  // Approximate capture tiers for ordinary single-species hunts, national dex 1–493.
  // Derived from remaining evolution steps in the public species tables, 2026-12-12.
  const low=new Set([1,4,7,10,13,16,29,32,41,43,60,63,66,69,74,92,111,116,147,152,155,158,172,173,174,175,179,187,239,240,246,252,255,258,263,265,270,273,280,293,298,304,328,355,363,374,387,390,393,396,403,406,440,443]);
  const mid=new Set([2,5,8,11,14,17,19,21,23,25,27,30,33,35,37,39,42,44,46,48,50,52,54,56,58,61,64,67,70,72,75,77,79,81,84,86,88,90,93,95,96,98,100,102,104,109,112,113,114,117,118,120,123,125,126,129,133,137,138,140,148,153,156,159,161,163,165,167,170,176,177,180,183,188,191,194,204,209,215,216,218,220,223,228,231,236,238,247,253,256,259,261,264,266,268,271,274,276,278,281,283,285,287,290,294,299,300,305,307,309,315,316,318,320,322,325,329,331,333,339,341,343,345,347,349,353,356,360,361,364,366,371,375,388,391,394,397,399,401,404,408,410,412,415,418,420,422,425,427,431,433,434,436,438,439,444,446,447,449,451,453,456,458,459,489]);
  const excluded=new Set([144,145,146,150,151,243,244,245,249,250,251,377,378,379,380,381,382,383,384,385,386,
    480,481,482,483,484,485,486,487,488,489,490,491,492,493]);
  const integer=n=>Number.isSafeInteger(n)&&n>=0;
  function weekAt(now){
    const d=new Date(now-3*3600000);
    d.setUTCDate(d.getUTCDate()-d.getUTCDay());
    return d.toISOString().slice(0,10);
  }
  function settings(raw={}){
    const safe=(k,min,max)=>integer(raw[k])&&raw[k]>=min&&raw[k]<=max?raw[k]:defaults[k];
    return {reserve:safe('reserve',0,999999),limit:safe('limit',1,1000),
      perTarget:safe('perTarget',1,100),buffer:safe('buffer',1,20)};
  }
  function chance(id,c){
    if(!integer(id)||id<1||id>493||excluded.has(id)||!(c.rate>0&&c.rate<255))return null;
    const tier=low.has(id)?0:mid.has(id)?1:2;
    const divisor=c.factors?.[tier]||[2.8669,3.5745,4.4681][tier];
    const p=(c.base||.0075)*c.rate*1.4/divisor;
    return Math.min(c.max||.1,Math.max(c.min||.003,p));
  }
  function newSession(week,stock){
    return {week,spent:0,last:stock,byHunt:{},kills:{},point:null};
  }
  function observeStock(s,stock,hunt){
    if(!integer(stock))return;
    const cost=integer(s.last)?Math.max(0,s.last-stock):0;
    s.last=stock;
    if(!cost)return;
    s.spent+=cost;
    if(hunt)s.byHunt['@'+hunt]=(s.byHunt['@'+hunt]||0)+cost;
  }
  function recordKill(s,hunt,xp,now){
    const k=s.kills['@'+hunt]??={at:0,ms:0,xp:0,n:0};
    const ms=now-k.at;
    if(k.at&&ms>=500&&ms<90000){k.ms+=ms;k.n++;k.xp+=integer(xp)?xp:0;}
    k.at=now;
  }
  function point(s,list,event){
    if(!list||list.week!==event.week||event.week!==s.week||list.ids.includes(event.id)||
      !integer(event.id)||!event.id||!integer(event.score)||event.score<=list.score)return false;
    if(event.score!==list.score+1){list.partial=true;return false;}
    list.ids.push(event.id);list.score=event.score;
    s.point={id:event.id,score:event.score};
    return true;
  }
  // Distribution of balls spent on each successful prefix of the route.
  // A failure at the per-species cap stops the run. No simulated points enter the real score.
  function simulate(rows,budget,goal){
    let prev=new Float64Array(budget+1),expected=0,reach=goal?0:1;
    prev[0]=1;
    for(let i=0;i<Math.min(goal,budget,rows.length);i++){
      const {p,cap}=rows[i],next=new Float64Array(budget+1);
      const tail=(1-p)**cap;
      let mass=0;
      for(let n=i+1;n<=budget;n++){
        const expired=n>cap?prev[n-1-cap]*p*tail:0;
        next[n]=Math.max(0,prev[n-1]*p+next[n-1]*(1-p)-expired);
        mass+=next[n];
      }
      expected+=mass;
      if(i+1===goal)reach=Math.min(1,mass);
      if(mass<1e-12)break;
      prev=next;
    }
    return {expected,reach};
  }
  function plan({now,session:s,config,stock,list,rank,status,catalog}){
    const cfg=settings(config);
    const result={rows:[],budget:integer(stock)?Math.max(0,Math.min(stock-cfg.reserve,cfg.limit-s.spent)):0};
    const pause=reason=>({...result,reason});
    if(s.week!==weekAt(now))return pause('Virada semanal. Inicie outra sessão.');
    if(!list||list.week!==s.week||list.partial||now-list.at>120000)return pause('Aguardando a lista semanal completa.');
    if(!rank||rank.week!==s.week||!integer(rank.cut))return pause('Corte indisponível. Aguardando o 100º colocado.');
    if(now-rank.at>120000)return pause('Ranking desatualizado. Aguardando leitura.');
    result.goal=rank.cut+cfg.buffer;
    result.gap=Math.max(0,result.goal-list.score);
    if(!result.gap)return pause('Meta atingida. Acompanhando o corte.');
    if(!integer(stock))return pause('Aguardando estoque de Ultra.');
    if(!result.budget)return pause('Limite de Ultra ou reserva atingida.');
    if(!catalog?.rate||!status?.level)return pause('Aguardando catálogo e nível do treinador.');
    const seen=new Set(list.ids);
    const best=new Map(),bySpecies=new Map();
    for(const h of catalog.hunts){
      bySpecies.set(h.id,(bySpecies.get(h.id)||0)+(s.byHunt['@'+h.slug]||0));
    }
    for(const h of catalog.hunts){
      const p=chance(h.id,catalog);
      if(!p||p>1||seen.has(h.id)||h.level>status.level||!h.slug)continue;
      const used=bySpecies.get(h.id)||0;
      if(h.slug===status.hunt&&used>=cfg.perTarget)return pause('Limite por alvo atingido sem novo ponto.');
      const cap=Math.min(result.budget,cfg.perTarget-used);
      if(cap<1)continue;
      const probability=1-(1-p)**cap;
      const k=s.kills['@'+h.slug];
      const sampled=k?.n>=3;
      const seconds=sampled?Math.max(1.2,k.ms/k.n/1000):null;
      const xp=sampled?k.xp*3600000/k.ms:0;
      const row={...h,p,cap,probability,seconds,xp};
      if(!best.has(h.id)||best.get(h.id).level>h.level)best.set(h.id,row);
    }
    const rows=[...best.values()];
    // Use comparable speed samples only. The fallback makes no time claim.
    const measured=rows.length>0&&rows.every(r=>r.seconds!=null);
    const score=r=>measured?r.probability/(10+r.seconds*r.probability/r.p):r.p;
    rows.sort((a,b)=>score(b)-score(a)||b.probability-a.probability||b.xp-a.xp||a.level-b.level||a.id-b.id);
    if(!rows.length)return pause('Nenhuma hunt compatível entre as espécies mapeadas.');
    Object.assign(result,{rows,measured,...simulate(rows,result.budget,result.gap)});
    if(status.special||!status.hunt)return pause('Fora de uma hunt comum. Troca suspensa.');
    if(!status.at||now-status.at>10000)return pause('Sem confirmação recente de combate.');
    if(!Number.isFinite(status.areaUntil)||!Number.isFinite(status.combatUntil)||
      Math.max(status.areaUntil,status.combatUntil)>now)return pause('Aguardando liberação de combate e área.');
    result.suggestion=status.hunt===rows[0].slug?'Manter a hunt atual':
      (s.point?.score===list.score?'Após o ponto, iria para ':'Começaria por ')+rows[0].name;
    return result;
  }
  return {weekAt,settings,chance,newSession,observeStock,recordKill,point,simulate,plan};
})();
if(typeof module!=='undefined')module.exports=TopCatch;