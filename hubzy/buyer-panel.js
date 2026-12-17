'use strict';

// Shop thresholds and one-off RMT orders have independent forms.
globalThis.RotomBuyerPanel=(()=>{
  const B=RotomBuyer,C=RotomBuyCore,D=RotomBuyDOM,G=RotomGuide;
  const active=()=>!!B.snapshot().session;
  const label=()=>active()?(B.snapshot().session.p.mode==='shop'?'Reposição':'RMT ativo'):'';
  let changed=()=>{};
  const style=`
    #purchase{font-variant-numeric:tabular-nums}
    #purchase .bar{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:9px}
    #purchase .bar h3{margin:0}
    #purchase .link{background:transparent;border-color:transparent;box-shadow:none;color:var(--accent);padding:5px 1px;font-size:12px}
    #purchase .link:hover{text-decoration:underline}
    #purchase .shortcut{width:100%;padding:13px 11px;font-size:14px}
    #purchase .shortcut small{font-size:12px}
    #purchase .shortcuts{gap:8px}
    #purchase .offer{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;align-items:center;text-align:left;width:100%;margin:6px 0}
    #purchase .offer small{display:block;font-weight:400}
    #purchase .offer b{font-size:18px}
    #purchase .pair b{font-size:16px}
    #purchase .primary{width:100%;padding:11px;margin:5px 0}
    #purchase .muted{color:var(--muted);font-size:12px}
    #purchase .fields{margin:2px 0}
    #purchase .title{display:flex;align-items:center;gap:8px;font-size:16px;margin:0 0 9px}
    #purchase #buy-wallet .fixed{grid-column:1/-1;display:flex;justify-content:space-between;margin:6px 0;gap:6px;flex-wrap:wrap}
    #purchase #buy-wallet button{padding:8px 3px;line-height:1.5}
    #purchase #buy-wallet small{color:inherit;display:block;font-weight:500}
    #purchase .entry{display:flex;align-items:center;gap:8px}
    #purchase .entry button{flex:none}
    #purchase #buy-warning:not(:empty){color:#ffbda2;margin:7px 0}
    #purchase #buy-ack{display:flex;align-items:center;gap:5px;font-size:13px;margin:12px 0;cursor:pointer}
    #purchase #buy-ack input{flex:none}
    #purchase #buy-stop{background:#a62235}
    #purchase #buy-status{font-size:12px;font-weight:bold;color:var(--muted)}
    #purchase #buy-status::before{content:'';display:inline-block;width:8px;height:8px;margin-right:5px;background:#cea591;border-radius:50%}
    #purchase .screen{margin:8px 0}
    #purchase #buy-brief{font-size:12px}
    #purchase #buy-brief:empty{display:none}
    #purchase dl{grid-template-columns:auto minmax(0,1fr)}
    #purchase .choice{margin:13px 0 8px}
    #purchase .refill{margin:7px 0;padding:7px 9px;border:1px solid var(--edge);border-radius:7px;background:var(--slot)}
    #purchase .refill:has(:checked){border-color:#85cfa7}
    #purchase .refill .bar{margin:0;flex-wrap:wrap}
    #purchase .refill .bar label{display:flex;align-items:center;gap:6px;margin:0;font-size:13px;font-weight:bold}
    #purchase .refill input[type=checkbox]{width:16px;height:16px;margin:0;accent-color:#87d7af}
    #purchase .refill .fields{grid-template-columns:minmax(0,1.65fr) minmax(0,.86fr) minmax(0,1.05fr)}
    #purchase .refill .fields label{margin:5px 0 0;min-width:0}
    #purchase .refill .fields input,#purchase .refill .fields select{height:33px;margin:3px 0 0;padding:5px}
    #purchase .refill .fields :disabled{opacity:.68;cursor:default}
    @media(max-width:370px){
      #purchase .refill .fields{grid-template-columns:repeat(2,minmax(0,1fr));row-gap:0}
      #purchase .refill .fields label:first-child{grid-column:1/-1}
    }
    #purchase .stock{font-size:12px;color:var(--muted)}
    #purchase .stock.low{color:#ffcb79}
    #purchase .refill small{display:block;margin-top:4px}
    #purchase .running strong{color:#a9e8c0}
    #purchase #buy-recent{display:block;margin-top:8px}
    #purchase #buy-status.on::before{background:#87d7af}
  `;
  function mount(view,{state,marketPicker,fmt,esc,seed,isPokemon,openRadar}){
    const {target,equipment}=RotomMarketRadar;
    const host=document.createElement('section');
    host.id='purchase';
    view.replaceChildren(host);
    const el=id=>host.querySelector('#buy-'+id);
    const goTop=()=>{view.closest('.inside').scrollTop=0;};
    const money=(value,currency)=>value==null?'Indisponível':fmt(value)+' '+currency;
    const amountText=n=>Number.isSafeInteger(n)?fmt(n):n;
    const icon=shop=>PiTools.icon(shop?'ultra':'feira',28);
    const screen=(a,x,b,y)=>`<div class="screen pair"><div><small>${a}</small><b>${x}</b></div>
      <div><small>${b}</small><b>${y}</b></div></div>`;
    const field=(id,title,value='',placeholder='')=>`<label>${title}
      <input id="buy-${id}" inputmode="numeric" autocomplete="off" value="${esc(amountText(value))}" placeholder="${placeholder}"></label>`;
    function progress(){
      const {session:s}=B.snapshot();
      if(!s||!host.isConnected||!el('wait'))return;
      el('wait').textContent=s.hint||'Iniciando…';
      if(s.p.mode==='market'){el('time').textContent=s.remaining||'15:00';return;}
      for(const {item,stock,pending} of s.jobs){
        const status=el('stock-'+item.category);
        status.textContent=pending?'Confirmando…':stock==null?'Lendo…':fmt(stock)+' em estoque';
        status.classList.toggle('low',stock!=null&&stock<item.min);
      }
      el('recent').textContent=s.recent||'';
    }
    function draw(message=''){
      if(!host.isConnected)return;
      const {session:s,last}=B.snapshot(),account=D.account();
      const {rules,paused}=state();
      const coins=D.balance('Coins'),gems=D.balance('Gemas');
      const eligible=rules.map((rule,i)=>({rule,i})).filter(({rule:r})=>!r.paused&&!r.excludeOutland);
      const heading=`<style>${style}</style><div class="bar"><h3>Compra automática</h3>
        <span id="buy-status" role="status" class="${s?'on':''}">${s?'Ativa':'Desligada'}</span></div>`;
      goTop();
      changed=()=>draw();
      if(s?.p.mode==='shop'){
        host.innerHTML=heading+`<div class="title">${icon(true)}<strong>Reposição contínua</strong></div>
          <div class="result" id="buy-wait" role="status"></div>
          ${s.jobs.map(({item:x})=>`<div class="refill running"><div class="bar"><strong>${esc(x.name)}</strong>
            <span class="stock" id="buy-stock-${x.category}"></span></div>
            <small>Abaixo de ${fmt(x.min)} → completar até ${fmt(x.goal)}</small></div>`).join('')}
          <button id="buy-stop" class="primary">Desligar reposição</button>
          <small>Retoma ao abrir o jogo com este treinador. Para editar, desligue a reposição.</small><small id="buy-recent"></small>`;
        el('stop').onclick=B.stop;
        progress();return;
      }
      if(s){
        const p=s.p;
        host.innerHTML=heading+`<div class="title">${icon(false)}<strong>${esc(p.name)}</strong></div>
          ${screen('Gasto máximo',money(p.budget,p.currency),'Tempo restante','<span id="buy-time"></span>')}
          <div class="result" id="buy-wait" role="status"></div>
          <button id="buy-stop" class="primary">Parar agora · Esc</button>
          <small>Fechar o Guia mantém a busca ativa. Parar não desfaz um pedido já enviado.</small>`;
        el('stop').onclick=B.stop;
        progress();return;
      }
      const notice=message||(last?.account===account?last.text:'');
      host.innerHTML=heading+`${notice?'<div id="buy-last" class="result" role="status">'+esc(notice)+'</div>':''}
        ${screen('Coins disponíveis',coins==null?'—':fmt(coins),'Gemas disponíveis',gems==null?'—':fmt(gems))}
        <div class="rd-info rd-real">Saldo do jogo · escolha a operação e confira antes de autorizar.</div>
        <div class="shortcuts rd-grid">
          <button class="shortcut" id="buy-shop">${icon(true)}<span>Reposição contínua<small>Loja · defina o mínimo e até quanto repor</small></span><b aria-hidden="true">›</b></button>
          <button class="shortcut" id="buy-common">Reposição de Poké Ball comum<small>Ao chegar a 10, completar até 100 · até 5 Coins por bola</small></button>
          <button class="shortcut" id="buy-market">${icon(false)}<span>Comprar no RMT<small>Uma tentativa para um Pokémon ou item</small></span><b aria-hidden="true">›</b></button>
        </div>
        <div class="bar choice rd-info"><small>Treino · saldo virtual</small><button id="buy-sim" class="link">Simular reposição ›</button></div>
        <div class="bar"><h3>Alertas do Radar</h3><button id="buy-radar" class="link">${paused?'Retomar no Radar':'Ver Radar'} ›</button></div>
        ${paused?'<small>Radar pausado. Retome os alertas para comprar no RMT.</small>':
          eligible.length?eligible.slice(0,3).map(({rule:r,i})=>`<button class="offer" id="buy-rule-${i}">
            <span>${esc(target(r))}<small>Até ${['Coins','Gemas'].filter(c=>G.ceilings(r)[c]).map(c=>money(G.ceilings(r)[c],c)).join(' ou ')}</small></span>
            <b aria-hidden="true">›</b></button>`).join(''):'<small>Você pode comprar por nome ou criar um alerta para reutilizar os filtros.</small>'}`;
      el('market').onclick=()=>setup({mode:'market'});
      el('shop').onclick=()=>setup({mode:'shop'});
      el('common').onclick=()=>restock([{name:'Poké Ball',min:11,goal:100}]);
      el('sim').onclick=()=>openRadar('stock');
      el('radar').onclick=()=>openRadar('alerts');
      for(const {rule,i} of eligible.slice(0,3))if(el('rule-'+i))el('rule-'+i).onclick=()=>setup({mode:'market',rule});
    }
    async function restock(supplies){
      const account=D.account();
      if(!account)return draw('Aguardando a identificação do treinador.');
      goTop();
      changed=()=>{};
      const loading=document.createElement('small');
      loading.textContent='Carregando quantidades…';
      host.replaceChildren(loading);
      const key=B.preference(account);
      const stored=await chrome.storage.local.get(key).then(r=>r[key]).catch(()=>null);
      const saved=Array.isArray(stored)?stored:stored?.items;
      if(!loading.isConnected||active())return;
      const rows=equipment.map(([title,options,standard,min,goal],category)=>{
        const seed=supplies?supplies.find(x=>Object.hasOwn(options,x.name)):
          Array.isArray(saved)&&saved.find(x=>x?.category===category&&Object.hasOwn(options,x.name));
        return {title,options,category,checked:!!seed,name:seed?.name??(category===1?'Golden Potion':standard),
          min:seed?.min??min,goal:seed?.target??seed?.goal??goal};
      });
      host.innerHTML=`<style>${style}</style>
        <div class="bar"><button class="link" id="buy-back">‹ Compras</button><h3>Reposição contínua</h3></div>
        <div class="rd-info">Abaixo do mínimo, repõe até a quantidade indicada. Continua após recarregar, até você desligar.</div>
        <p class="intro">Marque os itens. Abaixo do mínimo, a Rotom compra só o que falta para completar.</p>
        <div id="buy-refills">${rows.map(({title,options,category:i,checked,name,min,goal})=>`
          <div class="refill">
            <div class="bar"><label><input type="checkbox" id="buy-use-${i}" ${checked?'checked':''}>${esc(title)}</label>
              <span class="stock" id="buy-stock-${i}"></span></div>
            <div class="fields"><label>Item<select aria-label="Item de ${esc(title)}" id="buy-item-${i}">${Object.keys(options).map(n=>
              `<option ${n===name?'selected':''}>${esc(n)}</option>`).join('')}</select></label>
            ${field('min-'+i,'Mínimo',min)}${field('goal-'+i,'Completar até',goal)}</div>
          </div>`).join('')}</div>
        <small>Usa Coins de ${esc(account)} continuamente. A Poké Ball comum tem teto de 5 Coins por unidade. Continua após recarregar o jogo, até você desligar.</small>
        <div id="buy-warning" role="alert"></div>
        <button class="primary action" id="buy-start">Ativar reposição</button>`;
      const read=()=>rows.map(({category:i})=>({name:el('item-'+i).value,category:i,
        min:C.amount(el('min-'+i).value),goal:C.amount(el('goal-'+i).value)}));
      function update(){
        const items=[];
        for(const item of read()){
          const i=item.category,checked=el('use-'+i).checked;
          for(const field of ['item-','min-','goal-'])el(field+i).disabled=!checked;
          const stock=D.chips(item),line=el('stock-'+i);
          line.textContent=stock==null?'Estoque indisponível':fmt(stock)+' em estoque';
          line.classList.toggle('low',checked&&stock!=null&&stock<item.min);
          if(checked)items.push(item);
        }
        el('start').disabled=!items.length;
        el('warning').textContent=items.length?C.validate({mode:'shop',account,items}):'';
        return {mode:'shop',account,items};
      }
      el('back').onclick=()=>draw();
      el('refills').oninput=update;
      el('refills').onchange=update;
      el('start').onclick=e=>{
        if(!e.isTrusted||active())return;
        const p=update();
        if(C.validate(p))return;
        let error='';
        if(account!==D.account())error='A conta mudou. Reabra Compras.';
        else if(!navigator.locks)error='Não foi possível proteger a compra entre abas.';
        else if(!navigator.onLine||document.hidden)error='Volte ao jogo com a conexão ativa.';
        else if(document.querySelector('[data-rotom-status="pilot"]'))error='Pare o piloto antes da reposição.';
        if(error){el('warning').textContent=error;return;}
        B.arm(p,e);
      };
      update();
    }
    function setup({mode,rule,offer,supplies}){
      if(mode==='shop')return restock(supplies);
      const preset=rule||offer,account=D.account();
      const {rules,paused}=state();
      if(paused)return draw('O Radar está pausado. Retome os alertas para preparar uma compra no RMT.');
      if(rule&&!rules.includes(rule))return draw('O alerta mudou. Selecione-o novamente.');
      const currencies=['Coins','Gemas'].filter(c=>!preset||G.ceilings(preset)[c]);
      let currency=currencies[0],review=null;
      const limit=()=>preset?G.ceilings(preset)[currency]:'';
      const amount=id=>C.amount(el(id).value);
      const set=(id,v)=>el(id).value=amountText(v)??'';
      host.innerHTML=`<style>${style}</style>
        <div class="bar"><button class="link" id="buy-back">‹ Compras</button><small id="buy-step">1 de 2 · Definir limites</small></div>
        <div id="buy-form">
          <div class="title">${icon(false)}<strong>Comprar no RMT</strong></div>
          ${preset?`<div class="box"><small>${rule?'Alerta do Radar':'Do catálogo'}</small><br><b>${esc(target(preset))}</b></div>`:
              '<label>Pokémon ou item<input id="buy-name" maxlength="100" placeholder="Busque pelo nome exato"></label>'}
            <div id="buy-wallet" class="fields"></div>
            <div class="fields">${field('price','Máximo por unidade',limit(),'Preço') }${field('units','Quantidade máxima',1)}</div>
            <div id="buy-cap" class="muted"></div>
          <label for="buy-reserve" id="buy-keep"></label>
          <div class="entry"><input id="buy-reserve" inputmode="numeric" autocomplete="off" placeholder="Quanto guardar?">
            <button id="buy-zero">Sem reserva</button></div>
          <details id="buy-advanced"><summary>Mais limites (opcional)</summary>
            ${field('budget','Limite de gasto total','','Calculado automaticamente')}
            <small>Se o valor não cobrir tudo, a Rotom pode comprar menos.</small>
          </details>
        </div>
        <div id="buy-confirm" hidden>
          <div class="title">${icon(false)}<strong>Revisar compra</strong></div>
          <div id="buy-order" class="box"></div>
        </div>
        <div id="buy-summary" aria-live="polite"></div>
        <p id="buy-brief"></p>
        <div id="buy-warning" role="alert"></div>
        <button id="buy-review" class="action primary">Revisar compra ›</button>
        <div id="buy-approval" hidden>
          <p>Abra o RMT na lista de Pokémon ou nas ofertas do item. A Rotom procura na lista aberta. Mantenha o jogo visível.</p>
          <small>Uma tentativa em até 15 min. Pode comprar menos. ${rules.length?'Valem os menores limites dos alertas compatíveis. ':''}Confira se há outro comprador automático ligado.</small>
          <label id="buy-ack"><input type="checkbox" id="buy-agree">Autorizo esta compra com o saldo do jogo.</label>
          <button id="buy-start" class="primary action" disabled>Ativar compra real</button>
        </div>`;
      goTop();
      changed=()=>{draw('Os alertas mudaram. Confira os limites antes de continuar.');};
      if(!preset)marketPicker(el('name'));
      function wallet(){
        el('keep').textContent='Saldo que quero guardar em '+currency;
        if(currencies.length===1){
          el('wallet').innerHTML='<div class="fixed"><span>Saldo · '+money(D.balance(currency),currency)+'</span><b>Até '+money(limit(),currency)+'/un.</b></div>';
          return;
        }
        el('wallet').innerHTML=currencies.map(c=>`<button id="buy-${c}" class="${c===currency?'action':''}" aria-pressed="${c===currency}">
          ${c}<small>Saldo · ${D.balance(c)==null?'—':fmt(D.balance(c))}</small></button>`).join('');
        el('cap').textContent=preset?'Limite de '+money(limit(),currency)+(preset.maxUnits?' · até '+fmt(preset.maxUnits)+' un.':''):'';
        for(const c of currencies)el(c).onclick=()=>{
          if(c===currency)return;
          currency=c;set('price',limit());set('budget','');set('reserve','');
          wallet();update();
        };
      }
      const single=()=>(preset?!!(preset.kind==='pokemon'||preset.anyPokemon||G.hasFilter(preset)||
        (!preset.kind&&isPokemon(preset.name))):isPokemon(el('name').value));
      wallet();
      function read(){
        const price=amount('price'),balance=D.balance(currency),keep=amount('reserve');
        const p={mode,currency,account,price,reserve:keep,units:amount('units'),budget:amount('budget')};
        p.rules=rules;p.paused=paused;
        p.name=preset?target(preset):el('name').value.trim();
        if(single())p.units=1;
        if(rule)p.index=rules.indexOf(rule);
        else p.direct=offer||{name:p.name,kind:single()?'pokemon':undefined,ceilings:{[currency]:price}};
        const requested={...p};
        const validBudget=!el('budget').value.trim()||p.budget>0;
        const quote=validBudget?C.estimate(p,balance):null;
        if(quote)p.budget=quote.spend;
        let error='';
        if(!account||D.account()!==account)error='Reabra Compras na conta em que deseja comprar.';
        else if(!navigator.onLine||document.hidden)error='Volte ao jogo com a conexão ativa.';
        else if(!navigator.locks)error='O Hubzy não conseguiu proteger a compra entre abas.';
        else if(document.querySelector('[data-rotom-status="pilot"]'))error='Pare o piloto antes de ativar uma compra.';
        else if(balance==null)error='Deixe o saldo de '+currency+' visível no jogo.';
        else if(!preset&&!G.normalize(p.name))error='Digite o nome exato do Pokémon ou item.';
        else if(!price)error='Informe um preço máximo inteiro maior que zero.';
        else if(!p.units)error='Informe uma quantidade inteira maior que zero.';
        else if(keep==null)error='Defina quanto guardar ou escolha “Sem reserva”.';
        else if(keep>=balance)error='O saldo disponível precisa ser maior que a reserva.';
        else if(!validBudget)error='Confira o limite de gasto total em Mais limites.';
        else if(!quote)error='Reduza o preço ou a quantidade.';
        else error=C.validate(p);
        return {p,requested,quote,balance,error};
      }
      function preview({p,quote}){
        el('summary').innerHTML=screen('Gasto máximo',quote?money(quote.spend,currency):'—','Saldo mínimo previsto',quote?money(quote.left,currency):'—');
        let hint='';
        if(quote&&quote.spend){
          const n=Math.min(quote.atLimit,p.units);
          if(n<=0)hint='O saldo só cobre uma oferta mais barata.';
          else if(n<p.units)hint='No preço máximo, '+fmt(n)+' un. por '+money(n*p.price,currency)+'.';
        }
        el('brief').textContent=hint;
      }
      function step(confirm){
        el('form').hidden=el('review').hidden=confirm;
        el('confirm').hidden=el('approval').hidden=!confirm;
        el('step').textContent=confirm?'2 de 2 · Conferir':'1 de 2 · Definir limites';
        el('back').textContent=confirm?'‹ Editar limites':'‹ Compras';
        el('agree').checked=false;
        el('start').disabled=true;
      }
      function update(message=''){
        if(review){review=null;step(false);goTop();}
        const one=single();
        if(one)set('units',1);
        el('units').readOnly=one;
        el('units').parentElement.firstChild.textContent=one?'Um Pokémon por vez':'Quantidade máxima';
        el('warning').textContent=message;
        preview(read());
      }
      el('form').addEventListener('focusout',e=>{
        if(e.target.inputMode==='numeric'){
          const value=C.amount(e.target.value);
          if(value!=null)e.target.value=fmt(value);
        }
      });
      el('form').oninput=()=>update();
      el('zero').onclick=()=>{set('reserve',0);update();};
      el('back').onclick=()=>review?update():draw();
      el('review').onclick=e=>{
        if(!e.isTrusted)return;
        const current=read(),{p,balance,error}=current;
        preview(current);
        if(error){el('warning').textContent=error;return;}
        const pair=(label,value)=>'<dt>'+label+'</dt><dd>'+esc(value)+'</dd>';
        el('order').innerHTML=`<small>RMT · Compra · ${esc(account)}</small>
          <div><strong>${esc(p.name)}</strong></div><dl>
          ${pair('Quantidade máxima',fmt(p.units)+' un.')}
          ${pair('Máximo por unidade',money(p.price,currency))}
          ${pair('Saldo na revisão',money(balance,currency))}
          ${pair('Reserva protegida',money(p.reserve,currency))}</dl>`;
        el('warning').textContent='';
        review=current;step(true);goTop();
      };
      el('agree').onclick=e=>{
        if(!e.isTrusted)e.preventDefault();
        el('start').disabled=!(review&&e.isTrusted&&el('agree').checked);
      };
      el('start').onclick=e=>{
        if(!review||!e.isTrusted||el('start').disabled||!el('agree').checked)return;
        const current=read();
        if(current.error||current.balance<review.balance||JSON.stringify(current.requested)!==JSON.stringify(review.requested)){
          update(current.error||'O saldo diminuiu ou o pedido mudou. Confira os valores de novo.');
          wallet();return;
        }
        // Only the reviewed limits can be armed, even if more is affordable now.
        B.arm({...review.p,start:Date.now()},e);
      };
      update();
    }
    B.bind(draw,progress);
    if(!active()&&seed)setup(seed);else draw();
  }
  const highlight=()=>B.snapshot().session?.queued?'Reposição em fila':'';
  return {mount,active,label,highlight,onStatus:B.onStatus,changed:()=>changed()};
})();
