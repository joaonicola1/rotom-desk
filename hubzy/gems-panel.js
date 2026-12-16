'use strict';

globalThis.RotomGemsPanel=(()=>{
  const K=RotomGems,M=RotomBook,D=RotomBuyDOM,G=RotomGuide;
  function create({db,esc,fmt,rules,collector,readListings,badge}){
    let current='',settings,own,gen=0,root,loading=false,problem='',search='',mode='eligible';
    let pages=new Map(),sales=[],hits=[],market=[],signature='',changed=0;
    const known=new Map(),pick=K.scheduler(),rotate=K.rotation();
    const $=id=>root.querySelector('#gm-'+id);
    const visible=()=>root?.isConnected&&!root.closest('.hidden');
    const enabled=()=>!!(current&&current===D.account()&&settings?.enabled&&collector.status().enabled);
    const summary=()=>!settings?'Carregando itens…':!enabled()?'Pausado':hits.length?
      hits.length+' com margem · '+hits[0].name:'Revenda em Gemas · buscando';
    const highlight=()=>enabled()&&hits.length?'◆ +'+fmt(hits[0].h.profit)+' Gemas':'';
    function watched(){
      return new Set(rules().filter(r=>!r.paused&&r.name&&G.ceilings(r).Gemas).map(r=>G.normalize(r.name)));
    }
    function next(ids,now,priority){
      if(!enabled()||loading)return null;
      if(priority)return rotate(ids,collector.itemNames(),watched(),now);
      const names=watched(),targets=[...known].filter(([,name])=>names.has(G.normalize(name))).map(([id])=>id);
      return pick(ids,targets,now);
    }
    function recalc(){
      const now=Date.now(),balance=D.balance('Gemas');
      const out=enabled()?K.scan(pages,sales,own,{balance,now,min:settings.min}):{hits:[],market:[]};
      hits=out.hits;market=out.market;changed=now;badge();draw();
    }
    async function sync(){
      const nick=D.account(),g=++gen;
      current=nick;settings=null;own=null;problem='';hits=[];market=[];search='';mode='eligible';
      known.clear();pages=new Map();sales=[];loading=!!nick;signature='';draw();
      if(!nick)return;
      try{
        const key=K.key(nick),book=M.key(nick);
        const rec=await db.get([key,book]);
        if(g!==gen||current!==D.account())return;
        settings=K.settings(rec[key]);own=rec[book];
        if(settings.enabled){
          const [rows,history]=await Promise.all([readListings(),collector.exportHistoryRows()]);
          if(g!==gen||current!==D.account())return;
          for(const [id,name] of collector.itemNames())if(!known.has(id))known.set(id,name);
          for(const [id,s] of K.snapshot(rows,collector.gemReads()))if(!pages.has(id))pages.set(id,s);
          sales=history.filter(K.isItem);
        }
      }catch{if(g===gen)problem='Não foi possível ler a Feira. Reabra o painel para tentar novamente.';}
      finally{if(g===gen){loading=false;recalc();}}
    }
    function observe(rows,timing){
      if(!enabled()||timing.currency!=='Gemas'||!timing.itemId)return;
      const at=Date.now(),id=timing.itemId;
      const cleaned=rows.filter(r=>K.isItem(r)&&r.itemId===id).map(r=>({...r,lastSeenAt:at}));
      pages.set(id,{rows:cleaned,at});
      if(cleaned[0]?.itemName)known.set(id,cleaned[0].itemName);
      recalc();
    }
    function storage(changes){
      if(!current||current!==D.account())return;
      if(changes['feiraLab:global-enabled']){void sync();return;}
      if(!enabled())return;
      const mine=changes[M.key(current)];
      if(mine)own=mine.newValue;
      let updated=!!mine;
      for(const [k,c] of Object.entries(changes)){
        if(!k.startsWith('feira-lab:history:v1:sale:'))continue;
        if(c.oldValue&&K.isItem(c.oldValue)){
          const old=c.oldValue;
          sales=sales.filter(s=>old.saleId?s.saleId!==old.saleId:s.fingerprint!==old.fingerprint);updated=true;
        }
        if(K.isItem(c.newValue)){sales.push(c.newValue);updated=true;}
      }
      if(updated)recalc();
    }
    function tick(){
      if(current!==D.account()){void sync();return;}
      if(enabled()&&!loading&&Date.now()-changed>30000)recalc();
    }
    function draw(){
      if(!visible())return;
      const now=Date.now(),balance=D.balance('Gemas');
      const paused=!enabled(),names=watched();
      const put=(k,v)=>{if($(k).textContent!==v)$(k).textContent=v;};
      $('on').disabled=!settings||loading;$('min').disabled=!settings||loading;
      $('min').value=String(settings?.min??5);
      put('on',settings?.enabled?'Pausar':'Ativar');
      put('summary',problem||(loading?'Lendo ofertas e vendas locais…':!collector.status().enabled?
        'Ative a coleta da Feira.':paused?'Análise pausada.':
        (balance==null?'Saldo indisponível':fmt(balance)+' Gemas disponíveis')+' · '+
        (market.length===1?'1 item observado':fmt(market.length)+' itens observados')+
        ' · '+fmt(market.filter(x=>now-x.at<900000).length)+' nos últimos 15 min'));
      put('eligible','Com margem '+hits.length);put('all','Todos '+market.length);
      for(const k of ['eligible','all'])$(k).setAttribute('aria-pressed',String(mode===k));
      $('search').value=search;
      const candidates=mode==='eligible'?hits:market;
      const show=candidates.filter(x=>(!$('watched').checked||names.has(G.normalize(x.name)))&&G.normalize(x.name).includes(G.normalize(search)))
        .sort((a,b)=>Number(names.has(G.normalize(b.name)))-Number(names.has(G.normalize(a.name))));
      const html=show.map(x=>{
        const {name,unit,at,q,why,h,breakEven}=x;
        const mins=Math.floor((now-at)/60000),watch=names.has(G.normalize(name));
        return `<article>
          <div class="gm-row"><b>${esc(name)}</b><strong class="${why?'gm-muted':''}">${esc(why)||'+'+fmt(h.profit)+' Gemas'}</strong></div>
          <small>${watch?'Seu alerta · ':''}${mins?'há '+mins+' min':'agora'} · #${esc(x.id)} · ${q?fmt(q):'?'}× ${fmt(unit)} Gemas</small>
          ${h?`<div class="gm-row"><span>Comprar por ${fmt(unit)} → vender por ${fmt(h.exit)}/un.</span>
            <b>${(100*h.roi).toLocaleString('pt-BR',{maximumFractionDigits:1})}%</b></div>
            <small>Lote ${fmt(h.cost)} · taxa ${fmt(h.fee)} · retorno ${fmt(h.liquid)} Gemas</small>
            <small>${fmt(h.daily)} vendas · ${fmt(h.volume)} un. em 24 h · giro ${h.liquidity}</small>
            <details><summary>Preço de equilíbrio · ${fmt(breakEven)}/un.</summary>
              <small>Teto estimado para a meta · ${fmt(h.ceiling)}/un. Mediana ${fmt(h.mid)} · ${fmt(h.count)} vendas · confiança ${h.confidence}.</small>
              <small>${h.floor?'Próxima oferta · '+fmt(h.floor)+'/un.':'Sem outro preço observado.'}</small>
            </details>`:breakEven?`<small>Preço de equilíbrio · ${fmt(breakEven)} Gemas/un.</small>`:''}
        </article>`;
      }).join('')||(loading||paused?'':mode==='all'||search?'<small>Nenhum item para esta busca.</small>':
        '<p class="intro">Nenhuma oferta recente com volume, saldo e margem suficientes. Abra Todos para ver os motivos.</p>');
      if(html!==signature){
        const expanded=[...$('list').querySelectorAll('details')].filter(e=>e.open).map(e=>e.closest('article').querySelector('b').textContent);
        $('list').innerHTML=signature=html;
        for(const d of $('list').querySelectorAll('details'))d.open=expanded.includes(d.closest('article').querySelector('b').textContent);
      }
      put('warn',!own||now-own.at>7200000||own.own?.more?'Atualize Meu mercado para conferir seus próprios anúncios.':'');
    }
    function mount(host){
      root=document.createElement('section');root.id='rd-gems';host.replaceChildren(root);signature='';
      root.innerHTML=`<style>
        #rd-gems{font-size:12px;overflow-wrap:anywhere;line-height:1.45}
        #rd-gems .gm-row{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:5px;margin:5px 0}
        #rd-gems article{padding:7px 10px;border-radius:7px;background:#2a1b29;border:1px solid #85515d;margin:7px 0}
        #rd-gems small{display:block;color:#f2d8c6;font-size:11.5px;margin-top:4px}
        #rd-gems strong{color:#a4efc6}
        #rd-gems .gm-muted,#gm-warn{color:#ffd09b}
        #rd-gems b{color:#ffe4a8;font-size:13px}
        #rd-gems .gm-fields{display:grid;gap:5px;grid-template-columns:minmax(0,1.65fr) minmax(0,1fr);margin:8px 0}
        #rd-gems input,#rd-gems select,#rd-gems button{font-size:12px;padding:7px 5px;min-width:0}
        #rd-gems .tabs button{flex:1}#rd-gems .tabs button::before{display:none}
        #rd-gems input::placeholder{color:#d5b8aa;opacity:1}
      </style>
      <div class="gm-row"><b>Radar de itens · Gemas</b><button id="gm-on"></button></div>
      <small id="gm-summary"></small>
      <div class="gm-fields"><label>Nome do item<input type="search" id="gm-search" placeholder="Ex. Bicycle"></label>
      <label>Retorno mín.<select id="gm-min">${K.minimums.map(n=>`<option value="${n}">${n?n+'%':'Positivo'}</option>`).join('')}</select></label></div>
      <div class="tabs"><button id="gm-eligible"></button><button id="gm-all"></button></div>
      <label><input id="gm-watched" type="checkbox">Somente meus alertas</label>
      <div class="rd-grid" id="gm-list"></div><small id="gm-warn"></small>
      <details><summary>Como estimamos</summary><small>O radar analisa o lote completo, com comissão de 15%. A saída é o menor preço entre o primeiro quartil das vendas de 14 dias e uma Gema abaixo do próximo anúncio. Exigimos leitura há menos de 15 min, confiança média ou alta, duas vendas em 24 h e volume para cobrir o lote.</small>
      <small>Os preços podem mudar. Verifique o anúncio e a quantidade no RMT. Esta análise não faz compras nem publica vendas.</small></details>`;
      async function save(next){
        if(!settings||loading||current!==D.account())return;
        const g=gen;loading=true;
        try{await db.set({[K.key(current)]:next});if(gen===g)await sync();}
        catch{if(gen===g){problem='Falha ao salvar o filtro.';loading=false;draw();}}
      }
      $('on').onclick=()=>save({...settings,enabled:!settings.enabled});
      $('min').onchange=()=>save({...settings,min:Number($('min').value)});
      for(const k of ['eligible','all'])$(k).onclick=()=>{mode=k;draw();};
      $('watched').onchange=draw;
      $('search').oninput=()=>{search=$('search').value;if(search)mode='all';draw();};
      if(problem)void sync();else{tick();draw();}
    }
    void sync();setInterval(tick,3000);
    return {mount,next,observe,storage,summary,highlight,enabled};
  }
  return {create};
})();
