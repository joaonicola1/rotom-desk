'use strict';

// Explicit local search. The results never enter the live queue or change
// observation dates. Only the game can reconfirm an individual listing.
globalThis.RotomSniperReview=(()=>{
  function mount(root,{collector,cfg,env,valid,verify,esc,money,pct,unit}){
    const I=RotomUpgradeIntel;
    const button=root.querySelector('#sn-archive');
    const list=root.querySelector('#sn-results');
    const live=()=>root.isConnected&&button.isConnected&&valid();
    let busy=false,hits=[];
    const when=t=>new Date(t).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
    function render(){
      if(!live())return;
      const shown=hits.filter(h=>!unit()||h.currency===unit());
      list.innerHTML=shown.length?shown.map(h=>`<article class="sn-tile">
        <strong>${esc(h.name)} · ${money(h.price,h.currency)}</strong>
        <small>Nv. ${h.pokemon.level} · P${h.pokemon.power} · IV ${h.pokemon.ivTotal} · #${h.listingId}</small>
        <small>${I.major(h)?'<b class="sn-tag">Destaque na vaga</b> · ':''}Por ${esc(h.out.name)} · +${pct({...h,base:h.out.pvp})} na vaga · +${pct(h)} no time</small>
        <small>Ataque ${h.after.attack.length}/18 · Defesa ${h.after.safe.length}/18 · ${esc(I.describe(I.fit(h,cfg,env())))}</small>
        <small>Coleta automática · ${when(h.at)}</small>
        <small role="status">${esc(h.status||'Disponibilidade desconhecida')}</small>
        <button data-verify="${h.listingId}" ${busy?'disabled':''}>Reconfirmar no RMT</button>
      </article>`).join(''):'<small>Sem candidatos nesta moeda e janela. O catálogo local pode cobrir menos de 24 h.</small>';
    }
    button.onclick=async e=>{
      if(!e.isTrusted||!live()||busy)return;
      busy=button.disabled=true;hits=[];
      list.textContent='Comparando o catálogo local…';
      try{
        const sales=await collector.exportHistoryRows();
        if(!live())return;
        const review=I.archive(cfg,env(),sales);
        await collector.visitPokemon(review.visit,live);
        hits=review.list();busy=false;render();
      }catch{if(live())list.textContent='Catálogo indisponível. Tente de novo.';}
      finally{busy=button.disabled=false;}
    };
    list.onclick=async e=>{
      if(!e.isTrusted||!live()||busy)return;
      const hit=hits.find(h=>h.listingId===e.target.dataset.verify);
      if(!hit)return;
      if(Date.now()-hit.at>=86400000){hit.status='Fora da janela. Atualize a busca.';render();return;}
      busy=button.disabled=true;
      hit.status='Conferindo preço, atributos e poder…';render();
      try{
        const result=await verify(hit,live);
        if(result?.price){
          const outside=result.price>I.alertCap(cfg,result.currency)||result.price>RotomSniperCore.funds(env(),result.currency);
          hit.status='Preço alterado para '+money(result.price,result.currency)+
            (outside?' · Acima do limite ou saldo.':' · Dentro do limite e do saldo. Só aviso.');
        }else hit.status=({confirmed:'Confirmado no RMT',power:'Ficha ou poder não confirmado.',
          different:'Os atributos não conferem.',unavailable:'Anúncio sem preço ou compra liberada.',
          missing:'Anúncio não localizado com os filtros. Isso não comprova venda.',wait:'Aguarde a fila e feche as janelas do jogo.'})[result]||
          'Sem confirmação. A oferta pode estar em outra página.';
      }catch{hit.status='Leitura interrompida.';}
      finally{
        hit.status='Consulta manual · '+when(Date.now())+' · '+hit.status;
        busy=button.disabled=false;render();
      }
    };
    return ()=>{if(hits.length)render();};
  }
  return {mount};
})();
