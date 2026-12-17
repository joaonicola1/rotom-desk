'use strict';

// This file is only included in the opt-in Hubzy package. The game handles
// every map selection and throw using its existing buttons and safeguards.
globalThis.RotomPilot=(()=>{
  const $=s=>document.querySelector(s);
  const all=s=>Array.from(document.querySelectorAll(s));
  const shown=el=>!!el?.isConnected&&!el.hidden&&!el.closest('.hidden,[hidden]')&&!el.disabled;
  const norm=name=>String(name||'').normalize('NFC').trim().toLowerCase();
  const activeOverlay=()=>all('.modal:not(.hidden),dialog[open],[role=alertdialog]:not([hidden])').some(el=>el.id!=='modal'&&shown(el));
  function inventory(){
    const chips=all('#auto-ball-opts button.auto-chip').filter(el=>/^Ultra Ball\b/i.test(el.title));
    if(chips.length!==1)return null;
    return ShinyMetrics.parseCount(chips[0].querySelector('.q')?.textContent);
  }
  function manual(){
    return ['#auto-ball-captura','#auto-ball-sem-parar'].every(s=>$(s)?.checked===false);
  }
  const template=`<section id="pilot">
    <details><summary>Piloto automático · Hubzy</summary>
      <p class="note">Usa Ultra Balls reais. Limite de 500 por ativação e 50 por espécie. Preserva 300 Ultra. Sem compras.</p>
      <p class="note">Na meta pessoal, volta à origem e encerra. No Top 100, volta com 5 pontos de folga e acompanha o corte. Ao parar manualmente, permanece na área atual.</p>
      <p id="pilot-ready" class="note"></p>
      <button type="button" class="action" id="pilot-start">Iniciar piloto com Ultra reais</button>
    </details>
    <p id="pilot-state" role="status" class="note"></p>
    <p id="pilot-counts" class="note" hidden></p>
    <div id="pilot-eta" class="screen" hidden>
      <div id="pilot-eta-name" class="line"></div>
      <b id="pilot-eta-mean"></b>
      <div><small id="pilot-eta-odds"></small></div>
      <small id="pilot-eta-limit"></small>
    </div>
    <p class="note" id="pilot-eta-info" hidden></p>
    <button type="button" id="pilot-stop" hidden>Parar imediatamente</button>
    <details id="pilot-history" hidden><summary>Decisões do piloto</summary><ol class="note"></ol></details>
  </section>`;
  const duration=ms=>{
    const t=Math.ceil(ms/1000);
    if(t<=0)return 'aguardando resultado';
    return t<60?t+' s':Math.floor(t/60)+' min '+String(t%60).padStart(2,'0')+' s';
  };
  function create(read){
    let card,state=null,busy=false,release=null,timer=null,log=[],logKey='',notice='';
    let beacon=null,map=null,waitingSince=0,queue=PilotCore.createQueue(),lastNative=0;
    let watcher=null,wakeTimer=null,due=0,confirmed=0,queueSlug='',seenBefore=0;
    function wake(delay=0){
      if(!state)return;
      const at=Date.now()+delay;
      if(wakeTimer!==null&&due<=at)return;
      clearTimeout(wakeTimer);due=at;
      wakeTimer=setTimeout(()=>{wakeTimer=null;tick();},delay);
    }
    let lastDiagnostic='';
    function diagnostic(message){
      notice=message;
      if(message!==lastDiagnostic){record(message);lastDiagnostic=message;}
    }
    const node=id=>card?.querySelector('#'+id);
    const account=()=>{
      const text=$('#tr-nick')?.textContent.trim();
      return text?'rotom:weekly:v1:'+encodeURIComponent(text.toLowerCase()):'';
    };
    function view(){
      const d=read(),now=Date.now();
      const stock=inventory();
      const v={...d,now,week:TopCatch.weekAt(now),account:account(),stock,
        manual:manual(),ready:d.run&&d.connected&&d.key===account()&&stock===d.stock};
      return v;
    }
    function history(){
      const box=node('pilot-history');if(!box)return;
      box.hidden=!log.length;
      const ol=box.querySelector('ol');ol.replaceChildren();
      for(const line of log.slice(0,12)){
        const li=document.createElement('li');li.textContent=line;ol.append(li);
      }
    }
    function record(line){
      log.unshift(new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'})+' · '+line);
      log.length=Math.min(40,log.length);
      history();
      if(logKey)chrome.storage.local.set({[logKey]:log}).catch(()=>{});
    }
    function paint(){
      if(!node('pilot'))return;
      const live=!!state;
      const v=view();
      const nextKey=v.key?'rotom:pilot:log:'+v.key.slice('rotom:weekly:v1:'.length):'';
      if(!live&&nextKey!==logKey){
        logKey=nextKey;log=[];notice='';history();
        if(nextKey)chrome.storage.local.get(nextKey).then(data=>{
          if(!state&&nextKey===logKey&&Array.isArray(data[nextKey])){
            log=data[nextKey].filter(x=>typeof x==='string').slice(0,40);history();
          }
        }).catch(()=>{});
      }
      const fault=!navigator.locks?'Este perfil não permite sessão exclusiva.':live?'':!v.run?'Inicie a simulação e aguarde os dois placares.':PilotCore.begin(v).message;
      const available=Math.max(0,Math.min(500,(v.stock||0)-300));
      node('pilot-ready').textContent=fault||(!live?'Disponível agora · até '+available+' Ultra. Mantenha o mapa sem filtros.':'Em execução no Hubzy.');
      node('pilot-start').disabled=!!fault||busy;
      node('pilot-start').hidden=live;
      node('pilot-stop').className='action';
      node('pilot-stop').hidden=!live;
      node('pilot-counts').hidden=!live;
      if(live)node('pilot-counts').textContent=counts();
      node('pilot-state').textContent=live?'Piloto ativo · '+state.spent+'/500 Ultra · '+notice:notice;
      const f=live&&v.status?.hunt===state.here&&v.now-v.status.at<=10000&&
        v.list&&!v.list.ids.includes(state.target?.id)&&PilotCore.forecast(state,v.now,v.session?.kills);
      node('pilot-eta').hidden=node('pilot-eta-info').hidden=!f;
      let compact='';
      if(f){
        const name=state.target.species;
        const odds=(100*f.probability).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
        node('pilot-eta-name').textContent=name+' · '+(state.seen[state.target.id]||0)+'/50 Ultra';
        const time=f.mean===null?'Medindo ritmo…':duration(f.mean);
        node('pilot-eta-mean').textContent=f.mean>0?'Se capturar, em média '+time:time;
        node('pilot-eta-odds').textContent=odds+' de chance em até '+f.attempts+' tentativa(s)';
        node('pilot-eta-limit').textContent=f.untilLimit>0?'Até o limite · ≈ '+duration(f.untilLimit):'';
        node('pilot-eta-info').textContent=f.mean===null?'Aguardando 3 intervalos de abate ou lançamento.':
          'Estimativa pelos '+f.source+' recentes, sem bônus. Pode acabar sem captura.';
        compact=(f.mean>0?'≈ '+time:time)+' · '+odds;
      }
      if(beacon)beacon.update(state.target?.species||'Top Catch',
        state.spent+' Ultra · '+(compact|| (state.moving?'Em trânsito':'Piloto ativo')));
      const panel=node('weekly');
      panel.lastElementChild.hidden=live;
      for(const id of ['tc-start','tc-options','tc-budget','tc-forecast','tc-route','tc-basis','tc-action']){
        const el=node(id);
        if(live)el.style.display='none';else el.style.removeProperty('display');
      }
      panel.querySelector('.screen .line').textContent=live?'TOP CATCH · PILOTO ATIVO':'TOP CATCH · SIMULAÇÃO';
      node('tc-target').disabled=node('tc-practice').disabled=live||busy||!v.key;
      if(live&&(state.goal||v.rank)&&v.list){
        const goal=state.goal??v.rank.cut+5;
        node('tc-goal').textContent=goal;
        node('tc-gap').textContent='Faltam '+Math.max(0,goal-v.list.score)+' espécies · piloto';
      }
    }
    function counts(){
      return (seenBefore+queue.observed)+' alvos vistos · '+confirmed+' Ultra confirmadas';
    }
    function stop(reason='Parado pelo jogador.'){
      if(!state&&!busy)return;
      busy=false;
      clearInterval(timer);timer=null;
      clearTimeout(wakeTimer);wakeTimer=null;watcher?.disconnect();watcher=null;
      const last=state;
      state=null;map=null;waitingSince=0;beacon?.remove();beacon=null;
      release?.();release=null;
      notice=reason+(last?' '+last.spent+' lançamento(s) solicitado(s).':'');
      if(last)record(notice+' '+counts());
      paint();
    }
    function event(type,d){
      if(!state)return;
      if(type==='throw'){
        if(!d||!PilotCore.confirm(state,d))stop('Lançamento inesperado. Confira as bolas.');
        else {confirmed++;wake();}
      }else stop(type==='danger'?'Interrompido após derrota ou perda de XP.':'Conexão interrompida.');
    }
    function travel(dest,back,v){
      const now=v.now;
      if(!map){
        const button=$('.menu-topo button[data-modal="mapa"]');
        if(!shown(button))return stop('Menu do mapa indisponível.');
        map={slug:dest.slug,at:now,region:false};
        notice=(back?'Voltando para ':'Procurando ')+dest.name;
        button.click();return;
      }
      if(map.slug!==dest.slug||now-map.at>9000)return stop('Destino indisponível. Confira a região e os filtros do mapa.');
      if(!shown($('#modal'))||!$('#mapa-principal'))return;
      if($('#f-mapa')?.value.trim())return stop('Limpe a pesquisa do mapa e retome.');
      const area=all('#f-regiao button[data-regiao]').find(e=>e.dataset.regiao===dest.region);
      if(!shown(area)||area.classList.contains('mapa-area-travada'))return stop('Região indisponível.');
      if(area.getAttribute('aria-selected')!=='true'){
        if(!map.region){map.region=true;area.click();}
        return;
      }
      const list=$('#mapa-principal').classList.contains('modo-lista');
      const buttons=all(list?'#ml-corpo button.ml-linha':'#mapa-mundi button.marcador');
      const match=buttons.filter(b=>b.dataset.slug===dest.slug&&shown(b));
      if(match.length!==1)return;
      const button=match[0];
      if(button.matches('.travado,.travada,[aria-disabled="true"],[data-travado="1"]'))return stop('Área bloqueada.');
      // Do not retry this click. A rejection, new wave or missing reply must time out.
      state.moving={slug:dest.slug,at:now};map=null;
      notice=(back?'Retorno para ':'Troca para ')+dest.name;
      record(notice);button.click();
    }
    function inspect(dest,v){
      if(queueSlug!==dest.slug){
        seenBefore+=queue.observed;
        queue=PilotCore.createQueue();queueSlug=dest.slug;
      }
      const buttons=all('#caidos-lista button.caido').filter(shown);
      const same=buttons.filter(el=>{
        const who=el.querySelector('.caido-quem');
        const name=who?Array.from(who.childNodes).filter(n=>n.nodeType===3).map(n=>n.textContent).join(''):'';
        return norm(name)===norm(dest.species);
      });
      const rows=same.map(el=>{
        const width=el.querySelector('.caido-tempo i')?.style.width||'';
        const percent=width.endsWith('%')?Number.parseFloat(width):NaN;
        return {el,slot:el.dataset.slot?.trim(),ending:el.classList.contains('acabando'),
          remaining:percent>=0&&percent<=101?percent*300:null};
      });
      const kill=v.session.kills?.['@'+dest.slug]?.at||0;
      return {option:queue.scan(rows,v.now,kill),buttons,same};
    }
    function aim(dest,v,scan){
      const {option,buttons,same}=scan||inspect(dest,v);
      const target=option?.row.el;
      if(!waitingSince)waitingSince=v.now;
      if(v.now-waitingSince>180000)return stop('Sem alvo confirmado por 3 minutos.');
      if(!target){
        const why=!buttons.length?'nenhum alvo disponível':!same.length?'outras espécies na lista':
          'já atendido ou sem tempo para lançar';
        const message='Aguardando '+dest.species+' no chão · '+why+'.';
        if(v.now-waitingSince>4000)diagnostic(message);else notice=message;
        return;
      }
      const chips=all('#caidos-bolas button.caidos-bola');
      const ultra=chips.filter(el=>/^Ultra Ball\b/i.test(el.title));
      if(ultra.length!==1||!shown(ultra[0]))return stop('Seletor de Ultra indisponível.');
      const chip=ultra[0];
      const shownCount=chip.title.match(/([0-9][0-9.,\s]*)$/);
      if(shownCount&&ShinyMetrics.parseCount(shownCount[1])!==v.stock)return stop('Estoque divergente no seletor de bolas.');
      if(!chip.classList.contains('on')){
        if(v.now-lastNative<1200)return;
        lastNative=v.now;diagnostic('Selecionando Ultra Ball.');chip.click();return;
      }
      if(chips.filter(el=>el.classList.contains('on')).length!==1||inventory()!==v.stock||
        !manual()||v.status.ultra!==v.stock||v.stock<=300||v.list.ids.includes(dest.id))
        return stop('Não foi possível confirmar a bola e o alvo.');
      option.entry.sent=true;waitingSince=0;lastDiagnostic='';
      wake(1300);
      PilotCore.sent(state,v.now,target.dataset.slot,v.list.score);
      notice=dest.species+' · Ultra '+state.seen[dest.id]+'/50';
      record(notice);target.click();
    }
    function tick(){
      if(!state)return;
      try{
        if(!chrome.runtime.id||!beacon?.isConnected||!card?.isConnected||!beacon.getClientRects().length)return stop('Painel desconectado.');
        const v=view();
        if(!v.run||!v.connected||!v.session||v.key!==state.account||v.account!==state.account||v.week!==state.week)
          return stop('Leitura interrompida. Confira a conta e a semana.');
        const overlay=activeOverlay()||shown($('#modal [role="alertdialog"]'));
        const browsing=!map&&shown($('#modal'));
        if(browsing)state.blockedSince=0;
        if(overlay||!v.ready){
          state.blockedSince=waitingSince=0;map=null;
          notice=overlay?'Em pausa. Feche o diálogo para continuar.':'Aguardando leitura do estoque.';
          paint();return;
        }
        const model=TopCatch.plan({...v,config:{...PilotCore.limits,goal:state.goal},routeOnly:true,session:{...v.session,spent:0,byHunt:{}}});
        v.rows=model.rows;
        const last=state.pending,previous=state.here;
        const action=PilotCore.step(state,v);
        if(previous!==state.here)record('Chegada confirmada · '+(state.target?.slug===state.here?state.target.name:state.home.name));
        if(last?.ok===false&&!state.pending)record('Ultra confirmada · escapou.');
        if(last?.ok&&!state.pending)record('Ponto confirmado · '+v.list.score+' espécies.');
        if(action.kind==='stop')return stop(action.message);
        if(action.kind==='travel'){
          waitingSince=0;
          if(browsing){
            state.blockedSince=0;
            notice='Feche o menu para viajar até '+action.dest.name+'.';paint();return;
          }
          travel(action.dest,action.back,v);
        }else if(map){map=null;return;}
        const current=state.target;
        const scan=current&&current.slug===v.status.hunt&&!state.moving&&v.now-v.status.at<=10000
          ?inspect(current,v):null;
        if(action.kind==='aim')aim(action.dest,v,scan);
        if(action.kind==='wait'){
          if(state.nextAt>v.now)wake(state.nextAt-v.now);
          if(/^(Leitura atrasada|Sem débito|Ponto e débito)/.test(action.message))diagnostic(action.message);
          else notice=action.message;
        }
        if(state)paint();
      }catch{stop('Leitura inesperada. Piloto interrompido.');}
    }
    function launch(e){
      if(globalThis.RotomCommonCatch?.active)return stop('Desligue o auto catch de Poké Ball antes de iniciar o Top Catch.');
      if(!e.isTrusted||busy||state||!navigator.locks)return;
      busy=true;
      navigator.locks.request('rotom-top-catch',{ifAvailable:true},lock=>{
        if(!busy)return;
        if(!lock)return stop('Há outro piloto ativo neste perfil.');
        const v=view();
        const fresh=PilotCore.begin(v);
        if(fresh.kind!=='start')return stop(fresh.message);
        if(activeOverlay()||shown($('#modal')))return stop('Feche os diálogos do jogo.');
        state=fresh;busy=false;queue=PilotCore.createQueue();lastDiagnostic='';
        confirmed=seenBefore=0;queueSlug='';
        const holding=new Promise(done=>{release=done;});
        beacon=PiTools.pilotStrip(()=>stop());
        record('Início em '+state.home.name+' · '+v.stock+' Ultra disponíveis.');
        watcher=new MutationObserver(()=>{
          if(!state||state.moving||!state.target||state.target.slug!==state.here)return;
          // Observe arrivals during cooldown. Only step() may authorize a throw.
          wake(25);
        });
        if($('#caidos'))watcher.observe($('#caidos'),{subtree:true,childList:true,attributes:true,attributeFilter:['class','style','disabled']});
        timer=setInterval(tick,350);tick();
        return holding;
      }).catch(()=>stop('Não foi possível reservar uma sessão exclusiva.'));
    }
    function bind(el){
      card=el;
      node('tc-start').parentElement.insertAdjacentHTML('afterend',template);
      node('pilot-start').onclick=launch;
      node('pilot-stop').onclick=()=>stop();
      paint();
    }
    document.addEventListener('click',e=>{
      if(!(state||busy)||!e.isTrusted)return;
      if(e.target.closest?.('#rotom-common-catch,#caidos button,#auto-ball-opts button,#auto-ball-sem-parar,#auto-ball-captura,#mapa-mundi button.marcador,#ml-corpo button.ml-linha'))
        stop('Controle de captura acionado. Piloto desligado.');
      else if(map&&e.target.closest?.('#modal,.menu-topo,[data-modal]'))map=null;
    },true);
    window.addEventListener('pagehide',()=>stop('Página fechada.'));
    return {bind,event,stop,paint,get active(){return !!state||busy;}};
  }
  return {create};
})();