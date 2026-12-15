'use strict';

globalThis.RotomJournal=(()=>{
  const D=globalThis.RotomDeals??require('./negotiation-core');
  const norm=globalThis.RotomGuide.normalize;
  const key=(nick,part)=>'rotom:deals:v1:'+part+':'+encodeURIComponent(nick);
  const who=s=>String(s||'').trim().toLowerCase();
  const number=s=>Number(s?.replace(',','.'));
  const pos=n=>Number.isSafeInteger(n)&&n>0;
  function parse(text,now=Date.now()){
    const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
    const columns=line=>line.split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(v=>v.trim().replace(/^"|"$/g,'').replaceAll('""','"'));
    if(lines.length>20001||norm(columns(lines.shift()).join(';'))!=='data;tipo;item;quantidade;moeda;valor total;valor unitario;vendedor;comprador;nivel;shiny;nota;iv total;potencia;qualidade')
      throw Error('Use o CSV de Pokémon da Tabela de preços, com até 20 mil vendas.');
    const rows=[];
    for(const line of lines){
      if(line.length>1024)continue;
      const cols=columns(line);
      if(cols.length!==15)continue;
      const [date,type,item,qty,currency,amount,unit,a,b,l,shine,n,iv,p,q]=cols;
      const at=Date.parse(date.replace(' ','T')+':00-03:00');
      const name=item.replace(/\s+Nv\.?\s*[\d.]+$/i,'').replace(/^✨\s*/,'').trim();
      const level=number(l),gross=number(amount),seller=who(a),buyer=who(b);
      const note=number(n),quality=number(q),power=number(p),ivTotal=number(iv),shiny=norm(shine)==='sim';
      if(!/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(date)||!pos(at)||at>now||!name||name.length>80||
        norm(type)!=='pokemon'||!D.units.includes(currency)||qty!=='1'||!pos(gross)||number(unit)!==gross||
        !buyer||!seller||buyer===seller||buyer.length>64||seller.length>64||!pos(level)||
        !pos(ivTotal)||ivTotal<6||ivTotal>192||!pos(power)||power>5||!['','nao','sim'].includes(norm(shine))||
        ![quality,note].every(x=>Number.isFinite(x)&&x>0))continue;
      rows.push({at,name,level,shiny,ivTotal,power,quality,note,gross,currency,buyer,seller});
    }
    if(!rows.length)throw Error('Nenhuma venda válida no arquivo.');
    return rows;
  }
  const identity=p=>JSON.stringify([norm(p.name),p.shiny,p.ivTotal??p.iv,p.power,p.quality,p.note]);
  // No individual code in a CSV. Keep ambiguous chains out of the totals,
  // including simultaneous transfers and two indistinguishable purchases.
  function analyze(rows,nick,fx,prior={}){
    const me=who(nick),stock=new Map(),people=new Map(),mine=[],after=[],flips=[];
    const all=new Map();
    for(const r of [...(prior.mine||[]),...rows])all.set(JSON.stringify(r),r);
    const sorted=[...all.values()].sort((a,b)=>a.at-b.at),counts=new Map();
    for(const r of sorted){
      const key=JSON.stringify([identity(r),r.seller,r.at]);
      counts.set(key,(counts.get(key)||0)+1);
    }
    for(const r of sorted){
      if([r.buyer,r.seller].includes(me))mine.push(r);
      const match=identity(r),out=JSON.stringify([match,r.seller]),into=JSON.stringify([match,r.buyer]);
      const candidates=stock.get(out)||[];
      if(candidates.length===1&&counts.get(JSON.stringify([match,r.seller,r.at]))===1){
        const purchase=candidates[0];
        if(purchase.at<r.at&&purchase.level<=r.level&&purchase.seller!==r.buyer){
          const pair={purchase,sale:r},delta=D.result(purchase,r,fx);
          if(purchase.seller===me)after.push(pair);
          if(r.seller===me)flips.push(pair);
          else{
            const who=people.get(r.seller)||{name:r.seller,total:0,trained:0,cross:0,positive:0,estimated:0,profit:0};
            who.total++;
            if(r.level>purchase.level)who.trained++;
            if(r.currency!==purchase.currency)who.cross++;
            if(delta){who.estimated++;who.profit+=Math.round(delta.profit);if(delta.profit>0)who.positive++;}
            people.set(r.seller,who);
          }
        }
      }
      stock.delete(out);
      if(!stock.has(into))stock.set(into,[]);
      stock.get(into).push(r);
    }
    const merge=(old,current)=>[...new Map([...(old||[]),...current].map(x=>[JSON.stringify(x),x])).values()]
      .sort((a,b)=>b.sale.at-a.sale.at).slice(0,50);
    return {mine:mine.slice(-200),flips:merge(prior.flips,flips),after:merge(prior.after,after),
      people:[...people.values()].sort((a,b)=>b.total-a.total||b.positive-a.positive).slice(0,20),count:rows.length};
  }
  function append(log,event){
    const {code,type,name,level,gross,currency}=event;
    if(!/^[1-9]\d{0,23}$/.test(code)||!name||name.length>80||!pos(level)||!D.units.includes(currency)||
      !['Compra','Evolução','Venda','Revenda'].includes(type)||(!pos(gross)&&!(type==='Evolução'&&gross===0&&currency==='Coins')))
      throw Error('Confira código, espécie, nível e valor inteiro. Evolução usa Coins.');
    const prev=log.filter(x=>x.code===code).at(-1);
    const allowed=prev?({Compra:['Evolução','Venda'],Evolução:['Evolução','Venda'],Venda:['Revenda','Compra'],Revenda:['Revenda','Compra']})[prev.type]:['Compra','Venda'];
    if(!allowed.includes(type)||(prev&&prev.level>level)||type==='Evolução'&&currency!=='Coins')
      throw Error('Confira a sequência e o nível do mesmo código. Use Coins para custos de evolução.');
    if(log.length>=500)throw Error('Diário cheio. Limite de 500 registros.');
    return [...log,event];
  }
  function timeline(log,fx){
    const cards=new Map();
    for(const e of log){
      if(!cards.has(e.code))cards.set(e.code,{code:e.code,events:[],extra:0});
      const c=cards.get(e.code);
      if(e.type==='Compra'){c.buy=e;c.extra=0;c.sold=false;}
      if(e.type==='Evolução')c.extra+=e.gross;
      const delta=e.type==='Venda'&&c.buy?D.result(c.buy,e,fx,c.extra):null;
      if(e.type==='Venda')c.sold=true;
      c.last=e;
      c.events.push({...e,delta});
    }
    return [...cards.values()].reverse();
  }
  function basis(log,row){
    const matches=timeline(log,null).filter(c=>c.buy&&!c.sold&&norm(c.last.name)===norm(row.name)&&c.last.level===row.level);
    return matches.length===1?matches[0]:null;
  }
  return {key,parse,analyze,append,timeline,basis,identity};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomJournal;
