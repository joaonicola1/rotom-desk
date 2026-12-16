'use strict';

(async () => {
  const G = globalThis.RotomGuide;
  const db = chrome.storage.local;
  const PLAN = 'rotom:plan', RULES = 'rotom:rules', LOG = 'rotom:hits', PAUSED = 'rotom:radarPaused';
  const standalone = location.protocol === 'chrome-extension:';
  const host = standalone ? document.querySelector('#standalone') : document.createElement('div');
  const root = host.attachShadow({mode:'closed'});
  const $ = id => root.getElementById(id);
  const fmt = value => Math.round(value).toLocaleString('pt-BR');
  const esc = v => String(v ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;')
    .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
  const factor = x => '×' + x.toLocaleString('pt-BR',{maximumFractionDigits:2});
  const time = t => new Date(t).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
  const D=RotomDirectory;
  const saved = await db.get([PLAN,RULES,LOG,PAUSED,D.preference]);
  const trail=[];
  let directory;
  let plan = saved[PLAN] || {pool:[],rivals:[]};
  let rules = saved[RULES] || [], log = saved[LOG] || {seen:[],hits:[]};
  let radar, upgrades, sniper, resale, gems, account, competition, collection, strategy, economy, deals, arena, central, fair, paused=!!saved[PAUSED];
  let shinyAlert='', data, names, tab = standalone?'team':'home', timer;
  const save = () => db.set({[PLAN]:plan}).catch(()=>notice('Não foi possível salvar este plano.'));
  const buyer=!standalone&&globalThis.RotomBuyerPanel;
  const farm=!standalone&&globalThis.RotomFarmPanel?.create({db,esc,fmt,time,badge,
    history:()=>globalThis.__FeiraLabGlobalCollector.exportHistoryRows()});
  const buttons = {...(standalone?{}:{home:'Início'}),team:'Time',price:'Preços',radar:'Radar',...(buyer?{buy:'Compras'}:{})};
  root.innerHTML = `
  <style>${PiTools.css}
    .standalone{position:static;width:100%;max-height:none;overflow:visible;background:var(--wood);padding-top:7px}
    .standalone .inside{overflow:visible}
    ${standalone?'':D.css}
    .standalone .head{display:none}
    .standalone #guide-nav{position:sticky;top:0;z-index:5;background:var(--deep);border-radius:6px 6px 0 0}
    .standalone #guide-nav button{font-size:14px;padding:10px}
    #guide-nav button{min-width:0;padding-inline:2px}
    #guide-nav:has(#buy){display:grid;grid-template-columns:1fr .9fr 1.05fr 1fr 1.35fr}
    #guide-nav button:hover:not([aria-pressed=true]){background:var(--raised);color:var(--text)}
    #guide-nav #buy.live{box-shadow:inset 0 -3px #44c99a}
    .head:has(#guide-back:not([hidden])) .lens{display:none}
    #guide-title{display:flex;gap:7px;align-items:center;min-width:0;font-size:14px;overflow-wrap:anywhere}
    @media(max-width:380px){#guide-title{font-size:11px}#guide-title svg{display:none}}
    #guide-title:focus{outline:none}
    #guide-nav #radar.has-hit{box-shadow:inset 0 -3px #58dcac}
    #guide:not(:has(#home[aria-pressed=true])) #toast{display:none}
    #toast{width:100%;margin:0 0 10px;background:#183d37;border-color:#477f6d;color:#b3f4da;text-align:left}
    #message:not(:empty){color:var(--accent);margin:0 0 9px}
    #message:empty{display:none}
    textarea{resize:vertical;min-height:52px}
    .fields{margin:6px 0;align-items:end}
    .line{display:flex;align-items:center;justify-content:space-between;gap:7px;border-bottom:1px solid var(--edge);padding:8px 1px}
    .line small{display:block}.line button{flex:none}
    .result{border-left:3px solid #87d7af;background:#432b38;padding:8px;margin:6px 0}
    .chart{display:flex;gap:3px;align-items:end;height:74px;padding:8px;background:#281822;border-radius:6px}
    .chart i{background:#90d9bb;flex:1;min-height:2px;border-radius:3px 3px 0 0}
    .chart i.empty{background:#714655}
    .board{display:grid;gap:3px;margin:6px 0}.board div{display:flex;gap:6px;padding:5px 7px;background:#4b303e;border-radius:4px}
    .board span{min-width:74px}
    details{margin:8px 0}
    label{font-size:12px;color:var(--muted)}
    .shortcuts{display:grid;gap:6px}
    .shortcut{display:grid;grid-template-columns:30px 1fr 12px;align-items:center;gap:9px;text-align:left;padding:8px 10px}
    .shortcut b{font-size:21px;color:var(--accent)}.shortcut small{display:block;font-size:12px;line-height:1.4;font-weight:500;color:var(--muted);margin-top:2px}
    .market-search label{display:flex;align-items:center;justify-content:space-between}
    .market-search select{width:60%}
    .intro{margin:3px 0 10px;color:var(--muted);font-size:12px}
    .types{display:flex;gap:5px;flex-wrap:wrap;margin:6px 0}
    .types span{border:1px solid #895865;border-radius:4px;background:#452639;color:#ffdaad;padding:3px 7px}
    .board span{color:#f4ca9a;font-size:12px}
    #roster[open]~#body{display:none}
    #roster[open]{margin-top:0}
    #roster .buttons{margin:10px 0}
    .screen .number{font-size:19px}
    @media(max-width:360px){.tabs button{font-size:11px}.shortcut{gap:5px;padding:7px}}
    .buttons{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}
    .buttons button{flex:auto}
  </style>
  <button type="button" id="toggle" aria-expanded="false" ${standalone?'hidden':''}></button>
  <section id="guide" aria-label="Guia do treinador" class="panel ${standalone?'standalone':'hidden'}">
    <div class="head"><button id="guide-back" aria-label="Voltar" title="Voltar" hidden>←</button>
      <span id="guide-title" role="heading" aria-level="2" tabindex="-1">Guia do treinador</span><button id="close" aria-label="Fechar" ${standalone?'hidden':''}>×</button></div>
    <nav class="tabs" id="guide-nav" aria-label="Guia">${Object.entries(buttons).map(([k,v])=>`<button id="${k}">${v}</button>`).join('')}</nav>
    <div class="inside">
      <button id="toast" aria-live="polite" hidden></button>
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
    // These views are recreated on open. Detach their timers and large query
    // results immediately, leaving collection, alerts and purchases independent.
    if(!on && buyer && ['central','arena','events','matches','strategy','trade','sales','assets','ads','coins','economy','deals'].includes(tab))
      $('view').replaceChildren();
  }
  $('toggle').onclick=()=>setOpen(!open());
  $('close').onclick=()=>setOpen(false);
  function clearHit(){
    $('toast').hidden=true;
    $('toggle').classList.remove('has-hit');
    clearTimeout(timer);
    badge();
  }
  $('toast').onclick=()=>{
    clearHit();
    if(!open())$('toggle').click();
    go('radar');
    radar?.show('events');
  };
  function badge() {
    const n=rules.filter(r=>!r.paused).length;
    if(!standalone){
      const activity=buyer?.label(),upgrade=upgrades?.label(),watch=sniper?.label();
      const opportunity=!paused&&gems?.highlight(),cheaper=!paused&&economy?.highlight();
      if(buyer)$('buy').classList.toggle('live',buyer.active());
      const hit=!$('toast').hidden;
      $('radar').classList.toggle('has-hit',hit);
      $('radar').title=hit?$('toast').textContent:'Radar de mercado';
      const warning=farm?.highlight?.();
      $('pi-mini').textContent=hit?'Novo alerta':shinyAlert||buyer?.highlight?.()||sniper?.signal()||resale?.highlight()||sniper?.highlight()||warning||deals?.highlight()||cheaper||opportunity|| (upgrade&&/^\d+ op/.test(upgrade)?upgrade:activity||upgrade||(paused?'Radar pausado':n?n+(n===1?' alerta':' alertas'):'Início'));
      $('toggle').title=hit?$('toast').textContent:(activity?'Guia · '+activity+' · Abra Compras para parar':'Rotom Desk · Guia do treinador')+
        (upgrade?' · Upgrades · '+upgrade:'')+(watch?' · Sniper PvP · '+watch:'')+(opportunity?' · Itens · '+opportunity:'')+
        (cheaper?' · Meu mercado · '+cheaper:'')+(fair?.active()?' · Feira real · '+fair.summary():'')+
        (resale?.active()?' · Revenda · '+resale.summary():'')+(warning?' · Farm · '+warning:'')+(shinyAlert?' · '+shinyAlert:'');
    }
  }
  if(!standalone) PiTools.mount(host,root,'guia','Guia','Rotom Desk · Guia do treinador');
  if(buyer)buyer.onStatus(badge);
  badge();
  for(const key of Object.keys(buttons))$(key).onclick=()=>{
    if(key==='radar'&&!$('toast').hidden)$('toast').click();
    else go(key);
  };
  $('guide-back').onclick=()=>{
    const last=trail.pop()||{key:'home'};
    tab=last.key;
    render(undefined,true);
    if(last.pane)radar?.show(last.pane);
    if(tab==='home'&&$(last.focus))$(last.focus).focus({preventScroll:true});
    else $('guide-title').focus({preventScroll:true});
  };
  function go(key,seed){
    if(!data)return;
    if(['bolas','feira','pvp'].includes(key)){
      if(!PiTools.openTool(key,key==='bolas'?'weekly-tab':null)){
        notice('Ative esse painel nos ajustes da Rotom para abrir o atalho.');
        $('message').scrollIntoView({block:'nearest'});
      }
      return;
    }
    const next=key==='upgrades'?'radar':key;
    if(!standalone&&next!==tab&&next!=='home'){
      if(tab==='home')directory.remember();
      const pane=tab==='radar'&&root.querySelector('#market-radar button[id^="show-"][aria-pressed=true]')?.id.slice(5);
      trail.push({key:tab,pane,focus:root.activeElement?.id});
      if(trail.length>12)trail.shift();
    }
    if(next==='home')trail.length=0;
    tab=next;render(seed);
    if(key==='upgrades'){
      radar.show('upgrades');
      $('guide-title').textContent=D.title(key);
      $('guide-title').insertAdjacentHTML('afterbegin',PiTools.icon(D.sprite(key),23));
      $('market-radar').querySelector('.radar-panes').hidden=true;
    }
    if(!standalone)$('guide-title').focus({preventScroll:true});
  }

  // Only the isolated collector passes validated, public listing rows here.
  if (!standalone) globalThis.RotomRadar = {
    marketFocus:()=>!paused&&fair?.focus(gems?.enabled()===true),
    priority:()=>sniper?.active()===true||resale?.active()===true,
    armed:()=>sniper?.armed()===true,
    gems:()=>sniper?.gems()===true,
    orderCurrency:()=>sniper?.orderCurrency(),
    itemTask:ids=>gems?.next(ids,Date.now(),sniper?.active()===true),
    observe(rows,timing) {
      try{fair?.observe(rows,timing);}catch{notice('Falha ao conferir a Feira real.');}
      try{sniper?.observe(rows,timing);}catch{notice('Não foi possível analisar o PvP.');}
      try{resale?.observe(rows,timing);}catch{notice('Não foi possível analisar a revenda.');}
      try{upgrades?.observe(rows);}catch{notice('Não foi possível comparar a equipe.');}
      if(timing?.itemId)try{gems?.observe(rows,timing);}catch{notice('Não foi possível analisar os itens.');}
      if(paused||!rules.length) return;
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
      $('toggle').classList.add('has-hit');badge();
      timer=setTimeout(clearHit,15000);
    }
  };
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local') return;
    upgrades?.changed(changes);
    gems?.storage(changes);
    if(changes[PAUSED]) { paused=!!changes[PAUSED].newValue;badge(); }
    if(changes[RULES]) { rules=changes[RULES].newValue||[]; badge(); }
    if(changes[LOG]) log=changes[LOG].newValue||{seen:[],hits:[]};
    if(changes[PLAN]){
      const next=changes[PLAN].newValue||{pool:[],rivals:[]};
      const remote=JSON.stringify(plan)!==JSON.stringify(next);
      plan=next;
      if(remote && open() && tab==='team'){
        if(!root.activeElement?.matches('input,textarea,select')) render();
        else notice('O plano mudou em outra aba. Reabra esta seção para atualizar.');
      }
    }
    if(tab==='radar'&&open())radar?.changed(changes);
    if(tab==='buy'&&open()&&(changes[RULES]||changes[PAUSED]))buyer.changed();
  });

  try{
    data=await RotomPicker.load();
    names=new Map(data.dex.map(p=>[G.normalize(p.name),p]));
  }catch{
    $('view').textContent='Não foi possível carregar a Pokédex local. Recarregue a página.';
    return;
  }
  const find=name=>names.get(G.normalize(name));
  // Only short-window consumers can use this view. History, price lookups,
  // the 24 h catalog, and exports still have the full set of listings.
  const collector=globalThis.__FeiraLabGlobalCollector;
  const shinyLeads=buyer&&collector&&globalThis.RotomShinyLeads?.create({
    db,find,dex:data.dex,fmt,history:()=>collector.exportHistoryRows(),
    onAlert:hit=>{shinyAlert=(hit.selling?'Shiny à venda · ':'Captura shiny · ')+hit.species;badge();}
  });
  const recentListings=()=>collector?.recentRows?.()??readListings();
  const recentMarket=()=>Promise.all([recentListings(),collector.exportHistoryRows()]);
  if(buyer&&globalThis.RotomGemsPanel)gems=RotomGemsPanel.create({db,esc,fmt,readListings:recentListings,badge,
    collector:globalThis.__FeiraLabGlobalCollector,rules:()=>paused?[]:rules});
  if(!standalone&&globalThis.__FeiraLabGlobalCollector&&globalThis.RotomUpgradePanel){
    upgrades=RotomUpgradePanel.create({db,data,find,fmt,esc,time,readListings:recentListings,
      profile:()=>sniper?.profile(),monitor:()=>sniper?.warning(),openSniper:()=>go('sniper'),
      collector:globalThis.__FeiraLabGlobalCollector,onBadge:badge});
  }
  if(buyer&&globalThis.RotomAccountPanel)account=RotomAccountPanel.create({db,esc,fmt,time,dex:data.dex});
  if(buyer&&globalThis.RotomDealsPanel)deals=RotomDealsPanel.create({
    db,esc,time,readMarket:recentMarket,badge,collector,paused:()=>paused
  });
  if(buyer&&globalThis.RotomEconomyPanel)economy=RotomEconomyPanel.create({
    db,fmt,esc,time,readMarket:recentMarket,badge,collector,go,deals
  });
  if(buyer&&collector&&globalThis.RotomHighValuePanel)resale=RotomHighValuePanel.create({
    db,readMarket:recentMarket,collector,badge,paused:()=>paused,fmt,esc,time
  });
  if(economy&&globalThis.RotomFairPanel)fair=RotomFairPanel.create({
    db,readMarket:recentMarket,find,collector,badge,paused:()=>paused,go,esc,time,proof:deals?.proof
  });
  if(economy&&globalThis.RotomArenaPanel)arena=RotomArenaPanel.create({db,economy,find,matrix:data.matrix,esc,fmt,time,go});
  if(arena&&globalThis.RotomCentral)central=RotomCentral.create({
    arena,db,go,time,esc,fair,paused:()=>paused,collector:globalThis.__FeiraLabGlobalCollector
  });
  if(buyer&&globalThis.RotomStrategyPanel)strategy=RotomStrategyPanel.create({db,esc,fmt,find,matrix:data.matrix,readMarket:recentMarket});
  if(buyer&&globalThis.RotomCollectionPanel)collection=RotomCollectionPanel.create({deals,db,esc,fmt,time,dex:data.dex});
  if(buyer&&globalThis.RotomCompetitionPanel)competition=RotomCompetitionPanel.create({
    db,find,matrix:data.matrix,fmt,esc,time,readMarket:recentMarket,openSniper:()=>go('sniper')
  });
  if(buyer&&globalThis.RotomSniper){
    sniper=RotomSniper.create({db,proof:deals?.proof,find,matrix:data.matrix,fmt,esc,onBadge:badge,
      onTeam:team=>account?.recordTeam(team),onManual:rows=>upgrades?.observe(rows,true),
      openMatches:arena?()=>go('matches'):null,
      openUpgrades:(mode='excluded')=>{go('upgrades');upgrades.select(mode);},
      collector:globalThis.__FeiraLabGlobalCollector});
  }
  const selection=key=>plan[key].map(find).filter(Boolean);
  if(!standalone)directory=D.create({$,db,go,saved:saved[D.preference],enabled:{
    team:true,price:true,radar:true,bolas:true,feira:true,pvp:true,
    buy:buyer,central,account,strategy,farm,collection,arena,matches:arena,events:arena,
    upgrades,sniper,resale,gems,shinyLeads,trade:globalThis.RotomTrade,economy,assets:economy,ads:economy,sales:economy,coins:economy,fair,deals
  }});
  const openBuyer=seed=>go('buy',seed);
  function render(seed,returning=false){
    if(!data) return;
    $('guide-back').hidden=standalone||tab==='home';
    $('guide-title').textContent=tab==='home'?'Guia do treinador':D.title(tab)||'Guia';
    if(tab!=='home')$('guide-title').insertAdjacentHTML('afterbegin',PiTools.icon(D.sprite(tab),23));
    $('guide-back').title='Voltar para '+(D.title(trail.at(-1)?.key)||'Início');
    $('guide-back').setAttribute('aria-label',$('guide-back').title);
    notice('');
    for(const key of Object.keys(buttons)) $(key).setAttribute('aria-pressed',String(key===tab));
    radar=null;
    $('view').replaceChildren();
    root.querySelector('.inside').scrollTop=0;
    if(tab==='home'){
      const scroll=directory.mount(collector?.metrics,returning);
      if($('rd-perf'))$('rd-perf').ontoggle=refreshHome;
      refreshHome();
      root.querySelector('.inside').scrollTop=scroll;
    }
    if(tab==='team'){
      roster();teamView();competition?.mount($('view'));
      if($('add-rivals'))$('add-rivals').onclick=()=>{$('roster').open=true;$('rivals').click();$('lookup').focus();};
    }
    if(tab==='radar') radar=RotomMarketRadar.mount({
      $,db,fmt,esc,time,marketPicker,readListings,notice,RULES,LOG,PAUSED,upgrades,openBuyer:buyer?openBuyer:null,
      coinBalance:buyer?()=>RotomBuyDOM.balance('Coins'):null,
      state:()=>({rules,log,paused})
    });
    if(tab==='buy')buyer.mount($('view'),{
      state:()=>({rules,paused}),marketPicker,fmt,esc,seed,isPokemon:name=>!!find(name),
      openRadar:k=>{go('radar');radar.show(k);}
    });
    if(tab==='price') priceView();
    if(tab==='account')account.mount($('view'));
    if(tab==='deals')deals.mount($('view'));
    if(tab==='resale')resale.mount($('view'));
    if(tab==='fair')fair.mount($('view'));
    if(tab==='coins')economy.mount($('view'),'Coins');
    if(tab==='central')central.mount($('view'));
    if(['economy','assets','sales','ads'].includes(tab))economy.mount($('view'),tab==='economy'?'Gemas':tab);
    if(['arena','events','matches'].includes(tab))arena.mount($('view'),tab==='arena'?'sim':tab);
    if(tab==='strategy')strategy.mount($('view'));
    if(tab==='collection')collection.mount($('view'));
    if(tab==='sniper')sniper.mount($('view'));
    if(tab==='farm')farm.mount($('view'));
    if(tab==='shinyLeads'){shinyAlert='';badge();void shinyLeads.mount($('view'));}
    if(tab==='gems')gems.mount($('view'));
    if(tab==='trade')RotomTrade.mount($('view'),{db,esc,fmt,readMarket:recentMarket});
  }
  function refreshHome(){
    if(tab!=='home'||!open()||!$('trainer')||document.hidden)return;
    const nick=document.querySelector('#tr-nick')?.textContent.trim();
    const level=Number(document.querySelector('#tr-level')?.textContent.replace(/\D/g,''))||0;
    const weekly=globalThis.RotomWeeklySummary?.(nick);
    const market=globalThis.RotomMarketSummary?.();
    const pvp=globalThis.RotomPvpSummary?.(nick);
    const set=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text;};
    if($('rd-perf')?.open){
      const m=collector.metrics();
      set('rd-cache',m.overflow?'Catálogo grande. Consultando o histórico completo.':
        'Últimas 2 h · '+fmt(m.offers)+' anúncios em memória');
      set('rd-reads',fmt(m.reads)+' consultas nesta sessão · '+(m.history===null?'carregando vendas':
        fmt(m.history)+' vendas em memória')+' · cargas do histórico '+fmt(m.loads));
      set('rd-memory',m.heapMiB==null?'O navegador não informou a memória JavaScript.':
        'JavaScript da aba · ≈ '+fmt(m.heapMiB)+' MiB · pico observado '+fmt(m.peakMiB)+' MiB. Inclui o jogo e as extensões.');
    }
    set('trainer-level',level?'TREINADOR · NV. '+fmt(level):'GUIA DO TREINADOR');
    set('trainer-name',nick&&nick!=='—'?nick:'PokéIdle');
    const active=[buyer?.label(),fair?.active()?'Feira real':'',sniper?.armed()?'Compra PvP':'',weekly?.active?'Piloto':''].filter(Boolean);
    set('trainer-tip',active.length?'Em uso · '+active.join(' · '):
      paused?'Radar de mercado pausado':competition?.summary()||(plan.pool.length?plan.pool.length+' no elenco · '+plan.rivals.length+' rivais':'Adicione sua equipe em Montar time.'));
    for(const [id,on] of [['buy',buyer?.active()],['sniper',sniper?.armed()],['resale',resale?.active()],['fair',fair?.active()],['bolas',weekly?.active]])
      $('go-'+id)?.toggleAttribute('data-live',!!on);
    set('info-team',competition?(competition.summary()||'PvP, torneios e elenco livre'):
      plan.pool.length?plan.pool.length+' no elenco · '+plan.rivals.length+' rivais':'Importar equipe ou buscar na Pokédex');
    set('info-price','Avaliar venda em Coins e Gemas');
    if(deals)set('info-deals',deals.summary());
    if(economy){
      set('info-economy',economy.summary());
      set('info-sales','Receita, taxas e lucro líquido');
      set('info-ads','Concorrência e ajustes de preço');
      set('info-coins','Carteira simulada para revenda');
      set('info-assets',economy.highlight()||'Bens, anúncios e vendas reais');
    }
    if(resale)set('info-resale',resale.summary());
    if(fair)set('info-fair',fair.summary());
    if(central)set('info-central','Ganhos do dia, decisões e alertas');
    if(arena){
      set('info-arena','Simular evolução e refino');
      set('info-matches','Vitórias, derrotas e dano por equipe');
      set('info-events','Formações e reservas por modalidade');
    }
    if(strategy)set('info-strategy','Farm, PvP, sniper e investimentos');
    if(account)set('info-account','Patrimônio e desempenho no PvP');
    if(collection)set('info-collection',collection.summary());
    if(farm)set('info-farm',farm.summary());
    if(gems)set('info-gems',gems.summary());
    if(sniper)set('info-sniper',sniper.label()||'Comparar o poder no tabuleiro');
    if($('info-trade'))set('info-trade','Anúncios, vendas e oportunidades de revenda');
    if(upgrades)set('info-upgrades',upgrades.label()||'Comparar ofertas com a equipe atual');
    if(buyer)set('info-buy',buyer.active()?buyer.label()+' · Ver andamento ou parar':'Reposição contínua ou compra no RMT');
    const watching=rules.filter(r=>!r.paused).length;
    set('info-radar',paused?'Avisos pausados':!rules.length?'Shiny, P5, nota e catálogo por moeda':
      watching===1?'1 alerta ativo':watching+' alertas ativos');
    set('info-bolas',(weekly?.score!=null?weekly.score+' / '+(weekly.goal??'—')+' espécies':'Simular rota')+
      (weekly?.stock!=null?' · '+fmt(weekly.stock)+' Ultra':'')+(weekly?.practice?' · treino':''));
    set('info-feira',market?(market.enabled?'':'Pausada · ')+'Resultado '+fmt(market.profit)+' Coins · '+market.inventory+' em estoque':'Abrir carteira simulada');
    set('info-pvp',level&&level<150?'Disponível no nível 150':pvp?fmt(pvp.player)+' PR · corte em '+fmt(pvp.cutoff):'Conferir o corte do Top 2000');
  }
  if(!standalone)setInterval(refreshHome,3000);

  function roster(){
    const draft={pool:[...plan.pool],rivals:[...plan.rivals]};
    const limits={pool:12,rivals:5};
    let side='pool';
    $('view').innerHTML=`
    <details id="roster" ${plan.pool.length?'':'open'}>
      <summary>${plan.pool.length?'Editar elenco · '+plan.pool.length+' de 12':'Escolha seu elenco'}</summary>
      <p class="intro">Escolha até 12 espécies. O Guia sugere até 5 para o time. Adicione rivais se quiser testar confrontos.</p>
      <div class="rd-sides"><button id="pool"></button><button id="rivals"></button></div>
      <div id="chips" class="rd-chips"></div>
      <div id="scope" class="rd-scope" ${standalone?'hidden':''}>
        <label><input id="mine" type="checkbox"> Só os meus</label>
        <button id="import-team">Importar equipe</button>
      </div>
      <label for="lookup">Buscar na Pokédex por nome ou tipo</label>
      <input type="search" id="lookup" placeholder="Ex. Magneton ou Elétrico" maxlength="80">
      <span id="selection-note" role="status" class="rd-note"></span>
      <div class="buttons"><button id="apply" class="action">Salvar e ver time</button><button id="example">Ver exemplo</button></div>
      <small>${standalone?'O elenco salvo também aparece no jogo.':'A Pokédex contém todas as espécies. O filtro pessoal lê a equipe e a página aberta do depósito, sem mudar seu time.'}</small>
    </details><div id="body"></div>`;
    function hint(text=''){ $('selection-note').textContent=text; }
    function paint(){
      for(const key of Object.keys(limits)){
        $(key).textContent=(key==='pool'?'Meu elenco':'Rivais')+' · '+draft[key].length+'/'+limits[key];
        $(key).setAttribute('aria-pressed',String(key===side));
      }
      $('scope').hidden=standalone||side==='rivals';
      $('chips').replaceChildren();
      for(const name of draft[side]){
        const b=document.createElement('button');
        b.textContent=name+' ×';b.setAttribute('aria-label','Remover '+name);
        b.onclick=()=>{toggle(name);picker.repaint();};
        $('chips').append(b);
      }
    }
    function toggle(name){
      hint();
      const group=draft[side];
      if(group.includes(name))group.splice(group.indexOf(name),1);
      else if(group.length>=limits[side])hint('Limite de '+limits[side]+'. Remova uma espécie antes de adicionar outra.');
      else group.push(name);
      paint();
    }
    const picker=RotomPicker.mount($('lookup'),data.dex,{multi:true,chosen:()=>draft[side],onPick:toggle});
    function switchSide(key){
      side=key;hint();paint();picker.reset(side==='pool' && $('mine').checked);
    }
    for(const key of Object.keys(limits))$(key).onclick=()=>switchSide(key);
    $('mine').onchange=()=>switchSide('pool');
    $('roster').ontoggle=()=>{if($('roster').open)switchSide(side);};
    $('import-team').onclick=()=>{
      picker.reset($('mine').checked);
      const team=picker.team();
      if(!team.length)return hint('Nenhuma espécie reconhecida. Expanda a Equipe no jogo e tente novamente.');
      const combined=[...new Set([...draft.pool,...team])];
      if(combined.length>limits.pool)return hint('Faltam vagas no elenco. Remova uma espécie e tente novamente.');
      draft.pool=combined;paint();picker.repaint();hint('Equipe incluída. Use Salvar e ver time para confirmar.');
    };
    $('example').onclick=()=>{
      draft.pool=['Venusaur','Magneton','Gyarados','Arcanine','Alakazam','Onix'];
      draft.rivals=['Charizard','Blastoise','Rhyhorn','Gengar','Jolteon'];
      $('mine').checked=false;switchSide('pool');hint('Exemplo preenchido. Salve para usar.');
    };
    $('apply').onclick=()=>{
      if(!draft.pool.length)return hint('Escolha pelo menos uma espécie para o elenco.');
      Object.assign(plan,draft);
      save();render();
    };
    paint();
  }

  function teamView(){
    const pool=selection('pool'), rivals=selection('rivals');
    if(!pool.length) return;
    const {team,weak,attack,counters}=G.squad(pool,data.matrix,rivals);
    const result=G.duel(team,rivals,data.matrix);
    const lines=['Frente','2ª fileira','3ª fileira','Corredor'];
    const board=lines.map((line,i)=>{
      const members=team.filter(p=>G.range(p)===i+1);
      if(!members.length)return '';
      return `<div><span>${line}</span>${esc(members.map(p=>p.name).join(' · '))||'—'}</div>`;
    }).join('');
    $('body').innerHTML=`<h3>Formação sugerida · ${team.length} de 5</h3>
      <div class="pair screen"><div><small>Tipos cobertos</small><b>${attack.length} / 18</b></div>
      <div><small>Rivais cobertos</small><b>${rivals.length?counters.length+' / '+rivals.length:'—'}</b></div></div>
      <div class="board">${board}</div>
      ${weak.length?'<b>Falta resistência contra</b><div class="types">'+weak.map(t=>'<span>'+esc(t)+'</span>').join('')+'</div>':'<p>O time cobre as próprias fraquezas com resistências.</p>'}
      <details><summary>Tipos que o time atinge com vantagem</summary><div class="types">${attack.map(t=>'<span>'+esc(t)+'</span>').join('')}</div></details>
      ${result?`<div class="result"><b>${result.wins} vitórias em ${result.rounds} duelos de treino</b><small> · ${result.draws} empates</small>
      <p>Modelo simplificado de espécies. Não prevê a chance real no ranqueado.</p></div>
      <h3>Confrontos por tipo</h3>
      ${rivals.map(r=>{
        const rank=p=>G.matchup(p,r,data.matrix)/Math.max(.1,G.matchup(r,p,data.matrix));
        const best=[...team].sort((a,b)=>rank(b)-rank(a))[0];
        return `<div class="line"><div>${esc(r.name)}<small>${esc(best.name)} · recebe ${factor(G.matchup(r,best,data.matrix))}</small></div><b>${factor(G.matchup(best,r,data.matrix))}</b></div>`;
      }).join('')}`:'<div class="buttons"><button id="add-rivals">Escolher rivais para o treino</button></div>'}
      <details><summary>Como o Guia escolhe o time?</summary>
      <p>Entre as combinações do seu elenco, priorizamos cobertura, resistências e respostas aos rivais. Um rival coberto recebe dano super eficaz e não devolve vantagem. As fileiras seguem o alcance base de cada espécie.</p>
      <p>O treino usa o mesmo nível e força de golpe para ambos os lados. Velocidade e variação de dano mudam a ordem e o resultado. Alvos da frente caem primeiro. Não simula movimento, equipamentos, passivas, qualidade ou recargas.</p></details>`;
  }

  function filterFields(){
    return `<label>Espécie ou item<input id="name" maxlength="100" placeholder="Buscar Pokémon ou item"></label>
    <div class="market-search">
      <label>Moeda<select id="currency"><option>Coins</option><option>Gemas</option></select></label></div>
    <details id="extra-filters"><summary>Filtros de Pokémon</summary><div class="fields">
      <label>Nota mínima<input id="note" type="number" min="0" step="0.001" placeholder="Opcional"></label>
    </div>
    <label><input id="shiny" type="checkbox"> Somente shiny</label></details>`;
  }
  function marketPicker(input=$('name')){
    const items=['Leaf Stone','Water Stone','Fire Stone','Earth Stone','Enigma Stone',
      'Common Bicycle','Uncommon Bicycle','Rare Bicycle','Mythic Bicycle','Legendary Bicycle','Bicycle Fragment'];
    const picker=RotomPicker.mount(input,data.dex,{items});
    const key='feira-lab:history:v1:index';
    db.get(key).then(records=>{
      if(!input.isConnected)return;
      for(const r of records[key]?.recent||[]) if(r.kind==='item' && r.name) items.push(r.name);
      picker.addItems(items);
    }).catch(()=>{});
    return picker;
  }
  function rule(){
    return {name:$('name').value.trim(),currency:$('currency').value,shiny:$('shiny').checked,note:$('note').valueAsNumber||0};
  }
  async function readStored(prefix,kind,convert){
      const key=prefix+':index';
      const ids=(await db.get(key))[key]?.ids||[], rows=[];
      for(let i=0;i<ids.length;i+=250){
        const chunk=await db.get(ids.slice(i,i+250).map(id=>prefix+':'+kind+':'+id));
        rows.push(...Object.values(chunk).map(x=>convert(x)));
      }
      return rows;
  }
  function readListings(){
    return globalThis.__FeiraLabGlobalCollector?.exportRows()??
      readStored('feira-lab:global:v1','listing',__FeiraLabMarketProtocol.normalizeStoredItemRecord);
  }
  function readMarket(){
    return Promise.all([readListings(),globalThis.__FeiraLabGlobalCollector?.exportHistoryRows()??
      readStored('feira-lab:history:v1','sale',__FeiraLabMarketProtocol.normalizeSale)]);
  }
  function priceView(){
    $('view').innerHTML=`<div class="tabs">
      <button id="sell-tab" aria-pressed="true">Avaliar venda</button>
      <button id="history-tab" aria-pressed="false">Histórico</button></div>
      <section id="seller"></section>
      <section id="history-view" hidden><h3>Quanto vale?</h3>
      <p class="intro">Consulte as vendas dos últimos 14 dias e os anúncios vistos nas últimas 24 horas.</p>
      ${filterFields()}
      <div class="buttons"><button id="check" class="action">Consultar preços</button><button id="to-alert">Criar alerta</button></div>
      <div id="prices"></div>
      <details id="calculator"><summary>Calcular lucro de uma venda</summary>
      <div class="fields">
        <label>Produto<select id="kind"><option>Pokémon</option><option>Item</option></select></label>
        <label>Dias de pensão<input id="days" type="number" min="1" max="30" value="1"></label>
        <label>Custo por unidade<input id="cost" type="number" min="0" value="0"></label>
        <label>Preço de venda<input id="ask" type="number" min="1"></label>
      </div><div id="net"></div>
      <small>Valores por unidade na moeda selecionada. Comissão estimada com arredondamento conservador. Pensão de Pokémon sempre em Coins.</small></details></section>`;
    const seller=RotomSeller.mount($('seller'),{dex:data.dex,readMarket,esc,fmt,time,
      items:['Leaf Stone','Fire Stone','Water Stone','Earth Stone','Enigma Stone']});
    const sellerHost=$('seller');
    db.get('feira-lab:history:v1:index').then(result=>{
      if(sellerHost.isConnected)seller.addItems((result['feira-lab:history:v1:index']?.recent||[])
        .filter(x=>x.kind==='item').map(x=>x.name));
    }).catch(()=>{});
    function showSeller(sell){
      $('seller').hidden=!sell;$('history-view').hidden=sell;
      $('sell-tab').setAttribute('aria-pressed',String(sell));
      $('history-tab').setAttribute('aria-pressed',String(!sell));
      notice('');
    }
    $('sell-tab').onclick=()=>showSeller(true);
    $('history-tab').onclick=()=>showSeller(false);
    marketPicker();
    $('to-alert').onclick=()=>{
      const r=rule();
      if(!$('note').checkValidity()){$('extra-filters').open=true;$('note').reportValidity();return;}
      if(!r.name)return notice('Escolha uma espécie ou um item.');
      $('radar').click();
      radar.edit(r);
    };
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
        <h3>${esc(r.name)} · vendas em 14 dias</h3>
        ${stats.count?`<div class="pair screen"><div><small>Vendas</small><b>${fmt(stats.count)}</b></div>
          <div><small>Mediana · ${esc(r.currency)}</small><b>${fmt(stats.median)}</b></div></div>
          <div class="chart" role="img" aria-label="Medianas em 14 intervalos de 24 horas">
          ${stats.daily.map((v,i)=>`<i class="${v?'':'empty'}" title="${13-i} dias atrás · ${v?fmt(v):'sem dados'}" style="height:${100*v/peak}%"></i>`).join('')}</div>
          <small>Da mais antiga até agora · dias sem amostra em marrom.</small>
          <p>Mediana bruta, sem ajuste por IV, nível, potência ou extras. ${last?'':'Menos de 5 vendas.'}</p>`:
          '<p>'+('Nenhuma venda nesse filtro. Confira Feira → Coleta.')+'</p>'}
        <h3>Menores preços anunciados · 24 h</h3>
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
