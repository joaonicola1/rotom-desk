'use strict';

globalThis.RotomArena=(()=>{
  const G=globalThis.RotomGuide??require('../extension/src/guide/engine');
  const T=globalThis.RotomCompetition??require('./competition-core');
  const B=globalThis.RotomCombat??require('./combat');
  const U=globalThis.RotomUpgrades??require('../extension/src/guide/upgrades');
  const R=globalThis.RotomStrategy??require('./strategy-core');
  const links=globalThis.RotomEvolutions??require('./evolutions');
  const day=86400000,minute=60000;
  const list=v=>Array.isArray(v)?v:[];
  const text=v=>typeof v==='string'?v.trim().slice(0,80):'';
  const nat=x=>Number.isSafeInteger(x)&&x>=0;
  const key=nick=>'rotom:arena:v1:'+encodeURIComponent(nick);
  const types='NORMAL FIRE WATER GRASS ELECTRIC ICE FIGHTING POISON GROUND FLYING PSYCHIC BUG ROCK GHOST DRAGON DARK STEEL FAIRY'.split(' ');
  const fresh=(t,now,ttl)=>nat(t)&&t<=now&&now-t<ttl;
  // Project from the existing public Tracker response only. Keep species,
  // result, opponent nickname and incoming damage totals, never the raw battle.
  function history(old,raw,now){
    const matches=new Map();
    for(const r of list(old))if(fresh(r?.at,now,7*day))matches.set(r.at,r);
    for(const m of list(raw)){
      const at=typeof m?.em==='string'?Date.parse(m.em):m?.em;
      if(!fresh(at,now,7*day)||typeof m.venci!=='boolean'||!Number.isSafeInteger(m.delta))continue;
      const team=list(m.eu?.pks).slice(0,6).map(p=>text(p?.nome)).filter(Boolean).sort();
      const damage={};
      if(!m.venci)for(const hit of list(m.ele?.golpes)){
        const type=G.types[types.indexOf(text(hit?.tipo).toUpperCase())];
        if(type&&nat(hit.dano)&&hit.dano)damage[type]=(damage[type]||0)+hit.dano;
      }
      matches.set(at,{at,team:team.length===5?team:[],win:m.venci,pr:m.delta,opponent:text(m.oponente?.nick),damage});
    }
    return [...matches.values()].sort((a,b)=>b.at-a.at).slice(0,1500);
  }
  // The detailed breakdown belongs to the current Trainer's most recent
  // Tracker response. Never add it to the history, the MCP or the order model.
  let sample;
  function summarize(raw,now){
    const seen=new Set(),groups=new Map();
    for(const m of list(raw).slice(-1500)){
      const at=typeof m?.em==='string'?Date.parse(m.em):m?.em;
      const team=list(m?.eu?.pks);
      if(!fresh(at,now,7*day)||seen.has(at)||typeof m.venci!=='boolean'||!Number.isSafeInteger(m.delta)||
        team.length!==5||team.some(p=>!text(p?.nome)||!nat(p.dano)||!nat(p.recebido)||!nat(p.abates)||
          ![true,false,0,1].includes(p.caiu)))continue;
      const names=team.map(p=>text(p.nome)).sort();
      if(new Set(names).size!==5)continue;
      seen.add(at);
      const k=JSON.stringify(names);
      if(!groups.has(k))groups.set(k,{last:at,first:at,players:names.map(name=>({name,damage:0,taken:0,kos:0,alive:0})),count:0});
      const g=groups.get(k);
      g.count++;g.last=Math.max(at,g.last);g.first=Math.min(at,g.first);
      for(const p of team){
        const row=g.players[names.indexOf(text(p.nome))];
        row.damage+=p.dano;row.taken+=p.recebido;row.kos+=p.abates;
        if(!p.caiu)row.alive++;
      }
    }
    return [...groups.values()].sort((a,b)=>b.last-a.last)[0];
  }
  function recent(nick,now){
    if(!nick||sample?.nick!==nick||!fresh(sample.at,now,60*minute)||!fresh(sample.first,now,7*day))return null;
    const {players,count,at}=sample;
    return {players,count,at};
  }
  async function record(db,nick,raw,now){
    const detail=summarize(raw,now);
    sample=detail?{nick,at:now,...detail}:null;
    const k=key(nick);
    const old=(await db.get(k))[k],next=history(old,raw,now);
    if(JSON.stringify(old)!==JSON.stringify(next))await db.set({[k]:next});
  }
  function performance(rows,now){
    const teams=new Map(),opponents=new Map(),damage=new Map();
    let matches=0,losses=0,known=0;
    for(const r of history(rows,[],now)){
      matches++;
      if(r.team.length===5){
        const k=JSON.stringify(r.team);
        const t=teams.get(k)||{team:r.team,wins:0,losses:0,pr:0};
        t[r.win?'wins':'losses']++;t.pr+=r.pr;
        t.rate=Math.round(100*t.wins/(t.wins+t.losses));teams.set(k,t);
      }
      if(r.opponent){
        const opponent=opponents.get(r.opponent)||{name:r.opponent,wins:0,losses:0};
        opponent[r.win?'wins':'losses']++;opponents.set(r.opponent,opponent);
      }
      if(r.win)continue;
      losses++;
      if(Object.keys(r.damage).length)known++;
      for(const [name,n] of Object.entries(r.damage)){
        const d=damage.get(name)||{name,count:0,damage:0};
        d.count++;d.damage+=n;damage.set(name,d);
      }
    }
    return {matches,losses,known,
      formations:[...teams.values()].sort((a,b)=>b.wins-a.wins||b.rate-a.rate||b.pr-a.pr),
      opponents:[...opponents.values()].filter(x=>x.losses).sort((a,b)=>b.losses-a.losses||a.wins-b.wins),
      damage:[...damage.values()].sort((a,b)=>b.damage-a.damage)};
  }
  function replacement(entry,out){
    if(!out)return entry.name;
    if(entry.name!==out.name)return entry.name+' no lugar de '+out.name;
    const label=p=>'Nv. '+p.level.toLocaleString('pt-BR')+(entry.level===out.level?' ('+p.power.toLocaleString('pt-BR')+' poder)':'');
    return entry.name+' · '+label(out)+' → '+label(entry);
  }
  const stats=['HP','Ataque','Defesa','Atq. esp.','Def. esp.','Velocidade'];
  const distribute=n=>G.ivStats.map((_,i)=>Math.floor(n/6)+Number(i<n%6));
  const zeros=()=>[0,0,0,0,0];
  const valid=v=>Array.isArray(v)&&v.length===5&&v.every(n=>nat(n)&&n<=9999);
  const cost=(base,add)=>valid(base)&&valid(add)&&valid(base.map((v,i)=>v+add[i]))?
    base.reduce((s,v,i)=>s+500*((v+add[i])**3-v**3),0):null;
  function engine({find,matrix,moves}){
    const names=new Map(Object.entries(moves).map(([name,[id]])=>[id,name]));
    const id=name=>moves[find(name)?.name]?.[0];
    const paths=p=>list(links[id(p.name)]).map(n=>names.get(n)).filter(name=>name&&find(name));
    function simulate(p,{target=p.name,ivs=distribute(p.iv),base=zeros(),add=zeros(),expense=null}={}){
      if(target!==p.name&&!paths(p).includes(target)||!Array.isArray(ivs)||ivs.length!==6)return null;
      const individualIVs=Object.fromEntries(G.ivStats.map((k,i)=>[k,ivs[i]]));
      const refino=cost(base,add);
      if(refino==null||expense!=null&&!nat(expense))return null;
      const rating=(species,bonus)=>B.calculate({species,ivTotal:p.iv,individualIVs,level:p.level,power:p.power,
        quality:p.quality,shiny:p.shiny,refinement:0,zMove:false},name=>{
        const mon=find(name);
        return mon&&{...mon,stats:mon.stats.map((x,i)=>x+(bonus[i]||0))};
      },moves);
      const before=rating(p.name,base),after=rating(target,base.map((v,i)=>v+add[i]));
      if(!before||!after)return null;
      const total=target===p.name?refino:expense==null?null:expense+refino;
      if(total!=null&&!nat(total))return null;
      const result={target,before,after,total,refino};
      for(const k of ['pvp','pve']){
        const delta=after[k]-before[k];
        result[k]={delta,perPoint:delta>0&&total!=null?total/delta:null};
      }
      return result;
    }
    function projects(view){
      return view.collection.rows.filter(p=>!['sale','discard','review'].includes(p.role))
        .flatMap(p=>paths(p).map(target=>({p,target,result:simulate(p,{target})})))
        .filter(h=>h.result&&(h.result.pvp.delta>0||h.result.pve.delta>0))
        .sort((a,b)=>Number(b.p.role==='project')-Number(a.p.role==='project')||
          b.result.pvp.delta-a.result.pvp.delta||b.result.pve.delta-a.result.pve.delta);
    }
    function compare(result,context,goal='pvp'){
      if(!result||!['pvp','pve'].includes(goal))return null;
      const {groups,view,now}=context;
      const pool=groups.get(['pokemon','Coins',G.normalize(result.target)].join('|'));
      const w=view.wallet;
      if(!pool||!fresh(w?.at,now,15*minute)||!(w.level>0)||!nat(w.coins))return null;
      const sold=U.indexSales(pool.sales,now);
      let best=null;
      for(const r of pool.offers){
        const p=r.pokemon,price=r.lastPrice??r.price;
        if(!fresh(r.lastSeenAt,now,15*minute)||r.quantity!==1||r.own||r.auction||
           r.observedState!=='aberto'||r.retainedUntil>now||!nat(price)||!price||price>w.coins||
           !(p?.note>0)||p.level>w.level||U.laterSale(r,sold)||!B.tournamentPower(p,'pvp',find,moves))continue;
        const power=B.calculate(p,find,moves)[goal];
        if(power<result.after[goal]||power<=result.before[goal])continue;
        if(!best||price<best.price||price===best.price&&power>best.power)
          best={level:p.level,power,price,perPoint:price/(power-result.before[goal]),at:r.lastSeenAt};
      }
      return best;
    }
    function advice(context,book){
      const {view,now,sales}=context;
      const offers=context.offers.filter(o=>o.kind==='pokemon'&&fresh(o.lastSeenAt,now,15*minute)&&
        !(context.book?.own?.rows||[]).some(r=>r.listingId===o.listingId));
      return view.teams.boards.map(board=>{
        const {mode,team}=board;
        const stop=reason=>({board,reason,options:[]});
        if(mode!=='pvp'&&(board.lock??board.start)<=now)return stop('A formação já travou ou o torneio começou.');
        if(board.stale||team.length!==5||!T.describe(team,find,matrix))return stop('Releia os cinco titulares no jogo.');
        const row=book?.[mode],available=fresh(row?.benchAt,now,day)&&
          (mode==='pvp'||board.edition===row?.edition);
        const swap=available?T.swaps(team,list(row.bench),find,matrix).find(x=>x.better):null;
        const options=[];
        let reason='';
        for(const currency of ['Coins','Gemas']){
          const cap=view.sniper.units.find(u=>u.currency===currency)?.cap;
          const balance=currency==='Coins'?view.wallet?.coins:view.wallet?.gems;
          const limit=cap??balance;
          if(!limit)continue;
          const summary=R.invest(view,{offers,sales,find,matrix,moves},{mode,currency,limit});
          const first=summary.options[0];
          if(first&&first.delta>(swap?.delta||0))options.push({...first,currency,limit:summary.budget});
          if(!first)reason=summary.reason;
        }
        return {board,swap,available,options,reason:options.length||swap?'':reason||'Confira o saldo e os limites de pesquisa.'};
      });
    }
    return {paths,simulate,projects,compare,advice};
  }
  return {key,replacement,history,performance,record,recent,cost,distribute,stats,engine};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomArena;
