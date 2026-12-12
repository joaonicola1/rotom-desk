'use strict';

(async () => {
  const G = globalThis.RotomGuide;
  const db = chrome.storage.local;
  const PLAN = 'rotom:plan', RULES = 'rotom:rules', LOG = 'rotom:hits';
  const standalone = location.protocol === 'chrome-extension:';
  const host = standalone ? document.querySelector('#standalone') : document.createElement('div');
  const root = host.attachShadow({mode:'closed'});
  const $ = id => root.getElementById(id);
  const fmt = value => Math.round(value).toLocaleString('pt-BR');
  const esc = v => String(v ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
  const factor = x => '×' + x.toLocaleString('pt-BR',{maximumFractionDigits:2});
  const time = t => new Date(t).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
  const saved = await db.get([PLAN,RULES,LOG]);
  let plan = saved[PLAN] || {level:1,pool:[],rivals:[],samples:[]};
  let rules = saved[RULES] || [], log = saved[LOG] || {seen:[],hits:[]};
  let data, names, tab = 'hunt', timer;
  const save = () => db.set({[PLAN]:plan}).catch(()=>notice('Não foi possível salvar este plano.'));
  const buttons = {hunt:'Hunts',team:'Time',radar:'Radar',price:'Preços'};
  root.innerHTML = `
  <style>${PiTools.css}
    .standalone{position:static;width:100%;max-height:none}
    .standalone .inside{overflow:visible}
    .inside{padding:12px}
    input:not([type=checkbox]),select,textarea{width:100%;min-width:0;color:#fff1d6;font:inherit;background:#241720;border:1px solid #936057;border-radius:5px;padding:7px;margin:3px 0}
    textarea{resize:vertical;min-height:52px}
    .fields{margin:6px 0;align-items:end}
    .line{display:flex;align-items:center;justify-content:space-between;gap:7px;border-bottom:1px solid #633748;padding:8px 1px}
    .line small{display:block}.line button{flex:none}
    #message{color:var(--accent);margin:4px 0}#message:empty{display:none}
    .result{border-left:3px solid #87d7af;background:#432b38;padding:8px;margin:6px 0}
    .chart{display:flex;gap:3px;align-items:end;height:74px;padding:8px;background:#281822;border-radius:6px}
    .chart i{background:#90d9bb;flex:1;min-height:2px;border-radius:3px 3px 0 0}
    .chart i.empty{background:#714655}
    #toast{position:fixed;bottom:15px;left:12px;z-index:2147483560;max-width:min(330px,90vw);text-align:left;padding:12px;background:#463046;border:2px solid #ffdb87}
    .board{display:grid;gap:3px;margin:6px 0}.board div{display:flex;gap:6px;padding:5px 7px;background:#4b303e;border-radius:4px}
    .board span{min-width:74px;color:#efbe99}
    details{margin:8px 0}summary{font-weight:bold;color:#ffe2a3}
    label{display:block;font-size:12px;color:#f4d7c5}
    .tabs button{font-size:12px}
    .buttons{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}
    .buttons button{flex:auto}
  </style>
  <button type="button" id="toggle" aria-expanded="false" ${standalone?'hidden':''}></button>
  <button id="toast" role="status" hidden></button>
  <section id="guide" aria-label="Guia do treinador" class="panel ${standalone?'standalone':'hidden'}">
    <div class="head">Guia <small>PokéIdle</small><button id="close" aria-label="Fechar" ${standalone?'hidden':''}>×</button></div>
    <div class="inside">
      <div class="tabs">${Object.entries(buttons).map(([k,v])=>`<button id="${k}">${v}</button>`).join('')}</div>
      <div id="message" role="status"></div>
      <div id="view">Carregando o guia…</div>
    </div>
  </section>`;
  function notice(msg){ $('message').textContent=msg; }
  const open = () => standalone || $('toggle').getAttribute('aria-expanded')==='true';
  function setOpen(on) {
    $('guide').classList.toggle('hidden',!on);
    $('toggle').setAttribute('aria-expanded',String(on));
    if(on && data) render();
  }
  $('toggle').onclick=()=>setOpen(!open());
  $('close').onclick=()=>setOpen(false);
  $('toast').onclick=()=>{
    $('toast').hidden=true;
    tab='radar';
    if(!open()) $('toggle').click(); else render();
  };
  function badge() {
    if(!standalone) $('pi-mini').textContent=rules.length ? rules.length+(rules.length===1?' alerta':' alertas') : 'Hunts';
  }
  if(!standalone) PiTools.mount(host,root,'guia','Guia','Rotom Desk · Guia do treinador');
  badge();
  for(const key of Object.keys(buttons)) $(key).onclick=()=>{tab=key;render();};

  // Only the isolated collector passes validated, public listing rows here.
  if (!standalone) globalThis.RotomRadar = {
    observe(rows) {
      if(!rules.length) return;
      const {alerts,seen}=G.watch(rows,rules,log.seen);
      if(!alerts.length) return;
      const at=Date.now();
      log={seen,hits:[...alerts.map(a=>({...a,at})),...log.hits].slice(0,30)};
      db.set({[LOG]:log}).catch(()=>notice('Não foi possível salvar o alerta.'));
      const hit=alerts[0];
      $('toast').textContent=hit.name+' · '+fmt(hit.price)+' '+hit.currency+' / un.'+
        (alerts.length>1?' e mais '+(alerts.length-1):'')+' · Ver radar';
      $('toast').hidden=false;
      clearTimeout(timer);
      timer=setTimeout(()=>$('toast').hidden=true,10000);
    }
  };
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local') return;
    if(changes[RULES]) { rules=changes[RULES].newValue||[]; badge(); }
    if(changes[LOG]) log=changes[LOG].newValue||{seen:[],hits:[]};
    if(changes[PLAN]){
      const next=changes[PLAN].newValue||{level:1,pool:[],rivals:[],samples:[]};
      const remote=JSON.stringify(plan)!==JSON.stringify(next);
      plan=next;
      if(remote && open() && (tab==='team'||tab==='hunt')){
        if(!root.activeElement?.matches('input,textarea,select')) render();
        else notice('O plano mudou em outra aba. Reabra esta seção para atualizar.');
      }
    }
    if((changes[RULES] || changes[LOG]) && tab==='radar' && open() && $('hits')) renderHits();
  });

  try{
    data=await (await fetch(chrome.runtime.getURL('data/dex.json'))).json();
    names=new Map(data.dex.map(p=>[G.normalize(p.name),p]));
  }catch{
    $('view').textContent='Não foi possível carregar a Pokédex local. Recarregue a página.';
    return;
  }
  const find=name=>names.get(G.normalize(name));
  const selection=key=>plan[key].map(find).filter(Boolean);
  function render(){
    if(!data) return;
    notice('');
    for(const key of Object.keys(buttons)) $(key).setAttribute('aria-pressed',String(key===tab));
    $('view').replaceChildren();
    root.querySelector('.inside').scrollTop=0;
    if(tab==='team' || tab==='hunt') roster();
    if(tab==='team') teamView();
    if(tab==='hunt') huntView();
    if(tab==='radar') radarView();
    if(tab==='price') priceView();
  }
  function roster(){
    $('view').innerHTML=`
    <details ${plan.pool.length?'':'open'}>
      <summary>Meu elenco · ${plan.pool.length} de 12</summary>
      <p>Digite nomes separados por vírgulas. Use até cinco rivais para comparar o time.</p>
      <label>Pokémon disponíveis<textarea id="pool" maxlength="650" placeholder="Venusaur, Magneton, Gyarados">${esc(plan.pool.join(', '))}</textarea></label>
      <label>Rivais<textarea id="rivals" maxlength="320" placeholder="Charizard, Blastoise">${esc(plan.rivals.join(', '))}</textarea></label>
      <div class="buttons"><button id="apply" class="action">Salvar elenco</button><button id="example">Ver exemplo</button></div>
    </details><div id="body"></div>`;
    $('example').onclick=()=>{
      $('pool').value='Venusaur, Magneton, Gyarados, Arcanine, Alakazam, Onix';
      $('rivals').value='Charizard, Blastoise, Rhyhorn, Gengar, Jolteon';
      notice('Exemplo preenchido. Salve para usar com o nível de treinador escolhido.');
    };
    $('apply').onclick=()=>{
      const next={};
      for(const key of ['pool','rivals']){
        const list=$(key).value.split(/[,;\n]+/).map(n=>n.trim()).filter(Boolean);
        const unknown=list.filter(n=>!find(n));
        if(unknown.length) return notice('Confira os nomes na Pokédex · '+unknown.join(', '));
        next[key]=[...new Set(list.map(n=>find(n).name))];
      }
      if(!next.pool.length || next.pool.length>12 || next.rivals.length>5)
        return notice('Escolha 1 a 12 espécies no elenco e até 5 rivais.');
      Object.assign(plan,next);
      save();render();
    };
  }

  function huntView(){
    $('body').innerHTML=`
      <div class="fields">
        <label>Nível do treinador<input type="number" min="1" max="10000000" id="level" value="${plan.level}"></label>
        <label>Objetivo<select id="goal"><option value="xp">XP e resistência</option><option value="shiny">Shiny · velocidade</option></select></label>
      </div>
      <label>Filtrar alvo<input id="search" maxlength="80" placeholder="Ex. Onix"></label>
      <div id="routes"></div>
      <div id="measure"></div>
      <div id="samples"></div>
      <details><summary>Como comparar</summary><p>Triagem por tipos, atributos base e nível do alvo. XP pesa a recompensa por abate e o risco de contra-ataque. Para shiny priorizamos alvos frágeis fora da Outland. Tipo do golpe mais favorável, sem considerar recargas, TMs e bônus.</p>
      <p>Catálogo de 19/10/2026. Confira o desbloqueio no mapa. Compare sessões com os mesmos bônus. A chance por hora é de ver pelo menos um shiny, sem garantia de captura.</p></details>`;
    function routes(){
      const pool=selection('pool');
      if(!pool.length) return;
      const level=$('level').valueAsNumber;
      if(!$('level').checkValidity() || !level) { $('routes').textContent='Informe o nível do treinador.';return; }
      const hunts=G.hunts(pool,data,level,$('goal').value,$('search').value).slice(0,6);
      $('routes').innerHTML='<h3>Para testar no mapa</h3>'+ (hunts.map(({p,q,hit,risk},i)=>`
        <div class="line"><div><b>${esc(q.name)} · Nv ${fmt(q.level)}</b><small>${esc(p.name)} ${factor(hit)} · recebe ${factor(risk)}</small></div>
        <button data-record="${i}">Medir</button></div>`).join('')||'<p>Sem alvos nesse filtro e nível.</p>');
      root.querySelectorAll('[data-record]').forEach(btn=>btn.onclick=()=>measure(hunts[btn.dataset.record]));
    }
    $('level').oninput=routes;
    $('level').onchange=()=>{
      if($('level').checkValidity() && $('level').valueAsNumber){plan.level=$('level').valueAsNumber;save();}
    };
    $('goal').onchange=routes;$('search').oninput=routes;
    routes();samples();
  }

  function measure({p,q}){
    $('measure').innerHTML=`<div class="result"><b>${esc(p.name)} contra ${esc(q.name)}</b>
    <p>Use uma sessão só deste alvo. Preencha os totais do período.</p>
    <div class="fields">
    <label>Minutos<input id="minutes" type="number" min="0.1" step="any" value="10"></label>
    <label>XP do Pokémon<input id="xp" type="number" min="0" required></label>
    <label>Coins líquidas<input id="coins" type="number" required></label>
    <label>Bolas lançadas<input id="attempts" type="number" min="0" value="0"></label></div>
    <label><input type="checkbox" id="boost"> Shiny Boost</label>
    <button class="action" id="record">Comparar sessão</button></div>`;
    $('xp').focus();
    $('record').onclick=()=>{
      const stats=G.sample({minutes:$('minutes').valueAsNumber,xp:$('xp').valueAsNumber,
        coins:$('coins').valueAsNumber,attempts:$('attempts').valueAsNumber,boost:$('boost').checked},q.outland);
      if(!stats || !$("minutes").checkValidity()){$('measure').querySelector('p').textContent='Confira os quatro números da sessão.';return;}
      plan.samples=[{...stats,name:p.name+' → '+q.name,minutes:$('minutes').valueAsNumber,at:Date.now()},...plan.samples].slice(0,30);
      save();$('measure').replaceChildren();samples();
    };
  }
  function samples(){
    if(!plan.samples.length) return;
    $('samples').innerHTML='<h3>Sessões por XP/h</h3>'+[...plan.samples].sort((a,b)=>b.xp-a.xp).map(s=>`
      <div class="line"><div><b>${esc(s.name)} · ${fmt(s.xp)} XP/h</b>
      <small>${fmt(s.coins)} Coins/h · ${(100*s.chance).toFixed(2)}% shiny/h</small>
      <small>${time(s.at)} · ${s.minutes} min</small></div>
      <button data-del="${s.at}" aria-label="Remover medição">×</button></div>`).join('');
    root.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{
      plan.samples=plan.samples.filter(s=>s.at!==Number(b.dataset.del));save();render();
    });
  }
  function teamView(){
    const pool=selection('pool'), rivals=selection('rivals');
    if(!pool.length) return;
    const {team,weak,attack,counters}=G.squad(pool,data.matrix,rivals);
    const result=G.duel(team,rivals,data.matrix);
    const lines=['Frente','2ª fileira','3ª fileira','4ª fileira','Corredor'];
    const board=lines.map((line,i)=>{
      const members=team.filter(p=>[0,0,1,2,4][G.range(p)]===i);
      return `<div><span>${line}</span>${esc(members.map(p=>p.name).join(' · '))||'—'}</div>`;
    }).join('');
    $('body').innerHTML=`<h3>Formação sugerida</h3>
      <div class="pair screen"><div><small>Tipos cobertos</small><b>${attack.length} / 18</b></div>
      <div><small>Rivais cobertos</small><b>${rivals.length?counters.length+' / '+rivals.length:'—'}</b></div></div>
      <div class="board">${board}</div>
      <p>${weak.length?'Fraquezas sem resistência no time · '+weak.join(', '):'O time cobre as próprias fraquezas com resistências.'}</p>
      ${result?`<div class="result"><b>${result.wins} vitórias em ${result.rounds} duelos de treino</b><small> · ${result.draws} empates</small>
      <p>Modelo simplificado de espécies. Não prevê a chance real no ranqueado.</p></div>
      <h3>Confrontos por tipo</h3>
      ${rivals.map(r=>{
        const rank=p=>G.matchup(p,r,data.matrix)/Math.max(.1,G.matchup(r,p,data.matrix));
        const best=[...team].sort((a,b)=>rank(b)-rank(a))[0];
        return `<div class="line"><div>${esc(r.name)}<small>${esc(best.name)} · recebe ${factor(G.matchup(r,best,data.matrix))}</small></div><b>${factor(G.matchup(best,r,data.matrix))}</b></div>`;
      }).join('')}`:'<p>Inclua os rivais no elenco para simular confrontos.</p>'}
      <details><summary>Critérios da comparação</summary>
      <p>Entre as combinações do seu elenco, priorizamos cobertura, resistências e respostas aos rivais. Um rival coberto recebe dano super eficaz e não devolve vantagem. As fileiras seguem o alcance base de cada espécie.</p>
      <p>O treino usa o mesmo nível e força de golpe para ambos os lados. Velocidade e variação de dano mudam a ordem e o resultado. Alvos da frente caem primeiro. Não simula movimento, equipamentos, passivas, qualidade ou recargas.</p></details>`;
  }

  function renderHits(){
    $('hits').innerHTML=log.hits.slice(0,8).map(h=>`
      <div class="line"><div>${esc(h.name)}<small>${time(h.at)}${h.retainedUntil> Date.now()?' · em retenção':''}</small></div>
      <b>${fmt(h.price)} ${esc(h.currency)}</b></div>`).join('')||'<p>Sem alertas registrados neste perfil.</p>';
    $('rules').innerHTML=rules.map((r,i)=>`
      <div class="line"><div>${esc(r.name)}${r.shiny?' ✨':''}${r.note?' · nota ≥ '+r.note:''}<small>Até ${fmt(r.limit)} ${esc(r.currency)} por unidade</small></div>
      <button data-remove="${i}" aria-label="Excluir alerta">×</button></div>`).join('');
    root.querySelectorAll('[data-remove]').forEach(btn=>btn.onclick=()=>{
      rules.splice(Number(btn.dataset.remove),1);
      db.set({[RULES]:rules});renderHits();badge();
    });
  }
  function filterFields(){
    return `<label>Espécie ou item<input id="name" maxlength="100" placeholder="Magneton ou Leaf Stone"></label>
    <div class="fields">
      <label>Moeda<select id="currency"><option>Coins</option><option>Gemas</option></select></label>
      <label>Nota mínima<input id="note" type="number" min="0" step="0.001" placeholder="Opcional"></label>
    </div>
    <label><input id="shiny" type="checkbox"> Somente shiny</label>`;
  }
  function rule(){
    return {name:$('name').value.trim(),currency:$('currency').value,shiny:$('shiny').checked,note:$('note').valueAsNumber||0};
  }
  function radarView(){
    $('view').innerHTML=`${filterFields()}
      <div class="fields"><label>Teto por unidade<input id="limit" type="number" min="1" required placeholder="2000000"></label>
      <button class="action" id="watch">Criar alerta</button></div>
      <p id="collection"></p><div id="rules"></div>
      <h3>Últimos alertas</h3><div id="hits"></div>
      <small>Avisos locais por preço observado no jogo. A oferta pode ter saído. O Radar não compra nem entra no sorteio.</small>`;
    db.get('feiraLab:global-enabled').then(d=>{
      if($('collection')) $('collection').textContent=d['feiraLab:global-enabled']?
        'Coleta configurada. Mantenha o jogo conectado.':'Para receber avisos, ative a coleta global em Feira → Coleta.';
    });
    $('watch').onclick=async()=>{
      const r={...rule(),limit:$('limit').valueAsNumber};
      if(!r.name || !$('note').checkValidity() || !Number.isSafeInteger(r.limit) || r.limit<1)
        return notice('Confira o nome, a nota e o teto por unidade.');
      if(rules.length>=30) return notice('Limite de 30 regras. Remova uma para continuar.');
      if(rules.some(x=>JSON.stringify(x)===JSON.stringify(r))) return notice('Essa regra já existe.');
      await db.set({[RULES]:[...rules,r]});
      notice('Alerta salvo neste perfil.');
    };
    renderHits();
  }

  async function readMarket(){
    const collector=globalThis.__FeiraLabGlobalCollector;
    if(collector) return Promise.all([collector.exportRows(),collector.exportHistoryRows()]);
    const read=async (prefix,kind,convert)=>{
      const key=prefix+':index';
      const ids=(await db.get(key))[key]?.ids||[], rows=[];
      for(let i=0;i<ids.length;i+=250){
        const chunk=await db.get(ids.slice(i,i+250).map(id=>prefix+':'+kind+':'+id));
        rows.push(...Object.values(chunk).map(x=>convert(x)));
      }
      return rows;
    };
    const C=globalThis.__FeiraLabMarketProtocol;
    return Promise.all([read('feira-lab:global:v1','listing',C.normalizeStoredItemRecord),
      read('feira-lab:history:v1','sale',C.normalizeSale)]);
  }
  function priceView(){
    $('view').innerHTML=`${filterFields()}
      <div class="buttons"><button id="check" class="action">Consultar histórico local</button></div>
      <div id="prices"></div>
      <h3>Simular meu anúncio</h3>
      <div class="fields">
        <label>Produto<select id="kind"><option>Pokémon</option><option>Item</option></select></label>
        <label>Dias de pensão<input id="days" type="number" min="1" max="30" value="1"></label>
        <label>Custo por unidade<input id="cost" type="number" min="0" value="0"></label>
        <label>Preço de venda<input id="ask" type="number" min="1"></label>
      </div><div id="net"></div>
      <small>Valores por unidade na moeda selecionada. Comissão estimada com arredondamento conservador. Pensão de Pokémon sempre em Coins.</small>`;
    let last=null;
    function net(){
      const pokemon=$('kind').selectedIndex===0, currency=$('currency').value;
      $('days').disabled=!pokemon;
      const ask=$('ask').valueAsNumber, cost=$('cost').valueAsNumber;
      const r=G.net(ask,currency,pokemon,pokemon?$('days').valueAsNumber:1);
      if(!r || !Number.isSafeInteger(cost) || cost<0){ $('net').replaceChildren(); return; }
      const gain=r.after-cost-(currency==='Coins'?r.pension:0);
      const label=cost===0?'Receita líquida':'Resultado';
      $('net').innerHTML=`<div class="result"><b>${label} · ${fmt(gain)} ${currency}</b>
        ${currency==='Gemas' && pokemon?'<br>Desconte ainda '+fmt(r.pension)+' Coins de pensão.':''}
        <p>Comissão ~${fmt(ask-r.after)} ${currency} · Pensão ${fmt(r.pension)} Coins</p>
        ${last && ask>last*1.2?'<small>Preço mais de 20% acima da mediana observada.</small>':''}</div>`;
    }
    for(const id of ['cost','ask','days']) $(id).oninput=net;
    for(const id of ['name','currency','shiny','note','kind']) $(id).oninput=()=>{
      last=null;$('prices').replaceChildren();net();
    };
    $('check').onclick=async()=>{
      const r=rule(), btn=$('check');
      if(!r.name || !$('note').checkValidity()) return notice('Informe o nome exato e confira a nota.');
      notice('Lendo os registros locais…');btn.disabled=true;
      try {
        const [snapshot,sales]=await readMarket();
        if(btn!==$('check') || JSON.stringify(r)!==JSON.stringify(rule())) return;
        const now=Date.now();
        const stats=G.prices(sales,r,now);
        const offers=snapshot.filter(row=>G.matches(row,r) && row.lastSeenAt>now-86400000 && row.lastPrice>0)
          .sort((a,b)=>a.lastPrice-b.lastPrice).slice(0,4);
        last=stats.count>=5 ? stats.median : null;
        const peak=Math.max(...stats.daily,1);
        $('prices').innerHTML=`
        <h3>Vendas em 14 dias</h3>
        ${stats.count?`<div class="pair screen"><div><small>Vendas</small><b>${fmt(stats.count)}</b></div>
          <div><small>Mediana · Coins</small><b>${fmt(stats.median)}</b></div></div>
          <div class="chart" role="img" aria-label="Medianas em 14 intervalos de 24 horas">
          ${stats.daily.map((v,i)=>`<i class="${v?'':'empty'}" title="${13-i} dias atrás · ${v?fmt(v):'sem dados'}" style="height:${100*v/peak}%"></i>`).join('')}</div>
          <small>Da mais antiga até agora · dias sem amostra em marrom.</small>
          <p>Mediana bruta, sem ajuste por IV, nível, potência ou extras. ${last?'':'Menos de 5 vendas.'}</p>`:
          '<p>'+(r.currency==='Gemas'?'Vendas concluídas disponíveis apenas em Coins.':'Nenhuma venda nesse filtro. Confira Feira → Coleta.')+'</p>'}
        <h3>Menores anúncios vistos em 24 h</h3>
        ${offers.map(o=>`<div class="line"><small>${time(o.lastSeenAt)}${o.pokemon?.shiny?' ✨':''}</small><b>${fmt(o.lastPrice)} ${r.currency}</b></div>`).join('')||'<p>Nenhum anúncio recente neste filtro.</p>'}
        <small>A última observação não garante disponibilidade.</small>`;
        if(offers.length || stats.count) $('kind').selectedIndex=(offers[0]||sales.find(s=>G.matches(s,r)))?.kind==='item'?1:0;
        net();
      }catch{notice('Falha ao ler o histórico deste perfil.');return;}
      finally{btn.disabled=false;if(btn===$('check') && $('message').textContent.startsWith('Lendo'))notice('');}
    };
  }
  if(open()) render();
})().catch(error=>console.warn('Rotom Desk · Guia indisponível',error.message));
