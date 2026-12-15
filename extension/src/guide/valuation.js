'use strict';

// Selling advice is separate from the purchase model and has no trading API.
globalThis.RotomValuation=(()=>{
  const G=globalThis.RotomGuide??require('./engine');
  const DAY=86400000,windowMs=14*DAY;
  const currencies=['Coins','Gemas'];
  const stats=['hp','atk','def','spatk','spdef','speed'];
  const positive=n=>Number.isFinite(n)&&n>0;
  const known=v=>v!==null&&v!==undefined&&v!=='';
  function features(p){
    const z=p.zState==='none'||p.zMove===false?false:
      p.zState==='present'||p.zMove===true||p.tmElemental?true:null;
    return {...p,zMove:z,aoeTm:p.aoeTm??p.tmAoe??null};
  }
  const fields=['level','power','note','quality','ivTotal','shiny','zMove','aoeTm','refinement'];
  // Match the exact form and explicit upgrades. Do not assign premiums to
  // correlated attributes already reflected in the grade.
  function distance(q,source,nearby=false){
    const p=features(source);
    let penalty=0,unknown=false;
    for(const key of ['power','shiny','zMove','aoeTm','refinement','tmElemental']){
      if(!known(q[key]))continue;
      if(!known(p[key])){
        // Old exports omit some upgrades. Never use a plain sale as proof
        // of a shiny, refined, elemental or AoE premium.
        if(q[key]!==false&&q[key]!==0)return null;
        unknown=true;continue;
      }
      if(key==='tmElemental'?G.normalize(q[key])!==G.normalize(p[key]):q[key]!==p[key])return null;
    }
    const differences=[];
    for(const [key,width] of [['level',Math.max(10,(q.level||0)*.25)],['ivTotal',20],['note',.10],['quality',.10]]){
      if(!known(q[key]))continue;
      if(!known(p[key]))return null;
      const delta=Math.abs(p[key]-q[key])/width;
      if(delta>1.000001){
        if(!nearby||delta>(key==='level'?2:2.5)+1e-6)return null;
        differences.push(key);
      }
      penalty+=delta;
    }
    const selected=stats.filter(k=>known(q.individualIVs?.[k]));
    for(const k of selected){
      if(!known(p.individualIVs?.[k])){
        if(!known(q.ivTotal)||!known(p.ivTotal))return null;
        unknown=true;penalty+=2/selected.length;continue;
      }
      const delta=Math.abs(p.individualIVs[k]-q.individualIVs[k]);
      if(delta>12)return null;
      penalty+=delta/(12*selected.length);
    }
    return {penalty,unknown,differences};
  }
  const saleKey=r=>r.saleId?'id:'+r.saleId:r.fingerprint?'fp:'+r.fingerprint:JSON.stringify([r.at,r.unitPrice,r.quantity,r.pokemon]);

  // These are individual observations, never inputs to the price bands.
  function nearbySales(q,pool,currency,seen,minutes){
    if(!positive(q.level)||!positive(q.power))return [];
    const candidates=[];
    for(const row of pool){
      if(row.currency!==currency||seen.has(saleKey(row)))continue;
      const fit=distance(q,row.pokemon,true);
      if(fit?.differences.length)candidates.push({row,...fit});
    }
    candidates.sort((a,b)=>a.penalty-b.penalty||b.row.at-a.row.at);
    const selected=[],used=new Set(minutes.keys());
    for(const {row,differences} of candidates){
      const minute=Math.floor(row.at/60000),key=saleKey(row);
      if(used.has(minute)||seen.has(key))continue;
      used.add(minute);seen.add(key);
      selected.push({row,differences});
      if(selected.length===3)break;
    }
    return selected;
  }
  function quantile(rows,f){
    const sorted=[...rows].sort((a,b)=>a.value-b.value);
    const total=sorted.reduce((n,r)=>n+r.weight,0);
    let n=0;
    for(const r of sorted){n+=r.weight;if(n>=total*f)return r.value;}
    return null;
  }
  // CSV times are rounded to minutes. Never backfill any minute covered
  // by a live row, nor use a CSV as evidence before its actual publication.
  function withArchive(sales,archive,availableAt){
    if(!positive(availableAt)||!Array.isArray(archive)||!archive.length)return sales;
    let first=Infinity;
    for(const r of sales)if(r.kind==='pokemon'&&r.currency==='Coins'&&positive(r.at))first=Math.min(first,r.at);
    const boundary=Math.floor(first/60000)*60000;
    const older=archive.filter(p=>p.at<boundary&&p.at<=availableAt&&positive(p.price)&&p.species)
      .map(p=>({currency:'Coins',kind:'pokemon',at:p.at,observedAt:availableAt,
        source:'CSV',unitPrice:p.price,quantity:1,pokemon:{...p,ivTotal:p.iv}}));
    return [...sales,...older];
  }
  function evaluate(query,sales,offers,now=Date.now(),{examplesLimit=8,offersLimit=4}={}){
    const q=features(query),name=G.normalize(q.name),mon=q.kind==='pokemon';
    const basic=mon&&(fields.some(k=>!known(q[k]))||!!q.zMove&&!q.tmElemental);
    const matches=r=>name&&r.kind===q.kind&&G.normalize(G.label(r))===name;
    const compare=r=>mon?distance(q,r.pokemon):{unknown:false,penalty:0};
    const pool=sales.filter(r=>matches(r)&&(!r.observedAt||r.observedAt<=now)&&positive(r.at)&&r.at<now&&now-r.at<=windowMs&&positive(r.unitPrice));
    const visible=offers.filter(r=>matches(r)&&r.lastSeenAt<=now&&now-r.lastSeenAt<DAY&&positive(r.lastPrice??r.price)
      &&['aberto','retencao','desconhecido'].includes(G.normalize(r.observedState||'aberto')));
    return Object.fromEntries(currencies.map(currency=>{
      const rows=[],seen=new Set(),minutes=new Map();
      for(const r of pool){
        if(r.currency!==currency)continue;
        const fit=compare(r);
        if(!fit)continue;
        const key=saleKey(r);
        if(seen.has(key))continue;
        seen.add(key);
        const minute=Math.floor(r.at/60000);
        minutes.set(minute,(minutes.get(minute)||0)+1);
        const lot=mon?0:Math.abs(Math.log2((r.quantity||1)/(q.quantity||1)));
        const weight=(fit.unknown ? .4 : 1)*2**(-(now-r.at)/(3*DAY))/(1+fit.penalty+lot*.2);
        rows.push({row:r,value:r.unitPrice,minute,weight,unknown:fit.unknown});
      }
      // When there are enough resolved matches, don't dilute them with
      // records whose extras or IV distribution were unavailable.
      const resolved=rows.filter(x=>!x.unknown&&x.row.source!=='CSV');
      if(resolved.length>=5&&new Set(resolved.map(x=>x.minute)).size>=3&&
          resolved.some(x=>now-x.row.at<=3*DAY)){
        rows.length=0;minutes.clear();
        for(const x of resolved){
          rows.push(x);minutes.set(x.minute,(minutes.get(x.minute)||0)+1);
        }
      }
      rows.sort((a,b)=>b.row.at-a.row.at);
      // Bound the influence of bursts, even for listings with different IDs.
      for(const r of rows)r.weight/=minutes.get(r.minute);
      const listings=visible.filter(r=>r.currency===currency&&compare(r))
        .sort((a,b)=>(a.lastPrice??a.price)-(b.lastPrice??b.price));
      const count=rows.length,distinct=minutes.size,last=rows[0]?.row.at??null;
      const result={currency,count,distinct,last,archive:rows.filter(x=>x.row.source==='CSV').length,first:rows.at(-1)?.row.at??null,
        examples:rows.slice(0,examplesLimit).map(x=>x.row),offers:listings.slice(0,offersLimit),competition:listings.length,
        countDay:rows.filter(r=>now-r.row.at<=DAY).length,
        volumeDay:rows.reduce((n,x)=>n+(now-x.row.at<=DAY?(x.row.quantity||1):0),0),
        volume:rows.reduce((n,x)=>n+(x.row.quantity||1),0),basic,unknown:rows.some(r=>r.unknown),
        confidence:'insuficiente',prices:null,trend:null,observedMedian:null,nearby:[]};
      if(count<5||distinct<3||now-last>3*DAY){
        result.reason=count<5?'Menos de 5 vendas comparáveis':distinct<3?'Vendas concentradas em menos de 3 minutos distintos':'Última venda há mais de 72 h';
        if(mon&&count<5){
          result.nearby=nearbySales(q,pool,currency,seen,minutes);
          if(distinct>=3&&now-last<=3*DAY){
            const sorted=rows.map(r=>r.value).sort((a,b)=>a-b);
            const middle=(sorted[Math.floor((count-1)/2)]+sorted[Math.floor(count/2)])/2;
            if(sorted.at(-1)-sorted[0]<=middle)result.observedMedian=middle;
          }
        }
        return [currency,result];
      }
      const [low,mid,high]=[.25,.5,.75].map(f=>Math.max(1,Math.round(quantile(rows,f))));
      result.spread=(high-low)/mid;
      if(result.spread>1){
        result.reason='Preços muito dispersos. Refine a ficha.';
        return [currency,result];
      }
      const recent=rows.filter(x=>now-x.row.at<DAY),prior=rows.filter(x=>now-x.row.at>=DAY);
      if(recent.length>=3&&prior.length>=3)result.trend=quantile(recent,.5)/quantile(prior,.5)-1;
      result.prices=[low,mid,high];
      const limited=basic||result.unknown||result.archive>0||distinct<6||result.spread>.45||now-last>DAY||Math.abs(result.trend||0)>.35;
      result.confidence=limited?'baixa':distinct>=15&&result.spread<=.2?'alta':'média';
      return [currency,result];
    }));
  }
  function proceeds({price,currency,kind,days=1,quantity=1,cost=null}){
    const mon=kind==='pokemon';
    if(!currencies.includes(currency)||!['pokemon','item'].includes(kind)||!Number.isSafeInteger(price)||price<=0||
      !Number.isSafeInteger(quantity)||quantity<1||(mon&&quantity!==1)||
      (cost!=null&&(!Number.isSafeInteger(cost)||cost<0||!Number.isSafeInteger(cost*quantity))))return null;
    const gross=price*quantity;
    const net=G.net(gross,currency,mon,mon?days:1);
    if(!net)return null;
    const liquid=net.after-(currency==='Coins'?net.pension:0);
    return {gross,fee:gross-net.after,liquid,pension:net.pension,profit:cost==null?null:liquid-cost*quantity};
  }
  function warn(price,report){
    return positive(price)&&!!report?.prices&&price<report.prices[0]&&price<report.prices[1]*.8;
  }
  return {currencies,stats,features,distance,withArchive,evaluate,proceeds,warn};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomValuation;
