'use strict';

// The user grants a single order scoped to a trainer, the five exact Pokémon,
// permitted outgoing slots and the displayed filters. No catalog replay.
globalThis.RotomSniper=(()=>{
  const S=RotomSniperCore,D=RotomSniperDOM,B=RotomBuyDOM;
  function create({db,proof,find,matrix,fmt,esc,onBadge,collector,openUpgrades,openMatches,onManual,onTeam}){
    const I=RotomUpgradeIntel,inspect=I.liveCache(),fits=new WeakMap();
    function withFit(hit,evidence){
      const cached=fits.get(hit);
      if(cached?.evidence===evidence)return cached.result;
      const result={...hit,fit:I.fit(hit,{...cfg,evidence},{find,matrix})};
      fits.set(hit,{result,evidence});
      return result;
    }
    let reviewing=false,nextReview=0;
    let suggestions=[],currency='',battles=[],summary=null,validUntil=0;
    function report(){
      if(!summary||Date.now()>=validUntil){
        summary=I.evidence(cfg.team,battles,Date.now());
        validUntil=Date.now()+60000;
      }
      return summary;
    }
    const money=(n,currency)=>fmt(n)+(currency==='Gemas'?' Gemas':' Coins');
    const orderCurrency=()=>S.armed(cfg)?S.unitOf(cfg.order):null;
    const orderLimit=()=>money(S.cap(cfg,orderCurrency()),orderCurrency());
    const estimate=p=>RotomCombat.calculate(p,find,RotomMoves);
    const stamp=t=>new Date(t).toLocaleTimeString('pt-BR');
    let nick='',cfg=null,root,draft=null,loading=false,epoch=0,working=false,offline=false;
    let message='',lastPage=0,seen=0,leads=[],lastDraw='',paused=false;
    let lastAuto={},since=Date.now(),lastBadge='',filterWarning='';
    const recent=new Map(),tried=new Set();
    let alerts=[],others=[],alertError=false,wide=false;
    function logAlerts(rows,manual){
      if(!rows.length)return;
      const name=nick,key=S.alertsKey(name);
      const write=async()=>{
        const old=(await db.get(key))[key];
        await db.set({[key]:S.alerts(old,rows,manual)});
      };
      (navigator.locks?navigator.locks.request(key,write):write()).catch(()=>{
        if(name===nick)alertError=true;
      });
    }
    const history=RotomSniperHistory.create(db,()=>draw());
    let wakeTimer=0,manualPages=0,watchClose;
    const meters={},priceMeters={};
    const $=k=>root?.querySelector('#sn-'+k);
    const active=()=>!!(cfg?.enabled&&nick&&nick===B.account()&&collector?.status().enabled&&!paused&&!offline&&!D.taken());
    const manual=()=>!working&&B.visible(B.one('#modal:not(.hidden) .modal-caixa[data-modal="community"]'));
    const health=()=>S.units(cfg).map(currency=>S.connection({taken:D.taken(),offline,enabled:collector?.status().enabled,
      hidden:document.hidden,manual:manual(),currency,lastAuto:lastAuto[currency],since,now:Date.now()})).find(Boolean);
    const queue=()=>S.queue(leads,S.armed(cfg)?cfg.order:null,tried,Date.now());
    RotomBuyer.prioritize(account=>account===nick&&!offline&&!document.hidden&&active()&&queue().priority);
    const env=()=>({nick:B.account(),level:D.trainer(),balance:B.balance('Coins'),gems:B.balance('Gemas'),now:Date.now(),find,matrix,estimate});
    const watching=()=>cfg?.enabled&&cfg.nick===B.account();
    const featured=()=>leads.find(h=>h.currency===orderCurrency())||leads[0]||others[0]||suggestions.find(I.slotAlert);
    const signal=()=>watching()&&featured()&&active()?'⚡ '+featured().name:'';
    const highlight=()=>watching()&&(signal()||health()?.short||(S.armed(cfg)?'Sniper · 1x':suggestions.length?'Revisar · '+suggestions.length:''));
    const label=()=>!watching()?'':[
      health()?.short,S.armed(cfg)?'1 compra · até '+orderLimit():'Só avisos',featured()?.name||(!S.armed(cfg)&&suggestions.length?'Revisar '+suggestions.length:'')
    ].filter(Boolean).join(' · ');
    const lock=(name,fn)=>navigator.locks.request('rotom-sniper-config:'+name,fn);
    function contextOK(e,name){return epoch===e&&nick===name&&name===B.account()&&!!name;}
    function reset(){
      lastAuto={};since=Date.now();filterWarning='';summary=null;currency='';
      clearTimeout(wakeTimer);manualPages=0;
      watchClose?.disconnect();watchClose=null;
      history.clear('Autorização ou sessão alterada.');
      for(const unit of ['Coins','Gemas']){meters[unit]=S.meter();priceMeters[unit]=S.meter();}
      recent.clear();tried.clear();leads=[];others=[];suggestions=[];lastPage=0;seen=0;message='';draft=null;lastDraw='';
    }
    async function sync(){
      const name=B.account(),e=++epoch;
      nick=name;cfg=null;wide=false;battles=[];alerts=[];alertError=false;loading=true;reset();history.load(name,[]);draw(true);
      try{
        if(!name)return;
        const key=S.key(name),hkey=S.historyKey(name),akey=S.alertsKey(name),arenaKey=RotomArena.key(name),saved=await db.get([key,hkey,akey,arenaKey,I.wideKey(name)]),data=saved[key];
        if(!contextOK(e,name))return;
        wide=saved[I.wideKey(name)]===true;
        battles=saved[arenaKey]||[];history.load(name,saved[hkey]);
        alerts=S.alerts(saved[akey],[],false);
        if(S.valid(data,name,find))cfg=data;
        else if(data)message='Configuração inválida. Releia a formação.';
      }catch{if(epoch===e)message='Falha ao ler a autorização. Compras bloqueadas.';}
      finally{if(epoch===e){loading=false;draw(true);onBadge();}}
    }
    async function save(next,enable=false){
      if(!next||loading||!S.valid(next,nick,find)||next.order&&!S.armed(next))return;
      const name=nick,e=++epoch,key=S.key(nick);
      loading=true;message='';draw();
      try{
        if(enable&&!collector.status().enabled)await collector.toggle(true);
        if(enable&&!collector.status().enabled)throw Error();
        await lock(name,async()=>{
          if(!contextOK(e,name))return;
          // A settings write may disarm an order but never copy one back
          // from a stale panel. Only the trusted arm button creates a token.
          await db.set({[key]:next});
        });
        if(contextOK(e,name)){cfg=next;reset();}
      }catch{if(epoch===e)message='Não foi possível salvar. Verifique o armazenamento do Hubzy.';}
      finally{if(epoch===e){loading=false;draw(true);onBadge();}}
    }
    function analyze(timing){
      const state=env();
      for(const [id,row] of recent)if(state.now-row.at>=S.lifetime){recent.delete(id);tried.delete(id);}
      leads=[];others=[];suggestions=[];
      if(active())for(const row of recent.values()){
        const {lead,other,review}=inspect(cfg,row,state,wide);
        if(lead)leads.push(lead);
        else if(other)others.push(other);
        else if(review)suggestions.push(review);
      }
      leads.sort(S.rank);others.sort(S.rank);
      suggestions.sort((a,b)=>Number(I.major(b))-Number(I.major(a))||Number(I.slotAlert(b))-Number(I.slotAlert(a))||S.rank(a,b));
      if(S.armed(cfg))history.track(leads.filter(h=>h.currency===orderCurrency()&&!tried.has(h.listingId)&&
        (!cfg.order.listing||cfg.order.listing===h.listingId)),timing,state.now);
      clearTimeout(wakeTimer);
      const {wake}=queue();
      if(Number.isFinite(wake))wakeTimer=setTimeout(tick,wake);
    }
    function observe(rows,timing){
      if(!active()||loading||offline||!Array.isArray(rows))return;
      const units=S.units(cfg);
      const cards=rows.filter(r=>r?.kind==='pokemon'&&units.includes(r.currency)&&
        (!timing?.currency||r.currency===timing.currency));
      if(!cards.length)return;
      lastPage=Date.now();seen+=cards.length;
      for(const r of cards)recent.set(r.listingId,{...r,at:lastPage});
      if(timing?.manual)manualPages++;
      analyze(timing);
      const fresh=[...leads,...others,...suggestions.filter(I.slotAlert)].filter(h=>h.at===lastPage);
      logAlerts(fresh.filter(h=>h.advisory||h.currency!==orderCurrency()||
        (cfg.order?.listing&&h.listingId!==cfg.order.listing)),!!timing?.manual);
      for(const unit of new Set(cards.map(r=>r.currency))){
        if(!timing?.manual)lastAuto[unit]=lastPage;
        (timing?.order==='price'?priceMeters:meters)[unit].record(timing,performance.now(),fresh.filter(h=>h.currency===unit),Date.now());
      }
      draw();onBadge();void attempt();
    }
    window.addEventListener('feira-lab:sniper-page',event=>{
      // Never use a visible manual window for checkout. Only fresh search
      // results can enter the queue. The ordinary checks run again after close.
      if(reviewing||working||!active()||!B.visible(B.one('#modal:not(.hidden) .modal-caixa[data-modal="community"]')))return;
      let page;
      try{page=JSON.parse(event.detail);}catch{return;}
      const now=Date.now();
      if(!Number.isSafeInteger(page?.receivedAt)||page.receivedAt>now||now-page.receivedAt>3000||
         !Array.isArray(page.rows)||page.rows.length>500)return;
      observe(page.rows,{manual:true});
      onManual?.(page.rows);
      if(!watchClose&&leads.length&&S.armed(cfg)){
        const modal=B.one('#modal');
        if(!modal)return;
        watchClose=new MutationObserver(()=>{
          if(!modal.classList.contains('hidden'))return;
          watchClose.disconnect();watchClose=null;
          tick();
        });
        watchClose.observe(modal,{attributes:true,attributeFilter:['class']});
      }
    });
    async function read(){
      if(working||loading||!nick||!D.free()||!navigator.locks){
        message='Feche outras janelas do jogo e tente novamente.';draw();return;
      }
      const name=nick,e=epoch;
      working=true;message='Lendo o tabuleiro…';draw();
      try{
        const result=await RotomBuyer.exclusive(name,async safe=>{
          const op=D.operation(()=>safe()&&contextOK(e,name));
          try{return await op.capture();}finally{op.release();}
        });
        if(!contextOK(e,name))return;
        if(!S.validTeam(result,find))throw Error();
        draft=result;message='';onTeam?.(result);
      }catch{if(e===epoch)message='Não consegui ler os cinco titulares. Feche os menus e tente novamente.';}
      finally{working=false;draw(true);}
    }
    async function verify(hit,live){
      const ready=()=>live()&&active()&&!loading&&!document.hidden&&!queue().priority;
      if(working||reviewing||!D.free()||!ready()||Date.now()<nextReview)return 'wait';
      const owner=nick;
      reviewing=true;
      try{
        return await RotomBuyer.exclusive(owner,async safe=>{
          if(!safe()||!ready()||!D.free())return 'wait';
          nextReview=Date.now()+7000;
          const op=D.operation(()=>safe()&&ready());
          try{return await op.verify(hit);}
          finally{
            if(!op.release()&&owner===nick)filterWarning='Confira os filtros do RMT. A restauração foi interrompida.';
          }
        })??'wait';
      }finally{reviewing=false;draw();}
    }
    async function attempt(){
      if(!active()||!S.armed(cfg)||working||reviewing||loading||offline)return;
      const c=cfg,order=c.order,e=epoch,name=nick,key=S.key(name);
      const row=queue().ready;
      if(!row)return;
      const item=history.get(row);
      if(!item)return;
      if(document.hidden||!D.free()||!navigator.locks){
        item.blocked=document.hidden?'Aba oculta.':!navigator.locks?'Bloqueio exclusivo indisponível.':
          'Janela do jogo ou pedido em andamento.';
        return;
      }
      const id=S.opportunity(row),trace=item.trace;
      item.blocked='Outra operação de compra em andamento.';
      working=true;
      try{
        await RotomBuyer.exclusive(name,async safe=>{
          const valid=()=>safe()&&contextOK(e,name)&&!offline&&!loading&&active();
          const op=D.operation(valid);
          try{
            if(!op.valid()||!D.free())return;
            item.running=true;
            trace.mark('queue');
            message='Conferindo '+row.name+' no jogo…';draw();
            const team=await op.capture();
            trace.mark('team');
            if(!op.valid()||!S.validTeam(team,find))throw Error('Não foi possível confirmar o tabuleiro.');
            if(S.signature(team)!==S.signature(c.team)){
              history.end(id,'Formação alterada.');
              await save({...c,enabled:false,order:null});
              message='Formação alterada. Confira as novas vagas antes de ligar.';return;
            }
            const check=()=>{
              const fresh=recent.get(row.listingId);
              if(!fresh||S.opportunity(fresh)!==id||JSON.stringify(fresh.pokemon)!==JSON.stringify(row.pokemon))return null;
              const hit=S.score({...c,team},fresh,env());
              return hit?.out.id===row.out.id?hit:null;
            };
            const hit=check();
            if(!hit)throw Error('Poder, oferta ou saldo mudou.');
            const candidate=await op.prepare(hit,trace);
            if(!candidate||!op.valid())throw Error('Conferência interrompida.');
            await lock(name,async()=>{
              const stored=(await db.get(key))[key];
              if(!op.valid()||!S.valid(stored,name,find)||S.fingerprint(stored)!==S.fingerprint(c)||
                 stored.order?.listing!==order.listing||!check())throw Error('Autorização ou oferta mudou.');
              const done=S.consume(stored,order.token,hit,Date.now());
              if(!done)throw Error('Autorização ou oferta mudou.');
              done.team=team;
              // Consume before opening confirmation, even on a crash or price drift.
              await db.set({[key]:done});
              trace.mark('save');
              if(!contextOK(e,name))return;
              cfg=done;
              const sent=!!(op.valid()&&check()&&op.submit(hit,candidate));
              trace.mark('submit');
              if(sent)proof?.sent('PvP',hit,name,candidate.individual);
              message=sent?'Tentativa enviada. Confira o histórico de compras.':'Pedido divergente. Autorização encerrada sem confirmar.';
              history.end(id,message,sent);
              history.clear('Outra oferta usou a autorização.');
              draw(true);onBadge();
            });
          }catch(err){
            if(op.interrupted())throw Error('Interação manual durante a conferência.');
            if(document.hidden)throw Error('Aba oculta.');
            throw err;
          }finally{
            const restored=op.release();
            if(contextOK(e,name))filterWarning=restored?'':'Confira os filtros do RMT. A restauração foi interrompida.';
          }
        });
      }catch(err){
        if(e===epoch){
          tried.add(row.listingId);
          const reason=['Não foi possível confirmar o tabuleiro.','Poder, oferta ou saldo mudou.',
            'Conferência interrompida.','Anúncio não localizado na vitrine.','Ficha ou poder divergente.',
            'Vendedor mudou.','Preço, saldo ou dados do anúncio divergentes.','Compra não liberada a tempo.',
            'Anúncio saiu da vitrine.','Interação manual durante a conferência.','Aba oculta.',
            'Autorização ou oferta mudou.'].includes(err.message)?err.message:'Falha ao validar ou salvar o pedido.';
          history.end(id,reason);
          message=reason+' Nenhuma confirmação enviada.';
        }
      }finally{working=false;draw();onBadge();}
    }
    // Diagnostic snapshot only. No configuration, order or game messages.
    let lastPulse='',pulseAt=0,wasActive=false;
    function pulse(){
      if(!nick||loading||paused)return;
      const at=Date.now(),flags={taken:D.taken(),offline,hidden:document.hidden,manual:manual(),
        enabled:!!collector?.status().enabled,watching:watching()===true};
      const signature=JSON.stringify([nick,flags,since]);
      if(signature===lastPulse&&at-pulseAt<20000)return;
      lastPulse=signature;pulseAt=at;
      db.set({[S.healthKey(nick)]:{...flags,at,since,seen,lastAuto:{...lastAuto}}})
        .catch(()=>{lastPulse='';});
    }
    function tick(){
      if(B.account()!==nick){void sync();return;}
      const running=active();
      if(running!==wasActive){since=Date.now();wasActive=running;}
      if(!running&&cfg?.enabled){
        lastAuto={};
        history.clear('Coleta pausada.');recent.clear();leads=[];others=[];suggestions=[];
      }
      if(active()){
        analyze();
        void attempt();
      }
      pulse();
      const status=label();
      if(status!==lastBadge){lastBadge=status;onBadge();}
      draw();
    }
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area!=='local'||!nick)return;
      const games=changes[RotomArena.key(nick)];
      if(games){battles=games.newValue||[];summary=null;}
      const preference=changes[I.wideKey(nick)];
      if(preference){
        wide=preference.newValue===true;
        if(cfg?.enabled){analyze();draw(true);onBadge();}
      }
      const updates=changes[S.alertsKey(nick)];
      if(updates){alerts=S.alerts(updates.newValue,[],false);draw();}
      const changed=changes[S.key(nick)];
      if(changed&&!loading){
        // The local commit can be delivered before the storage promise.
        if(working&&changed.newValue?.order===null&&changed.newValue?.receipt&&
           changed.oldValue?.order?.token===cfg?.order?.token)return;
        if(JSON.stringify(changed.newValue)!==JSON.stringify(cfg))void sync();
      }
      if(changes['feiraLab:global-enabled'])onBadge();
    });
    window.addEventListener('feira-lab:bridge-status',e=>{
      try{const s=JSON.parse(e.detail).state;
        if(['connecting','error','disconnected'].includes(s))offline=true;
        if(s==='ready'&&offline){offline=false;since=Date.now();}
      }catch{offline=true;}
      if(offline){lastAuto={};history.clear('Conexão interrompida.');recent.clear();leads=[];others=[];suggestions=[];}
      draw();onBadge();
    });
    document.addEventListener('visibilitychange',tick);
    window.addEventListener('pagehide',()=>{paused=true;epoch++;reset();});
    window.addEventListener('pageshow',()=>{if(paused){paused=false;void sync();}});
    window.addEventListener('keydown',event=>{
      if(event.isTrusted&&event.key==='Escape'&&working&&S.armed(cfg))void save({...cfg,order:null});
    },true);
    const pct=h=>(100*h.delta/h.base).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
    function draw(rebuild=false){
      if(!root?.isConnected||root.closest('.hidden')||(!rebuild&&document.hidden))return;
      if(rebuild){
        const team=draft||cfg?.team||[];
        const auto=S.armed(cfg),on=cfg?.enabled;
        const selected=cfg&&S.signature(cfg.team)===S.signature(team)?cfg.slots:
          team.slice().sort((a,b)=>a.pvp-b.pvp).slice(0,2).map(t=>t.id);
        const receipt=cfg?.receipt;
        root.innerHTML=`<style>
          #sniper-pvp .sn-line{display:flex;align-items:center;justify-content:space-between;gap:6px}
          #sniper-pvp small{display:block;font-size:12px;line-height:1.4}
          #sniper-pvp .screen{margin-top:6px;color:#103536;font-variant-numeric:tabular-nums}
          #sniper-pvp .screen::before{opacity:.08}
          #sniper-pvp .screen :is(strong,small,dt,dd){color:inherit;text-shadow:none}
          #sniper-pvp .sn-stack:has(#sn-cancel){grid-template-columns:1.5fr 1fr}
          #sniper-pvp .sn-stack:has(#sn-cancel) button{padding:5px;font-size:12px}
          #sniper-pvp #sn-latency{margin-bottom:8px}
          #sniper-pvp #sn-list .sn-tag{color:var(--positive)}
          #sniper-pvp #sn-near .sn-tile{border-color:#996543}
          #sniper-pvp #sn-list .sn-warn{color:#ffd390}
          #sniper-pvp .sn-jump{width:100%;margin:4px 0 8px}
          #sn-mode{font-size:15px}
          #sn-status{margin-top:2px}
          #sniper-pvp .sn-filters{grid-template-columns:auto minmax(0,1fr);gap:4px 10px;margin:7px 0 0;padding-top:7px;border-top:1px solid #31695a66}
          #sniper-pvp .sn-filters dd{font-weight:bold;text-wrap:balance}
          @media(max-width:380px){
            #sniper-pvp .sn-filters{font-size:12px}
            #sniper-pvp .sn-divider{display:none}
            #sniper-pvp .sn-defense{display:block}
          }
          #sniper-pvp button{min-height:31px}
          #sniper-pvp .sn-stack{display:grid;gap:6px;margin:8px 0}
          #sniper-pvp .sn-tile{padding:9px;border:1px solid #78484b;border-radius:7px;background:#331f2a;margin:6px 0}
          #sniper-pvp .sn-tile:first-child{border-color:#d4a35f}
          #sniper-pvp .sn-tag{color:#91e9bc}
          #sniper-pvp .sn-check{display:flex;align-items:center;gap:6px;padding:5px 1px;cursor:pointer;border-bottom:1px solid #684048}
          #sniper-pvp .sn-check b{margin-left:auto;font-variant-numeric:tabular-nums}
          #sniper-pvp input[type=checkbox]{accent-color:#f5bc64}
          #sniper-pvp #sn-msg:not(:empty){margin:6px 0;color:#ffd184}
          #sniper-pvp .fields{display:grid;grid-template-columns:1.25fr 1fr;gap:7px}
          #sniper-pvp .fields label{min-width:0}
          #sniper-pvp .fields small{align-self:end;line-height:1.25}
          #sniper-pvp #sn-arm-gems{background:#dbc4ff;color:#311c4a;border-color:#b69cdf;text-shadow:none}
          #sniper-pvp #sn-arm-gems:hover{background:#eadfff}
          #sniper-pvp #sn-arm-gems[hidden]{display:none}
          #sniper-pvp #sn-confirm button{white-space:pre-line}
          #sniper-pvp summary{cursor:pointer;font-weight:bold;padding:6px 0}
          #sniper-pvp .sn-stop{background:#742e39;color:#fff1de}
        </style><div class="sn-line"><b>${esc(nick)}</b><small>Monitor PvP</small></div>
        <div class="screen"><div class="sn-line"><strong id="sn-mode"></strong><strong>${team.length?'⚔ '+fmt(S.total(team)):''}</strong></div>
        <small id="sn-status"></small>
        ${on?`<dl class="sn-filters">
          <dt>Prioridade</dt><dd>${cfg.team.filter(t=>cfg.slots.includes(t.id)).map(t=>esc(t.name)).join(' ou ')}</dd>
          <dt>Ganho mínimo</dt><dd>+${cfg.gain}% no time</dd>
          <dt>Avisos até</dt><dd>${money(I.alertCap({...cfg,wide},'Coins'))}${cfg.gemLimit?'<br>'+money(cfg.gemLimit,'Gemas'):''}</dd>
          <dt>Cobertura</dt><dd>Ataque 18/18<span class="sn-divider"> · </span><span class="sn-defense">Defesa 18/18</span></dd>
        </dl>`:'<small>Ataque e defesa precisam cobrir todos os 18 tipos.</small>'}</div>
        <div id="sn-recovery" hidden><small>Retoma a leitura pública. Autorizações anteriores do PvP e da Feira continuam valendo.</small>
        <button id="sn-resume">Retomar coleta e histórico</button></div>
        <small id="sn-msg" role="status"></small>
        ${receipt?`<small>Autorização usada · ${stamp(receipt.at)} · ${esc(receipt.name)} · ${money(receipt.price,receipt.currency)}. Confira a entrega no RMT.</small>`:''}
        ${on?`<div class="sn-stack">${auto?'<button id="sn-cancel" class="sn-stop">Cancelar compra e só avisar</button>':''}
          <button id="sn-stop">Desligar sniper</button></div>`:''}
        ${on&&cfg.limit<I.wideCap?`<label class="sn-check"><input id="sn-wide" type="checkbox" ${wide?'checked':''}>
          Ampliar avisos até ${money(I.wideCap)}</label>`:''}
        ${on?`<small>${wide&&cfg.limit<I.wideCap?'Acima de '+money(cfg.limit)+', só avisos. ':''}Ganhos acima de 40% na vaga recebem destaque mesmo abaixo da meta do time.</small>
          <button class="sn-jump" id="sn-jump" hidden></button>`:''}
        <details id="sn-setup" ${!on||draft?'open':''}><summary>${on?'Formação e filtros':'Configurar com a equipe de PvP'}</summary>
        <small>Lê apenas o tabuleiro. Não troca nem vende titulares.</small>
        <div class="sn-stack"><button id="sn-read">${team.length?'Atualizar equipe do PvP':'Ler equipe do PvP'}</button></div>
        ${team.length?`<b>Quais vagas podem receber uma compra?</b><small>As cinco vagas geram avisos. Só as marcadas podem usar uma autorização.</small>
        <div id="sn-slots">${team.map(t=>`<label class="sn-check"><input type="checkbox" value="${t.id}" ${selected.includes(t.id)?'checked':''}>
          ${esc(t.name)} · ${fmt(t.level)} <b>⚔ ${fmt(t.pvp)}</b></label>`).join('')}</div>
        <div class="fields"><label>Teto base (Coins)<input id="sn-cap" type="number" min="1" step="1" value="${cfg?.limit??35000000}"></label>
        <label>Até (Gemas)<input id="sn-gem-cap" type="number" min="1" step="1" placeholder="Desligado" value="${cfg?.gemLimit??''}"></label>
        <label>Ganho (%)<input id="sn-gain" type="number" min="1" max="1000" step="1" value="${cfg?.gain??15}"></label><small>Deixe Gemas em branco para acompanhar só Coins.</small></div>
        <div class="sn-stack"><button id="sn-watch">Ativar só avisos</button></div>
        ${auto?'<small>Cancele a autorização antes de permitir outra compra.</small>':`<details id="sn-confirm"><summary>Permitir uma compra automática</summary>
          <small>Gasta o saldo do jogo apenas na moeda escolhida. Abre o PvP e o RMT para conferir a oferta. Vale após recarregar, até cancelar ou tentar uma vez. Depois, só avisos.</small>
          <div class="sn-stack"><button class="action" id="sn-arm"></button><button class="action" id="sn-arm-gems"></button></div></details>`}`:''}
        </details>
        ${on?`<nav id="sn-units" class="rd-switch" aria-label="Moeda do sniper" ${cfg.gemLimit?'':'hidden'}>
          <button data-unit="">Todas</button><button data-unit="Coins">Coins</button><button data-unit="Gemas">Gemas</button>
        </nav><div id="sn-flow" class="rd-stats"></div><small id="sn-latency"></small><small id="sn-age"></small>`:''}
        <div id="sn-slot-alert" role="status"></div><div id="sn-list"></div><div id="sn-near"></div>
        ${on&&openUpgrades?'<button id="sn-browse" class="sn-jump">Revisar a última hora →</button>':''}
        ${on?`<div class="fields">
          ${openUpgrades?'<button id="sn-review">Ver descartes no radar</button>':''}
          ${openMatches?'<button id="sn-matches">Partidas PvP</button>':''}</div>`:''}
        ${on?`<details><summary>Buscar upgrades em 24 h</summary>
        <small>Completa a revisão da última hora com registros de 1 a 24 h. Até seis por moeda. Só avisos. A conferência manual abre a vitrine e a ficha, sem fazer pedidos.</small>
        <button id="sn-archive" class="sn-jump">Buscar no catálogo local</button><div id="sn-results"></div></details>`:''}
        <details id="sn-past"><summary>Avisos sem compra</summary>
        <small>Últimos 40 alertas sem autorização aplicável. Depois de 2 min, confira a oferta no RMT. Uma leitura antiga não significa venda.</small>
        <div id="sn-alerts"></div></details>
        <details><summary>Sorteios e entregas · PvP</summary>
        <small>Somente pedidos enviados. Abra a ficha no Histórico de compras para conferir a entrega. Sem recibo ou confirmação do jogo, a entrega fica pendente.</small><div id="sn-proof"></div></details>
        <details><summary>Histórico de oportunidades</summary>
        <small>Últimas 20 com autorização. Enviada indica o clique de confirmação. Veja o resultado no histórico de compras do RMT.</small>
        <div id="sn-history"></div></details>
        ${on?'<details><summary>Velocidade de detecção</summary><div id="sn-speed"></div><small>Primeira página de Pokémon de cada moeda. A medição começa na consulta, não na publicação. Até 60 consultas por sessão.</small></details>':''}
        <details><summary>Como funciona</summary><small>Ofertas novas, inclusive em retenção. A tela prioriza encaixe e depois custo por ponto. A fila autorizada mantém o menor custo por ponto entre os elegíveis. Sem estimativa confiável, a oferta fica de fora. O poder não inclui as passivas. Um alcance menor pode prejudicar a posição atual.</small>
        <small>Durante a busca manual, analisa os anúncios individuais que o jogo retorna. Feche o RMT para retomar a varredura e permitir uma tentativa.</small>
        <small>A nova leitura do tabuleiro e a ficha do jogo precisam confirmar a troca. A aba precisa estar visível, conectada e sem outra janela do jogo. Esc durante a conferência cancela a autorização. Não há garantia de estoque.</small></details>`;
        const bind=(id,fn)=>{if($(id))$(id).onclick=e=>{if(e.isTrusted&&!loading&&B.account()===nick)fn();};};
        proof?.mount($('proof'),nick,'PvP');
        bind('read',read);
        bind('resume',async()=>{
          if(!cfg?.enabled||paused||D.taken()||offline||working)return;
          const owner=nick;
          $('resume').disabled=true;
          try{
            if(!collector.status().enabled)await collector.toggle(true);
            if(collector.status().enabled&&owner===B.account()&&!collector.status().history?.enabled)
              await collector.toggleHistory(true);
            if(owner===nick)message=collector.status().enabled?'Leitura retomada.':'Confira o armazenamento.';
          }catch{message='Falha ao retomar a leitura pública.';}
          draw();
        });
        if(on){
          const e=epoch,owner=nick;
          bind('wide',async()=>{
            if(!contextOK(e,owner))return;
            $('wide').disabled=true;
            try{await db.set({[I.wideKey(owner)]:$('wide').checked});}
            catch{if(contextOK(e,owner)){message='Falha ao salvar o teto dos avisos.';draw(true);}}
          });
          const change=RotomSniperReview.mount(root,{collector,cfg:{...cfg,order:null,wide},env,valid:()=>contextOK(e,owner),verify,esc,money,pct,unit:()=>currency});
          for(const b of $('units').children)b.onclick=()=>{currency=b.dataset.unit;change();draw();};
        }
        if(on)$('jump').onclick=()=>{
          const target=leads.length||others.length?$('list'):$('near');
          currency='';draw();target.scrollIntoView({block:'start'});
        };
        bind('review',openUpgrades);
        bind('browse',()=>openUpgrades('review'));
        bind('matches',openMatches);
        bind('cancel',()=>save({...cfg,order:null}));
        bind('stop',()=>save({...cfg,enabled:false,order:null}));
        const form=()=>({v:1,nick,enabled:true,team,limit:$('cap').valueAsNumber,
          gemLimit:$('gem-cap').value||$('gem-cap').validity.badInput?$('gem-cap').valueAsNumber:null,gain:$('gain').valueAsNumber,
          slots:[...$('slots').querySelectorAll('input:checked')].map(x=>x.value),receipt:cfg?.receipt||null,order:null});
        const update=()=>{
          const c=form(),ok=S.valid(c,nick,find);
          $('watch').disabled=!ok;
          if(!$('arm'))return;
          $('arm-gems').hidden=c.gemLimit==null;
          for(const [id,unit] of [['arm','Coins'],['arm-gems','Gemas']]){
            const limit=S.cap(c,unit);
            $(id).disabled=!ok||!limit;
            $(id).textContent=ok&&limit?'Autorizar 1 compra (+'+c.gain+'%)\nAté '+money(limit,unit):'Confira os limites, o ganho e as vagas';
          }
        };
        if(team.length){
          for(const k of ['slots','cap','gem-cap','gain'])$(k).oninput=update;
          update();
          bind('watch',()=>save(form(),true));
          const authorize=currency=>{
            if(working||!$('confirm').open||S.armed(cfg))return;
            const c=form();
            if(!S.cap(c,currency))return;
            c.order={currency,scope:S.fingerprint(c,currency),token:crypto.randomUUID(),listing:null};
            void save(c,true);
          };
          bind('arm',()=>authorize('Coins'));
          bind('arm-gems',()=>authorize('Gemas'));
        }
        lastDraw='';
      }
      if(!$('mode'))return;
      history.draw($('history'));
      if($('past').open||rebuild){
        const past=alerts.map(a=>`<article class="sn-tile">
          <b>${esc(a.name)} · ${money(a.price,a.currency)}</b>
          <small>Nv. ${fmt(a.level)} · +${pct(a)} no time · ${esc(a.slot)}${a.slotPower?' +'+pct({...a,base:a.slotPower}):''}${a.extended?' · teto ampliado':''}</small>
          <small>${new Date(a.at).toLocaleString('pt-BR')} · #${esc(a.listingId)} · ${a.manual?'Manual':'Coletor'} · ${Date.now()-a.at>=S.lifetime?'Reconfirmar':'Recente'}</small></article>`).join('');
        const html=past||'<small>Nenhum aviso registrado.</small>';
        if($('alerts').innerHTML!==html)$('alerts').innerHTML=html;
      }
      $('msg').textContent=[message,filterWarning,alertError?'Erro ao registrar avisos locais.':''].filter(Boolean).join(' ');
      $('read').disabled=loading||working||!nick;
      const state=health(),status=collector.status();
      $('recovery').hidden=!cfg?.enabled||!!(status.enabled&&status.history?.enabled);
      $('resume').disabled=loading||working||paused||D.taken()||offline;
      $('mode').textContent=loading?'Salvando…':!cfg?.enabled?'Desligado':!active()?state?.short||'Pausado':
        S.armed(cfg)?'1 × até '+orderLimit():'Só avisos';
      const pages=fmt(manualPages)+(manualPages===1?' página':' páginas');
      $('status').textContent=!cfg?.enabled?'Comece pela formação em uso.':[
        /armazenamento/.test(status.state)?status.detail:null,
        state?.short==='RMT manual'?'RMT manual · '+pages:null,state?.detail,
        ...S.units(cfg).filter(u=>lastAuto[u]).map(u=>u+' às '+stamp(lastAuto[u])),
        lastPage?fmt(seen)+' leituras · '+(leads.length+others.length)+(leads.length+others.length===1?' compatível':' compatíveis'):null
      ].filter(Boolean).join(' · ');
      const units=currency?[currency]:S.units(cfg),evidence=cfg?.enabled?report():null;
      const ranked=list=>units.flatMap(unit=>list.filter(h=>h.currency===unit)
        .map(h=>withFit(h,evidence)).sort(I.fitOrder).slice(0,5));
      if($('flow')){
        for(const b of $('units').children)b.setAttribute('aria-pressed',String(currency===b.dataset.unit));
        const total=leads.length+others.length;
        $('jump').hidden=!total&&!suggestions.length;
        const jump='Ver ofertas ↓  ·  '+total+' nos filtros  ·  '+suggestions.length+' para revisar';
        if($('jump').textContent!==jump)$('jump').textContent=jump;
        const count=rows=>rows.filter(h=>units.includes(h.currency)).length;
        const html=[['Em 2 min',count([...recent.values()])],['Passaram',count([...leads,...others])],['Revisar',count(suggestions)]]
          .map(([title,n])=>`<div><b>${fmt(n)}</b>${title}</div>`).join('');
        if($('flow').innerHTML!==html)$('flow').innerHTML=html;
        const reads=collector.lastReads?.()||{};
        const age=(kind,feed)=>{
          const at=reads[kind+'-page:'+feed],diff=Date.now()-at;
          if(!at||diff<0)return '—';
          return diff<60000?'<1 min':Math.floor(diff/60000)+' min';
        };
        $('age').textContent=['Coins','Gemas'].map((unit,i)=>{
          const feed=i?'orb':'gold';
          return unit+' · Pokémon '+age('pokemon',feed)+' · Itens '+age('item',feed);
        }).join('  /  ');
        const cadence=units.map(unit=>{const gap=meters[unit].report().gap;
          return unit+' '+(gap==null?'—':fmt(Math.round(gap/1000))+' s');}).join(' · ');
        $('latency').textContent='Intervalo mediano · '+cadence+(evidence.losses<3?' · PvP por tipos e alcance. A análise de dano requer 3 derrotas com dano da mesma formação.':'');
      }
      const slot=active()&&suggestions.find(h=>units.includes(h.currency)&&I.slotAlert(h));
      const alert=slot?`<article class="sn-tile"><b class="sn-tag">${I.major(slot)?'Destaque':'Melhora'} na vaga · só aviso</b>
        <div><strong>${esc(slot.name)} · ${money(slot.price,slot.currency)}</strong></div>
        <small>+${pct({...slot,base:slot.out.pvp})} por ${esc(slot.out.name)} · +${pct(slot)} no time</small>
        <small>Ataque ${slot.after.attack.length}/18 · Defesa ${slot.after.safe.length}/18 · Alcance ${slot.oldReach} → ${slot.reach}</small></article>`:'';
      if($('slot-alert').innerHTML!==alert)$('slot-alert').innerHTML=alert;
      const cards=active()?ranked([...leads,...others]).map(h=>{
        const seconds=Math.max(0,Math.ceil(((h.retainedUntil||0)-Date.now())/1000));
        return `<article class="sn-tile"><div class="sn-line"><strong>${esc(h.name)} · P${h.pokemon.power}</strong><b class="sn-tag">+${pct(h)}</b></div>
        <small>Nv. ${fmt(h.pokemon.level)} · IV ${h.pokemon.ivTotal} · ${money(h.price,h.currency)}</small>
        ${I.major(h)?'<small class="sn-tag">Destaque na vaga · acima de 40%</small>':''}
        ${h.advisory?'<small class="sn-tag">'+(h.extended?'Teto ampliado':'Vaga extra')+' · só aviso</small>':''}
        <small>Vaga de ${esc(h.out.name)} · alcance ${h.oldReach} → ${h.reach}</small>
        <small class="${h.fit.risks.length?'sn-warn':''}">+${pct({...h,base:h.out.pvp})} na vaga · ${esc(I.describe(h.fit))}</small>
        <small>Time ⚔ ${fmt(h.base)} → ${fmt(h.base+h.delta)} · ${h.currency==='Gemas'?fmt(h.delta/h.price)+' pontos por Gema':fmt(h.price/h.delta)+' Coins por ponto'}</small>
        <small>${tried.has(h.listingId)?'Não confirmado':seconds?'Retido · '+seconds+' s':'Visto às '+stamp(h.at)} · #${h.listingId}</small></article>`;
      }).join(''):'';
      if(lastDraw!==cards){$('list').innerHTML=cards;lastDraw=cards;}
      const near=active()?ranked(suggestions):[];
      const review=near.length?`<b>Revisar · sem compra automática</b>
        <small>+3% no time ou +20% na vaga com até uma lacuna. Acima de 40% na vaga, confira todas as perdas de cobertura.</small>`+near.map(h=>`<article class="sn-tile">
        ${I.major(h)?'<small class="sn-tag">Destaque na vaga</small>':''}
        <strong>${esc(h.name)} · ${money(h.price,h.currency)}</strong>
        <small>Por ${esc(h.out.name)} · +${pct({...h,base:h.out.pvp})} na vaga · +${pct(h)} no time</small>
        <small>${h.blocked.includes('gain')?'Abaixo de +'+cfg.gain+'% · ':''}Ataque ${h.after.attack.length}/18 · Defesa ${h.after.safe.length}/18</small>
        <small>${esc(I.describe(h.fit))} · #${h.listingId}</small></article>`).join(''):
        !cards&&active()?'<small>Nenhuma troca recente nesta seleção. Confira os motivos em Descartes.</small>':'';
      if($('near').innerHTML!==review)$('near').innerHTML=review;
      if($('speed')){
        const stats=unit=>{
          const {n,median,p90,gap,hits,early,last}=meters[unit].report();
          const ms=v=>v===null?'—':fmt(v)+' ms';
          const seconds=v=>(v/1000).toLocaleString('pt-BR',{maximumFractionDigits:1})+' s';
          const auto=n?[
            'Consulta até análise · '+fmt(n)+(n===1?' amostra':' amostras'),
            'Mediana '+ms(median)+' · P90 '+ms(p90),
            'Intervalo mediano entre consultas · '+(gap===null?'—':seconds(gap)),
            'Detectadas antes da liberação · '+early+' de '+hits,
            last?last.name+' às '+stamp(last.at)+' · '+ms(last.elapsed)+(last.lead===null?' · sem horário de liberação':
              ' · '+seconds(Math.abs(last.lead))+(last.lead>0?' antes':' após a liberação')):''
          ].filter(Boolean).join('\n'):'Aguardando a primeira consulta…';
          const cheap=priceMeters[unit].report();
          return unit+' · Recentes\n'+auto+'\nMenor preço · '+fmt(cheap.n)+' consultas · mediana '+ms(cheap.median)+
            ' · intervalo '+(cheap.gap===null?'—':seconds(cheap.gap));
        };
        const summary=S.units(cfg).map(stats).join('\n\n')+'\nRMT manual nesta sessão · '+pages;
        if($('speed').textContent!==summary){$('speed').style.whiteSpace='pre-line';$('speed').textContent=summary;}
      }
    }
    function mount(host){
      root=document.createElement('div');root.id='sniper-pvp';
      host.replaceChildren(root);draw(true);
    }
    void sync();setInterval(tick,1000);
    function profile(){
      if(!watching())return null;
      const {v,nick,enabled,team,slots,gain,limit,gemLimit}=cfg;
      return {evidence:report(),wide,v,nick,enabled,team:team.map(t=>({...t})),slots:[...slots],gain,limit,gemLimit};
    }
    return {active,gems:()=>active()&&!!cfg.gemLimit,orderCurrency,armed:()=>active()&&S.armed(cfg),observe,mount,label,signal,highlight,profile,
      warning:()=>watching()?health()?.detail:''};
  }
  return {create};
})();
