'use strict';

// One local book per trainer. The UI and the opt-in MCP use the same projection.
globalThis.RotomAccount=(()=>{
  const P=typeof PvpMetrics!=='undefined'?PvpMetrics:require('../extension/src/pvp/metrics');
  const F=globalThis.RotomFarm??require('./farm-core');
  const S=globalThis.RotomSniperCore??require('./sniper-core');
  const B=globalThis.RotomBook??require('./market-book');
  const hour=3600000;
  const key=nick=>'rotom:account:v1:'+encodeURIComponent(nick);
  const keys=(nick,now)=>[key(nick),B.key(nick),S.key(nick),S.alertsKey(nick),F.key(nick),
    'pvp-top2000-tracker:'+encodeURIComponent(nick.toLocaleLowerCase())+':'+P.weekStart(now)];
  const nat=n=>Number.isSafeInteger(n)&&n>=0?n:null;
  const label=s=>typeof s==='string'?s.slice(0,96):'';
  const list=x=>Array.isArray(x)?x:[];
  const groups=['Equipe','Depósito','Mochila','Consumo'];
  const unit=x=>x==='Coins'||x==='Gemas';
  const wallet=r=>({at:nat(r.at),coins:nat(r.coins),gems:nat(r.gems),level:nat(r.level)});
  const fighter=t=>({name:label(t.name),level:nat(t.level),pvp:nat(t.pvp)});
  const stock=x=>({name:label(x.name),stock:nat(x.stock),level:nat(x.level),shiny:x.shiny===true});
  function record(old,{at,coins,gems,level,items=[],team,share,strategy}){
    const book={share:share??(old?.share===true),balances:[],groups:{},teams:[]};
    // A legacy opt-in does not cover collection plans or tournament entries.
    book.strategy=book.share===true&&(strategy??(old?.share===true&&old?.strategy===true));
    const fresh=t=>nat(t)&&t<=at&&at-t<168*hour;
    book.balances=list(old?.balances).filter(r=>fresh(r.at)).slice(-168);
    if(nat(coins)!==null&&nat(gems)!==null){
      const last=book.balances.at(-1);
      if(last&&Math.floor(last.at/hour)===Math.floor(at/hour))book.balances.pop();
      book.balances.push(wallet({at,coins,gems,level}));
      book.balances=book.balances.slice(-168);
    }
    for(const source of groups){
      const rows=items.filter(x=>x.source===source&&label(x.name)).slice(0,120).map(stock);
      const prev=old?.groups?.[source];
      if(rows.length)book.groups[source]={at,rows};
      else if(fresh(prev?.at))book.groups[source]=prev;
    }
    // Only an explicit full board read starts a window. Never backfill
    // old matches from a previously saved sniper configuration.
    book.teams=list(old?.teams).filter(t=>fresh(t.seen)).slice(-32);
    if(team?.length===5){
      const sig=S.signature(team),last=book.teams.at(-1);
      const from=last?.sig===sig?last.from:at;
      if(last?.sig===sig)book.teams.pop();
      book.teams.push({from,seen:at,sig,team:team.map(fighter)});
      book.teams=book.teams.slice(-32);
    }
    return book;
  }
  function performance(teams,tracker,now){
    const matches=P.normalizeMatches(tracker?.matches);
    const windows=teams.map((t,i)=>{
      const end=teams[i+1]?.from??Infinity;
      const games=matches.filter(m=>m.at>=t.from&&m.at<end&&m.at<=now);
      const fighters=list(t.team).slice(0,5).map(fighter);
      const wins=games.filter(m=>m.win).length;
      return {from:nat(t.from),seen:nat(t.seen),team:fighters,power:S.total(fighters),
        wins,losses:games.length-wins,pr:games.reduce((sum,m)=>sum+m.delta,0)};
    }).reverse();
    return {estimated:true,week:P.weekStart(now),fetchedAt:nat(tracker?.fetchedAt),
      gaps:list(tracker?.gaps).length,windows};
  }
  function report(data,nick,now){
    const [raw,market,config,alerts,farm,tracker]=keys(nick,now).map(k=>data[k]);
    const book=record(raw,{at:now});
    const balances=book.balances.map(wallet);
    const inventory=Object.entries(book.groups).map(([source,g])=>({
      source,at:g.at,rows:list(g.rows).slice(0,120).map(stock)
    }));
    const listings=list(market?.own?.rows).filter(r=>unit(r.currency)).slice(0,500).map(r=>({
      name:label(r.name),quantity:nat(r.quantity),price:nat(r.price),currency:r.currency
    }));
    const assets={balances,inventory,listings,listedAt:nat(market?.at),partial:true};
    const pvp=performance(book.teams,tracker,now);
    const active=config?.nick===nick&&config.enabled===true&&Array.isArray(config.team)&&Array.isArray(config.slots);
    const sniper={enabled:active,coins:active?nat(config.limit):null,gems:active?nat(config.gemLimit):null,
      gain:active?nat(config.gain):null,armed:active&&S.armed(config),
      priority:active?config.team.filter(t=>config.slots.includes(t.id)).map(t=>label(t.name)):[],
      aligned:active&&book.teams.length>0?S.signature(config.team)===book.teams.at(-1).sig:null,
      alerts:list(alerts).filter(a=>unit(a.currency)).slice(0,40).map(a=>({
        name:label(a.name),level:nat(a.level),slot:label(a.slot),price:nat(a.price),currency:a.currency,
        delta:nat(a.delta),base:nat(a.base),at:nat(a.at),advisory:a.advisory===true
      }))};
    const log=F.load(farm,now),rows=F.totals(log.entries,now);
    const ranking=rows.length?F.optimize(rows,rows[0]):[];
    const hunts=rows.slice(0,12).map(r=>({
      name:label(r.name),level:r.level,bike:F.bikes[r.bike],bonus:r.bonus,at:r.at,ms:r.ms,kills:r.kills,
      xpHour:Math.round(F.rate(r,'xp')),netHour:r.unknown?null:Math.round(F.rate(r,'net')),
      catchesHour:Math.round(F.rate(r,'caught')),dropsHour:Math.round(r.drops.reduce((s,d)=>s+(nat(d.qty)??0),0)*hour/r.ms),
      score:ranking.find(v=>v.row===r)?.score??null
    }));
    const best=ranking.length>1&&ranking[0].score>ranking[1].score?label(ranking[0].row.name):null;
    const tips=[];
    if(!pvp.windows.length)tips.push('Leia a equipe no Sniper para começar a medir o PvP.');
    else if(sniper.aligned===false)tips.push('A referência do Sniper difere do último tabuleiro lido.');
    else if(!pvp.fetchedAt||now-pvp.fetchedAt>300000)tips.push('Confira a coleta de partidas no PvP mensal.');
    if(best)tips.push('Melhor equilíbrio medido no farm · '+best+'.');
    else if(hunts.length)tips.push('Compare duas hunts com a mesma bike e bônus, pelo menos 5 min e 20 abates em cada.');
    if(!assets.listedAt||now-assets.listedAt>hour)tips.push('Atualize Meus anúncios em Meu mercado.');
    return {assets,pvp,sniper,farm:{paused:log.paused,hunts,best},tips};
  }
  return {key,keys,record,report};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomAccount;
