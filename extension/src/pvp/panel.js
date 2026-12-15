(() => {
  'use strict';
  if (document.querySelector('[data-rotom-tool=pvp]')) return;
  const {DAY, SAMPLE_INTERVAL, STALE, monthOf, seasonEnd, weekStart, nextPage,
    record, calculate, normalizeMatches, summarizeMatches, mergeMatches, summarizeWindow} = PvpMetrics;
  const fmt = new Intl.NumberFormat('pt-BR').format;
  const date = new Intl.DateTimeFormat('pt-BR', {
    dateStyle:'short', timeStyle:'short', timeZone:'America/Sao_Paulo'
  }).format;
  const signed = n => (n>0?'+':'') + fmt(n);
  function age(ms) {
    const minutes = Math.max(0,Math.floor(ms/60000));
    return minutes<1 ? 'agora' : minutes<60 ? 'há '+minutes+' min'
      : minutes<1440 ? 'há '+Math.floor(minutes/60)+' h' : 'há '+Math.floor(minutes/1440)+' d';
  }
  const host = document.createElement('div');
  host.id = document.getElementById('pvp-top2000-panel') ? 'rotom-ranking' : 'pvp-top2000-panel';
  const root = host.attachShadow({mode:'closed'});
  const $ = id => root.getElementById(id);
  root.innerHTML = `
    <style>${PiTools.css}
      #ranking .line{flex-wrap:wrap;gap:4px}
      #ranking .line strong{margin-left:auto}
      #ranking #sync{font-size:12px;padding:6px 12px}
      #ranking .screen time{display:block;clear:both;font-size:11px;font-weight:bold;margin-top:3px}
      #ranking .screen [data-sprite] time{padding-left:41px}
      #ranking .screen .old{color:#93213d}
      #ranking #standing:empty,#ranking #hint:empty{display:none}
      #ranking #standing{margin:8px 0;color:var(--accent);font-weight:bold}
      #ranking #form{display:flex;gap:3px;margin:9px 0}
      #form span{flex:1 1 0;min-width:0;text-align:center;border-radius:3px;font:bold 10px/19px Tahoma;color:#261a26}
      #form .win{background:#92dcb3}#form .loss{background:#ff9982}
      #ranking table{border-collapse:collapse;width:100%;font-size:12px;text-align:right;font-variant-numeric:tabular-nums}
      #ranking th,#ranking td{padding:5px 2px;border-bottom:1px solid var(--edge)}
      #ranking th:first-child,#ranking td:first-child{text-align:left}
      #ranking summary{font-size:13px}
      #race{border:1px solid var(--edge);padding:9px;border-radius:6px;background:var(--slot);margin:8px 0}
      #race select{width:auto;max-width:42%;font-size:12px;margin-left:auto;padding:4px}
      #race .line{font-size:12px;margin:0}
      #race #pace-title{display:block;margin-top:6px}
      #race #pace-time{font-size:13px;color:#ffe6b8}
      #race .speed{display:grid;grid-template-columns:53px 1fr 62px;gap:8px;align-items:center;font-size:12px}
      #race .speed b{text-align:right;font-variant-numeric:tabular-nums}
      #race .speed progress{width:100%;height:9px;margin:4px 0}
      #race #bar-cut::-webkit-progress-value{background:#fd9c80}
      #race #bar-goal::-webkit-progress-value{background:#f1c55e}
      #race #pace-result{font-weight:bold;color:var(--accent)}
      #ranking #sync-state{font-size:12px;font-weight:bold}
      #ranking label{margin:10px 0 4px}
      @media(max-width:380px){#ranking .screen svg{display:none}#ranking .screen [data-sprite] time{padding-left:0}}
    </style>
    <button id="toggle" type="button" aria-expanded="false"></button>
    <section id="ranking" class="panel" hidden aria-label="Top 2.000 PvP">
      <div class="head">PvP mensal <small>Rotom Desk</small><button id="close" aria-label="Fechar">×</button></div>
      <div class="inside">
        <div class="pair screen">
          <div data-sprite="pvp"><small>Seu PR mensal</small><b data-value="player">—</b><time id="you"></time></div>
          <div><small>Corte da vaga 2.000</small><b data-value="cutoff">—</b><time id="cut"></time></div>
        </div>
        <div class="line"><span id="target">Para superar o corte</span><strong id="gap">—</strong></div>
        <progress id="progress" aria-label="Progresso até o corte" max="100" value="0"></progress>
        <p id="standing"></p>
        <div class="line"><span id="sync-state" role="status"></span><button class="action" type="button" id="sync">Atualizar</button></div>
        <p id="hint" class="small"></p>
        <div data-switch></div>
        <section data-part="race" id="race" aria-label="Projeção da vaga 2.000">
          <div class="line">Ritmo em PR/dia<select id="pace-window" aria-label="Período da projeção">
            <option value="7">Até 7 dias</option><option value="3">Até 3 dias</option><option value="1">Últimas 24 h</option>
          </select></div>
          <strong id="pace-title"></strong>
          <p id="pace-time"></p>
          <div id="race-detail" hidden>
            ${[['you','Você'],['cut','Corte'],['goal','Meta']].map(([k,label])=>'<div class="speed">'+label+'<progress id="bar-'+k+'" max="100" aria-label="'+label+'"></progress><b id="speed-'+k+'"></b></div>').join('')}
            <p id="pace-change" class="small"></p>
            <p id="pace-result" class="small"></p>
            <p id="pace-basis" class="small"></p>
          </div>
        </section>
        <p class="small" data-part="race" id="deadline"></p>
        <div data-part="tracker"><div class="rd-info">Abra as partidas para consultar o Tracker oficial com seu apelido.</div>
        <details class="top2000-tracker">
          <summary id="recent">Partidas recentes · Tracker</summary>
          <div class="line"><strong id="score"></strong><span id="winrate"></span></div>
          <div id="form" aria-label="Resultados em ordem cronológica"></div>
          <p class="small" id="last"></p>
          <table><thead><tr><th>Período</th><th>V / D</th><th>Vitórias</th><th>Saldo PR</th></tr></thead>
          <tbody id="windows"></tbody></table>
          <p class="small" id="coverage"></p>
          <p id="tracker-note" class="small"></p>
          <a id="tracker-link" target="_blank" rel="noopener noreferrer">Abrir Tracker oficial ↗</a>
        </details>
        </div>
        <label><input id="auto" type="checkbox" disabled>Monitorar com o painel fechado</label>
        <p class="small">O ranking é consultado a cada 5 min. Abrir as partidas ou ativar o monitoramento envia seu apelido ao Tracker do PokéIdle a cada minuto.</p>
        <details data-part="race"><summary>Como interpretar</summary>
          <p class="small">A meta usa o PR mensal e a última vaga premiada. Um ponto acima do corte evita o empate. O jogo decide a elegibilidade.</p>
          <p class="small">O ritmo considera a diferença entre os placares mais antigos e mais novos do período, incluindo o tempo offline. A meta é fechar com 1 PR de vantagem. Se o corte caiu, a projeção assume que ficará estável. Os valores de fechamento são aproximados.</p>
          <dl><dt>PR/dia com corte fixo</dt><dd data-value="basePerDay">—</dd>
          <dt>PR/dia pela alta em 24 h</dt><dd data-value="projectedPerDay">—</dd>
          <dt>Seu saldo em 24 h</dt><dd data-value="player24h">—</dd>
          <dt>Variação do corte em 24 h</dt><dd data-value="cutoff24h">—</dd></dl>
          <p class="small">O Tracker mostra partidas da semana, da mais antiga à última. Os saldos das partidas ficam separados do placar mensal. O monitoramento depende do jogo conectado e pode pausar se a aba for suspensa.</p>
          <p id="samples" class="small"></p>
        </details>
      </div>
    </section>`;
  PiTools.sections($('ranking'),'PvP mensal',{race:['Projeção','pvp'],tracker:['Partidas','bolas']});
  const panel = $('ranking'), details = root.querySelector('.top2000-tracker');
  panel.querySelector('[data-pane="race"]').addEventListener('click',()=>{details.open=false;});
  const demo = location.protocol==='file:' || location.hostname!=='pokeidle.io';
  const duration=ms=>{
    const min=Math.max(1,Math.ceil(ms/60000));
    if(min<60)return min+' min';
    if(min<1440)return Math.floor(min/60)+' h '+min%60+' min';
    return Math.floor(min/1440)+' d '+Math.floor(min%1440/60)+' h';
  };
  function paintPace(now,end){
    const p=PvpMetrics.forecast(history,now,end,Number($('pace-window').value));
    const blank=p.state==='short'||p.state==='stale';
    $('race-detail').hidden=blank;
    const title={short:'Formando histórico',stale:'Aguardando os dois placares',
      ahead:'Acima do corte · ritmo suficiente',risk:'Acima do corte · vantagem em risco',
      onTime:'No ritmo para superar o corte',late:'Avançando, mas fora do prazo',
      stall:'A distância não está diminuindo'};
    $('pace-title').textContent=title[p.state];
    $('pace-title').className=blank?'small':['ahead','onTime'].includes(p.state)?'good':'bad';
    if(blank){
      $('pace-time').textContent=p.state==='short'?
        'São necessárias 3 leituras pareadas em pelo menos 6 h. '+(p.span?'Histórico de '+duration(p.span)+'.':''):
        'O PR e o corte precisam estar atualizados para projetar.';
      return;
    }
    const timing={
      ahead:'A tendência mantém você acima da vaga até o fechamento.',
      risk:'Pode perder a vantagem em '+duration(p.riskAt-now)+'.',
      onTime:'Estimativa de '+duration(p.eta)+' · '+(p.at?date(p.at)+' BRT':''),
      late:'Precisaria de '+duration(p.eta)+'. Restam '+duration(end-now)+'.',
      stall:'Sem previsão de ultrapassagem nesse ritmo.'};
    $('pace-time').textContent=timing[p.state];
    const scale=Math.max(1,p.playerRate,p.rise,p.target);
    for(const [id,rate] of [['you',p.playerRate],['cut',p.cutoffRate],['goal',p.target]]){
      $('speed-'+id).textContent=(id==='goal'?fmt(rate):signed(Math.round(rate)));
      const bar=$('bar-'+id);
      bar.value=100*Math.max(0,rate)/scale;
    }
    $('pace-change').textContent='Ganho relativo de '+signed(Math.round(p.relative))+' PR/dia'+
      (p.shortfall>0?' · aumente '+fmt(p.shortfall)+' PR/dia para atingir a meta.':'.');
    $('pace-result').textContent='Ao fechar · você '+fmt(p.projectedPlayer)+' × corte '+fmt(p.projectedCut)+' PR';
    $('pace-basis').textContent=(p.weak?'Estimativa frágil · ':'')+p.count+' pares em '+duration(p.span)+
      (p.gapMs>3600000?' · maior intervalo de '+duration(p.gapMs):'')+
      (p.cutoffRate<0?' · projeção com corte estável':'')+'.';
  }
  $('pace-window').addEventListener('change',()=>paint(Date.now()));

  function playerName() {
    const name = document.querySelector('#tr-nick')?.textContent.trim();
    return name && name!=='—' ? name : null;
  }
  const empty = () => ({player:[],cutoff:[]});
  let account = null, history = empty(), tracker = {}, search = null, notice = '';
  let after = 0, lastRequest = 0, queue = [], ignoreUntil = 0;
  function enabled() {
    return account && host.isConnected && host.style.display!=='none' &&
      ($('auto').checked || (!panel.hidden && document.visibilityState==='visible'));
  }
  async function load(now) {
    const name = playerName(), month = monthOf(now), week = weekStart(now);
    if (account && name===account.name && month===account.month && week===account.week) return;
    if (!name && !account) return;
    const sameTrainer = account?.name===name;
    // A response does not identify its requester. Drain pending traffic on a profile switch.
    if (account && !sameTrainer) ignoreUntil=Math.max(ignoreUntil,lastRequest+18000);
    account = null;
    search = null;
    history = empty();
    tracker = {};
    notice = '';
    after = 0;
    $('auto').disabled = true;
    $('auto').checked = false;
    if (!sameTrainer) details.open = false;
    paint(now);
    if (!name) return;
    const id = encodeURIComponent(name.toLocaleLowerCase());
    const key = 'pvp-top2000:'+id+':'+seasonEnd(now);
    const weekly = 'pvp-top2000-tracker:'+id+':'+week;
    const pref = 'rotom:pvp:auto:'+id;
    await Promise.all([RotomHistory.restore(key),RotomHistory.restore(weekly)]).catch(()=>{
      notice='O histórico anterior não pôde ser importado.';
    });
    const [saved,extra] = await Promise.all([chrome.storage.local.get(key),chrome.storage.local.get([weekly,pref])]);
    if (name!==playerName() || week!==weekStart(Date.now())) return;
    account = {name,key,weekly,pref,month,week};
    const old = saved[key];
    if (Array.isArray(old?.player) && Array.isArray(old?.cutoff)) history = old;
    const cache = extra[weekly] || {};
    tracker = {history:cache, after:(cache.fetchedAt || 0)+60000};
    $('auto').checked = extra[pref]===true;
    $('auto').disabled = demo;
    after = Math.min(history.player.at(-1)?.at || 0,history.cutoff.at(-1)?.at || 0)+SAMPLE_INTERVAL;
  }

  async function refreshTracker(now) {
    if (!enabled() || (!details.open && !$('auto').checked) || tracker.loading || now<tracker.after) return;
    const current = account, t = tracker;
    t.loading = true;
    t.after = now + 60000;
    try {
      const url = new URL('/tracker/api/partidas',location.origin);
      url.searchParams.set('nick',current.name);
      const response = await fetch(url,{headers:{Accept:'application/json'},credentials:'omit',
        cache:'no-store',signal:AbortSignal.timeout(8000)});
      if (response.status===429) {
        const delay=response.headers?.get('Retry-After');
        t.after = Math.max(now+900000,Number(delay)*1000+now || Date.parse(delay) || 0);
        t.limited = true;
      }
      if (!response.ok) throw Error('Tracker');
      const data = await response.json();
      if (current!==account || current.name!==playerName() || current.week!==weekStart(Date.now())) return;
      if (String(data.nick).toLowerCase()!==current.name.toLowerCase() || !Array.isArray(data.partidas)) throw Error('Conta');
      const rows = normalizeMatches(data.partidas);
      if (data.partidas.length && !rows.length) throw Error('Formato');
      const updated = mergeMatches(t.history,rows.filter(m=>m.at>=current.week),Date.now());
      await chrome.storage.local.set({[current.weekly]:updated});
      if(globalThis.RotomArena)void RotomArena.record(chrome.storage.local,current.name,data.partidas,Date.now()).catch(()=>{});
      t.history = updated;
      t.error = t.limited = false;
    } catch { t.error = true; }
    finally {
      t.loading = false;
      if (current===account && current.name===playerName()) paintTracker(Date.now());
    }
  }

  const rate = r => r?.count ? Math.round(100*r.wins/r.count)+'%' : '—';
  function paintTracker(now) {
    const h = tracker.history ?? {}, matches = h.matches ?? [];
    const recent = matches.slice(-20), report = summarizeMatches(recent);
    $('tracker-link').href = account ? '/tracker/j/'+encodeURIComponent(account.name) : '/tracker';
    $('recent').textContent = report ? 'Últimas '+report.count+' · '+report.wins+'V / '+report.losses+'D · '+signed(report.pr)+' PR'
      : 'Partidas recentes · Tracker';
    if (h.fetchedAt && now-h.fetchedAt>STALE) $('recent').textContent+=' · antigo';
    if (!details.open) return;
    $('score').textContent = report ? signed(report.pr)+' PR' : '';
    $('winrate').textContent = report ? rate(report)+' de vitórias' : '';
    const form = recent.map(m=>'<span class="'+(m.win?'win':'loss')+'" title="'+date(m.at)+' · '+signed(m.delta)+' PR">'+(m.win?'V':'D')+'</span>').join('');
    if ($('form').innerHTML!==form) $('form').innerHTML=form;
    $('last').textContent = report ? 'Última partida '+age(now-report.lastMatch)+' · '+date(report.lastMatch) : h.fetchedAt?'Sem partidas nesta semana.':'';
    const periods = [['1 h',3600000],['6 h',21600000],['24 h',DAY],['Semana',now-(account?.week ?? now)]];
    let partial = false;
    $('windows').innerHTML = h.fetchedAt ? periods.map(([label,span])=>{
      const w = summarizeWindow(h,now,span);
      partial ||= w.partial;
      return '<tr><td>'+label+(w.partial?' *':'')+'</td><td>'+w.wins+' / '+w.losses+'</td><td>'+rate(w)+'</td><td class="'+(w.pr>0?'good':w.pr<0?'bad':'')+'">'+(w.count?signed(w.pr):'—')+'</td></tr>';
    }).join('') : '';
    $('coverage').textContent = partial?'* Parcial. Há períodos sem coleta ou anteriores ao início da semana.':'';
    $('tracker-note').textContent = (h.fetchedAt?'Tracker consultado '+age(now-h.fetchedAt)+'. ':'')
      +(tracker.loading?'Consultando…':tracker.error?'Indisponível. Nova tentativa às '+date(tracker.after)+'.':'');
  }

  globalThis.RotomPvpSummary=name=>{
    if(!name||name!==account?.name||name!==playerName())return null;
    const now=Date.now(),d=calculate(history,now,seasonEnd(now));
    return d.fresh&&account.month===monthOf(now)?{player:d.player.value,cutoff:d.cutoff.value}:null;
  };
  function paint(now) {
    const end = seasonEnd(now), d = calculate(history,now,end);
    const values = {...d,player:d.player?.value,cutoff:d.cutoff?.value};
    if (!d.fresh) values.player24h=values.cutoff24h=null;
    for (const el of root.querySelectorAll('[data-value]')) {
      const k=el.dataset.value, n=values[k];
      el.textContent = n==null ? '—' : k.endsWith('24h') ? signed(n) : fmt(n);
    }
    for (const [id,s] of [['you',d.player],['cut',d.cutoff]]) {
      const old = s && now-s.at>STALE;
      $(id).textContent = s ? (old?'Antigo · ':'')+age(now-s.at) : 'Sem leitura';
      $(id).title = s ? date(s.at)+' BRT' : '';
      $(id).classList.toggle('old',!!old);
    }
    const mini = d.player && now-d.player.at<=STALE ? fmt(d.player.value)+' PR' : d.player?'Atualizar':'Mensal';
    if ($('pi-mini').textContent!==mini) $('pi-mini').textContent=mini;
    $('progress').hidden = !d.fresh;
    $('progress').value = d.fresh ? Math.min(100,100*d.player.value/(d.cutoff.value+1)) : 0;
    const above = d.gap===0;
    $('gap').textContent = d.fresh ? fmt(above ? d.player.value-d.cutoff.value : d.gap)+' PR' : '—';
    $('target').textContent = above ? 'Margem sobre o corte' : 'Para superar o corte';
    const info = history.info || {};
    const reason = {conta:'Tempo de conta insuficiente',equipe:'Equipe inelegível',partidas:'Faltam partidas válidas',pontos:'Falta PR positivo'}[info.reason];
    $('standing').textContent = [
      info.slot ? fmt(info.slot)+'ª vaga' : reason,
      info.valid!=null ? fmt(info.valid)+' partidas válidas'+(info.minimum && info.valid<info.minimum?' de '+fmt(info.minimum):'') : ''
    ].filter(Boolean).join(' · ');
    paintPace(now,end);
    $('deadline').textContent = 'Fecha em '+date(end)+' (Brasília).';
    $('samples').textContent = history.player.length+' leituras de PR e '+history.cutoff.length+' do corte nos últimos 7 dias.';
    const native = !!document.getElementById('pvpm-corpo');
    $('sync-state').textContent = !account ? 'Aguardando treinador' : search ? 'Buscando vaga · pág. '+(search.page+1)
      : d.fresh ? 'Ranking atualizado' : 'Aguardando dados recentes';
    $('sync-state').className = d.fresh && !search ? 'good':'';
    $('sync').disabled = demo || !account || native || !!search || now-lastRequest<15000;
    $('hint').textContent = native ? 'Coleta automática pausada enquanto você navega no ranking do jogo.'
      : notice || (!d.fresh && (d.player || d.cutoff) ? 'Projeções pausadas até atualizar o PR e o corte.' : '');
    if (!panel.hidden) paintTracker(now);
  }

  function finish(now,text,delay=SAMPLE_INTERVAL) {
    search=null;
    notice=text;
    after=now+delay;
  }
  window.addEventListener('feira-lab:monthly-result',event=>{
    let row;
    try { row=JSON.parse(event.detail); } catch { return; }
    const name=playerName();
    if (!name || !row || Date.now()<ignoreUntil || queue.length>=10) return;
    queue.push({row,name,at:Date.now()});
    void sample();
  });
  const integer = n=>Number.isSafeInteger(n) && n>=0;
  async function consume({row:r,name,at}) {
    if (name!==account.name || (search && search.name!==name)) return;
    if (r.failed) {
      if (search) finish(at,'Ranking indisponível. Nova tentativa em 1 min.',60000);
      return;
    }
    if (r.month!==account.month || ![r.page,r.size,r.total,r.highest].every(integer) ||
        r.size<1 || r.page>500 || r.highest>2000) return;
    const found = integer(r.cutoff) && r.cutoff>0 && r.highest===2000;
    const player = Number.isSafeInteger(r.player);
    const next = {...history};
    if (player) {
      next.player = record(history.player,r.player,at);
      next.info = {slot:integer(r.slot)?r.slot:null,valid:integer(r.valid)?r.valid:null,
        minimum:integer(r.minimum)?r.minimum:null,reason:['equipe','conta','partidas','pontos'].includes(r.reason)?r.reason:''};
    }
    if (found) {
      next.cutoff=record(history.cutoff,r.cutoff,at);
      next.page=r.page;
    }
    if (player || found) {
      await chrome.storage.local.set({[account.key]:next});
      history=next;
    }
    if (found) finish(at,player?'':'O jogo ainda não informou seu PR mensal.');
    else if (search?.waiting && (search.page===r.page || r.total<2000)) {
      const n=nextPage(search,r);
      if (n===null) finish(at,r.total<2000?'O ranking ainda tem menos de 2.000 jogadores.':'Vaga não localizada nesta consulta. Vou tentar novamente em 5 min.');
      else Object.assign(search,{page:n,waiting:false});
    }
  }
  function sync(now) {
    if (demo || now<ignoreUntil || !enabled() || document.getElementById('pvpm-corpo')) {
      search=null;
      return;
    }
    if (!search && now>=after) {
      notice='';
      search={name:account.name,seen:new Set(),low:0,high:500,page:integer(history.page)?history.page:19};
    }
    if (!search) return;
    if (search.waiting) {
      if (now-lastRequest>18000) finish(now,'Sem resposta do jogo. Confira a conexão. Nova tentativa em 1 min.',60000);
      return;
    }
    if (now-lastRequest<7200) return;
    search.waiting=true;
    search.seen.add(search.page);
    lastRequest=now;
    window.dispatchEvent(new CustomEvent('feira-lab:monthly-read',{detail:JSON.stringify(search.page)}));
  }
  let busy=false,again=false;
  async function sample() {
    if (busy) { again=true; return; }
    busy=true;
    try {
      if (!host.isConnected && document.body) PiTools.mount(host,root,'pvp','PvP','Rotom Desk · Top 2.000 PvP');
      await load(Date.now());
      if (account && playerName()===account.name) {
        for (const item of queue.splice(0)) await consume(item);
        if (account.name!==playerName()) return;
        sync(Date.now());
        void refreshTracker(Date.now());
      }
      paint(Date.now());
    } catch (error) {
      notice='Falha na leitura local. Recarregue a extensão se persistir.';
      paint(Date.now());
      console.warn('Rotom PvP',error);
    } finally {
      busy=false;
      if (again) { again=false; void sample(); }
    }
  }
  function setOpen(open) {
    panel.hidden=!open;
    $('toggle').setAttribute('aria-expanded',String(open));
    void sample();
  }
  $('toggle').addEventListener('click',()=>setOpen(panel.hidden));
  $('close').addEventListener('click',()=>setOpen(false));
  details.addEventListener('toggle',()=>void sample());
  document.addEventListener('visibilitychange',()=>void sample());
  $('sync').addEventListener('click',()=>{
    after=0;
    if (!tracker.limited && Date.now()>=tracker.after-45000) tracker.after=0;
    void sample();
  });
  $('auto').addEventListener('change',async()=>{
    const current=account;
    if (!current) return;
    try { await chrome.storage.local.set({[current.pref]:$('auto').checked}); }
    catch {
      if (current===account) { $('auto').checked=false; notice='Não foi possível salvar a preferência.'; }
    }
    void sample();
  });
  PiTools.mount(host,root,'pvp','PvP','Rotom Desk · Top 2.000 PvP');
  void sample();
  setInterval(sample,2500);
})();
