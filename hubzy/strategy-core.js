'use strict';

// Shared projection for the offline Guide and the explicitly paired MCP.
// Only project known fields. Never serialize trainer keys, order or game events.
globalThis.RotomStrategy=(()=>{
  const A=globalThis.RotomAccount??require('./account-core');
  const T=globalThis.RotomCompetition??require('./competition-core');
  const C=globalThis.RotomCollection??require('./collection-core');
  const S=globalThis.RotomSniperCore??require('./sniper-core');
  const F=globalThis.RotomFarm??require('./farm-core');
  const P=typeof PvpMetrics!=='undefined'?PvpMetrics:require('../extension/src/pvp/metrics');
  const minute=60000,hour=60*minute,day=24*hour;
  const list=x=>Array.isArray(x)?x:[];
  const nat=x=>Number.isSafeInteger(x)&&x>=0?x:null;
  const positive=x=>nat(x)>0;
  const text=s=>typeof s==='string'?s.slice(0,96):'';
  const currency=c=>c==='Coins'||c==='Gemas';
  const pct=(a,b)=>b?Math.round(a*10000/b)/100:null;
  const fresh=(at,now,ttl)=>positive(at)&&at<=now&&now-at<ttl;
  const midnight=now=>Math.floor((now-3*hour)/day)*day+3*hour;
  // Explicit boundaries are minute-aligned, start inclusive, end exclusive.
  function period(now,from,to){
    const start=from??midnight(now),end=to??now+1;
    if(!positive(start)||!positive(end)||start>=end||end>now+1||start<now-7*day-minute||
       end-start>7*day+minute||start%minute||to!=null&&to%minute)return null;
    return {from:start,to:end};
  }
  function keys(nick,now,range){
    return [...new Set([...C.dataKeys(nick),...A.keys(nick,now),A.keys(nick,range.from)[5],
      S.historyKey(nick),S.healthKey(nick),...F.hourKeys(nick,range.from,range.to)])];
  }
  function farm(data,nick,now,{from,to}){
    const minutes=F.hourKeys(nick,from,to).flatMap(k=>list(data[k]).filter(r=>positive(r?.first)&&
      r.first>=from&&r.at>=r.first&&r.at<to&&k===F.hourKey(nick,r.at)&&
      Math.floor(r.at/minute)===Math.floor(r.first/minute)&&F.load({entries:[r]},now).entries.length));
    const sum=key=>minutes.reduce((n,r)=>n+r[key],0);
    const drops=new Map();
    for(const row of minutes)for(const d of row.drops){
      if(text(d?.name)&&positive(d.qty))drops.set(d.name,(drops.get(d.name)||0)+d.qty);
    }
    const ms=sum('ms'),net=ms&&!sum('unknown')?sum('gold')-sum('cost'):null;
    const rows=F.totals(minutes,now);
    return {paused:data[F.key(nick)]?.paused===true,ms,first:ms?Math.min(...minutes.map(r=>r.first)):null,
      last:rows[0]?.at??null,kills:sum('kills'),trainerXp:sum('xp'),pokemonXp:sum('mon'),
      gross:sum('gold'),cost:sum('cost'),unpriced:sum('unknown'),net,netHour:net===null?null:Math.round(net*hour/ms),
      catches:sum('caught'),shiny:sum('shiny'),autoSold:sum('auto'),
      drops:[...drops].map(([name,qty])=>({name:text(name),qty})).sort((a,b)=>b.qty-a.qty).slice(0,64),
      hunts:rows.slice(0,24).map(r=>({name:text(r.name),level:r.level,bike:F.bikes[r.bike],bonus:r.bonus,
        kills:r.kills,ms:r.ms,trainerXp:r.xp,pokemonXp:r.mon,net:r.unknown?null:r.gold-r.cost,catches:r.caught}))};
  }
  function collection(data,nick,now){
    const state=C.context(data,nick),model=C.review(state,now);
    const counts=Object.fromEntries(Object.keys(C.roles).map(role=>[role,model.rows.filter(p=>p.role===role).length]));
    const sources=Object.keys(C.sources).map(k=>({name:C.sources[k],at:nat(state.inventory?.[k]?.at),
      count:nat(state.inventory?.[k]?.count),partial:state.inventory?.[k]?.partial===true}));
    const rows=model.rows.map(p=>({name:text(p.name),level:nat(p.level),source:C.sources[p.source],role:p.role,
      plan:C.options[p.manual],why:p.why,shiny:p.shiny===true,power:nat(p.power),iv:nat(p.ivTotal),
      quality:Number.isFinite(p.quality)?p.quality:null,note:Number.isFinite(p.note)?p.note:null}));
    return {counts,sources,recheck:model.reasons,total:rows.length,rows};
  }
  function teams(data,nick,now,{from,to}){
    const history=list(data[A.key(nick)]?.teams).filter(t=>t&&fresh(t.seen,now,7*day)&&positive(t.from)&&t.from<=t.seen);
    const streams=[...new Set([A.keys(nick,from)[5],A.keys(nick,to-1)[5]])].map(k=>data[k]);
    const matches=streams.flatMap(s=>P.normalizeMatches(s?.matches)).filter(m=>m.at>=from&&m.at<to);
    const member=p=>({name:text(p.name),level:nat(p.level),power:nat(p.power??p.pvp)});
    const line=t=>list(t?.team).slice(0,5).filter(Boolean).map(member);
    const byTeam=new Map();
    let assigned=0;
    history.forEach((t,i)=>{
      const end=history[i+1]?.from??to;
      const played=matches.filter(m=>m.at>=t.from&&m.at<end);
      if(!played.length||line(t).length!==5)return;
      const id=t.sig||i;
      const row=byTeam.get(id)||{wins:0,losses:0,pr:0};
      for(const m of played){row[m.win?'wins':'losses']++;row.pr+=m.delta;}
      assigned+=played.length;
      byTeam.set(id,{...row,team:line(t),power:S.total(t.team),rate:pct(row.wins,row.wins+row.losses)});
    });
    const formations=[...byTeam.values()].sort((a,b)=>b.wins-a.wins||b.rate-a.rate||b.pr-a.pr);
    const ranked=history.at(-1),book=data[T.key(nick)]||{};
    const boards=[];
    for(const [mode,label] of Object.entries(T.modes)){
      const pvp=mode==='pvp',e=pvp?ranked:book[mode];
      if(!e||!pvp&&(!positive(e.start)||e.start+day<=now))continue;
      const team=line(e),at=nat(pvp?e.seen:e.at);
      const draft=data[C.lineKey(nick,mode)];
      const planned=draft?.scope===(pvp?mode:e.edition)+'/'+T.signature(team)?list(draft.ids).slice(0,5).map(id=>{
        const [name,level,power]=String(id).split('|');
        return {name:text(name),level:nat(+level),power:nat(+power)};
      }):[];
      boards.push({mode,label,at,stale:!fresh(at,now,day),team,planned,power:team.length?T.total(team):null,
        edition:pvp?null:nat(e.edition),start:pvp?null:nat(e.start),lock:pvp?null:nat(e.lock),
        seed:pvp?null:nat(e.seed),count:pvp?null:nat(e.count),inherited:!pvp&&e.inherited===true,
        provisional:!pvp&&e.provisional===true});
    }
    const wins=matches.filter(m=>m.win).length;
    const gaps=streams.reduce((n,s)=>n+list(s?.gaps).filter(g=>g?.from<to&&g.to>from).length,0);
    const partial=gaps>0||streams.some(s=>!s?.fetchedAt)||!(streams[0]?.coverageFrom<=from)||
      !(streams.at(-1)?.fetchedAt>=to-10*minute);
    return {boards,estimated:true,partial,formations,wins,losses:matches.length-wins,unassigned:matches.length-assigned,
      pr:matches.reduce((sum,m)=>sum+m.delta,0),fetchedAt:nat(streams.at(-1)?.fetchedAt),
      gaps};
  }
  function diagnosis(data,nick,now){
    const cfg=data[S.key(nick)],pulse=data[S.healthKey(nick)];
    const enabled=cfg?.nick===nick&&cfg.enabled===true;
    const current=fresh(pulse?.at,now,90000)&&pulse?.watching===enabled;
    const units=S.units(cfg).map(currency=>{
      const last=pulse?.lastAuto?.[currency],lastAuto=positive(last)&&last<=pulse.at?last:null;
      let status='Desligado';
      if(enabled)status=!current?'Sem sinal recente':S.connection({taken:pulse.taken===true,offline:pulse.offline===true,
        enabled:pulse.enabled===true,manual:pulse.manual===true,hidden:pulse.hidden===true,
        since:nat(pulse.since)||0,lastAuto,now,currency})?.short||'Recebendo fichas';
      return {currency,status,lastAuto,cap:enabled?nat(S.cap(cfg,currency)):null};
    });
    return {enabled,at:nat(pulse?.at),current,collecting:current?pulse.enabled===true:null,
      armed:enabled&&Array.isArray(cfg.team)&&S.armed(cfg),seen:nat(pulse?.seen),units};
  }
  function missed(data,nick,now,{from,to}){
    const log=list(data[S.historyKey(nick)]),alerts=list(data[S.alertsKey(nick)]);
    const key=r=>[r.currency,r.listingId,r.price].join('|');
    const sent=new Set(log.filter(r=>r?.sent).map(key));
    const unique=new Map();
    // A stale alert is only a possible missed opportunity. Never treat it
    // as a completed sale or a failed purchase. Exclude submissions.
    for(const r of [...alerts,...log]){
      if(!r||!currency(r.currency)||!positive(r.price)||!positive(r.at)||r.at>now||!r.listingId||sent.has(key(r)))continue;
      const prior=unique.get(key(r));
      if(!prior||r.at>=prior.at)unique.set(key(r),r);
    }
    const rows=[];
    for(const r of unique.values()){
      if(r.at<from||r.at>=to||r.sent!==false&&(now-r.at<S.lifetime||r.retainedUntil>now))continue;
      const measured=positive(r.base)&&positive(r.delta);
      rows.push({name:text(r.name),level:nat(r.level),slot:text(r.slot),at:r.at,currency:r.currency,price:r.price,
        gain:measured?pct(r.delta,r.base):null,delta:measured?r.delta:null,
        status:r.sent===false?'Tentativa não enviada':r.advisory?'Aviso de vaga extra':'Aviso antigo'});
    }
    return rows.sort((a,b)=>(b.gain??-1)-(a.gain??-1)||b.at-a.at||
      a.currency.localeCompare(b.currency)||a.price-b.price);
  }
  function report(data,nick,now,range){
    const book=data[A.key(nick)];
    const w=list(book?.balances).at(-1);
    const wallet=w?{coins:nat(w.coins),gems:nat(w.gems),level:nat(w.level),at:nat(w.at)}:null;
    const boxes=collection(data,nick,now),pvp=teams(data,nick,now,range);
    const sniper=diagnosis(data,nick,now),opportunities=missed(data,nick,now,range);
    const measured=farm(data,nick,now,range);
    const tips=[];
    if(measured.paused)tips.push('A medição do farm está pausada.');
    else if(!measured.ms)tips.push('Sem intervalos de farm medidos nessa janela.');
    if(!pvp.fetchedAt)tips.push('Confira a coleta de partidas no PvP mensal.');
    if(sniper.enabled&&sniper.units.some(u=>u.status!=='Recebendo fichas'))tips.push('Confira o sinal do sniper em cada moeda.');
    if(boxes.recheck.length)tips.push('Atualize as leituras de '+boxes.recheck.join(', ')+'.');
    if(boxes.counts.sale)tips.push('Confira as duplicatas marcadas para avaliar venda.');
    for(const board of pvp.boards){
      if(board.stale||board.team.length!==5)tips.push('Releia a equipe de '+board.label+'.');
      if(board.lock>now&&board.lock-now<=day)tips.push(board.label+' trava em menos de 24 h. Confira a equipe.');
    }
    return {at:now,range,wallet,farm:measured,teams:pvp,sniper,collection:boxes,opportunities,tips};
  }
  function invest(view,{offers,sales,find,matrix,moves},{mode,currency:unit,limit}){
    const {wallet,at:now}=view,board=view.teams.boards.find(b=>b.mode===mode);
    const balance=unit==='Coins'?wallet?.coins:wallet?.gems;
    const empty=reason=>({mode,currency:unit,limit,reason,options:[]});
    if(!currency(unit)||!positive(limit))return empty('Informe um orçamento inteiro positivo.');
    if(!fresh(wallet?.at,now,15*minute)||!positive(wallet?.level)||balance==null)return empty('Atualize o saldo e o nível em Minha conta.');
    if(!board||board.stale||board.team.length!==5)return empty('Releia os cinco titulares desta formação.');
    if(mode!=='pvp'&&(board.lock??board.start)<=now)return empty('Equipe já travada ou torneio iniciado.');
    if(!balance)return empty('Sem saldo nesta moeda.');
    const budget=Math.min(balance,limit);
    const rows=offers.filter(r=>fresh(r.lastSeenAt,now,15*minute));
    const hits=T.market(board.team,mode,rows,sales,{now,level:wallet.level,balance,currency:unit,limit:budget,find,matrix,moves});
    const options=hits.slice(0,5).map(h=>({name:text(h.name),level:nat(h.level),power:nat(h.power),
      price:h.price,at:h.at,out:text(h.out),delta:h.delta,gain:pct(h.delta,board.power),iv:nat(h.iv),tier:nat(h.tier),
      balanceAfter:balance-h.price,pricePerPoint:Math.round(h.price/h.delta*10000)/10000}));
    return {mode,currency:unit,limit,budget,balance,options,reason:options.length?
      'Maior ganho estimado sem perder cobertura ou reduzir o número de atacantes à distância. Confira a ficha e a oferta.':
      'Guardar o saldo. Nenhum reforço compatível nas ofertas avaliáveis dos últimos 15 minutos.'};
  }
  return {keys,period,midnight,report,invest,diagnosis,missed};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomStrategy;
