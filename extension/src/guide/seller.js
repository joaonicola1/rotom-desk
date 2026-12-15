'use strict';

// Everything in this view is local. No listing or purchase controls.
globalThis.RotomSeller=(()=>{
  const V=globalThis.RotomValuation;
  const names={hp:'HP',atk:'Atk',def:'Def',spatk:'Sp. Atk',spdef:'Sp. Def',speed:'Vel.'};
  function pokemonCard(name){
    // Stay inside one Pokémon's card, even when the name has extra wrappers.
    let card=name;
    while(card.parentElement && !card.parentElement.matches('#time,#depot-guardados') &&
          card.parentElement.querySelectorAll('.pl-nome').length===1){
      card=card.parentElement;
    }
    return card;
  }
  function visibleStats(name){
    const card=pokemonCard(name);
    const keys={P:'power',IV:'ivTotal',Q:'quality',N:'note'},values={};
    for(const badge of card.querySelectorAll('*')){
      if(name.contains(badge)||badge.contains(name))continue;
      const match=/^(P|IV|Q|N)\s*(\d{1,3}(?:[.,]\d{1,3})?)$/.exec(badge.innerText?.trim());
      if(!match||!badge.checkVisibility({checkVisibilityCSS:true,checkOpacity:true}))continue;
      const key=keys[match[1]],value=Number(match[2].replace(',','.'));
      values[key]=key in values && values[key]!==value ? null : value;
    }
    return values;
  }
  function pokemon(el,byName){
    const copy=el.cloneNode(true),level=Number(copy.querySelector('.pl-lv')?.textContent.replace(/\D/g,''))||null;
    const shiny=/✨|^\s*shiny\b/i.test(el.textContent);
    const aoe=!!copy.querySelector('.tm-selo.aoe');
    copy.querySelectorAll('.pl-lv,.pl-colecao-marca,.tm-selo,.pk-medalha-top,img,svg,small,sup,i,[aria-hidden=true]').forEach(n=>n.remove());
    const name=copy.textContent.replace(/^\s*(?:✨\s*)?(?:shiny\s+)?/i,'').trim();
    if(name)return {name:byName.get(RotomGuide.normalize(name))||name,level,shiny,aoe,kind:'pokemon',...visibleStats(el)};
  }
  function owned(dex){
    const list=[],byName=new Map(dex.map(p=>[RotomGuide.normalize(p.name),p.name]));
    for(const [source,selector] of [['Equipe','#time .pl-nome'],['Depósito','#centro-depot-modal:not(.hidden) #depot-guardados .pl-nome']]){
      for(const el of document.querySelectorAll(selector)){
        if(!el.getClientRects().length)continue;
        const item=pokemon(el,byName);
        if(item)list.push({...item,source});
      }
    }
    for(const el of document.querySelectorAll('#bolsa-corpo .bolsa-card')){
      const name=el.querySelector('.mk-nome')?.textContent.trim();
      if(name&&el.getClientRects().length)list.push({name,kind:'item',source:'Mochila',
        stock:el.querySelector('.bolsa-qtd b')?.textContent.trim()});
    }
    return list;
  }
  const css=`
    #seller summary{cursor:pointer}
    #seller .source{display:flex;gap:5px;align-items:center}
    #seller .source select{flex:1;min-width:0}
    #seller .stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
    #seller .quotes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
    #seller .quote{padding:8px;border:1px solid #82515b;background:#412638;border-radius:6px;min-width:0}
    #seller .quote h3{margin:1px 0 7px}
    #seller .quote button{width:100%;margin-bottom:5px;padding:6px 2px;white-space:normal;overflow-wrap:anywhere}
    #seller .quote button small{display:block;color:inherit;font-weight:normal;font-size:11px}
    #seller .quote button.action b{color:#392217;text-shadow:none}
    #seller .quote p{font-size:12px;line-height:1.45;margin:5px 0}
    #seller .quote b{font-variant-numeric:tabular-nums}
    #seller .warning{padding:7px;background:#57252d;color:#ffcb84;border-left:3px solid #ff9968}
    #seller .net{color:#a9ebbd}
    #seller .line{margin:0;flex-wrap:wrap}
    #seller .line small{flex-basis:100%}
    #seller .source button{font-size:11px}
    #seller input:invalid{border-color:#ff9d7d}
    #seller .hint{color:#ecc6a8;font-size:12px;margin:2px 0 8px}
    #seller #sv-receipt .screen b{display:block;font-size:16px}
    #seller #sv-receipt .screen small{display:block}
    #seller .quote summary{font-size:12px}
    #seller .quote .line{display:block;font-size:12px}
    #seller .quote .line small{font-size:11px}
    #seller .nearby .line{display:block}
    #seller .nearby small{display:block;margin-top:3px}
    #seller .nearby button{margin-top:6px;font-size:12px}
    #seller [hidden]{display:none!important}
    #seller .rd-title{font-size:12px}
    @media(max-width:350px){#seller .quotes{gap:4px}#seller .quote{padding:5px}#seller .quote button{font-size:11px}}
  `;
  // Earliest verified availability of the bundled CSV in this repository.
  let bundled;
  async function supplement(rows){
    try{
      const archive=await (bundled??=fetch(chrome.runtime.getURL('data/sales.json')).then(r=>r.json()));
      const end=Date.parse('2026-12-12T01:57:24-03:00');
      return V.withArchive(rows,archive,end);
    }catch{return rows;}
  }
  function mount(host,{dex,items,readMarket,esc,fmt,time}){
    const $=id=>host.querySelector('#sv-'+id);
    const num=(id,label,min,max,step=1,defaultValue='')=>`<label>${label}<input type="number" id="sv-${id}" min="${min}" max="${max}" step="${step}" value="${defaultValue}" placeholder="—"></label>`;
    const yesNo=(id,label)=>`<label>${label}<select id="sv-${id}"><option value="">Não sei</option><option value="0">Não</option><option value="1">Sim</option></select></label>`;
    host.innerHTML=`<style>${css}</style>
      <div class="rd-grid"><div>
      <div class="rd-label">${PiTools.icon('feira',20)} Escolher produto</div>
      <p class="hint">Compare vendas dos últimos 14 dias. Nada será anunciado.</p>
      <div class="source"><select id="sv-owned" aria-label="Equipe, depósito ou mochila"></select>
        <button id="sv-refresh">Atualizar</button></div>
      <div class="tabs"><button id="sv-mon" aria-pressed="true">Pokémon</button><button id="sv-item" aria-pressed="false">Item</button></div>
      <label>Nome exato ou variante<input id="sv-name" maxlength="100" placeholder="Buscar por nome"></label>
      <div id="sv-mon-fields">
        <div class="stats">${num('level','Nível',1,9999999)}${num('power','Potência',1,5)}${yesNo('shiny','Shiny')}</div>
        <details id="sv-detail"><summary>Nota, IVs e melhorias</summary>
          <div class="stats">${num('note','Nota',0,999,.001)}${num('quality','Qualidade',0,999,.001)}${num('ivTotal','IV total',0,192)}</div>
          <div class="stats">${yesNo('zMove','Z-Move')}${yesNo('aoeTm','TM AoE')}${num('refinement','Refino',0,99999)}</div>
          <label>TM elemental<input id="sv-tm" maxlength="30" placeholder="Ex. FIRE"></label>
          <div class="stats">${V.stats.map(k=>num(k,names[k],0,32)).join('')}</div>
          <small>Informe apenas o que souber. Com seis IVs, o total é calculado.</small>
        </details>
      </div>
      <div id="sv-lot" hidden>${num('quantity','Quantidade do lote',1,9999999,1,1)}</div>
      <div class="actions"><button class="action" id="sv-run">Avaliar em Coins e Gemas</button></div>
      <p id="sv-status" role="status" class="hint"></p>
      </div><div><div id="sv-results"></div>
      <section id="sv-calc" hidden><h3>Simular meu preço</h3>
        <div class="rd-switch" id="sv-scenarios" role="group" aria-label="Preencher preço de referência">
          <button>Faixa baixa</button><button>Mediana</button><button>Faixa alta</button></div>
        <div class="fields"><label>Moeda<select id="sv-currency"><option>Coins</option><option>Gemas</option></select></label>
          ${num('ask','Preço por unidade',1,Number.MAX_SAFE_INTEGER)}
          ${num('cost','Custo por unidade',0,Number.MAX_SAFE_INTEGER)}
          ${num('days','Dias de pensão',1,30,1,1)}</div>
        <div id="sv-receipt" aria-live="polite"></div>
        <small>Custo opcional na moeda escolhida. Comissão estimada pelo total do lote. Vendas em partes podem mudar o arredondamento.</small>
      </section>
      </div></div><details><summary>Como ler a avaliação</summary><p>As faixas são os quartis das vendas comparáveis. O preço mais baixo pode ajudar a vender rápido, sem garantia de prazo. Anúncios ficam separados.</p>
      <p>Com 3 ou 4 negócios recentes e consistentes, a mediana descreve apenas essas vendas. As fichas próximas têm diferenças maiores e ficam fora do cálculo.</p>
      <p>Vendas recentes pesam mais. Negócios no mesmo minuto dividem o peso. Exigimos 5 vendas em 3 minutos distintos e pelo menos uma nas últimas 72 h. Ative os dois coletores em Feira → Coleta.</p></details>`;
    const field=$('name');
    const picker=RotomPicker.mount(field,dex,{items});
    const knownItems=new Set(items.map(RotomGuide.normalize));
    const addItems=more=>{
      for(const name of more)if(name)knownItems.add(RotomGuide.normalize(name));
      for(const name of more)if(name&&!items.includes(name))items.push(name);
      picker.addItems(items);
    };
    let choices=[],kind='pokemon',revision=0,reports=null,query=null;
    function refresh(){
      choices=owned(dex);
      addItems(choices.filter(x=>x.kind==='item').map(x=>x.name));
      $('owned').replaceChildren(new Option(choices.length?'Escolher entre os meus':'Abra a equipe, o depósito ou a mochila',''));
      choices.forEach((x,i)=>$('owned').add(new Option(x.source+' · '+(x.shiny?'✨ ':'')+x.name+
        (x.level?' Nv. '+x.level:x.stock?' × '+x.stock:''),String(i))));
    }
    function invalidate(){
      revision++;reports=null;query=null;
      $('results').replaceChildren();$('calc').hidden=true;$('status').textContent='';
      $('ask').value='';$('run').disabled=false;
    }
    function switchKind(next){
      kind=next;
      $('mon').setAttribute('aria-pressed',String(kind==='pokemon'));
      $('item').setAttribute('aria-pressed',String(kind==='item'));
      $('lot').hidden=kind!=='item';$('mon-fields').hidden=kind==='item';
      $('days').parentElement.hidden=kind==='item';
      invalidate();
    }
    function resetAttributes(){
      host.querySelectorAll('#sv-mon-fields input,#sv-mon-fields select').forEach(el=>el.value='');
      $('quantity').value=1;$('cost').value='';$('days').value=1;
    }
    $('refresh').onclick=refresh;
    $('owned').onchange=()=>{
      const x=choices[$('owned').value];if(!x)return;
      resetAttributes();switchKind(x.kind);field.value=x.name;
      for(const id of ['level','power','ivTotal','quality','note']){
        if(x[id]==null)continue;
        const input=$(id);
        input.value=x[id];
        if(!input.validity.valid)input.value='';
      }
      if(x.shiny)$('shiny').value='1';
      if(x.aoe)$('aoeTm').value='1';
      $('status').textContent=x.kind==='item'?'Confira o tamanho do lote.':'Confira a ficha e complete os atributos que faltam.';
    };
    for(const id of ['item','mon'])$(id).onclick=()=>{
      if($(id).getAttribute('aria-pressed')==='true')return;
      $('owned').value=field.value='';resetAttributes();switchKind(id==='mon'?'pokemon':'item');
    };
    field.oninput=()=>{
      $('owned').value='';resetAttributes();invalidate();
      if(knownItems.has(RotomGuide.normalize(field.value)))switchKind('item');
      else if(dex.some(p=>RotomGuide.normalize(p.name)===RotomGuide.normalize(field.value)))switchKind('pokemon');
    };
    for(const id of ['mon-fields','lot'])$(id).oninput=invalidate;
    const number=id=>$(id).value===''?null:$(id).valueAsNumber;
    const flag=id=>$(id).value===''?null:$(id).value==='1';
    function read(){
      const name=field.value.trim();
      if(!name)throw Error('Escolha o nome do Pokémon ou do item.');
      for(const el of $(kind==='item'?'lot':'mon-fields').querySelectorAll('input')){
        if(!el.checkValidity()){ $('detail').open=true;el.reportValidity();throw Error('Confira os campos destacados.'); }
      }
      if(kind==='item'){
        if(!number('quantity'))throw Error('Informe o tamanho do lote.');
        return {kind,name,quantity:number('quantity')};
      }
      const q={name,kind,quantity:1,tmElemental:$('tm').value.trim(),individualIVs:{}};
      for(const k of ['power','level','quality','note','ivTotal','refinement'])q[k]=number(k);
      for(const k of ['shiny','aoeTm','zMove'])q[k]=flag(k);
      if(q.tmElemental&&q.zMove===false)throw Error('Confira a TM elemental e o Z-Move.');
      if(q.tmElemental)q.zMove=true;
      for(const k of V.stats)if(number(k)!=null)q.individualIVs[k]=number(k);
      const ivs=Object.values(q.individualIVs),sum=ivs.reduce((a,b)=>a+b,0);
      if(q.ivTotal!=null&&(q.ivTotal<sum||q.ivTotal>sum+32*(6-ivs.length)))throw Error('O IV total não confere com os IVs informados.');
      if(ivs.length===6)q.ivTotal=sum;
      return q;
    }
    function receipt(){
      if(!reports)return;
      const currency=$('currency').value,price=number('ask'),r=reports[currency];
      for(const [i,b] of [...$('scenarios').children].entries()){
        const v=r.prices?.[i];
        b.disabled=!v;b.title=v?fmt(v)+' '+currency:'Sem referência';
        b.setAttribute('aria-pressed',String(!!v&&v===price));
        b.onclick=()=>{if(v)choose(currency,v);};
      }
      const args={price,currency,kind,days:number('days'),quantity:query.quantity,cost:number('cost')};
      const n=V.proceeds(args);
      if(!n){$('receipt').textContent=price==null?'Digite o preço para simular o líquido.':'Confira preço, custo e dias de pensão.';return;}
      const money=x=>fmt(x)+' '+currency;
      $('receipt').innerHTML=`${V.warn(price,r)?'<p class="warning">Preço abaixo do primeiro quartil e mais de 20% abaixo da referência. Confira o valor antes de anunciar.</p>':''}
        <div class="screen"><small>Total ${money(n.gross)} · comissão ≈ ${fmt(n.fee)}</small>
        <b>Líquido ≈ ${money(n.liquid)}</b>
        ${n.profit!=null?'<b>Resultado ≈ '+money(n.profit)+'</b>':''}
        ${n.pension?'<small>Pensão '+(currency==='Coins'?'já descontada':'à parte')+' · '+fmt(n.pension)+' Coins</small>':''}</div>`;
    }
    function choose(currency,price){
      if($('currency').value!==currency)$('cost').value='';
      $('currency').value=currency;$('ask').value=price??'';
      receipt();
    }
    $('currency').onchange=()=>{
      if(!reports)return;
      $('cost').value='';choose($('currency').value,reports[$('currency').value].prices?.[1]);
    };
    for(const k of ['ask','cost','days'])$(k).oninput=receipt;
    const amount=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:2});
    function description(p){
      return [p.level?'Nv. '+p.level:'',p.power?'P'+p.power:'',p.ivTotal!=null?'IV '+p.ivTotal:'',
        p.note!=null?'N '+p.note:'',p.quality!=null?'Q '+p.quality:'',p.shiny?'Shiny':'',p.tmAoe||p.aoeTm?'AoE':'',
        p.tmElemental||'',p.refinement?'Ref. '+p.refinement:''].filter(Boolean).join(' · ');
    }
    function nearby(r){
      if(!r.nearby.length)return '';
      const label={level:'nível',ivTotal:'IV total',note:'nota',quality:'qualidade'};
      return `<section class="nearby box"><h3>Fichas próximas · ${r.currency}</h3>
        <p class="hint">Vendas da mesma forma e potência, fora da faixa de comparação. Não entram na estimativa.</p>
        ${r.nearby.map(({row,differences})=>`<div class="line">
          <b>${fmt(row.unitPrice)} ${r.currency}</b> · ${time(row.at)}${row.source==='CSV'?' · CSV':''}
          <small>${esc(description(row.pokemon))}</small>
          <small>Fora da tolerância em ${differences.map(k=>label[k]).join(', ')}.</small>
          <button data-price="${row.unitPrice}" data-currency="${r.currency}">Simular este valor</button>
        </div>`).join('')}</section>`;
    }
    function quote(r){
      const amounts=r.prices?.map((p,i)=>`<button data-currency="${r.currency}" data-price="${p}" class="${i===1?'action':''}"><small>${['Venda rápida','Referência','Sem pressa'][i]}</small><b>${fmt(p)}</b></button>`).join('');
      const evidence=r.examples.map(x=>{
        const p=x.pokemon;
        const info=p?description(p):fmt(x.quantity||1)+' un.';
        return '<div class="line">'+amount(x.unitPrice)+'<small>'+esc(info)+'</small><small>'+time(x.at)+(x.source==='CSV'?' · CSV':'')+'</small></div>';
      }).join('');
      const estimate=r.prices&&V.proceeds({kind,price:r.prices[1],quantity:query.quantity,currency:r.currency});
      return `<div class="quote"><h3>${r.currency}</h3>
        ${amounts||'<b>Amostra insuficiente</b><p>'+r.reason+'</p>'}
        ${estimate?'<p class="net">Na referência, líquido ≈ '+fmt(estimate.liquid)+(kind==='item'?' pelo lote':r.currency==='Coins'?' com 1 dia':' e −100.000 Coins')+'</p>':''}
        <p>${r.count} vendas · ${r.countDay} em 24 h</p>
        ${r.observedMedian!=null?'<p>Mediana observada<br><b>'+amount(r.observedMedian)+' '+r.currency+'</b><br>Sem recomendação</p>':''}
        ${r.archive?'<p>'+r.archive+' da base CSV · extras incompletos</p>':''}
        ${query.kind==='item'&&r.count?'<p>'+fmt(r.volume)+' un. vendidas</p>':''}
        ${r.last?'<p>Última · '+time(r.last)+'</p>':''}
        ${r.prices?'<p>Confiança '+r.confidence+'<br>Dispersão '+fmt(r.spread*100)+'%</p>':''}
        ${r.trend!=null?'<p>24 h vs. antes · '+(r.trend>=0?'+':'')+fmt(100*r.trend)+'%</p>':''}
        <p>${r.competition} anúncios vistos em 24 h${r.offers.length?'<br>Desde '+fmt(r.offers[0].lastPrice??r.offers[0].price):''}</p>
        ${evidence?'<details'+(r.count<5&&!r.prices?' open':'')+'><summary>Ver vendas</summary>'+evidence+'</details>':''}</div>`;
    }
    $('run').onclick=async()=>{
      invalidate();
      try{query=read();}catch(e){$('status').textContent=e.message;return;}
      const token=revision;
      $('run').disabled=true;$('status').textContent='Comparando as vendas deste perfil…';
      try{
        const [ads,sales]=await readMarket();
        if(token!==revision||!host.isConnected)return;
        const sample=query.kind==='pokemon'?await supplement(sales):sales;
        if(token!==revision||!host.isConnected)return;
        reports=V.evaluate(query,sample,ads);
        const list=Object.values(reports);
        const priced=list.filter(x=>x.prices);
        $('status').textContent=!priced.length?'Sem sugestão de preço. Veja o motivo em cada moeda ou simule um valor abaixo.':
          priced.some(x=>x.basic)?'Ficha parcial. A faixa mistura atributos não informados.':
          priced.some(x=>x.unknown)?'Há vendas sem IVs individuais ou extras confirmados. Estimativa com ressalvas.':
          'Preços por unidade. Toque em um valor para calcular o líquido.';
        $('results').innerHTML='<div class="quotes">'+list.map(quote).join('')+'</div>'+list.map(nearby).join('');
        $('results').querySelectorAll('button').forEach(b=>b.onclick=()=>{
          choose(b.dataset.currency,Number(b.dataset.price));$('receipt').scrollIntoView({block:'nearest'});
        });
        $('calc').hidden=false;
        const [first]=priced;
        choose(first?.currency||'Coins',first?.prices[1]);
        if(!first)$('receipt').textContent='Digite um valor para calcular o líquido sem recomendação.';
      }catch(e){if(token===revision)$('status').textContent='Não foi possível avaliar. Confira os dados da coleta.';}
      finally{if(token===revision)$('run').disabled=false;}
    };
    refresh();
    return {addItems};
  }
  return {mount,owned,supplement,pokemon,pokemonCard};
})();
