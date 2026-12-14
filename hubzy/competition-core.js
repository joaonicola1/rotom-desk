'use strict';

// Tournament forecasts are conditional on an explicit per-match assumption.
// Neither PR nor the arena's power indicator is a probability.
globalThis.RotomCompetition=(()=>{
  const G=globalThis.RotomGuide??require('../extension/src/guide/engine');
  const key=nick=>'rotom:teams:v1:'+encodeURIComponent(nick);
  const modes={pvp:'PvP',amador:'Amador',showdown:'Showdown',mundial:'Mundial'};
  const pos=n=>Number.isSafeInteger(n)&&n>0;
  const number=s=>Number(String(s??'').replaceAll('.',''));
  const compact=s=>String(s??'').replace(/\s+/g,' ').trim();
  const norm=s=>G.normalize(compact(s));
  const total=team=>team.reduce((n,x)=>n+x.power,0);
  const identity=t=>[t.name,t.level,t.power].join('|');
  const signature=team=>team.map(identity).sort().join('/');
  function timestamp(s){
    const m=s.match(/(\d{2})\/(\d{2})\/(20\d\d)/);
    if(!m)return null;
    const d=Date.UTC(+m[3],+m[2]-1,+m[1],3);
    return new Date(d).getUTCDate()===+m[1]&&+m[2]>=1&&+m[2]<=12?d:null;
  }
  function event({text,labels},find,at){
    const s=norm(text);
    const title=s.match(/(?:campeonato\s+)?(amador|showdown|mundial)\s*#\s*(\d+)/);
    if(!title||!s.includes('sua equipe do')||!s.includes('inscrito')||
       !s.includes('sua seed')||!/(elim\.|eliminacao)\s*dupla/.test(s))return null;
    const mode=title[1],edition=number(title[2]);
    const count=number(s.match(/([\d.]+)\s*inscritos\b/)?.[1]);
    const seed=number(s.match(/sua seed\s*#?\s*([\d.]+)/)?.[1]);
    const day=timestamp(s),size=s.match(/([0-5])\s*\/\s*5\s*no tabuleiro/);
    const roster=s.slice(s.indexOf('sua equipe do'));
    const stated=number(roster.match(/⚔️?\s*([\d.]+)/u)?.[1]);
    if(!day||!pos(edition)||!size||!pos(count)||count>65536||!pos(seed)||seed>count)return null;
    const start=day+(mode==='showdown'?21:0)*3600000;
    // The game states the lock time in Brasília. It differs from sign-up closing.
    const lock=mode==='mundial'?null:start-3600000;
    const team=[];
    for(const label of labels){
      const m=compact(label).match(/^(.+?)\s*·\s*Nv\.?\s*([\d.]+)(?:\s*→\s*(?:luta como )?([\d.]+))?\s*·\s*⚔️?\s*([\d.]+)$/iu);
      if(!m)continue;
      const name=find(m[1])?.name,level=number(m[2]),power=number(m[4]);
      if(!name||!pos(level)||!pos(power)||mode==='showdown'&&level>150&&number(m[3])!==150)continue;
      if(!team.some(t=>t.name===name))team.push({name,level,power});
    }
    const verified=team.length===+size[1]&&total(team)===stated;
    return {mode,edition,at,start,lock,count,seed,slots:+size[1],power:stated,team:verified?team:[],
      inherited:/usando a sua equipe do pvp ranqueado/.test(roster),
      provisional:s.includes('provisorias')||s.includes('inscricoes abertas')};
  }
  function member(text,mode,find){
    const s=compact(text);
    if(/🚫|proibid|indispon[ií]vel/i.test(s))return null;
    const m=s.match(/^(.*?)\s*Nv\.?\s*([\d.]+)(?:\s*→\s*([\d.]+))?\s*·\s*[^⚔]+⚔️?\s*([\d.]+)/iu);
    if(!m)return null;
    const name=find(m[1].replace(/^(?:\d?🏹|🗡️?)\s*/u,'').trim())?.name;
    const level=number(m[2]),power=number(m[4]);
    if(!name||!pos(level)||!pos(power)||mode==='showdown'&&level>150&&number(m[3])!==150)return null;
    if(['amador','showdown'].includes(mode)&&/(?:\bP5\b|✨|shiny|lendário|mítico)/i.test(s))return null;
    if(mode==='showdown'&&/\b(?:Outland|TM|AoE|Z-Move)\b/i.test(s))return null;
    return {name,level,power};
  }
  // null = vacant slot, 0 = another participant. The two input paths for our
  // entrant are mutually exclusive, including the two sides of the grand final.
  function chances(count,seed,p){
    if(!pos(count)||count<2||count>65536||!pos(seed)||seed>count||!Number.isFinite(p)||p<0||p>1)return null;
    let seeds=[1,2];
    while(seeds.length<count){
      const sum=seeds.length*2+1;
      seeds=seeds.flatMap(n=>[n,sum-n]);
    }
    const bye=seed<=seeds.length-count;
    const match=(a,b)=>a==null?[b,null]:b==null?[a,null]:[(a+b)*p,(a+b)*(1-p)];
    const round=slots=>{
      const winners=[],losers=[];
      for(let i=0;i<slots.length;i+=2){
        const [w,l]=match(slots[i],slots[i+1]);
        winners.push(w);losers.push(l);
      }
      return [winners,losers];
    };
    let [upper,lower]=round(seeds.map(n=>n>count?null:Number(n===seed)));
    while(upper.length>1){
      const [winners,losers]=round(upper);
      const [survivors]=round(lower);
      upper=winners;
      lower=survivors.map((v,i)=>match(v,losers[losers.length-1-i])[0]);
    }
    return {bye,rounds:Math.log2(seeds.length)+1-Number(bye),
      final:upper[0]+lower[0],title:match(upper[0],lower[0])[0]};
  }
  function describe(team,find,matrix){
    const dex=team.map(t=>find(t.name));
    if(!team.length||team.length>5||dex.some(x=>!x)||team.some(t=>!pos(t.power)||!pos(t.level)))return null;
    const cover=G.coverage(dex,matrix);
    return {...cover,total:total(team),ranged:dex.filter(x=>G.range(x)>1).length};
  }
  function swaps(team,bench,find,matrix){
    const base=describe(team,find,matrix);
    if(!base||team.length!==5)return [];
    const results=[];
    for(const entry of bench){
      if(!find(entry.name)||!pos(entry.level)||!pos(entry.power))continue;
      for(const [index,out] of team.entries()){
        if(identity(entry)===identity(out)||team.some((x,i)=>i!==index&&x.name===entry.name))continue;
        const next=team.map((x,i)=>i===index?entry:x);
        const after=describe(next,find,matrix);
        const lost=base.attack.filter(t=>!after.attack.includes(t));
        const unsafe=base.safe.filter(t=>!after.safe.includes(t));
        const delta=after.total-base.total;
        const better=delta>0&&!lost.length&&!unsafe.length&&after.ranged>=base.ranged;
        results.push({next,entry,out,after,delta,lost,unsafe,better});
      }
    }
    return results.sort((a,b)=>Number(b.better)-Number(a.better)||b.delta-a.delta);
  }
  // This is a simulation. It has no order, storage or connection to checkout.
  function market(team,mode,rows,sales,{now,level,balance,currency,limit,find,matrix,moves}){
    const U=globalThis.RotomUpgrades??require('../extension/src/guide/upgrades');
    const combat=globalThis.RotomCombat??require('./combat');
    if(!pos(now)||!pos(level)||!pos(limit)||!pos(balance)||!['Coins','Gemas'].includes(currency)||
       team.length!==5||!describe(team,find,matrix))return [];
    const sold=U.indexSales(sales,now),result=[];
    for(const r of rows){
      const price=r.lastPrice??r.price,p=r.pokemon;
      if(r.kind!=='pokemon'||r.currency!==currency||r.own||r.auction||r.quantity!==1||
         !pos(price)||price>Math.min(limit,balance)||r.observedState!=='aberto'||r.retainedUntil>now||
         !pos(r.lastSeenAt)||now<r.lastSeenAt||now-r.lastSeenAt>=U.TTL||!p||p.level>level||U.laterSale(r,sold))continue;
      const power=combat.tournamentPower(p,mode,find,moves);
      if(!power||!pos(power)||!team.some(t=>t.power<power))continue;
      const entry={name:p.species,level:p.level,power};
      const top=swaps(team,[entry],find,matrix).find(h=>h.better);
      if(top)result.push({name:entry.name,power,level:entry.level,price,currency,at:r.lastSeenAt,
        out:top.out.name,delta:top.delta,listingId:r.listingId,iv:p.ivTotal,tier:p.power});
    }
    return result.sort((a,b)=>b.delta-a.delta||a.price-b.price||b.at-a.at);
  }
  return {key,modes,identity,signature,total,member,event,chances,describe,swaps,market};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomCompetition;
