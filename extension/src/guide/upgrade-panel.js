'use strict';

// Embedded guide only. Recommendations are independent of purchase rules.
globalThis.RotomUpgradePanel=(()=>{
  const U=globalThis.RotomUpgrades,G=globalThis.RotomGuide;
  const read=selector=>document.querySelector(selector)?.textContent.trim()||'';
  const integer=s=>/^\d+(?:[.\s]\d{3})*$/.test(s)?Number(s.replace(/[.\s]/g,'')):null;
  function account(){
    const nick=read('#tr-nick');
    return nick&&!/^[-—]$/.test(nick)?nick:'';
  }
  function trainerLevel(){
    const text=read('#tr-level, #tr-lv, #tr-nivel');
    const value=text.match(/^(?:Nv\.?\s*)?([\d.]+)$/i)?.[1]||
      document.querySelector('#tr-nick')?.parentElement?.innerText.match(/\bNv\.?\s*([\d.]+)/i)?.[1];
    return value?integer(value):null;
  }
  function create({db,data,find,fmt,esc,time,readListings,collector,onBadge,profile,monitor,openSniper}){
    let nick='',settings={...U.defaults},generation=0,pending=false,ready=false,error='';
    let host,team=[],level,balance,gems,result={results:[]},fingerprint='',hydrated=false,lastScan=0;
    let archive=null,lastHistory=-1,salesRead=false,salesError=false;
    const bySpecies=new Map();
    const board=globalThis.RotomUpgradeBoard?.create({fmt,esc,time,find,matrix:data.matrix,openSniper,report});
    const tracking=()=>settings.enabled||!!profile?.();
    const recent=new Map();
    let sales=new Map(),seedError='',retryAt=0;
    function resetMarket(){
      recent.clear();sales=new Map();hydrated=false;seedError='';retryAt=0;
    }
    const visible=()=>host?.isConnected&&!host.closest('.hidden')&&!host.closest('[hidden]');
    const el=id=>host?.querySelector('#up-'+id);
    const status=()=>collector?.status()||{};
    const active=()=>ready&&nick&&account()===nick&&settings.enabled&&status().enabled;
    const label=()=>!ready||!settings.enabled||account()!==nick?'':!status().enabled?'Coleta pausada':
      result.warning?'Ver equipe':result.results.length?(result.results.length===1?'1 opção':result.results.length+' opções'):'Buscando';
    const signal=()=>{onBadge();if(visible())draw();};
    const showError=s=>{error=s;signal();};
    const snapshot=()=>{
      team=U.lineup(RotomSeller.owned(data.dex).filter(x=>x.source==='Equipe'),find);
      level=trainerLevel();
      balance=integer(read('#tr-gold'));
      if(board)gems=integer(read('#tr-gemas'));
    };
    const supported=r=>r?.kind==='pokemon'&&(r.currency==='Coins'||board&&r.currency==='Gemas');
    function ingest(rows,stamp,manual=false){
      const now=Date.now();
      for(const row of rows){
        if(!supported(row)||!row.listingId)continue;
        const key=String(row.listingId),seen=stamp??row.lastSeenAt;
        if(!Number.isFinite(seen)||seen>now||now-seen>=U.TTL||recent.get(key)?.lastSeenAt>seen)continue;
        recent.set(key,{listingId:key,kind:'pokemon',currency:row.currency,pokemon:row.pokemon,
          observedState:row.observedState,retainedUntil:row.retainedUntil,lastSeenAt:seen,
          price:row.lastPrice??row.price,quantity:row.quantity,own:row.own,auction:row.auction,manual});
      }
    }
    function scan(){
      if(!ready||account()!==nick)return;
      snapshot();
      const now=Date.now();
      for(const [id,row] of recent)if(now-row.lastSeenAt>=U.TTL)recent.delete(id);
      for(const [key,at] of sales)if(now-at>=U.TTL)sales.delete(key);
      result=U.scan({rows:settings.enabled?recent.values():[],sales,settings,team,level,balance,find,matrix:data.matrix,now});
      if(board&&visible())board.scan(recent.values(),sales,profile(),{now,nick,level,balance,gems});
      lastScan=now;
      signal();
    }
    async function seed(){
      if(!tracking()||hydrated||!ready)return;
      const index=sales;
      hydrated=true;retryAt=0;
      // Reconcile the cache before publishing old listings. Keep any newer
      // sales received through storage.onChanged while the reads were pending.
      const [offers,history]=await Promise.allSettled([readListings(),collector.exportHistoryRows()]);
      if(index!==sales||account()!==nick)return;
      if(!tracking()){hydrated=false;return;}
      if(history.status==='fulfilled')U.indexSales(history.value,Date.now(),U.TTL,sales);
      if(offers.status==='fulfilled')ingest(offers.value);
      seedError=history.status==='rejected'?'Histórico indisponível. Algumas ofertas podem já ter saído.':
        offers.status==='rejected'?'Catálogo indisponível. Aguardando novas leituras.':'';
      if(seedError)retryAt=Date.now()+30000;
      scan();
    }
    async function history(){
      if(!visible()||!ready||!tracking()||(!result.results.length&&!board?.hasRows())||salesRead)return;
      const csv=archive,n=generation,s=status().history?.pages??0;
      if(lastHistory===s)return;
      salesRead=true;
      try{
        const rows=await collector.exportHistoryRows();
        const live=rows.filter(r=>r.kind==='pokemon'&&r.currency==='Coins');
        const merged=csv?RotomValuation.withArchive(live,csv.rows,csv.at):live;
        const list=await RotomSeller.supplement(merged);
        if(n!==generation)return;
        if(csv!==archive)return;
        bySpecies.clear();
        const historyRows=board?list.concat(rows.filter(r=>r.kind==='pokemon'&&r.currency==='Gemas')):list;
        for(const row of historyRows){
          const name=G.normalize(G.label(row));
          if(!bySpecies.has(name))bySpecies.set(name,[]);
          bySpecies.get(name).push(row);
        }
        lastHistory=s;salesError=false;
      }catch{if(n===generation)salesError=true;}
      finally{if(n===generation){salesRead=false;fingerprint='';if(visible())draw();}}
    }
    async function sync(){
      const name=account();
      if(name===nick&&ready)return;
      const n=++generation;
      nick=name;ready=false;settings={...U.defaults};pending=false;team=[];resetMarket();
      result={results:[]};lastHistory=-1;salesRead=false;salesError=false;bySpecies.clear();board?.reset();archive=null;gems=balance=level=null;error='';
      if(host?.isConnected)mount(host);
      onBadge();
      if(!name)return;
      const k=U.key(name);
      try{
        const d=await db.get([k,k+':csv']),saved=d[k];
        if(generation!==n||account()!==name)return;
        if(saved&&U.valid(saved))settings=saved;
        if(Array.isArray(d[k+':csv']?.rows))archive=d[k+':csv'];
        ready=true;scan();void seed();
      }catch{if(n===generation)showError('Falha ao ler as preferências.');}
    }
    function observe(rows,manual=false){
      if(!ready||!nick||account()!==nick||!tracking()||!status().enabled||
        !rows.some(supported))return;
      ingest(rows,Date.now(),manual);scan();
      if(visible())void history();
    }
    function changed(changes){
      if(!nick||!ready||account()!==nick)return;
      if(tracking()){
        const batch=[];
        for(const [key,change] of Object.entries(changes)){
          const row=change.newValue;
          if(key.startsWith('feira-lab:history:v1:sale:')&&supported(row))batch.push(row);
        }
        if(batch.length){U.indexSales(batch,Date.now(),U.TTL,sales);scan();}
      }
      if(pending)return;
      const change=changes[U.key(nick)];
      if(change){
        settings=U.valid(change.newValue||{})?change.newValue:{...U.defaults};
        if(!tracking())resetMarket();
        if(host?.isConnected)mount(host);
        scan();void seed();
      }
      if(changes['feiraLab:global-enabled']||changes['feiraLab:history-enabled'])signal();
    }
    function tick(){
      if(nick!==account()||!ready&&account()&&!error){void sync();return;}
      if(!ready)return;
      if(retryAt&&Date.now()>=retryAt)hydrated=false;
      if(!hydrated&&tracking())void seed();
      if(hydrated&&!tracking())resetMarket();
      if((visible()||settings.enabled)&&Date.now()-lastScan>=(visible()?4500:20000))scan();
      if(visible()){draw();void history();}
    }
    const viewer=()=>team.filter(p=>p.dex&&p.level);
    function choices(){
      return settings.slots??(viewer().length===5?U.defaultSlots(team):[]);
    }
    function editSlots(){
      const slots=choices();
      el('slots').innerHTML=viewer().map((p,i)=>`<label><input type="checkbox" value="${esc(G.normalize(p.name))}"
        ${slots.includes(G.normalize(p.name))?'checked':''}>${esc(p.name)} · Nv. ${fmt(p.level)}</label>`).join('');
    }
    function readForm(){
      const values=['limit','minLevel','minIV','note'].map(k=>el(k).valueAsNumber);
      const slots=[...el('slots').querySelectorAll('input:checked')].map(x=>x.value);
      return {limit:values[0],minLevel:values[1],minIV:values[2],note:values[3],enabled:true,slots};
    }
    async function save(next,start){
      if(!ready||pending||!nick||account()!==nick)return;
      if(!U.valid(next)){showError('Confira os valores e marque ao menos uma vaga.');return;}
      const name=nick,n=generation;
      pending=true;error='';draw();
      try{
        if(start){
          if(!collector)throw Error('Coleta indisponível.');
          if(!status().enabled)await collector.toggle(true);
          if(!status().enabled)throw Error('Verifique a coleta na Feira.');
          if(!status().history?.enabled)await collector.toggleHistory(true);
        }
        if(n!==generation||name!==account())return;
        await db.set({[U.key(name)]:next});
        if(n!==generation||name!==account())return;
        settings=next;
        if(!tracking())resetMarket();
        fingerprint='';
        if(host?.isConnected)mount(host);
        scan();void seed();
      }catch{if(n===generation)showError('Não foi possível salvar. Verifique a coleta e o armazenamento local.');}
      finally{if(n===generation){pending=false;signal();}}
    }
    async function importCsv(file){
      const name=nick,n=generation;
      if(!ready||!name||account()!==name||!file||pending)return;
      if(file.size>3000000){showError('Use um CSV do jogo com até 5.000 registros.');return;}
      try{
        const rows=U.parseCsv(await file.text());
        if(!rows.length)throw Error();
        const csv={rows,at:Date.now()};
        if(generation!==n||account()!==name)return;
        await db.set({[U.key(name)+':csv']:csv});
        if(generation!==n||account()!==name)return;
        archive=csv;error='';lastHistory=-1;fingerprint='';
        draw();void history();
      }catch{if(n===generation)showError('Confira o CSV do jogo. Use a tabela de Pokémon em Coins dos últimos 14 dias.');}
    }
    function report(p,currency='Coins'){
      if(salesError)return {error:true};
      if(lastHistory<0)return null;
      return U.report(p,bySpecies.get(G.normalize(p.species||p.name))||[],Date.now(),currency);
    }
    function valuation(p,sell){
      const v=report(p);
      if(!v)return 'Consultando vendas locais…';
      if(v.error)return 'Histórico indisponível.';
      if(v.incomplete)return 'Ficha parcial. Sem estimativa.';
      const date=v.last?' · última em '+time(v.last):'';
      if(!v.reference)return v.count?`${v.count===1?'1 comparável':v.count+' comparáveis'}${date}. Exemplo de ${fmt(v.example)} Coins. Amostra pequena.`:'Nenhuma venda comparável.';
      return `${fmt(v.reference)} Coins · ${v.count} vendas${date} · confiança ${v.confidence}${sell?' · '+fmt(v.net)+' líquidos com 1 dia de pensão':''}`;
    }
    function card(r,i){
      const {after,p,out}=r;
      const types=(prefix,arr)=>arr.length?`<small>${prefix} · ${arr.join(', ')}</small>`:'';
      const age=Math.max(0,Math.floor((Date.now()-r.at)/60000));
      return `<article data-up-id="${esc(r.listingId)}"><div class="up-row"><strong>${esc(r.name)}</strong>
        <b>${fmt(r.price)} Coins</b></div>
        <small>${esc(G.traits(p))} · ${r.reach===1?'Contato':'Alcance '+r.reach}</small>
        <div class="up-swap">Sai ${esc(out.name)} · +${fmt(r.levels)} níveis</div>
        <div class="up-row"><span>Ataque <b>${result.current.attack.length} → ${after.attack.length}</b></span>
        <span>Defesa <b>${result.current.safe.length} → ${after.safe.length}</b></span></div>
        ${board?.farm(r,team)??''}
        <small>Restam ${fmt(r.left)} Coins · ${age?'há '+age+' min':'agora'}</small>
        <details><summary>Tipos e valor de revenda</summary>
        ${types('Ganha ataque',r.plus)}${types('Ganha defesa',r.safe)}${types('Perde ataque',r.minus)}${types('Perde defesa',r.unsafe)}
        ${!r.plus.length&&!r.minus.length&&!r.safe.length&&!r.unsafe.length?'<small>Mesmos tipos cobertos.</small>':''}
        <small>${esc(r.name)} · ${valuation(p,false)}</small>
        <small>${esc(out.name)} · ${valuation(out,true)}</small>
        <small>Visto em ${time(r.at)}. Confira a ficha, os IVs e o preço no RMT.</small></details></article>`;
    }
    function draw(){
      if(!visible())return;
      el('csv').disabled=!ready||pending;
      el('forget').hidden=!archive;
      const running=settings.enabled,st=status(),ok=running&&st.enabled;
      const put=(id,text)=>{const e=el(id);if(e.textContent!==text)e.textContent=text;};
      put('csv-info',archive?fmt(archive.rows.length)+' vendas importadas em '+time(archive.at):'Opcional. Escolha o CSV da Tabela de preços de Pokémon em Coins. Só os últimos 14 dias entram na avaliação.');
      el('stop').hidden=!running||ok;
      put('name',nick&&ready?nick+(level?' · Nv. '+fmt(level):''):'Aguardando treinador');
      put('status',pending?'Salvando…':ok?'Ligado':running?'Coleta pausada':'Desligado');
      el('status').classList.toggle('up-live',!!ok);
      const wallet=Number.isSafeInteger(balance)&&ready?fmt(balance)+' Coins disponíveis':'Aguardando saldo';
      put('wallet',board&&profile()?.gemLimit&&Number.isSafeInteger(gems)?wallet+' · '+fmt(gems)+' Gemas':wallet);
      put('warn',error||result.warning||seedError);
      put('start',ok?'Desligar radar':running?'Retomar radar e coleta':'Ativar radar e coleta');
      el('start').disabled=!ready||pending||(!running&&!!result.warning);
      el('start').classList.toggle('action',!ok);
      el('apply').disabled=!ready||pending;
      put('apply',running?'Aplicar filtros':'Ativar com estes filtros');
      put('help',running?'Só avisos no Guia. Desligar mantém a coleta compartilhada da Feira.':
        'Ativa a leitura de ofertas e vendas da Feira. O radar apenas sugere trocas.');
      const selected=choices();
      const names=team.filter(p=>selected.includes(G.normalize(p.name))).map(p=>p.name);
      put('summary','Até '+fmt(settings.limit)+' Coins · '+(names.join(', ')||'Escolher vagas'));
      const roster=viewer().map(p=>p.name).join('|');
      if(el('slots').dataset.roster!==roster){
        editSlots();el('slots').dataset.roster=roster;
      }
      const list=el('list');
      board?.draw(result.results.length,monitor()||seedError);
      if(!running){put('stats','');list.replaceChildren();return;}
      const state=st.state?.startsWith('ativa')||st.state==='consultando'
        ?'Lendo mercado':st.state||'aguardando conexão';
      put('stats',(st.enabled?state:'Retome a coleta para receber ofertas')+
        ' · '+(result.read===1?'1 ficha':fmt(result.read||0)+' fichas')+' em Coins na última hora'+
        (st.history?.enabled?' · '+fmt(st.history.pokemonCount||0)+' vendas locais':' · histórico pausado')+
        (result.hidden===1?' · 1 anúncio oculto por venda compatível':
          result.hidden?' · '+fmt(result.hidden)+' anúncios ocultos por vendas compatíveis':''));
      const shown=result.results.slice(0,8);
      const sig=JSON.stringify([shown.map(r=>[r.listingId,r.price,r.left,r.at,r.p,r.out.name,r.out.level,r.after]),lastHistory,salesError,
        Math.floor(Date.now()/60000),result.warning,!!result.read,!!ok]);
      if(sig===fingerprint)return;
      fingerprint=sig;
      const expanded=new Set([...list.querySelectorAll('details[open]')].map(d=>d.parentElement.dataset.upId));
      list.innerHTML=result.warning?'':shown.length?shown.map(card).join(''):
        `<p class="intro">${!ok?'A coleta está pausada.':result.read?'Nenhuma melhoria com estes filtros.':'Aguardando ofertas em Coins…'}</p>`;
      for(const a of list.children)if(expanded.has(a.dataset.upId))a.querySelector('details').open=true;
    }
    function mount(element){
      host=element;fingerprint='';
      host.innerHTML=`<style>
        #pane-upgrades .up-row{display:flex;justify-content:space-between;align-items:baseline;gap:5px;flex-wrap:wrap}
        #pane-upgrades .up-row b{color:#ffdd94;font-variant-numeric:tabular-nums}
        #pane-upgrades .up-live,#pane-upgrades .up-swap{color:#a7ebc2}
        #pane-upgrades .up-swap{margin:7px 0 4px;font-weight:700}
        #pane-upgrades .up-top{background:#291b27;padding:10px;border:1px solid #87535b;border-radius:7px}
        #pane-upgrades strong{font-size:15px;overflow-wrap:anywhere}
        #pane-upgrades article{padding:11px 1px;border-top:1px solid #946069;font-size:12px}
        #pane-upgrades article details{margin:6px 0 0}
        #pane-upgrades small{font-size:11.5px;margin-top:4px;overflow-wrap:anywhere}
        #up-start,#up-apply{width:100%;margin-top:8px}
        #up-warn:not(:empty){color:#ffd398;padding-top:6px}
        #up-form{margin:9px 0;padding:8px;border-radius:6px;background:#4c2a3b}
        #up-form summary{font-size:12px;line-height:1.45}
        #up-slots{display:grid;gap:4px;margin:8px 0}
        #up-slots label{display:flex;gap:6px;align-items:center;cursor:pointer}
        #up-stats{color:#edc9b8;margin-bottom:6px}
      </style>
      <div class="up-top" id="up-farm-summary"><div class="up-row"><strong>Radar de upgrades</strong><span>${board?'Farm · ':''}<b id="up-status"></b></span></div>
      <small id="up-name"></small><small id="up-wallet"></small>
      </div>${board?.html??''}
      <div id="up-farm">
      <button id="up-start"></button><button id="up-stop" hidden>Desligar radar</button><small id="up-help"></small>
      <small id="up-warn" role="status"></small>
      <details id="up-form"><summary>Filtros e vagas <small id="up-summary"></small></summary>
      <div class="fields">${[['limit','Até (Coins)',1,Number.MAX_SAFE_INTEGER],['minLevel','Nível mínimo',1,9999999],
        ['minIV','IV total mínimo',0,192],['note','Nota mínima',0,10]].map(([k,label,min,max])=>
          `<label>${label}<input id="up-${k}" type="number" min="${min}" max="${max}" step="${k==='note'?0.001:1}" value="${settings[k]}"></label>`).join('')}</div>
      <strong>Quem pode sair?</strong><div id="up-slots"></div>
      <button id="up-apply" class="action"></button></details>
      <details id="up-import"><summary>Vendas do CSV oficial</summary>
      <small id="up-csv-info"></small>
      <label>Importar tabela<input type="file" id="up-csv" accept=".csv,text/csv"></label>
      <small>Substitui a importação anterior deste treinador. Nomes de jogadores são descartados.</small>
      <button id="up-forget" hidden>Remover tabela importada</button></details>
      <small id="up-stats" ></small><div id="up-list" class="rd-grid"></div>
      <details><summary>Como as sugestões são escolhidas</summary>
      <small>Usa os cinco da equipe visível. Por padrão compara os dois de contato de menor nível, ou os dois mais baixos quando faltam atacantes de contato. Confira se a formação de PvP é a mesma.</small>
      <small>Oferta em Coins dentro do saldo, nível do treinador e filtros. Só entram espécies novas, de nível igual ou maior, que ampliam a cobertura de tipos ou mantêm a soma e ganham pelo menos 100 níveis. A ordem prioriza cobertura, menos perdas e menor preço. Até oito espécies.</small>
      <small>Ataque e defesa contam tipos com vantagem e resistência entre os 18. O PvP comprime níveis. A diferença de nível não prevê dano ou vitórias.</small>
      <small>O radar oculta anúncios da última hora quando encontra uma venda posterior com o mesmo preço, ficha e seis IVs. Uma nova leitura do anúncio permite que ele volte. O histórico pode atrasar. Confira a disponibilidade no RMT.</small>
      <small>Vendas de 14 dias, incluindo arquivo local. Sem amostra suficiente, não há estimativa. A revenda desconta 15% e um dia de pensão.</small>
      ${board?.guidance??''}</details></div>`;
      board?.mount(host,draw);
      el('csv').onchange=async e=>{const input=e.target;await importCsv(input.files[0]);input.value='';};
      el('forget').onclick=async()=>{
        const n=generation;
        if(!nick||!ready||account()!==nick)return;
        try{
          await db.remove(U.key(nick)+':csv');
          if(n!==generation)return;
          archive=null;lastHistory=-1;bySpecies.clear();fingerprint='';draw();void history();
        }catch{showError('Não foi possível remover a tabela.');}
      };
      el('stop').onclick=()=>save({...settings,enabled:false},false);
      el('start').onclick=()=>active()?save({...settings,enabled:false},false):
        save(el('form').open?readForm():{...settings,enabled:true,slots:choices()},true);
      el('apply').onclick=()=>save(readForm(),!active());
      if(ready&&board)scan();else draw();
      void history();
    }
    void sync();
    setInterval(tick,5000);
    return {observe,changed,mount,label,refresh:tick,select:key=>board?.select(key)};
  }
  return {create};
})();
