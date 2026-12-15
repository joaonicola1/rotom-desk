'use strict';

// Read-only views. Historical rows never enter RotomRadar.observe or checkout.
globalThis.RotomUpgradeBoard=(()=>{
  const G=RotomGuide,I=RotomUpgradeIntel,S=RotomSniperCore;
  function create({fmt,esc,time,find,matrix,openSniper,report}){
    const estimate=p=>RotomCombat.calculate(p,find,RotomMoves);
    const pct=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
    const gain=h=>h.delta===null?'Sem estimativa':(h.delta>0?'+':'')+pct(h.delta*100/h.base);
    const colors={'Só análise':'#ffd07f','Excelente':'#9becb8','Interessante':'#9ce0fd','Caro':'#ffcd81','Dispensável':'#ffc2bb'};
    const labels={farm:'Farm',good:'PvP',review:'Revisar',excluded:'Descartes'};
    let mode='farm',unit='Coins',host,config,context,shown=6,prev='',redraw;
    let data={good:[],excluded:[],review:[]};
    const el=k=>host.querySelector('#up-'+k);
    function reset(){
      data={good:[],excluded:[],review:[]};config=null;prev='';mode='farm';unit='Coins';shown=6;
    }
    function scan(rows,sales,profile,env){
      config=profile;context=env;
      if(!profile?.gemLimit)unit='Coins';
      data=I.analyze(rows,sales,config,{...env,matrix,find,estimate,allSlots:true});
      data.review=data.excluded.filter(I.forReview).sort((a,b)=>Number(env.now-a.at>=S.lifetime)-Number(env.now-b.at>=S.lifetime)||Number(I.major(b))-Number(I.major(a))||I.fitOrder(a,b));
    }
    function select(key){
      if(!host||!Object.hasOwn(labels,key))return;
      mode=key;shown=6;prev='';redraw();
    }
    const guidance='<small>Só com confiança média ou alta a mediana influencia a nota. Excelente exige desconto de pelo menos 10% e nenhum risco identificado. Caro indica mais de 10% acima ou valor fora do orçamento. Sem referência confiável, Interessante indica apenas que a troca passa nos filtros.</small>';
    const html=`<style>
      #pane-upgrades .ui-nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;margin:9px 0}
      @container (min-width:410px){#pane-upgrades .ui-nav{grid-template-columns:repeat(4,minmax(0,1fr))}}
      #pane-upgrades #up-units{grid-template-columns:1fr 1fr}
      #pane-upgrades .ui-nav button{min-width:0;padding:7px 1px;color:#ffe6c5;font-size:12px;line-height:1.4}
      #pane-upgrades .ui-nav button[aria-pressed=true]{background:#ffda89;color:#311d25;text-shadow:none;border-color:#ffe098;box-shadow:none}
      #pane-upgrades .ui-nav button::before{display:none}
      #pane-upgrades .ui-chip{font-size:12px;font-weight:750}
      #pane-upgrades .ui-note{padding:7px 9px;background:#291b27;border-radius:5px;margin:6px 0;line-height:1.45}
      #pane-upgrades .ui-note small{color:#f3d9c7}
      #pane-upgrades .ui-loss{color:#ffbcad}
      #pane-upgrades .ui-head{display:flex;justify-content:space-between;align-items:baseline;gap:7px;flex-wrap:wrap;margin-top:8px}
      #pane-upgrades .ui-head button,#up-more{padding:5px 8px;font-size:12px}
      #pane-upgrades .ui-head b{font-size:13px}
      #up-monitor:empty{display:none}
      #up-monitor{color:#ffda89;margin:6px 0}
      #up-more{width:100%}
      #pane-upgrades [hidden]{display:none!important}
    </style>
    <nav class="ui-nav" aria-label="Comparar upgrades">${Object.keys(labels).map(key=>`<button id="up-tab-${key}"></button>`).join('')}</nav>
    <small id="up-monitor" role="status"></small>
    <div id="up-arena" hidden>
      <div class="ui-head"><b>Formação salva do PvP</b><button id="up-sniper">Abrir sniper</button></div>
      <small id="up-lineup"></small><small id="up-rules"></small>
      <nav class="ui-nav" id="up-units" aria-label="Moeda das ofertas" hidden>
        <button id="up-Coins"></button><button id="up-Gemas"></button>
      </nav>
      <div id="up-options"></div><button id="up-more" hidden>Mostrar mais</button>
      <details><summary>Como ler esta análise</summary>
        <small>Simulação com as vagas e os filtros salvos. Uma leitura com 2 minutos ou mais só serve para análise. A disponibilidade e o poder precisam de confirmação no jogo.</small>
        <small>Descartes mostram ganhos positivos que falham em algum filtro e fichas sem estimativa a partir do nível da menor vaga, dentro do saldo. Os motivos são recalculados com os critérios atuais. Tentativas ficam no histórico do sniper.</small>
        ${guidance}
        <small>Revisar reúne trocas fora dos filtros. A ordem das sugestões leva em conta alcance, tipos repetidos, fraquezas e o dano por tipo nas derrotas do mesmo quinteto em 7 dias. São necessárias três derrotas com dano registrado. A comparação é por espécie, sem identificar posições ou exemplares.</small>
        <small>Passivas e posicionamento podem mudar o resultado. A classificação de preço não altera a autorização.</small>
      </details>
    </div>`;
    function mount(node,refresh){
      host=node;prev='';redraw=refresh;
      for(const key of Object.keys(labels))el('tab-'+key).onclick=()=>select(key);
      for(const key of ['Coins','Gemas'])el(key).onclick=()=>{unit=key;shown=6;redraw();};
      el('sniper').onclick=openSniper;
      el('more').onclick=()=>{shown+=6;redraw();};
    }
    function price(p,n,flags,currency='Coins'){
      const v=report(p,currency),result=I.advice(n,v,flags),{delta}=result;
      const grade=flags.review?'Só análise':result.grade;
      const relative=delta===0?'na mediana':pct(Math.abs(delta)*100)+(delta<0?' abaixo':' acima');
      const reference=v?.reference?
        `Mediana de ${fmt(v.reference)} ${currency} · ${relative} · ${fmt(v.count)} vendas · confiança ${v.confidence}`:
        v?.incomplete?'Ficha parcial. Sem preço de referência.':v?.error?'Histórico indisponível.':!v?'Consultando preços…':
        `Sem preço de referência · ${v.count===1?'1 comparável':fmt(v.count)+' comparáveis'}`;
      return `<div class="ui-note"><span class="ui-chip" style="color:${colors[grade]}">${grade}</span><small>${esc(reference)}</small></div>`;
    }
    function farm(r,team){
      const pve=estimate(r.p)?.pve;
      const types=I.overlaps(find(r.name),team.filter(t=>t!==r.out).map(t=>t.dex));
      const risk=!pve||Date.now()-r.at>=S.lifetime||types.length>0||r.reach<G.range(r.out.dex)||r.minus.length||r.unsafe.length;
      return (pve?`<small>Poder PvE estimado · ${fmt(pve)}</small>`:'')+
        (types.length?`<small class="ui-loss">Repete os tipos de ${esc(types.join(', '))}.</small>`:'')+
        price(r.p,r.price,{risk});
    }
    function reasons(h,showCoverage=true){
      const messages={gain:'Ganho abaixo de '+config.gain+'%',attack:'Ataque '+h.after.attack.length+'/18',
        defense:'Defesa '+h.after.safe.length+'/18',balance:'Saldo insuficiente',level:'Acima do nível do treinador',
        limit:'Acima do teto',duplicate:'Espécie já no time',unknown:'Poder não verificável',state:'Estado do anúncio incerto'};
      return h.blocked.filter(k=>showCoverage||!['attack','defense'].includes(k)).map(k=>messages[k]).join(' · ');
    }
    function card(h){
      const age=Date.now()-h.at,mins=Math.floor(age/60000);
      const retention=age>=S.lifetime?'Somente histórico':h.retainedUntil>Date.now()?'Em retenção':'Leitura recente';
      const risk=h.fit.risks.length>0||age>=S.lifetime;
      const why=reasons(h,false);
      return `<article data-up-id="${esc(h.listingId)}">
        <div class="up-row"><strong>${esc(h.name)}</strong><b>${fmt(h.price)} ${h.currency}</b></div>
        <small>${esc(G.traits(h.pokemon))} · ${mins?'há '+fmt(mins)+' min':'agora'}</small>
        ${I.major(h)?'<b class="ui-chip" style="color:#9becb8">Destaque na vaga · acima de 40%</b>':''}
        <div class="up-swap">${gain(h)} no time${h.fit.slot===null?'':' · +'+pct(h.fit.slot)+' na vaga'} · no lugar de ${esc(h.out.name)}${h.advisory?' · só aviso':''}</div>
        <small>Ataque ${h.after.attack.length}/18 · Defesa ${h.after.safe.length}/18 · Alcance ${h.oldReach} → ${h.reach}</small>
        <small class="${h.fit.risks.length?'ui-loss':''}">${esc(I.describe(h.fit))}</small>
        ${why?`<small class="ui-loss">${esc(why)}</small>`:''}
        ${h.minus.length?`<small class="ui-loss">Perde vantagem contra ${esc(h.minus.join(', '))}.</small>`:''}
        ${h.unsafe.length?`<small class="ui-loss">Perde resistência a ${esc(h.unsafe.join(', '))}.</small>`:''}
        ${h.duplicateTypes.length?`<small>Repete os tipos de ${esc(h.duplicateTypes.join(', '))}.</small>`:''}
        ${price(h.pokemon,h.price,{blocked:h.blocked,risk,review:I.near(h)||mode==='review'},h.currency)}
        <details><summary>${retention} · Ver comparação</summary>
          <small>${esc(time(h.at))} · #${esc(h.listingId)}${h.manual?' · RMT manual':''}</small>
          ${h.pvp?`<small>Poder PvP estimado ${fmt(h.pvp)} · Time ${fmt(h.base)} → ${fmt(h.base+h.delta)}</small>`:''}
          ${h.others.map(o=>`<small>${esc(o.out.name)} · ${gain(o)} · ${esc(reasons(o)||'Passa nos filtros')}</small>`).join('')}
        </details></article>`;
    }
    function draw(farmCount,status){
      const put=(id,str)=>{if(el(id).textContent!==str)el(id).textContent=str;};
      for(const [k,label] of Object.entries(labels)){
        el('tab-'+k).setAttribute('aria-pressed',String(k===mode));
        put('tab-'+k,label+' '+(k==='farm'?farmCount:data[k].length));
      }
      put('monitor',status||'');
      el('farm-summary').hidden=el('farm').hidden=mode!=='farm';el('arena').hidden=mode==='farm';
      if(mode==='farm')return;
      const c=config;
      put('lineup',c?c.team.map(x=>x.name).join(' · '):'Ative os avisos no sniper para comparar a formação do PvP.');
      put('rules',mode==='review'?'Só análise · +3% no time ou +20% na vaga com até uma lacuna. Acima de 40% na vaga, mostramos também as demais perdas de cobertura.':c?`Avisos até ${fmt(I.alertCap(c,unit))} ${unit} · +${c.gain}% · 18/18 · 5 vagas · prioridade para ${c.team.filter(t=>c.slots.includes(t.id)).map(t=>t.name).join(' ou ')}`:'');
      el('units').hidden=!c?.gemLimit;
      for(const key of S.units(c)){
        el(key).setAttribute('aria-pressed',String(key===unit));
        put(key,key+' '+data[mode].filter(h=>h.currency===key).length);
      }
      const rows=data[mode].filter(h=>h.currency===unit),list=el('options');
      const blank=!c?'':!context.level||!S.funds(context,unit)?'Aguardando nível e saldo em '+unit+'.':
        mode==='review'?'Nenhuma troca perto dos filtros nesta moeda.':mode==='good'?'Nenhuma oferta da última hora passou nos filtros do PvP.':'Sem descartes relevantes na última hora.';
      const content=rows.length?rows.slice(0,shown).map(card).join(''):`<p class="intro">${blank}</p>`;
      el('more').hidden=rows.length<=shown;
      if(content===prev)return;
      const expanded=new Set([...list.querySelectorAll('details[open]')].map(d=>d.parentElement.dataset.upId));
      list.innerHTML=prev=content;
      for(const e of list.querySelectorAll('article'))if(expanded.has(e.dataset.upId))e.querySelector('details').open=true;
    }
    return {html,guidance,mount,select,reset,scan,draw,farm,hasRows:()=>!!(data.good.length||data.excluded.length)};
  }
  return {create};
})();
