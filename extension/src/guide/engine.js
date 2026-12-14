'use strict';

globalThis.RotomGuide = (() => {
  const types = 'Normal Fogo Água Planta Elétrico Gelo Lutador Veneno Terra Voador Psíquico Inseto Rocha Fantasma Dragão Sombrio Aço Fada'.split(' ');
  const ivStats = ['hp', 'atk', 'def', 'spatk', 'spdef', 'speed'];
  function validIVs(p) {
    return ivStats.every(k => {
      const v = p?.individualIVs?.[k];
      return Number.isInteger(v) && v >= 1 && v <= 32;
    }) && ivStats.reduce((s, k) => s + p.individualIVs[k], 0) === p.ivTotal;
  }
  const normalize = s => String(s ?? '').trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  function matchup(p, q, matrix) {
    return Math.max(...p.moves.map(t => q.types.reduce((m,k) => m * matrix[t][k],1)));
  }

  function range(p) {
    const [hp,atk,,sp] = p.stats;
    const gap = sp - Math.max(hp,atk);
    return gap <= 0 ? 1 : gap < 25 ? 2 : gap < 50 ? 3 : 4;
  }

  function coverage(team,matrix) {
    const attack = [], weak = [], safe = [];
    types.forEach((name,i) => {
      if (team.some(p=>p.moves.some(t=>matrix[t][i]>1))) attack.push(name);
      const incoming = team.map(p => p.types.reduce((x,t)=>x*matrix[i][t],1));
      if (incoming.some(m=>m<1)) safe.push(name);
      else if (incoming.some(m=>m>1)) weak.push(name);
    });
    return {attack,weak,safe};
  }

  // Exhaustive search on the player's shortlist (at most 12 choose 5).
  function squad(pool,matrix,rivals=[]) {
    if (pool.length>12) throw RangeError('Máximo de 12 espécies');
    let best = null;
    function pick(team,from) {
      if (team.length === Math.min(5,pool.length)) {
        const {attack,weak,safe}=coverage(team,matrix);
        const counters=rivals.filter(q=>team.some(p=>matchup(p,q,matrix)>1 && matchup(q,p,matrix)<=1));
        const score=attack.length*3+safe.length*2-weak.length*2+counters.length*5;
        if (!best || best.score < score) best={score,team,attack,weak,safe,counters};
        return;
      }
      for (let i=from;i<pool.length;i++) pick([...team,pool[i]],i+1);
    }
    pick([],0);
    return best;
  }

  // Simplified species-only duel. Each living fighter hits the closest front row.
  function duel(team,rivals,matrix,rounds=200) {
    if (!team.length || !rivals.length) return null;
    const fighters = side=>side.slice(0,5).map(p=>({p,line:range(p),hp:1.5*(p.stats[0]+32)}));
    let seed=42, wins=0, draws=0;
    const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    for (let trial=0;trial<rounds;trial++) {
      const left=fighters(team),right=fighters(rivals);
      const alive=f=>f.hp>0;
      const roster=[...left,...right];
      for(let turn=0;turn<50 && left.some(alive) && right.some(alive);turn++){
        for(const f of roster) f.initiative=f.p.stats[5]+random()*20;
        roster.sort((a,b)=>b.initiative-a.initiative);
        for(const f of roster){
          if(!alive(f)) continue;
          const enemy=(left.includes(f)?right:left).filter(alive);
          if(!enemy.length) break;
          const first=Math.min(...enemy.map(e=>e.line));
          const targets=enemy.filter(e=>e.line===first);
          const target=targets[Math.floor(random()*targets.length)];
          const a=f.p.stats,b=target.p.stats;
          const offense=Math.max((a[1]+32)/(b[2]+32),(a[3]+32)/(b[4]+32));
          target.hp-=(42*60*offense/50+2)*matchup(f.p,target.p,matrix)*(.85+.15*random());
        }
      }
      if(left.some(alive) && !right.some(alive)) wins++;
      else if(left.some(alive)===right.some(alive)) draws++;
    }
    return {wins,draws,rounds};
  }

  const label = row => row.kind === 'item' ? row.itemName : row.pokemon?.species;
  const hasFilter=r=>!!(r.shiny||r.power||r.note||r.minIV||r.minLevel||r.aoe||r.zMove);
  function passes(row,r){
    const p=row.pokemon;
    if(!hasFilter(r)&&!r.excludeOutland)return true;
    return row.kind==='pokemon'&&!!p&&(!r.shiny||p.shiny===true)&&(!r.power||p.power===r.power)
      && (!r.note||Number.isFinite(p.note)&&p.note>=r.note)
      && (!r.minIV||Number.isInteger(p.ivTotal)&&p.ivTotal>=r.minIV)
      && (!r.minLevel||Number.isInteger(p.level)&&p.level>=r.minLevel)
      && (!r.aoe||p.aoeTm===true)&&(!r.zMove||p.zMove===true)
      && (!r.excludeOutland||p.outland===false);
  }
  const ceilings=r=>r.ceilings||{[r.currency]:r.limit};
  function matches(row,rule) {
    const named=normalize(rule.name);
    return (named?normalize(label(row))===named:rule.anyPokemon===true&&hasFilter(rule))
      && (rule.ceilings?!!rule.ceilings[row.currency]:row.currency===rule.currency)&&passes(row,rule);
  }
  const validPrice=n=>Number.isSafeInteger(n)&&n>0;
  const active=row=>row.listingId&&label(row)&&['Coins','Gemas'].includes(row.currency)
    && ['aberto','desconhecido','retencao'].includes(normalize(row.observedState||'aberto'));
  function traits(p){
    if(!p)return '';
    return [p.shiny===true?'Shiny':'',p.power?'P'+p.power:'',p.level?'Nv. '+p.level:'',
      p.note!=null?'N '+p.note:'',p.ivTotal!=null?'IV '+p.ivTotal:'',p.aoeTm?'AoE':'',p.zMove?'Z-Move':''].filter(Boolean).join(' · ');
  }
  function category(row){
    if(row.kind==='pokemon')return 'Pokémon';
    const text=normalize([row.category,label(row)].join(' '));
    if(/fragment|shard/.test(text))return 'Fragmentos';
    if(/stone|pedra/.test(text))return 'Pedras';
    if(/boss.?token|token.*boss/.test(text))return 'Boss Tokens';
    if(/casa|house/.test(text))return 'Casas';
    if(/bike|bicycle|bicicleta/.test(text))return 'Bicicletas';
    if(/mystic.?ticket/.test(text))return 'Mystic Ticket';
    return 'Outros';
  }
  function catalog(rows,filter={},now=Date.now()){
    const groups=new Map(),latest=new Map(),term=normalize(filter.name);
    for(const row of rows){
      if(!row.listingId||!Number.isFinite(row.lastSeenAt)||row.lastSeenAt>now||now-row.lastSeenAt>=86400000)continue;
      const id=row.currency+':'+row.listingId;
      if(!latest.has(id)||latest.get(id).lastSeenAt<=row.lastSeenAt)latest.set(id,row);
    }
    for(const row of latest.values()){
      const price=row.lastPrice??row.price;
      if(!validPrice(price)||!active(row)||!passes(row,filter))continue;
      const name=label(row),key=row.kind+':'+normalize(name),group=category(row);
      if(!normalize(name).includes(term)||filter.category&&filter.category!==group)continue;
      if(!groups.has(key))groups.set(key,{name,category:group,Coins:[],Gemas:[],lastSeenAt:0});
      const g=groups.get(key);
      g.lastSeenAt=Math.max(g.lastSeenAt,row.lastSeenAt);
      g[row.currency].push({...row,price});
    }
    for(const group of groups.values())for(const currency of ['Coins','Gemas'])
      group[currency].sort((a,b)=>a.price-b.price||b.lastSeenAt-a.lastSeenAt);
    return [...groups.values()].sort((a,b)=>b.lastSeenAt-a.lastSeenAt||a.name.localeCompare(b.name,'pt-BR'));
  }
  function watch(rows,rules,seen = []) {
    const alerts=[], known=new Set(seen);
    for (const row of rows) {
      if(!active(row)||!validPrice(row.price))continue;
      const targets=rules.filter(r=>!r.paused&&matches(row,r)&&validPrice(ceilings(r)[row.currency]));
      if(!targets.length)continue;
      const limit=Math.min(...targets.map(r=>ceilings(r)[row.currency]));
      if(row.price>limit)continue;
      const id=JSON.stringify([row.listingId,row.currency,row.price]);
      if (known.has(id)) continue;
      known.add(id);
      const available=row.kind==='pokemon'?1:row.quantityKnown!==false&&validPrice(row.quantity)?row.quantity:null;
      const units=available&&Math.min(available,...targets.map(r=>r.maxUnits||available));
      alerts.push({id,name:label(row),price:row.price,currency:row.currency,retainedUntil:row.retainedUntil,
        traits:traits(row.pokemon),limit,units,total:units&&validPrice(units*row.price)?units*row.price:null});
    }
    return {alerts,seen:[...known].slice(-500)};
  }
  function median(values) {
    const sorted = [...values].sort((a,b)=>a-b);
    const i=Math.floor(sorted.length/2);
    return sorted.length ? (sorted[i]+sorted[sorted.length-i-1])/2 : null;
  }
  function prices(rows,rule,now) {
    const days = Array.from({length:14},()=>[]);
    for (const row of rows) {
      const age=Math.floor((now-row.at)/86400000);
      if (!days[age] || !matches(row,rule) || !(row.unitPrice>0)) continue;
      days[age].push(row.unitPrice);
    }
    const values=days.flat();
    return {count:values.length, median:median(values),daily:days.reverse().map(median)};
  }
  function net(gross,currency,pokemon,days=1) {
    if (!Number.isSafeInteger(gross) || gross<=0 || !['Coins','Gemas'].includes(currency)
        || !Number.isInteger(days) || days<1 || days>30) return null;
    const fee=currency==='Gemas' && pokemon
      ? (Math.min(500,gross)*130+Math.max(0,Math.min(5000,gross)-500)*100+Math.max(0,gross-5000)*75)/1000
      : gross*15/100;
    return {after:Math.floor(gross-fee),pension:pokemon?100000*days:0};
  }
  return {types,ivStats,validIVs,normalize,matchup,range,coverage,squad,duel,label,matches,watch,prices,net,ceilings,traits,hasFilter,catalog};
})();
if (typeof module !== 'undefined') module.exports=globalThis.RotomGuide;
