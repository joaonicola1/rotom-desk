'use strict';

// Private, per-trainer evidence. No balances, rival names, authorizations,
// full messages or game controls are kept here.
globalThis.RotomProof=(()=>{
  const J=globalThis.RotomJournal??require('./negotiation-journal');
  const key=nick=>J.key(nick,'proof');
  const id=s=>typeof s==='string'&&/^[1-9]\d{0,23}$/.test(s);
  const norm=globalThis.RotomGuide.normalize;
  const number=s=>Number(s?.replaceAll('.',''));
  const code=s=>{
    const ids=[...s.matchAll(/\bidentidade\s*[:·-]?\s*#\s*([1-9]\d{0,23})\b/gi)];
    return ids.length===1?ids[0][1]:null;
  };
  function purchase(s,currency,now){
    if(!['Coins','Gemas'].includes(currency)||!s||s.length>512)return null;
    s=s.replace(/\s+/g,' ').trim();
    const match=s.match(/^✨?\s*([\p{L} .'’♀♂\-0-9]{1,80}?)\s*Nv\.?\s*([\d.]+)\b/iu);
    const dates=[...s.matchAll(/(\d{2})\/(\d{2})\/(\d{4}),?\s+(\d{2}:\d{2})(?::\d{2})?\s*(?:🪙|💎|Coins?|Gemas?)?\s*(\d{1,3}(?:\.\d{3})+|\d+)(?=\s|$)/gi)];
    if(!match||dates.length!==1||s.match(/\bNv\.?\s*\d/gi)?.length!==1)return null;
    const [,d,m,y,time,price]=dates[0],level=number(match[2]),gross=number(price);
    const at=Date.parse(y+'-'+m+'-'+d+'T'+time+':00-03:00');
    if(!Number.isSafeInteger(at)||at<=0||at>now||![level,gross].every(v=>Number.isSafeInteger(v)&&v>0))return null;
    return {name:match[1].trim(),level,gross,currency,at};
  }
  function attempt(mode,h,at,individual){
    const cost=h.cost??h.price;
    if(!['PvP','Feira'].includes(mode)||!id(h.listingId)||!Number.isSafeInteger(cost)||cost<=0)return null;
    return {mode,at,listingId:h.listingId,name:h.name,kind:h.kind,level:h.pokemon?.level||null,
      code:id(individual)?individual:null,gross:cost,currency:h.currency,
      lag:h.retainedUntil&&Number.isSafeInteger(h.retainedUntil)?at-h.retainedUntil:null};
  }
  function evidence(s,listing,nick,entered=false){
    if(!nick||!id(listing)||s.length>6000)return null;
    const t=norm(s).replace(/\s+/g,' ');
    if([...t.matchAll(/(?:anuncio|oferta|lote)\s*#\s*(\d+)\b/g)].some(m=>m[1]!==listing))return null;
    const group=/(?:sorteio|disputa)/.test(t);
    const delivered=/\b(?:compra concluida|compra realizada com sucesso|entrega confirmada|compra entregue)\b/.test(t);
    if(!delivered&&!group)return null;
    const changes={};
    if(delivered)changes.delivered=true;
    if(group){
      const count=Number(t.match(/(?:participantes|treinadores)\s*[:·-]?\s*(\d{1,6})\b/)?.[1]||
        t.match(/\b(\d{1,6})\s+(?:participantes|treinadores)/)?.[1]);
      if(count>0)changes.participants=count;
      if(/voce (?:entrou|esta participando|participa)|sua participacao (?:foi )?confirmada/.test(t))changes.entered=true;
      const winner=t.match(/\b(?:vencedor|ganhador|sorteado)\s*[:·-]\s*@?([\p{L}\d_-]+)(?=$|\s|[!.])/u)?.[1];
      if(/voce (?:ganhou|venceu) (?:a disputa|o sorteio)/.test(t)||winner===norm(nick))changes.result='win';
      else if(/voce (?:perdeu a disputa|nao (?:ganhou|venceu) o sorteio|nao foi sorteado)/.test(t)||
        winner&&(entered||changes.entered)&&!['aguardando','pendente','sorteando','indefinido'].includes(winner))changes.result='loss';
    }
    return Object.keys(changes).length?changes:null;
  }
  // History timestamps are minute-granular. Require an exact individual
  // code or listing and price, and one unambiguous order in the time window.
  function record(book,r){
    const attempts=book?.attempts||[],receipts=book?.receipts||[];
    if(!id(r.code)||!['Coins','Gemas'].includes(r.currency)||!r.name||
      ![r.gross,r.at,r.level].every(n=>Number.isSafeInteger(n)&&n>0))return book;
    if(receipts.some(x=>x.code===r.code&&x.at===r.at&&x.gross===r.gross&&x.currency===r.currency))return book;
    const matches=attempts.filter(a=>a.kind==='pokemon'&&a.result!=='loss'&&
      (a.code===r.code||!a.code&&a.listingId===r.listingId)&&a.level===r.level&&norm(a.name)===norm(r.name)&&
      a.gross===r.gross&&a.currency===r.currency&&a.at-r.at<60000&&r.at-a.at<60000);
    return {receipts:[r,...receipts].sort((a,b)=>b.at-a.at).slice(0,250),
      attempts:attempts.map(a=>matches.length===1&&a===matches[0]?{...a,code:r.code,delivered:true}:a)};
  }
  function basis(log,receipts,row,code){
    if(!id(code)){
      const possible=J.basis(log,row);
      return possible?{...possible,source:'Possível'}:null;
    }
    const c=J.timeline(log,null).find(x=>x.code===code);
    const buys=receipts.filter(x=>x.code===code).sort((a,b)=>b.at-a.at);
    const buy=buys[0];
    if(c&&!c.buy)return null;
    if(!buy)return c?.buy&&!c.sold&&c.last.level<=row.level?{...c,source:'Diário'}:null;
    if(buys[1]?.at===buy.at||buy.level>row.level||c?.sold&&!(buy.at>c.last.at))return null;
    if(c?.buy&&!c.sold&&(c.buy.currency!==buy.currency||c.buy.gross!==buy.gross))return null;
    const extra=c&&!c.sold?c.events.filter(e=>e.type==='Evolução'&&e.at>=Math.max(buy.at,c.buy.at))
      .reduce((s,e)=>s+e.gross,0):0;
    return {code,buy,extra,source:'Recibo'};
  }
  return {key,id,code,purchase,attempt,evidence,record,basis};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomProof;
