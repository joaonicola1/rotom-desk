'use strict';

const TopCatch = (() => {
  const defaults={reserve:300,limit:100,perTarget:20,buffer:3};
  // Approximate capture tiers for ordinary single-species hunts, national dex 1–1025.
  // Derived from remaining evolution steps in the public species tables, 2026-12-12.
  const low=new Set([1,4,7,10,13,16,29,32,41,43,60,63,66,69,74,92,111,116,147,152,155,158,172,173,174,175,179,187,239,240,246,252,255,258,263,265,270,273,280,293,298,304,328,355,363,374,387,390,393,396,403,406,440,443,
    495,498,501,506,519,524,532,535,540,543,551,574,577,582,599,602,607,610,624,633,650,653,656,661,664,669,679,704,722,725,728,731,736,761,782,789,810,813,816,821,824,837,856,859,885,906,909,912,921,928,932,957,996]);
  const mid=new Set([2,5,8,11,14,17,19,21,23,25,27,30,33,35,37,39,42,44,46,48,50,52,54,56,58,61,64,67,70,72,75,77,79,81,84,86,88,90,93,95,96,98,100,102,104,109,112,113,114,117,118,120,123,125,126,129,133,137,138,140,148,153,156,159,161,163,165,167,170,176,177,180,183,188,191,194,204,209,215,216,218,220,223,228,231,236,238,247,253,256,259,261,264,266,268,271,274,276,278,281,283,285,287,290,294,299,300,305,307,309,315,316,318,320,322,325,329,331,333,339,341,343,345,347,349,353,356,360,361,364,366,371,375,388,391,394,397,399,401,404,408,410,412,415,418,420,422,425,427,431,433,434,436,438,439,444,446,447,449,451,453,456,458,459,489,
    496,499,502,504,507,509,511,513,515,517,520,522,525,527,529,533,536,541,544,546,548,550,552,554,557,559,562,564,566,568,570,572,575,578,580,583,585,588,590,592,595,597,600,603,605,608,611,613,616,619,622,625,627,629,634,636,651,654,657,659,662,665,667,670,672,674,677,680,682,684,686,688,690,692,694,696,698,705,708,710,712,714,723,726,729,732,734,737,739,742,744,747,749,751,753,755,757,759,762,767,769,772,783,790,803,811,814,817,819,822,825,827,829,831,833,835,838,840,843,846,848,850,852,854,857,860,868,872,878,884,886,891,907,910,913,915,917,919,922,924,926,929,933,935,938,940,942,944,946,948,951,953,955,958,960,963,965,969,971,974,997,999,1011,1012]);
  const excluded=new Set([144,145,146,150,151,243,244,245,249,250,251,377,378,379,380,381,382,383,384,385,386,
    480,481,482,483,484,485,486,487,488,489,490,491,492,493,
    494,638,639,640,641,642,643,644,645,646,647,648,649,716,717,718,719,720,721,772,773,785,786,787,788,789,790,791,792,793,794,795,796,797,798,799,800,801,802,803,804,805,806,807,808,809,888,889,890,891,892,893,894,895,896,897,898,905,1001,1002,1003,1004,1007,1008,1014,1015,1016,1017,1020,1021,1022,1023,1024,1025]);
  const integer=n=>Number.isSafeInteger(n)&&n>=0;
  function weekAt(now){
    const d=new Date(now-3*3600000);
    d.setUTCDate(d.getUTCDate()-d.getUTCDay());
    return d.toISOString().slice(0,10);
  }
  const goals=Object.freeze([10,25,50,100,150,200,300,400,600]);
  const minLevel=id=>id<=151?1:id<=251?200:id<=386?500:id<=493?1000:
    id<=649?5000:id<=721?10000:id<=809?25000:id<=905?40000:75000;
  function settings(raw={}){
    const safe=(k,min,max)=>integer(raw[k])&&raw[k]>=min&&raw[k]<=max?raw[k]:defaults[k];
    return {goal:goals.includes(raw.goal)?raw.goal:null,practice:raw.practice===true,reserve:safe('reserve',0,999999),limit:safe('limit',1,1000),
      perTarget:safe('perTarget',1,100),buffer:safe('buffer',1,20)};
  }
  function chance(id,c){
    if(!integer(id)||id<1||id>1025||excluded.has(id)||!(c.rate>0&&c.rate<255))return null;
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
  // Repeatable scenarios. A cap advances the route even after a miss.
  // The time horizon is applied only after a measured cadence is available.
  function forecast(rows,budget,gap,now,session){
    const speeds=Object.values(session.kills).filter(k=>k.n>=3&&k.ms>0&&k.at>0&&now>=k.at&&now-k.at<1800000)
      .map(k=>Math.max(1.3,k.ms/k.n/1000)).sort((a,b)=>a-b);
    const base=speeds[Math.floor(speeds.length/2)];
    const deadline=(Date.parse(session.week+'T00:00:00-03:00')+604800000-now)/1000;
    const horizon=base?Math.max(0,deadline):Infinity;
    let seed=871623,total=0,spent=0,times=[];
    const trials=768;
    const sample=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)+.5)/4294967296;
    const route=rows.map(r=>({cap:r.cap,den:Math.log1p(-r.p),seconds:base?Math.max(1.3,r.seconds||base):0}));
    for(let i=0;i<trials;i++){
      let n=0,points=0,elapsed=0;
      for(const r of route){
        if(n>=budget||points>=gap)break;
        const max=Math.min(budget-n,r.cap,base?Math.floor((horizon-elapsed-10)/r.seconds):Infinity);
        if(max<=0)break;
        const need=Math.max(1,Math.ceil(Math.log1p(-sample())/r.den));
        const use=Math.min(need,max);
        elapsed+=10+use*r.seconds;
        n+=use;
        if(need<=use)points++;
      }
      if(points>=gap)times.push(elapsed);
      spent+=n;total+=points;
    }
    times.sort((a,b)=>a-b);
    return {expected:total/trials,reach:times.length/trials,meanCost:spent/trials,
      timed:!!base,median:base&&times.length?times[Math.floor(times.length/2)]:null};
  }
  function plan({now,session:s,config,stock,list,rank,status,catalog,routeOnly=false}){
    const cfg=settings(config);
    const result={rows:[],budget:cfg.practice?Math.max(0,cfg.limit-s.spent):integer(stock)?Math.max(0,Math.min(stock-cfg.reserve,cfg.limit-s.spent)):0};
    const pause=reason=>({...result,reason});
    if(s.week!==weekAt(now))return pause('Virada semanal. Inicie outra sessão.');
    if(!list||list.week!==s.week||list.partial||now-list.at>120000)return pause('Aguardando a lista semanal completa.');
    if(!cfg.goal&&(!rank||rank.week!==s.week||!integer(rank.cut)))return pause('Corte indisponível. Aguardando o 100º colocado.');
    if(!cfg.goal&&now-rank.at>120000)return pause('Ranking desatualizado. Aguardando leitura.');
    result.goal=cfg.goal??rank.cut+cfg.buffer;
    result.gap=Math.max(0,result.goal-list.score);
    if(!result.gap)return pause(cfg.goal?'Meta atingida. Escolha a próxima meta.':'Meta atingida. Acompanhando o corte.');
    if(!cfg.practice&&!integer(stock))return pause('Aguardando estoque de Ultra.');
    if(!result.budget)return pause('Limite de Ultra ou reserva atingida.');
    if(!catalog?.rate||!status?.level)return pause('Aguardando catálogo e nível do treinador.');
    const seen=new Set(list.ids);
    const best=new Map(),bySpecies=new Map();
    for(const h of catalog.hunts){
      bySpecies.set(h.id,(bySpecies.get(h.id)||0)+(s.byHunt['@'+h.slug]||0));
    }
    for(const h of catalog.hunts){
      const p=chance(h.id,catalog);
      if(!p||p>1||seen.has(h.id)||Math.max(h.level,minLevel(h.id))>status.level||!h.slug)continue;
      const used=bySpecies.get(h.id)||0;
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
    Object.assign(result,{rows,measured});
    if(!routeOnly)Object.assign(result,forecast(rows,result.budget,result.gap,now,s));
    if(status.special||!status.hunt)return pause('Fora de uma hunt comum. Troca suspensa.');
    if(!status.at||now-status.at>10000)return pause('Sem confirmação recente de combate.');
    if(!Number.isFinite(status.areaUntil)||!Number.isFinite(status.combatUntil)||
      Math.max(status.areaUntil,status.combatUntil)>now)return pause('Aguardando liberação de combate e área.');
    result.suggestion=status.hunt===rows[0].slug?'Manter a hunt atual':
      (s.point?.score===list.score?'Após o ponto, iria para ':'Começaria por ')+rows[0].name;
    return result;
  }
  return {goals,forecast,weekAt,settings,chance,newSession,observeStock,recordKill,point,plan};
})();
if(typeof module!=='undefined')module.exports=TopCatch;