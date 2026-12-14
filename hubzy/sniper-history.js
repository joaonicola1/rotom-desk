'use strict';

// History is diagnostic only. It never restores listings, authorizes a click
// or delays the durable consumption of the one-shot order.
globalThis.RotomSniperHistory=(()=>{
  const S=RotomSniperCore;
  const labels={request:'Consulta',analysis:'Análise',queue:'Espera',team:'PvP',search:'Busca',
    power:'Ficha',release:'Aguardando liberação',save:'Autorização',submit:'Confirmação'};
  const format=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:1});
  const ms=n=>format(n)+' ms';
  function create(db,redraw){
    let entries=[],owner='',error='',revision=0,serial=Promise.resolve();
    const pending=new Map();
    function load(name,rows){
      owner=name;error='';revision++;
      entries=Array.isArray(rows)?rows.slice(0,20):[];
    }
    function append(name,entry){
      const key=S.historyKey(name);
      serial=serial.then(async()=>{
        const write=async()=>{
          const old=(await db.get(key))[key];
          const rows=[entry,...(Array.isArray(old)?old:[])].slice(0,20);
          await db.set({[key]:rows});
          if(name===owner){load(name,rows);redraw();}
        };
        if(navigator.locks)await navigator.locks.request(key,write);
        else await write();
      }).catch(()=>{
        if(name===owner){error='Falha ao salvar o histórico local.';revision++;redraw();}
      });
    }
    function track(leads,timing,at){
      const current=new Set();
      for(const hit of leads){
        const key=S.opportunity(hit);
        current.add(key);
        if(!pending.has(key))pending.set(key,{owner,trace:S.trace(hit,timing,at)});
      }
      for(const [key,item] of pending){
        if(!current.has(key)&&!item.running)end(key,item.blocked||'Oferta vencida ou fora dos filtros.');
      }
    }
    function end(key,reason,sent=false){
      const item=pending.get(key);
      if(!item)return;
      pending.delete(key);
      append(item.owner,item.trace.finish(reason,sent));
    }
    function clear(reason){
      for(const key of pending.keys())end(key,reason);
    }
    function draw(node){
      if(!node||node.dataset.revision===String(revision))return;
      node.dataset.revision=String(revision);
      node.replaceChildren();
      if(error||!entries.length){
        const help=document.createElement('small');
        help.textContent=error||'Nenhuma oportunidade com compra autorizada nesta conta.';
        node.append(help);
      }
      for(const e of entries){
        if(!e||!Number.isFinite(e.at)||!Number.isFinite(e.price)||!Number.isFinite(e.total))continue;
        const tile=document.createElement('details'),title=document.createElement('summary');
        tile.className='sn-tile';
        title.textContent=(e.sent?'Enviada':'Não enviada')+' · '+e.name+' · '+format(e.price)+' '+(e.currency==='Gemas'?'Gemas':'Coins');
        tile.append(title);
        const line=text=>{
          const el=document.createElement('small');
          el.textContent=text;
          tile.append(el);
        };
        line(new Date(e.at).toLocaleString('pt-BR')+' · #'+e.listingId+' · '+(e.manual?'RMT manual':'Coletor'));
        line(e.reason);
        line('Vaga de '+e.slot+' · Detecção até desfecho em '+ms(e.total));
        if(Number.isFinite(e.lead))line('Detecção '+format(Math.abs(e.lead)/1000)+' s '+(e.lead>0?'antes':'após')+' a liberação prevista');
        if(Number.isFinite(e.reaction))line('Botão liberado até o clique em '+ms(e.reaction));
        for(const [stage,label] of Object.entries(labels))
          if(Number.isFinite(e.stages?.[stage]))line(label+' · '+ms(e.stages[stage]));
        node.append(tile);
      }
    }
    return {load,track,clear,draw,end,get:hit=>pending.get(S.opportunity(hit))};
  }
  return {create};
})();
