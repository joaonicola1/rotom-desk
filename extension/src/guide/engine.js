'use strict';

globalThis.RotomGuide = (() => {
  const types = 'Normal Fogo Água Planta Elétrico Gelo Lutador Veneno Terra Voador Psíquico Inseto Rocha Fantasma Dragão Sombrio Aço Fada'.split(' ');
  const normalize = s => String(s ?? '').trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
  const amplified = x => x === 0 || x === 1 ? x : x < 1 ? x / 1.5 : 1 + (x - 1) * 1.5;
  function matchup(p, q, matrix, hunt = false) {
    const factor = Math.max(...p.moves.map(t => q.types.reduce((m,k) => m * matrix[t][k],1)));
    return hunt ? amplified(factor) : factor;
  }

  function range(p) {
    const [hp,atk,,sp] = p.stats;
    const gap = sp - Math.max(hp,atk);
    return gap <= 0 ? 1 : gap < 25 ? 2 : gap < 50 ? 3 : 4;
  }

  // Compare species at equal development. This is a screening score, not server DPS.
  function hunts(team,data,level,goal,query = '') {
    const matches = [];
    const term = normalize(query);
    for (const q of data.dex) {
      if (!q.level || q.level > level || (goal === 'shiny' && q.outland) || !normalize(q.name).includes(term)) continue;
      let best;
      for (const p of team) {
        const hit = matchup(p,q,data.matrix,true);
        if (!hit) continue;
        const risk = matchup(q,p,data.matrix,true);
        const offense = Math.max(p.stats[1]/q.stats[2],p.stats[3]/q.stats[4]);
        const speed = hit * offense / (q.stats[0] * q.level);
        const score = goal === 'shiny' ? speed : q.xp * speed / Math.max(1,risk);
        if (!best || best.score < score) best = {p,q,hit,risk,score};
      }
      if (best) matches.push(best);
    }
    return matches.sort((a,b) => b.score - a.score || b.q.xp - a.q.xp);
  }

  function sample({minutes,xp,coins,attempts,boost},outland) {
    if (![minutes,xp,coins,attempts].every(Number.isFinite) || minutes <= 0 ||
        xp < 0 || attempts < 0 || !Number.isInteger(attempts)) return null;
    const hour = 60/minutes;
    if (![xp*hour,coins*hour,attempts*hour].every(Number.isFinite)) return null;
    return {xp:xp*hour, coins:coins*hour, attempts:attempts*hour,
      chance:outland ? 0 : -Math.expm1(attempts*hour * Math.log1p(-1/(boost ? 12000 : 24000)))};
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
  function matches(row,rule) {
    return Boolean(normalize(rule.name)) && normalize(label(row)) === normalize(rule.name)
      && row.currency === rule.currency && (!rule.shiny || row.pokemon?.shiny===true)
      && (!rule.note || Number(row.pokemon?.note)>=rule.note);
  }
  function watch(rows,rules,seen = []) {
    const alerts=[], known=new Set(seen);
    for (const row of rows) {
      if (!row.listingId || !Number.isSafeInteger(row.price) || row.price<=0 ||
          !['aberto','desconhecido','retencao'].includes(normalize(row.observedState || 'aberto'))) continue;
      if (!rules.some(r=>matches(row,r) && row.price <= r.limit)) continue;
      const id=JSON.stringify([row.listingId,row.currency,row.price]);
      if (known.has(id)) continue;
      known.add(id);
      alerts.push({id,name:label(row),price:row.price,currency:row.currency,retainedUntil:row.retainedUntil});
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
  return {types,normalize,matchup,range,hunts,sample,coverage,squad,duel,label,matches,watch,prices,net};
})();
if (typeof module !== 'undefined') module.exports=globalThis.RotomGuide;
