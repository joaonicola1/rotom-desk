'use strict';

globalThis.RotomTrade=(()=>{
  const M=RotomBook,D=RotomBuyDOM;
  const money=(n,c)=>Math.round(n).toLocaleString('pt-BR')+' '+c;
  const date=t=>new Date(t).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  const age=(now,t)=>now-t<60000?'agora':now-t<3600000?'há '+Math.floor((now-t)/60000)+' min':date(t);
  function mount(host,{db,esc,fmt,readMarket}){
    const name=D.account(),key=M.key(name);
    let tab='own',book=null,groups=new Map(),now=0,busy=false,attemptedAt=0;
    const root=document.createElement('section');
    root.id='rd-trade';host.replaceChildren(root);
    const $=id=>root.querySelector('#trd-'+id);
    const alive=()=>root.isConnected&&name&&D.account()===name;
    root.innerHTML=`<style>
      #rd-trade .trd-heading,#rd-trade .trd-row{display:flex;align-items:baseline;justify-content:space-between;gap:6px;flex-wrap:wrap}
      #rd-trade .trd-heading{margin:0 0 8px}
      #rd-trade .trd-heading b{font-size:15px}
      #rd-trade .trd-row b{color:#ffe6a2}
      #rd-trade .trd-row strong{color:#a9efcb;font-variant-numeric:tabular-nums}
      #rd-trade article{padding:10px 11px;background:#291b27;border:1px solid #88515c;border-radius:7px;margin:7px 0}
      #rd-trade small{display:block;color:#f4d7c5;margin:3px 0;line-height:1.45}
      #rd-trade .trd-note{color:#ffdc97}
      #rd-trade .trd-bars{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:6px 0}
      #rd-trade .trd-bars div{padding:7px 9px;background:#462b39;border-radius:5px}
      #rd-trade .trd-bars b{display:block;color:#fff3d5;font-size:15px}
      #rd-trade .trd-buttons{display:flex;gap:6px;margin:7px 0 9px}
      #rd-trade .trd-buttons button{flex:1;padding:7px 4px}
      #rd-trade .tabs button{flex:1}
      #rd-trade .tabs button::before{display:none}
      #trd-msg:not(:empty){padding:7px 0;color:#ffe2a3}
      #rd-trade .trd-filter{display:grid;grid-template-columns:1fr 1.15fr 1fr;gap:6px}
      #rd-trade select{padding:6px 3px;font-size:12px}
      #rd-trade article details{margin:7px 0 0;padding:6px 8px;font-size:12px}
    </style>
    <div class="trd-heading"><b>Meu mercado</b><small>${esc(name)}</small></div>
    <div class="tabs"><button data-tab="own">Anúncios</button><button data-tab="sales">Vendas</button><button data-tab="resale">Revenda</button></div>
    <div id="trd-stamp"></div>
    <div class="trd-buttons"><button class="action" id="trd-sync">Ler meu RMT</button><button id="trd-refresh">Rever preços</button></div>
    <small id="trd-msg" role="status"></small>
    <div id="trd-filters" class="trd-filter" hidden>
      <label>Moeda<select id="trd-unit"><option>Coins</option><option>Gemas</option></select></label>
      <label>Categoria<select id="trd-kind"><option value="all">Tudo</option><option value="item">Itens</option><option value="pokemon">Pokémon</option></select></label>
      <label>Retorno mín.<select id="trd-min"><option value="0">Positivo</option><option value="5" selected>5%</option><option value="10">10%</option><option value="20">20%</option></select></label>
    </div>
    <label id="trd-competition" hidden><input type="checkbox" id="trd-lower">Só com concorrente mais barato</label>
    <div id="trd-content"></div>
    <details><summary>Origem dos dados</summary>
      <small>Ler meu RMT abre Meus anúncios e a primeira página de Vendas. Salva a leitura só neste perfil. Não compra, edita ou remove anúncios. Interagir com o jogo interrompe a leitura.</small>
      <small>Rever preços consulta a Feira local. Concorrentes foram vistos nas últimas 2 h e podem ter saído. A referência usa vendas comparáveis de até 14 dias. Uma oferta ausente não conta como venda.</small>
      <small>Na revenda, a saída usa o menor valor entre o primeiro quartil das vendas e uma unidade monetária abaixo do próximo concorrente. Lucro estimado para o lote inteiro, após taxa e um dia de pensão para Pokémon. O giro considera vendas semelhantes em 24 h. Não há garantia de venda.</small>
    </details>`;
    const buttons=[...root.querySelectorAll('[data-tab]')];
    const title=r=>esc((r.quantity>1?fmt(r.quantity)+'× ':'')+r.name);
    const partial=page=>(page.more?'<small>Há mais registros no RMT.</small>':'')+
      (page.omitted?'<small>'+fmt(page.omitted)+' registros fora do recorte de itens e Pokémon.</small>':'');
    function listing(r,report){
      const other=report.offers[0],floor=other?.lastPrice??other?.price;
      const delta=r.price-floor;
      const unit=n=>money(n,r.currency);
      return `<article><div class="trd-row"><b>${title(r)}</b><strong>${unit(r.price)}${r.quantity>1?' / un.':''}</strong></div>
        <small>#${r.listingId} · Acompanhado desde ${date(r.since)}</small>
        ${r.priorPrice?`<small>Preço anterior · ${unit(r.priorPrice)}</small>`:''}
        ${other?`<small>Menor concorrente · ${unit(floor)} · ${age(now,other.lastSeenAt)}</small>
          <small class="trd-note">${delta?unit(Math.abs(delta))+(delta>0?' acima':' abaixo')+' do menor preço':'Empate no menor preço'} · ${fmt(report.competition)} ${report.competition===1?'oferta comparável':'ofertas comparáveis'}</small>`:
          '<small>Sem concorrente comparável recente.</small>'}
        <small>${report.prices?'Mediana de venda · '+unit(report.prices[1])+' · '+fmt(report.count)+' vendas':'Sem referência de venda confiável.'}</small></article>`;
    }
    function sales(){
      const {rows}=book.sales;
      const totals=['Coins','Gemas'].map(c=>{
        const sum=rows.filter(r=>r.currency===c).reduce((n,r)=>n+r.gross,0);
        return '<div><small>Bruto em '+c+'</small><b>'+fmt(sum)+'</b></div>';
      });
      return '<small>Primeira página do histórico de vendas</small><div class="trd-bars">'+totals.join('')+'</div>'+
        partial(book.sales)+(rows.length?rows.map(r=>`<article><div class="trd-row"><b>${title(r)}</b><strong>${money(r.gross,r.currency)}</strong></div>
          <small>${date(r.at)}${r.quantity>1?' · '+money(r.gross/r.quantity,r.currency)+' / un.':''}</small></article>`).join(''):
        '<p>Nenhuma venda de item ou Pokémon nesta página.</p>');
    }
    function resale(){
      const currency=$('unit').value,gems=currency==='Gemas',balance=D.balance(currency);
      const min=Number($('min').value),unit=n=>money(n,currency);
      const result=RotomResale.scan(groups,{now,balance,level:RotomSniperDOM.trainer(),currency,min,kind:$('kind').value});
      const {hits,watch,priced,checked,blocked}=result;
      const card=h=>{
        const percent=(h.roi*100).toLocaleString('pt-BR',{maximumFractionDigits:1});
        return `<article>
          <div class="trd-row"><b>${esc(h.name)} · ${fmt(h.q)}×</b><strong>+${unit(h.profit)} · ${percent}%</strong></div>
          <small class="${h.stale?'trd-note':''}">#${esc(h.id)} · ${h.stale?'Reconfirmar no RMT · ':''}Visto ${age(now,h.at)}${h.release>now?' · Retido até '+date(h.release):''}</small>
          ${h.traits?`<small>${h.traits.shiny?'Shiny · ':''}Nv. ${fmt(h.traits.level)} · P${fmt(h.traits.power)} · IV ${fmt(h.traits.iv)} · Pensão ${money(h.pension,'Coins')}/dia</small>`:''}
          <small>Entrada ${fmt(h.unit)} → saída ${unit(h.exit)} por unidade</small>
          <small>Giro ${h.liquidity} · ${fmt(h.daily)} ${h.daily===1?'venda':'vendas'} · ${fmt(h.volume)} un. em 24 h</small>
          <details><summary>Como chegamos ao lucro</summary>
          <small>Compra do lote · ${unit(h.cost)}</small>
          <small>Taxa · ${unit(h.fee)}${h.pension?' · Pensão '+money(h.pension,'Coins'):''}</small>
          <small>Venda líquida · ${unit(h.liquid)}</small>
          <small>Mediana · ${unit(h.mid)} · ${fmt(h.count)} vendas · Confiança ${h.confidence}</small>
          <small>${h.floor?'Próximo preço · '+unit(h.floor):'Sem outro preço comparável.'}</small>
          </details></article>`;
      };
      return (gems?'<small>Pokémon em Gemas exigem vendas comparáveis recentes e confiança média ou alta. A margem em Gemas desconta a comissão. Reserve a pensão em Coins à parte.</small>':'')+
        (!book||now-book.at>7200000?'<small class="trd-note">Atualize seu RMT para excluir seus anúncios recentes.</small>':'')+
        '<div class="trd-bars"><div><small>Com referência</small><b>'+fmt(priced)+' de '+fmt(checked)+'</b></div><div><small>Com margem</small><b>'+fmt(hits.length)+'</b></div></div>'+
        (!balance?'<p>Saldo indisponível ou zerado em '+currency+'.</p>':
          hits.length?'<small>Lucro estimado por lote · até 10 resultados</small>'+hits.slice(0,10).map(card).join(''):
            '<p>Nenhuma oferta com margem suficiente e dentro do saldo.</p>')+
        (blocked&&balance?'<small>Acima do saldo · '+fmt(blocked)+'</small>':'')+
        (watch.length?'<h3>Preço para acompanhar</h3><small>Alvos por unidade para o lote observado.</small>'+
          watch.slice(0,4).map(h=>`<article><div class="trd-row"><b>${esc(h.name)}</b><span>Até ${unit(h.ceiling)}</span></div>
          <small>Visto por ${unit(h.unit)} · Giro ${h.liquidity} · ${age(now,h.at)}</small></article>`).join(''):'')+
        '<small>Somente análise. Confirme a oferta no RMT antes de decidir.</small>';
    }
    function draw(){
      if(!alive())return;
      for(const btn of buttons)btn.setAttribute('aria-pressed',String(btn.dataset.tab===tab));
      $('stamp').innerHTML=book?'<small>Seu RMT · '+date(book.at)+' · Preços consultados '+date(now)+'</small>':
        '<small>Leia seus anúncios e vendas sem alterar as ofertas.</small>';
      $('filters').hidden=tab!=='resale';
      $('competition').hidden=tab!=='own'||!book;
      if(tab==='resale'){$('content').innerHTML=resale();return;}
      if(!book){$('content').innerHTML='<p>Use <b>Ler meu RMT</b> com os menus do jogo fechados para começar.</p>';return;}
      if(tab==='sales'){$('content').innerHTML=sales();return;}
      const rows=book.own.rows.map(r=>{
        const report=M.compare(r,groups,now),other=report.offers[0];
        return {r,report,under:(other?.lastPrice??other?.price)<r.price};
      });
      const lower=rows.filter(x=>x.under);
      const list=$('lower').checked?lower:rows;
      $('content').innerHTML=partial(book.own)+
        (rows.length?`<div class="rd-info">${lower.length} de ${rows.length} com concorrente mais barato</div>`:'')+
        (list.length?'<div class="rd-grid">'+list.map(x=>listing(x.r,x.report)).join('')+'</div>':
          rows.length?'<p>Nenhum concorrente mais barato observado.</p>':'<p>Nenhum anúncio ativo na última leitura.</p>');
    }
    async function load(sync){
      if(busy||!alive())return;
      attemptedAt=Date.now();busy=true;$('sync').disabled=$('refresh').disabled=true;
      $('msg').textContent=sync?'Conferindo anúncios e vendas…':'Consultando a Feira…';
      try{
        const old=(await db.get(key))[key];
        if(!alive())return;
        if(sync){
          const pages=await RotomMarketRead.read(name,alive);
          if(!alive())return;
          const next=M.snapshot(pages.own,pages.sales,old,Date.now());
          await db.set({[key]:next});book=next;
        }else book=old||null;
        const [offers,history]=await readMarket();
        if(!alive())return;
        now=Date.now();groups=M.index(offers,history,book,now);
        draw();$('msg').textContent='';
      }catch(err){if(alive())$('msg').textContent=err.message||'Falha na leitura. Atualize novamente.';}
      finally{busy=false;$('sync').disabled=$('refresh').disabled=false;}
    }
    for(const btn of buttons)btn.onclick=()=>{tab=btn.dataset.tab;draw();};
    $('lower').onchange=$('filters').onchange=draw;
    $('sync').onclick=e=>{if(e.isTrusted)void load(true);};
    $('refresh').onclick=()=>load(false);
    const watch=setInterval(()=>{
      if(alive()){
        if(!busy&&now&&Date.now()-attemptedAt>90000&&!document.hidden&&!root.closest('.hidden')&&
          !root.querySelector('details[open]')&&tab!=='sales')void load(false);
        return;
      }
      clearInterval(watch);
      if(root.isConnected)root.textContent='Treinador mudou. Reabra Meu mercado.';
    },600);
    if(!name){root.textContent='Aguarde a conexão do treinador e reabra Meu mercado.';return;}
    void load(false);
  }
  return {mount};
})();
