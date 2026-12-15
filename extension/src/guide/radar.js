'use strict';

// All market data comes from the existing collector. This panel has no trading API.
globalThis.RotomMarketRadar=(()=>{
  const G=globalThis.RotomGuide;
  const AUDIT='rotom:radarAudit', SUPPLIES='rotom:supplies', MINE='rotom:markedListings';
  const coins=['Coins','Gemas'];
  const categories=['Pokémon','Pedras','Fragmentos','Boss Tokens','Casas','Bicicletas','Mystic Ticket','Outros'];
  const equipment=[
    ['Pokébolas',{'Poké Ball':5,'Great Ball':20,'Super Ball':50,'Ultra Ball':130},'Ultra Ball',200,1000],
    ['Poções',{'Small Potion':50,'Great Potion':150,'Ultra Potion':400,'Hyper Potion':800,'Ultimate Potion':1500,'Medicine':500,'Golden Potion':2500},'Hyper Potion',50,300],
    ['Revives',{'Revive':600,'Max Revive':2500},'Max Revive',10,50]
  ];
  function replenish(rows,balance,reserve){
    const valid=n=>Number.isSafeInteger(n)&&n>=0;
    if(!valid(balance)||!valid(reserve))return null;
    let available=Math.max(0,balance-reserve);
    const plan=[];
    for(const {name,price,stock,min,target} of rows){
      if(![price,stock,min,target].every(valid)||!price||target<min)return null;
      const need=stock<min?target-stock:0;
      const units=Math.min(need,Math.floor(available/price));
      const cost=units*price;
      available-=cost;
      plan.push({name,need,units,cost});
    }
    const cost=plan.reduce((sum,x)=>sum+x.cost,0);
    return {plan,cost,left:balance-cost};
  }
  // Replaying a rule does not consume live alerts, even if the rule is paused.
  function replay(rows,rule,rules,now=Date.now()){
    const candidates=G.catalog(rows,{},now).flatMap(group=>[...group.Coins,...group.Gemas])
      .filter(row=>G.matches(row,rule));
    const active=rules.filter(r=>r!==rule);
    const {alerts}=G.watch(candidates,[...active,{...rule,paused:false}]);
    return coins.flatMap(currency=>{
      if(!G.ceilings(rule)[currency])return [];
      const matches=alerts.filter(a=>a.currency===currency).sort((a,b)=>a.price-b.price);
      return [{currency,count:matches.length,best:matches[0]}];
    });
  }
  const target=r=>[r.name||'Qualquer Pokémon',r.shiny&&'Shiny',r.power&&'P'+r.power,r.note&&'nota ≥ '+r.note,
      r.minIV&&'IV ≥ '+r.minIV,r.minLevel&&'nível ≥ '+r.minLevel,r.aoe&&'AoE',r.zMove&&'Z-Move',
      r.excludeOutland&&'fora de Outland'].filter(Boolean).join(' · ');
  function mount({$,db,fmt,esc,time,marketPicker,readListings,notice,state,RULES,LOG,PAUSED,openBuyer,coinBalance,upgrades}){
    const panes={alerts:'Alertas',...(upgrades?{upgrades:'Upgrades'}:{}),catalog:'Catálogo',events:'Atividade',stock:'Simular'};
    const numeric=(id,label,max=Number.MAX_SAFE_INTEGER,step=1,min=0)=>
      `<label>${label}<input type="number" id="${id}" min="${min}" max="${max}" step="${step}" placeholder="—"></label>`;
    const check=(id,text)=>`<label><input type="checkbox" id="${id}">${text}</label>`;
    const view=$('view');
    view.innerHTML=`<div id="market-radar"><style>
      #market-radar .prepare{width:100%;color:var(--accent);padding:7px}
      #rule-heading{padding:9px;background:#543141;border-radius:6px;cursor:pointer}
      #rule-editor[open]>summary{margin-bottom:10px}
      #market-radar .tabs{flex-wrap:wrap}
      #market-radar .tabs button{flex:1 1 auto;font-size:11px;padding:7px 4px}
      @media(max-width:380px){
        #market-radar>.tabs:first-of-type{display:grid;grid-template-columns:repeat(6,1fr)}
        #market-radar>.tabs:first-of-type button{grid-column:span 3;padding-inline:1px}
        #market-radar>.tabs:first-of-type:has(#show-upgrades) button:nth-child(-n+3){grid-column:span 2}
      }
      #market-radar .radar-panes button{display:grid;justify-items:center;gap:3px;flex:1;padding:6px 1px}
      #market-radar .radar-panes button::before{display:none}
      #market-radar .fields{align-items:end}
      #market-radar .line>*{min-width:0}
      #market-radar .box .buttons button{font-size:11px;padding:6px}
      #market-radar .catalog-heading{display:flex;justify-content:space-between;align-items:center;gap:8px}
      #market-radar small{display:block;line-height:1.45}
      #market-radar .pair>div{min-width:0;padding:7px}
      #market-radar .pair b{font-size:14px;overflow-wrap:anywhere}
      #market-radar summary{list-style-position:inside}
      #market-radar .checks{gap:5px}
      #market-radar .action{padding:8px}
      #market-radar .market-note{padding:6px 0;font-size:12px;margin:0}
      #market-radar h3{margin:9px 0}
    </style>
    <div class="tabs radar-panes">${Object.entries(panes).map(([k,title])=>`<button id="show-${k}">${PiTools.icon(({alerts:'radar',upgrades:'pvp',catalog:'guia',events:'dex',stock:'ultra'})[k],20)}${title}</button>`).join('')}</div>
    <p class="intro" id="collection"></p>
    <section id="pane-alerts">
      <div class="catalog-heading"><h3 id="rule-count"></h3><button id="pause-all"></button></div>
      <details id="rule-editor"><summary id="rule-heading">Novo alerta</summary>
      <div class="tabs" aria-label="Alvo do alerta">
        <button id="by-name">Por nome</button><button id="any-mon">Qualquer Pokémon</button>
      </div>
      <div id="target-name"><label>Espécie ou item<input id="name" maxlength="100" placeholder="Nome exato ou variante"></label></div>
      <details id="extra-filters"><summary>Filtros de Pokémon</summary>
      <div class="checks">${check('shiny','Somente shiny')}${check('p5','Somente P5')}</div>
      <div class="fields">${numeric('note','Nota mínima',10,0.001)}${numeric('min-iv','IV mínimo',192)}</div>
        ${numeric('min-level','Nível mínimo',9999999)}
        <div class="checks">${check('aoe','TM AoE')}${check('zmove','Z-Move')}</div>
        ${check('outside','Excluir Outland e origem desconhecida')}
        <small>Sem informação de origem, esse filtro pode ocultar todos os anúncios.</small>
      </details>
      <div class="fields">${numeric('limit','Teto em Coins',undefined,1,1)}${numeric('gems-limit','Teto em Gemas',undefined,1,1)}</div>
      <small>Por unidade. Deixe em branco a moeda que não quer acompanhar.</small>
      ${numeric('units','Máximo de unidades por simulação',9999999,1,1)}
      <small>Em branco, simula o lote inteiro. Se várias regras coincidirem, vale o menor teto. O alerta só avisa.</small>
      <div class="buttons"><button class="action" id="watch">Criar alerta</button><button id="cancel-rule" hidden>Cancelar</button></div>
      </details><div id="rules"></div>
    </section>
    <section id="pane-catalog" hidden>
      <div class="catalog-heading"><h3>Ofertas vistas em 24 h</h3><button id="catalog-reload">Atualizar</button></div>
      <small>Leituras locais. Preços por unidade e disponibilidade sujeita a mudança.</small>
      <div class="fields"><label>Buscar<input id="catalog-name" type="search" placeholder="Espécie ou item"></label>
        <label>Categoria<select id="category"><option value="">Todas</option>${categories.map(c=>'<option>'+c+'</option>').join('')}</select></label></div>
      <div class="checks">${check('catalog-shiny','Shiny')}${check('catalog-p5','P5')}</div>
      <div class="fields">${numeric('catalog-note','Nota mínima',10,0.001)}${check('catalog-mine','Marcados por mim')}</div>
      <button id="catalog-clear">Limpar filtros</button>
      <p id="catalog-state" class="market-note" role="status"></p><div id="catalog-list"></div>
      <div class="buttons"><button id="catalog-prev">Anterior</button><button id="catalog-next">Próxima</button></div>
    </section>
    <section id="pane-events" hidden><h3>Últimos avisos</h3><div id="hits"></div>
      <details><summary>Histórico de tetos</summary><div id="audit"></div></details>
    </section>
    <section id="pane-upgrades" hidden></section>
    <section id="pane-stock" hidden></section></div>`;
    const host=$('market-radar'),attached=()=>host.isConnected;
    const picker=marketPicker();
    let pane,any=false,editing=null,writing=false,audit=[],marked=[],rows=[],page=0,loadToken=0;
    const number=id=>$(id).value===''?null:$(id).valueAsNumber;
    const enabled=id=>$(id).checked;
    const value=(id,v)=>$(id).value=v??'';
    const money=r=>coins.filter(k=>G.ceilings(r)[k]).map(k=>fmt(G.ceilings(r)[k])+' '+k).join(' · ');
    function show(k){
      pane=k;notice('');
      for(const name of Object.keys(panes)){
        $('show-'+name).setAttribute('aria-pressed',String(name===k));
        $('pane-'+name).hidden=name!==k;
      }
      $('collection').hidden=k==='stock'||k==='events'||k==='upgrades';
      if(k==='upgrades'){upgrades.mount($('pane-upgrades'));upgrades.refresh();}
      if(k==='catalog')loadCatalog();
      if(k==='stock'&&!$('supply-run'))supplyView();
      host.closest('.inside').scrollTop=0;
    }
    for(const k of Object.keys(panes))$('show-'+k).onclick=()=>show(k);
    function scope(all){
      any=all;
      if(all)$('extra-filters').open=true;
      $('target-name').hidden=all;
      $('any-mon').setAttribute('aria-pressed',String(all));
      $('by-name').setAttribute('aria-pressed',String(!all));
    }
    $('by-name').onclick=()=>scope(false);
    $('any-mon').onclick=()=>scope(true);
    function edit(r={},existing=false){
      show('alerts');scope(!!r.anyPokemon);
      editing=existing?r:null;
      $('rule-heading').textContent=existing?'Editar alerta':'+ Novo alerta';
      $('rule-editor').open=!!(existing||r.name||!state().rules.length);
      const limits=G.ceilings(r);
      value('name',r.name);value('limit',limits.Coins);value('gems-limit',limits.Gemas);
      value('units',r.maxUnits);value('note',r.note||'');value('min-iv',r.minIV);value('min-level',r.minLevel);
      $('shiny').checked=!!r.shiny;$('p5').checked=r.power===5;
      $('aoe').checked=!!r.aoe;$('zmove').checked=!!r.zMove;$('outside').checked=!!r.excludeOutland;
      $('extra-filters').open=!!(r.anyPokemon||r.shiny||r.power||r.note||r.minIV||r.aoe||r.zMove||r.excludeOutland||r.minLevel);
      $('watch').textContent=existing?'Salvar alterações':'Criar alerta';
      $('cancel-rule').hidden=!existing;
      if(r.currency&&!existing)$(r.currency==='Gemas'?'gems-limit':'limit').focus();
    }
    $('cancel-rule').onclick=()=>edit();
    function renderRules(){
      const {rules,paused}=state();
      const count=rules.filter(r=>!r.paused).length;
      $('rule-count').textContent=count+' ativa'+(count===1?'':'s')+' · '+rules.length+'/30';
      $('pause-all').textContent=paused?'Retomar avisos':'Pausar avisos';
      $('rules').innerHTML=rules.map(r=>`<div class="box">
        <b>${esc(target(r))}</b><small>${r.paused?'Pausada · ':''}${money(r)}${r.maxUnits?' · até '+fmt(r.maxUnits)+' un.':''}</small>
        <div class="buttons"><button data-edit>Editar</button><button data-pause>${r.paused?'Retomar':'Pausar'}</button>
        <button data-test>Testar</button><button data-remove>Excluir</button></div>
        ${openBuyer&&!r.paused&&!paused&&!r.excludeOutland?'<button class="prepare" data-buy>Preparar compra</button>':''}
        <div role="status" class="replay"></div></div>`).join('');
      [...$('rules').children].forEach((card,i)=>{
        const r=rules[i];
        const buy=card.querySelector('[data-buy]');
        if(buy)buy.onclick=()=>openBuyer({mode:'market',rule:r});
        const test=card.querySelector('[data-test]'),output=card.querySelector('.replay');
        test.onclick=async()=>{
          test.disabled=true;output.textContent='Lendo o catálogo…';
          try{
            const results=replay(await readListings(),r,rules);
            output.innerHTML='<small>Últimas 24 h · regra simulada como ativa</small>'+results.map(({currency,count,best})=>
              '<div class="result">'+currency+' · '+(count?count+(count===1?' oferta':' ofertas'):'nenhuma oferta')+
              (best?'<small>'+esc(best.name)+' · '+fmt(best.price)+'/un.'+(best.retainedUntil>Date.now()?' · em retenção':'')+
                (best.total?' · '+fmt(best.units)+' un. por '+fmt(best.total)+' '+currency:'')+'</small>':'')+'</div>').join('');
          }catch{output.textContent='Falha ao ler os anúncios locais.';}
          finally{test.disabled=false;}
        };
        card.querySelector('[data-edit]').onclick=()=>edit(r,true);
        card.querySelector('[data-pause]').onclick=()=>write(r,{...r,paused:!r.paused},r.paused?'Retomada':'Pausada');
        card.querySelector('[data-remove]').onclick=()=>write(r,null,'Excluída');
      });
    }
    function renderEvents(){
      $('hits').innerHTML=state().log.hits.map(h=>`<div class="box"><b>${esc(h.name)} · ${fmt(h.price)} ${esc(h.currency)}/un.</b>
        <small>${time(h.at)}${h.retainedUntil>Date.now()?' · em retenção':''} ${esc(h.traits)}</small>
        ${h.total?'<small>'+fmt(h.units)+' un. · total simulado '+fmt(h.total)+' '+esc(h.currency)+'</small>':''}</div>`).join('')||
        '<p>Nenhum aviso registrado neste perfil.</p>';
      $('audit').innerHTML=audit.map(x=>`<p>${esc(x.action)} · ${esc(x.target)}<small>${time(x.at)} · ${esc(x.limits)}</small></p>`).join('')||'<p>Nenhuma alteração registrada.</p>';
    }
    async function write(previous,next,action){
      if(writing)return;
      writing=true;
      try{
        const saved=await db.get([RULES,AUDIT]),rules=saved[RULES]||[];
        if(!attached())return;
        const old=JSON.stringify(previous),i=previous?rules.findIndex(r=>JSON.stringify(r)===old):-1;
        if(previous&&i<0)return notice('A regra mudou em outra aba. Reabra a edição.');
        if(next){
          const key=r=>JSON.stringify([G.normalize(r.name),r.shiny||false,r.power||0,r.note||0,r.minIV||0,r.minLevel||0,
            !!r.aoe,!!r.zMove,!!r.excludeOutland,money(r),r.maxUnits||0]);
          if(rules.some((r,j)=>i!==j&&key(r)===key(next)))return notice('Essa regra já existe.');
          if(i<0&&rules.length>=30)return notice('Limite de 30 regras atingido.');
          rules[i<0?rules.length:i]=next;
        }else rules.splice(i,1);
        const entry={at:Date.now(),action,target:target(next||previous),limits:[previous&&money(previous),next&&money(next)].filter(Boolean).filter((x,i,a)=>!i||x!==a[0]).join(' → ')};
        await db.set({[RULES]:rules,[AUDIT]:[entry,...(saved[AUDIT]||[])].slice(0,100)});
        if(!attached())return;
        if(previous===editing)edit();
        notice(action+' · '+entry.target);
      }catch{notice('Não foi possível salvar a alteração.');}
      finally{writing=false;}
    }
    $('pause-all').onclick=()=>db.set({[PAUSED]:!state().paused}).catch(()=>notice('Não foi possível alterar os avisos.'));
    $('watch').onclick=()=>{
      const r={name:any?'':$('name').value.trim(),anyPokemon:any,shiny:enabled('shiny'),power:enabled('p5')?5:null,
        note:number('note'),minIV:number('min-iv'),minLevel:number('min-level'),aoe:enabled('aoe'),zMove:enabled('zmove'),
        excludeOutland:enabled('outside'),ceilings:{Coins:number('limit'),Gemas:number('gems-limit')},
        maxUnits:number('units'),paused:!!editing?.paused};
      if(!any&&!r.name)return notice('Escolha um nome ou use Qualquer Pokémon.');
      if(any&&!G.hasFilter(r))return notice('Escolha pelo menos um filtro de Pokémon.');
      if($('pane-alerts').querySelector('input:invalid')||!r.ceilings.Coins&&!r.ceilings.Gemas)
        return notice('Confira os limites e preencha pelo menos um teto por unidade.');
      write(editing,r,editing?'Regra atualizada':'Alerta salvo');
    };
    const listingKey=o=>[o.currency,o.kind,o.listingId].join('/');
    const unit=(o,c)=>o?fmt(o.price)+' '+c:'—';
    function renderCatalog(){
      const list=$('catalog-list'),perPage=6;
      const filter={name:$('catalog-name').value,category:$('category').value,shiny:enabled('catalog-shiny'),
        power:enabled('catalog-p5')?5:null,note:number('catalog-note')};
      const mine=new Set(marked),source=enabled('catalog-mine')?rows.filter(o=>mine.has(listingKey(o))):rows;
      const groups=G.catalog(source,filter),count=groups.length;
      page=Math.min(page,Math.max(0,Math.ceil(count/perPage)-1));
      const first=page*perPage,shown=groups.slice(first,first+perPage);
      $('catalog-state').textContent=count?(first+1)+'–'+(first+shown.length)+' de '+count+' · por última leitura':
        'Nenhuma oferta recente com esses filtros.';
      $('catalog-prev').disabled=!page;$('catalog-next').disabled=first+perPage>=count;
      const expanded=new Map([...list.querySelectorAll('details[open]')].map(x=>[x.dataset.key,x.dataset]));
      list.replaceChildren();
      for(const group of shown){
        const card=document.createElement('details'),key=group.category+'/'+group.name;
        card.dataset.key=key;
        const totalOffers=group.Coins.length+group.Gemas.length;
        card.innerHTML=`<summary>${esc(group.name)} · ${totalOffers} oferta${totalOffers===1?'':'s'}
          <small>${coins.map(c=>unit(group[c][0],c)).join(' · ')}</small></summary>
          <div class="buttons"><button>Preparar alerta</button></div><div class="offers"></div>`;
        card.querySelector('button').onclick=()=>edit({name:group.name,
          ceilings:{Coins:group.Coins[0]?.price,Gemas:group.Gemas[0]?.price},shiny:filter.shiny,power:filter.power,note:filter.note});
        const offers=card.querySelector('.offers');
        function display(currency,offset=0){
          const records=group[currency];
          offset=Math.min(offset,Math.max(0,Math.floor((records.length-1)/5)*5));
          offers.innerHTML=`<div class="tabs">${coins.map(c=>`<button aria-pressed="${c===currency}">${c} · ${group[c].length}</button>`).join('')}</div>`;
          [...offers.querySelectorAll('button')].forEach((b,i)=>b.onclick=()=>display(coins[i]));
          if(!records.length)offers.insertAdjacentHTML('beforeend','<p>Sem ofertas nesta moeda.</p>');
          for(const o of records.slice(offset,offset+5)){
            const item=document.createElement('div'),id=listingKey(o);
            const qty=o.kind==='pokemon'?1:o.quantityKnown===false?null:o.quantity;
            const total=qty&&Number.isSafeInteger(qty*o.price)?fmt(qty)+' un. · total '+fmt(qty*o.price):'Quantidade desconhecida';
            item.className='line';
            item.innerHTML=`<div><b>${unit(o,currency)}/un.</b><small>${o.kind==='pokemon'?esc(G.traits(o.pokemon)):total}</small>
              <small>${time(o.lastSeenAt)}${o.retainedUntil>Date.now()?' · em retenção':''}</small></div>
              <button aria-pressed="${mine.has(id)}">${mine.has(id)?'Desmarcar':'Marcar'}</button>`;
            item.querySelector('button').onclick=()=>{
              const ids=new Set(marked);
              if(ids.has(id))ids.delete(id);else ids.add(id);
              db.set({[MINE]:[...ids].slice(-200)}).catch(()=>notice('Falha ao marcar o anúncio.'));
            };
            offers.append(item);
          }
          if(records.length>5){
            const nav=document.createElement('div');nav.className='buttons';
            nav.innerHTML='<button>Voltar</button><button>Mais ofertas</button>';
            nav.firstChild.disabled=!offset;nav.lastChild.disabled=offset+5>=records.length;
            nav.firstChild.onclick=()=>display(currency,offset-5);nav.lastChild.onclick=()=>display(currency,offset+5);
            offers.append(nav);
          }
          if(openBuyer&&records.length){
            const buy=document.createElement('button');
            buy.className='prepare';buy.textContent='Preparar compra em '+currency;
            buy.onclick=()=>openBuyer({mode:'market',currency,offer:{
              name:group.name,kind:records[0].kind,shiny:filter.shiny,power:filter.power,note:filter.note,
              ceilings:{[currency]:records[0].price}
            }});
            offers.append(buy);
          }
          card.dataset.currency=currency;card.dataset.offset=offset;
        }
        card.ontoggle=()=>{if(card.open&&!offers.children.length)display(group.Coins.length?'Coins':'Gemas');};
        list.append(card);
        const previous=expanded.get(key);
        if(previous){
          card.open=true;
          if(previous.currency)display(previous.currency,Number(previous.offset));
        }
      }
    }
    async function loadCatalog(){
      const token=++loadToken;
      $('catalog-reload').textContent='Atualizar';
      $('catalog-state').textContent='Lendo anúncios deste perfil…';
      try{
        const snapshot=await readListings();
        if(!attached()||token!==loadToken)return;
        rows=snapshot;
        picker.addItems([...new Set(rows.filter(o=>o.kind==='item'&&o.itemName).map(o=>o.itemName))]);
        renderCatalog();
      }catch{if(attached()&&token===loadToken)$('catalog-state').textContent='Falha ao ler os anúncios locais.';}
    }
    $('pane-catalog').oninput=()=>{page=0;renderCatalog();};
    $('catalog-clear').onclick=()=>{
      for(const k of ['catalog-name','category','catalog-note'])$(k).value='';
      for(const k of ['catalog-shiny','catalog-p5','catalog-mine'])$(k).checked=false;
      page=0;renderCatalog();$('catalog-name').focus();
    };
    $('catalog-reload').onclick=loadCatalog;
    $('catalog-prev').onclick=()=>{page--;renderCatalog();};
    $('catalog-next').onclick=()=>{page++;renderCatalog();};
    async function supplyView(){
      const saved=await db.get(SUPPLIES).then(x=>x[SUPPLIES]||{}).catch(()=>({}));
      if(!attached())return;
      $('pane-stock').innerHTML=`<h3>Simular reposição</h3><p class="intro">Simulação em Coins. Informe o saldo e confira os preços da loja. A reserva é preservada na ordem abaixo.</p>
        <div class="fields">${numeric('balance','Saldo disponível')}${numeric('reserve','Reserva mínima')}</div>
        ${equipment.map(([label,options],i)=>`<div class="box">
          ${check('use-'+i,label)}
          <div class="fields"><label>Item<select id="item-${i}">${Object.keys(options).map(n=>'<option>'+n+'</option>').join('')}</select></label>
          ${numeric('price-'+i,'Coins por unidade',undefined,1,1)}
          ${numeric('min-'+i,'Repor abaixo de')}${numeric('goal-'+i,'Completar até')}${numeric('stock-'+i,'Estoque atual')}</div></div>`).join('')}
        <div class="buttons"><button id="read-stock">Ler estoque visível</button>
        <button class="action" id="supply-run">Simular</button></div>
        <div id="supply-result" role="status"></div><small>Salva as metas neste perfil. Nenhum item será comprado.</small>`;
      if(coinBalance)value('balance',coinBalance());
      value('reserve',saved.reserve??0);
      function read(i){
        const name=G.normalize($('item-'+i).value);
        const chip=[...document.querySelectorAll('.auto-chip[title]')].find(c=>c.getClientRects().length&&G.normalize(c.title).split(' —')[0]===name);
        const text=chip?.querySelector('.q')?.textContent.trim().replace(/\./g,'');
        value('stock-'+i,text&&/^\d+$/.test(text)?Number(text):null);
      }
      equipment.forEach(([,options,item,min,target],i)=>{
        const r=saved.rows?.[i]||{};
        value('item-'+i,r.name??item);value('price-'+i,r.price??options[item]);
        value('min-'+i,r.min??min);value('goal-'+i,r.target??target);
        $('use-'+i).checked=r.active??(i===0);
        $('item-'+i).onchange=()=>{value('price-'+i,options[$('item-'+i).value]);read(i);};
        read(i);
      });
      const output=$('supply-result');
      $('pane-stock').oninput=()=>output.replaceChildren();
      $('read-stock').onclick=()=>{equipment.forEach((_,i)=>read(i));output.textContent='Confira o estoque. Preencha à mão os valores ausentes.';};
      $('supply-run').onclick=async()=>{
        const reserve=number('reserve');
        const rows=equipment.map((_,i)=>({active:enabled('use-'+i),name:$('item-'+i).value,
          price:number('price-'+i),min:number('min-'+i),target:number('goal-'+i)}));
        const active=rows.map((x,i)=>({...x,stock:number('stock-'+i)})).filter(x=>x.active);
        const result=replenish(active,number('balance'),reserve);
        if(!result||!active.length){output.textContent='Confira saldo, reserva, itens marcados, estoques e metas.';return;}
        output.innerHTML=`<div class="result"><b>Custo de ${fmt(result.cost)} Coins · saldo final ${fmt(result.left)}</b>
          ${result.plan.map(x=>'<small>'+esc(x.name)+' · '+fmt(x.units)+' de '+fmt(x.need)+' un. · '+fmt(x.cost)+' Coins</small>').join('')}</div>`;
        if(openBuyer){
          const buy=document.createElement('button');
          buy.className='prepare';buy.textContent='Usar quantidades na reposição contínua';
          buy.onclick=()=>openBuyer({mode:'shop',supplies:active.map(({name,min,target})=>({name,min,target}))});
          output.append(buy);
        }
        await db.set({[SUPPLIES]:{reserve,rows}}).catch(()=>notice('Não foi possível salvar as metas.'));
      };
    }
    function collection(on){
      const label=$('collection');
      label.textContent=on?'Coleta de anúncios ligada.':'Coleta pausada. Sem novos avisos. ';
      if(!on&&location.protocol!=='chrome-extension:'){
        const open=document.createElement('button');
        open.textContent='Abrir coleta';
        open.onclick=()=>{if(!PiTools.openTool('feira','collection-tab'))notice('Ative a Feira nos atalhos da extensão.');};
        label.append(open);
      }
    }
    function changed(changes){
      if(!attached())return;
      if(changes[RULES]||changes[PAUSED]){
        renderRules();
      }
      if(changes[AUDIT])audit=changes[AUDIT].newValue||[];
      if(changes[LOG]||changes[AUDIT])renderEvents();
      if(changes['feiraLab:global-enabled'])collection(changes['feiraLab:global-enabled'].newValue);
      if(changes[MINE]){marked=changes[MINE].newValue||[];if(pane==='catalog')renderCatalog();}
      if(pane==='catalog'&&changes['feira-lab:global:v1:index'])$('catalog-reload').textContent='Atualizar •';
    }
    edit();renderRules();renderEvents();
    db.get([AUDIT,MINE,'feiraLab:global-enabled']).then(d=>{
      if(!attached())return;
      audit=d[AUDIT]||[];marked=d[MINE]||[];
      collection(d['feiraLab:global-enabled']);renderEvents();
      if(pane==='catalog')renderCatalog();
    }).catch(()=>notice('Não foi possível carregar as preferências.'));
    return {edit,show,changed};
  }
  return {mount,replenish,replay,equipment,target};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomMarketRadar;
