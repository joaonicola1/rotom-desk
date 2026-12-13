'use strict';
// Run locally with a JSON array of sanitized sale records on stdin. No names
// of players or raw transactions are printed or sent anywhere.
const V=require('../extension/src/guide/valuation');
const G=require('../extension/src/guide/engine');
const median=xs=>{
  const a=xs.slice().sort((x,y)=>x-y);
  return a.length?(a[(a.length-1)>>1]+a[a.length>>1])/2:null;
};
function summarize(rows){
  const usable=rows.filter(r=>r.relative);
  const bands=['quick','reference','patient'].map((name,i)=>{
    const deltas=usable.map(r=>r.relative[i]);
    return [name,{medianAbsError:median(deltas.map(Math.abs)),
      belowSale:deltas.length?deltas.filter(v=>v<0).length/deltas.length:null,
      belowBy20:deltas.length?deltas.filter(v=>v<-.2).length/deltas.length:null}];
  });
  const sparse=rows.filter(r=>r.observedError!=null);
  return {sales:rows.length,priced:usable.length,...Object.fromEntries(bands),
    observed:{count:sparse.length,medianAbsError:median(sparse.map(r=>Math.abs(r.observedError)))},
    withNearby:rows.filter(r=>r.nearby).length};
}
function validate(rows,{asObserved=true}={}){
  const buckets=new Map(),groups=new Map();
  function add(tag,result){
    if(!groups.has(tag))groups.set(tag,[]);
    groups.get(tag).push(result);
  }
  const ordered=rows.filter(r=>r&&['item','pokemon'].includes(r.kind)&&G.label(r)&&
    V.currencies.includes(r.currency)&&Number.isFinite(r.at)&&r.unitPrice>0).sort((a,b)=>a.at-b.at);
  for(const r of ordered){
    const name=G.label(r);
    const tag=r.currency+'/'+r.kind;
    const key=tag+'/'+G.normalize(name);
    if(!buckets.has(key))buckets.set(key,[]);
    const bucket=buckets.get(key);
    // Both the execution time and the local arrival time must precede the
    // target. A whole imported batch cannot be used to predict itself.
    if(r.source==='CSV'){bucket.push(r);continue;}
    const prior=bucket.filter(x=>x.at<r.at&&(!asObserved||(x.observedAt>0&&x.observedAt<r.at)));
    const q={...r.pokemon,name,kind:r.kind,quantity:r.quantity};
    const report=V.evaluate(q,prior,[],r.at)[r.currency];
    const result={relative:report.prices?.map(p=>(p-r.unitPrice)/r.unitPrice),
      observedError:report.observedMedian==null?null:(report.observedMedian-r.unitPrice)/r.unitPrice,
      nearby:report.nearby.length>0};
    add(tag,result);add(key,result);
    add(tag+' / volume '+(report.countDay<5?'0–4':report.countDay<20?'5–19':'20+'),result);
    bucket.push(r);
  }
  return Object.fromEntries([...groups].map(([k,values])=>[k,summarize(values)]));
}
if(require.main===module){
  let input=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
  if(!Array.isArray(input))throw Error('Esperado um array JSON de vendas.');
  const arg=process.argv.find(x=>x.startsWith('--archive-known-at='));
  if(arg){
    const at=Date.parse(arg.slice('--archive-known-at='.length));
    if(!Number.isFinite(at))throw Error('Data de disponibilidade inválida.');
    input=V.withArchive(input,require('../extension/data/sales.json'),at);
  }
  console.log(JSON.stringify(validate(input,{asObserved:!process.argv.includes('--by-sale-time')}),null,2));
}
module.exports={validate};
