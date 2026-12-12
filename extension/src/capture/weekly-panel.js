'use strict';

const WeeklyPanel=(()=>{
  const controls=[['reserve','Reserva Ultra',0,999999],['limit','Por sessão',1,1000],
    ['perTarget','Por espécie',1,100],['buffer','Folga no corte',1,20]];
  const markup=`
    <div class="tabs" id="ball-tabs">
      <button aria-pressed="true" id="stock-tab">Estoque</button>
      <button aria-pressed="false" id="weekly-tab">Top Catch</button>
    </div>
    <section id="weekly" hidden aria-label="Top Catch semanal">
      <div class="screen">
        <div class="line">TOP 100 · SIMULAÇÃO</div>
        <div id="tc-score"><div><small>Espécies</small><b id="tc-me">—</b></div>
          <div><small>100º lugar</small><b id="tc-cut">—</b></div>
          <div><small>Meta</small><b id="tc-goal">—</b></div></div>
        <small id="tc-gap">Aguardando leitura</small>
      </div>
      <p id="tc-time" class="note"></p>
      <div class="actions"><button id="tc-start" class="action">Simular rota</button>
        <button id="tc-reset" hidden>Nova sessão</button></div>
      <p id="tc-action" role="status"></p>
      <div class="note" id="tc-budget"></div>
      <p id="tc-forecast" class="note"></p>
      <table id="tc-route" hidden><thead><tr><th>Próximos alvos</th><th>Ultra</th><th>Chance</th></tr></thead><tbody></tbody></table>
      <p class="note" id="tc-basis"></p>
      <details id="tc-options"><summary>Limites da simulação</summary>
        <div id="tc-fields">${controls.map(([k,label,min,max])=>'<label>'+label+'<input type="number" min="'+min+'" max="'+max+'" id="tc-'+k+'" value="'+TopCatch.settings()[k]+'"></label>').join('')}</div>
        <button id="tc-save">Aplicar limites</button><span id="tc-saved" class="note"></span>
      </details>
      <details><summary>Como funciona?</summary>
        <p class="note">Consulta o placar e as capturas do jogo a cada minuto enquanto ativa, inclusive com a aba recolhida. Apenas o jogo confirma pontos. A simulação para se esgotar o teto de um alvo e usa somente Ultra Balls fictícias.</p>
        <p class="note">Cada chance estima ao menos uma captura com o limite da linha, se houver saldo. Considera tentativas independentes, sem bônus, em hunts simples da Pokédex 1–493. A velocidade entra com três intervalos de abate por alvo. A rota pode mudar com novos dados.</p>
        <p class="note">O consumo observado durante a sessão reduz o orçamento. Reposições simultâneas podem ocultar gasto. Os limites da projeção não controlam a automação do jogo. Nenhuma troca ou compra é executada.</p>
      </details>
    </section>`;
  const css=`
    #tc-score{display:grid;grid-template-columns:repeat(3,1fr);margin:7px 0;font-variant-numeric:tabular-nums}
    #tc-score div+div{border-left:1px solid #42745e70;padding-left:10px}
    #tc-score b{display:block;font-size:21px}
    #tc-fields{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:8px 0}
    #tc-fields label{min-width:0;color:var(--muted);font-size:12px}
    #tc-fields input{display:block;width:100%}
    #tc-action{font-weight:bold;color:#ffe3a0}
    #tc-route tbody tr:first-child{background:var(--slot)}
    #tc-route tbody th{color:#ffedcf;overflow-wrap:anywhere}
    #tc-route tbody tr:first-child th{color:#b5ecb7;font-weight:bold}
    #tc-saved{padding-left:6px}`;
  const pct=n=>n>0&&n<.001?'<0,1%':(100*n).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
  function create(){
    let card,key,session,config=TopCatch.settings(),list,rank,catalog,status,run=false,loading=false;
    let stock=null,connected=false,lastRead=0,lastPaint='',notice='',serial=0;
    const $=id=>card?.querySelector('#'+id);
    const pilot=globalThis.RotomPilot?.create(()=>({key,run,session,connected,stock,list,rank,catalog,status}));
    const request=value=>window.dispatchEvent(new CustomEvent('feira-lab:weekly-read',{detail:value}));
    const save=()=>key&&!loading&&chrome.storage.local.set({[key]:{session,config}}).catch(()=>{notice='Falha ao salvar a sessão.';});
    function clear(){
      list=rank=status=catalog=null;
      lastRead=0;connected=false;lastPaint='';
    }
    function stop(reason){
      pilot?.stop(reason||'Leitura encerrada.');
      if(run)request('stop');
      run=false;clear();notice=reason;
    }
    function fields(){
      if(!card)return;
      for(const [k] of controls)$('tc-'+k).value=config[k];
      $('tc-saved').textContent='';
    }
    async function account(name){
      const token=++serial;
      stop('');session=null;config=TopCatch.settings();
      key=name?'rotom:weekly:v1:'+encodeURIComponent(name.toLowerCase()):null;
      loading=!!key;fields();paint();
      if(!key)return;
      try{
        const saved=(await chrome.storage.local.get(key))[key];
        if(token!==serial)return;
        config=TopCatch.settings(saved?.config);
        const s=saved?.session;
        if(s?.week===TopCatch.weekAt(Date.now())&&Number.isSafeInteger(s.spent)&&s.spent>=0&&s.byHunt&&s.kills){
          session=s;session.last=null;
          for(const row of Object.values(s.kills))row.at=0;
        }
      }catch{notice='Leitura indisponível. Confira o armazenamento.';}
      if(token===serial){loading=false;fields();paint();}
    }
    function handle(event){
      if(!run)return;
      let packet;
      try{packet=JSON.parse(event.detail);}catch{return;}
      const {type,data:d}=packet||{};
      if(type==='throw'||type==='danger'||type==='offline')pilot?.event(type,d);
      const now=Date.now();
      if(type==='reset'){stop('Troca de conta. Sessão pausada.');paint();return;}
      if(type==='offline'){clear();notice='Sem conexão com o jogo.';paint();return;}
      if(!d||typeof d!=='object')return;
      if(type==='catalog'&&Array.isArray(d.hunts)){
        catalog=d;connected=true;notice='';
      }else if(type==='status'){
        status=d;
      }else if(type==='rank'){
        rank={...d,at:now};
      }else if(type==='list'&&d.week===session.week&&Array.isArray(d.ids)&&Number.isSafeInteger(d.score)){
        if(list && d.score<list.score)return;
        list={...d,at:now,partial:!d.initial&&new Set(d.ids).size!==d.score};
      }else if(type==='point'){
        if(TopCatch.point(session,list,d))save();
      }else if(type==='ko'&&typeof d.hunt==='string'){
        TopCatch.recordKill(session,d.hunt,d.xp,now);
        return;
      }
      paint();
    }
    window.addEventListener('feira-lab:weekly-result',handle);
    window.addEventListener('feira-lab:bridge-status',event=>{
      if(!run)return;
      let state;
      try{state=JSON.parse(event.detail).state;}catch{return;}
      if(state==='disconnected'||state==='error'){pilot?.stop('Conexão interrompida.');clear();notice='Sem conexão. Aguardando o jogo.';paint();}
      if(state==='ready'){lastRead=0;tick(stock);}
    });
    function tick(current){
      stock=current?.Ultra??null;
      const now=Date.now();
      if(run&&session.week!==TopCatch.weekAt(now)){
        stop('Semana encerrada. Inicie outra sessão.');session=null;save();
      }
      if(run){
        if(stock!==null&&stock!==session.last){
          TopCatch.observeStock(session,stock,status?.hunt);
          save();
        }
        if(!lastRead||now-lastRead>=61000){
          lastRead=now;
          request('refresh');
          save();
        }
      }
      paint();
    }
    function start(){
      if(run){stop('Simulação pausada.');save();paint();return;}
      if(loading||!key||stock===null)return;
      const week=TopCatch.weekAt(Date.now());
      if(session?.week!==week)session=TopCatch.newSession(week,stock);
      session.last=stock;notice='';run=true;tick({Ultra:stock});
    }
    function bind(el){
      card=el;
      const tab=weekly=>{
        $('weekly').hidden=!weekly;$('stock-panel').hidden=weekly;
        $('stock-tab').setAttribute('aria-pressed',String(!weekly));
        $('weekly-tab').setAttribute('aria-pressed',String(weekly));
        paint();
      };
      pilot?.bind(card);
      $('weekly-tab').onclick=()=>tab(true);
      $('stock-tab').onclick=()=>tab(false);
      $('tc-start').onclick=start;
      $('tc-reset').onclick=()=>{if(!run){session=null;notice='Orçamento reiniciado.';save();paint();}};
      $('tc-save').onclick=()=>{
        if(loading||!key)return;
        const next={};
        for(const [k] of controls){
          const input=$('tc-'+k);
          input.required=true;
          if(!input.reportValidity())return;
          next[k]=input.valueAsNumber;
        }
        config=TopCatch.settings(next);save();paint();
        $('tc-saved').textContent='Aplicados';
      };
      fields();paint();
    }
    function paint(){
      if(!card||card.hidden||$('weekly').hidden)return;
      const now=Date.now();
      const plan=run?TopCatch.plan({session,config,stock,list,rank,catalog,status,now}):null;
      const valid=rank?.week===session?.week && rank && now-rank.at<=120000;
      const text=(id,value)=>{const el=$('tc-'+id);const s=String(value??'—');if(el.textContent!==s)el.textContent=s;};
      text('me',list?.score);text('cut',valid?rank.cut:null);text('goal',plan?.goal);
      text('gap',plan?.gap!=null?(plan.gap?'Faltam '+plan.gap+' espécies':'Meta atingida')+
        (valid&&rank.position?' · '+rank.position+'º no ranking':''):'Semana até sábado · 23h59 BRT');
      text('time',rank?'Ranking lido há '+Math.max(0,Math.floor((now-rank.at)/1000))+' s'+(valid?'':' · conferir atualização'):
        'Leitura opcional · nenhuma bola será lançada');
      text('start',run?'Pausar simulação':session?'Retomar simulação':'Simular rota');
      $('tc-start').disabled=!run&&(loading||!key||stock===null);
      $('tc-reset').hidden=run||!session;
      $('tc-action').textContent=notice||(!run?'Planeje sua rota para o Top 100.':!connected?
        'Aguardando o jogo e o catálogo de hunts.':plan.reason||plan.suggestion);
      const budget=plan?.budget??Math.max(0,Math.min(config.limit-(session?.spent||0),(stock??0)-config.reserve));
      text('budget',stock==null?'Aguardando estoque.':'Até '+budget+' Ultra · reserva '+config.reserve+' · '+(session?.spent||0)+' usadas na sessão');
      const rows=plan?.rows||[];
      text('forecast',rows.length?'Média de '+plan.expected.toLocaleString('pt-BR',{maximumFractionDigits:2})+
        ' pts · '+pct(plan.reach)+' de alcançar a meta nesta rota':'');
      const table=$('tc-route');
      table.hidden=!rows.length;
      const preview=rows.slice(0,Math.min(5,plan?.gap||0));
      const tag=JSON.stringify(preview);
      if(tag!==lastPaint){
        const body=table.querySelector('tbody');body.replaceChildren();
        for(const r of preview){
          const tr=body.insertRow();
          const th=document.createElement('th');th.scope='row';th.textContent=r.name;tr.append(th);
          tr.insertCell().textContent='≤ '+r.cap;
          tr.insertCell().textContent=pct(r.probability);
        }
        lastPaint=tag;
      }
      text('basis',rows.length?(plan.measured?'Por tempo de abate observado':'Por chance estimada por Ultra')+
        ' · '+rows.length+' alvos elegíveis · sem bônus.':'');
      pilot?.paint();
    }
    return {account,bind,tick};
  }
  return {markup,css,create};
})();