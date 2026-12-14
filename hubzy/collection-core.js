'use strict';

// A review list only. A weaker copy does not authorize moving or selling it.
globalThis.RotomCollection=(()=>{
  const day=86400000;
  const sources={farm:'Equipe',collection:'Coleção',depot:'Depot'};
  const roles={active:'Titular',reserve:'Reserva',project:'Evolução',hold:'Protegido',
    review:'Conferir',sale:'Avaliar venda',discard:'Avaliar descarte'};
  const options={auto:'Classificação automática',hold:'Proteger',reserve:'Reservar',project:'Planejar evolução'};
  const key=nick=>'rotom:collection:v1:'+encodeURIComponent(nick);
  const plans=nick=>'rotom:collection:plans:v1:'+encodeURIComponent(nick);
  const lineKey=(nick,mode)=>'rotom:lineup:v1:'+mode+':'+encodeURIComponent(nick);
  const list=x=>Array.isArray(x)?x:[];
  const fresh=(at,now)=>Number.isSafeInteger(at)&&at>0&&at<=now&&now-at<day;
  // The level and box can change. A collision must protect both cards.
  const identity=p=>JSON.stringify([p.name,p.shiny,p.power,p.ivTotal,p.quality,p.note]);
  const valid=p=>!!p?.name&&Number.isSafeInteger(p.level)&&p.level>0&&typeof p.shiny==='boolean'&&
    Number.isInteger(p.power)&&p.power>=1&&p.power<=5&&Number.isInteger(p.ivTotal)&&p.ivTotal>=6&&
    p.ivTotal<=192&&Number.isFinite(p.quality)&&p.quality>0&&Number.isFinite(p.note)&&p.note>=0;
  const candidate=r=>r.role==='sale'||r.role==='discard';
  const validTeam=t=>list(t).length===5&&t.every(p=>p?.name&&Number.isSafeInteger(p.level)&&p.level>0);
  // Require every visible aspect to be at least as good. A stronger total
  // alone is insufficient for a tournament with a level cap.
  function dominates(a,b){
    return a.name===b.name&&a!==b&&valid(a)&&a.level>=b.level&&a.ivTotal>=b.ivTotal&&
      a.quality>=b.quality&&a.note>b.note&&a.power>=b.power;
  }
  function dataKeys(nick){
    return [key(nick),plans(nick),RotomCompetition.key(nick),RotomAccount.key(nick),RotomSniperCore.key(nick),
      ...Object.keys(RotomCompetition.modes).map(m=>lineKey(nick,m))];
  }
  function context(data,nick){
    const [inventory,choices,book,account,sniper]=dataKeys(nick).map(k=>data[k]);
    const teams=list(account?.teams);
    const drafts=Object.keys(RotomCompetition.modes).flatMap(mode=>list(data[lineKey(nick,mode)]?.ids)
      .map(id=>{const [name,level]=String(id).split('|');return {name,level:Number(level)};}));
    return {inventory,choices,book,ranked:teams.at(-1),prior:teams.slice(0,-1).flatMap(t=>list(t.team)),
      drafts,reference:sniper?.nick===nick?list(sniper.team):[]};
  }
  function review({inventory={},choices={},book={},ranked,prior=[],drafts=[],reference=[]},now){
    const rows=Object.keys(sources).flatMap(source=>list(inventory[source]?.rows).map(p=>({...p,source})));
    const reasons=[],expirations=[];
    const current=at=>{
      if(!fresh(at,now))return false;
      expirations.push(at+day);
      return true;
    };
    for(const [id,name] of Object.entries(sources)){
      const box=inventory[id];
      if(!box||!current(box.at)||box.partial||!Array.isArray(box.rows)||box.rows.some(p=>!valid(p))||
        (id==='farm'&&box.rows.length!==5)||(box.count!=null&&box.rows.length!==box.count))reasons.push(name);
    }
    const use=new Map(),unmatched=new Map(),planned=[...drafts,...prior,...reference];
    const register=(team,label)=>{
      if(!validTeam(team)){reasons.push(label);return;}
      for(const t of team){
        const matches=rows.filter(p=>p.name===t.name&&p.level===t.level);
        // Farm can level a starter between two board reads. Keep the board
        // visible without guessing which copy was registered.
        if(!matches.length){
          const entry=label+' (Nv. '+t.level+' salvo)';
          unmatched.set(t.name,[...(unmatched.get(t.name)||[]),entry]);
        }
        const tag=matches.length>1?label+' (conferir exemplar)':label;
        for(const p of matches)use.set(p,[...(use.get(p)||[]),tag]);
      }
    };
    register(ranked?.team,'PvP');
    if(!current(ranked?.seen)&&!reasons.includes('PvP'))reasons.push('PvP');
    for(const [mode,label] of [['amador','Amador'],['showdown','Showdown'],['mundial','Mundial']]){
      const entry=book[mode];
      if(!entry||entry.start+day<=now)continue;
      if(!Number.isSafeInteger(entry.start))reasons.push(label);
      register(entry.team,label);
      if(!current(entry.at)&&!reasons.includes(label))reasons.push(label);
    }
    const groups=new Map(),counts=new Map();
    for(const p of rows){
      const id=identity(p);
      if(!groups.has(p.name))groups.set(p.name,[]);
      groups.get(p.name).push(p);
      counts.set(id,(counts.get(id)||0)+1);
    }
    const result=rows.map(p=>{
      const id=identity(p),same=groups.get(p.name),choice=choices[id];
      const tags=use.get(p)||[];
      if(p.source==='farm')tags.unshift('Farm');
      const duplicate=counts.get(id)>1,manual=Object.hasOwn(options,choice)?choice:'auto';
      const pending=unmatched.get(p.name);
      const assess=(role,why)=>({...p,id,role,why:why+(pending?' · Conferir '+pending.join(' e '):''),tags,duplicate,manual});
      if(tags.length)return assess('active',tags.join(' · ')+(duplicate?' · fichas iguais protegidas':''));
      if(!valid(p)||duplicate)return assess('review',duplicate?'Fichas iguais. Ambas ficam protegidas.':'Ficha incompleta. Confira no jogo.');
      if(manual!=='auto')return assess(manual,'Plano escolhido por você.');
      if(p.xp||p.special||p.shiny||p.power===5)return assess('hold',p.xp?'Exp. Share ativo.':'Exemplar especial ou com melhoria.');
      if(pending)return assess('reserve','Espécie usada com outro nível');
      if(planned.some(t=>t.name===p.name))return assess('reserve','Espécie em plano, referência ou formação anterior.');
      if(p.ivTotal>=150||p.power>=4&&p.quality>=1.5)return assess('project','IV alto ou boa qualidade para a potência. Confira a evolução disponível.');
      if(p.power>=4||p.note>=3.7)return assess('hold','Potência ou nota alta. Confira o potencial antes de qualquer saída.');
      if(same.length===1)return assess('hold','Único exemplar observado da espécie.');
      const better=same.filter(q=>dominates(q,p)).sort((a,b)=>b.note-a.note)[0];
      if(!better)return assess('reserve','Nenhuma outra cópia iguala os atributos e supera a nota.');
      if(reasons.length)return assess('review','Atualize as leituras antes de avaliar uma saída.');
      if(p.note>=3.5&&p.level<50)return assess('hold','Boa nota. Abaixo do nível 50 para o RMT comum.');
      const reason='Outra cópia · Nv. '+better.level+' · IV '+better.ivTotal+' · N '+decimal(better.note)+'. ';
      if(p.note>=3.5)return assess('sale',reason+'Atende a nível e nota. Confira restrições no RMT.');
      if(p.note<2.5&&p.ivTotal<120&&p.power<=2&&p.quality<1.5)
        return assess('discard',reason+'Nota baixa. Verifique os IVs individuais antes de decidir.');
      return assess('hold','Fora do corte comum do RMT. Sem indicação segura de descarte.');
    });
    return {rows:result,reasons,expires:expirations.length?Math.min(...expirations):null};
  }
  const decimal=v=>Number.isFinite(v)?v.toFixed(3).replace('.',','):'—';
  return {key,plans,lineKey,identity,sources,roles,options,dataKeys,context,valid,review,decimal,candidate,fresh};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomCollection;
