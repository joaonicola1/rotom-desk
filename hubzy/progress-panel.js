'use strict';

globalThis.RotomProgressPanel=(()=>{
  const P=RotomProgress,F=RotomFarm;
  const hour=3600000;
  const compact=n=>n.toLocaleString('pt-BR',{notation:'compact',maximumFractionDigits:1});
  const dayLabel=day=>new Date(day*24*hour).toLocaleDateString('pt-BR',{timeZone:'UTC',day:'2-digit',month:'2-digit'});
  const clock=at=>new Date(at).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'});
  function create({esc,fmt,time,badge}){
    const reader=RotomProgressRead.create();
    let state,balances=[],offline=false,notice='',previous='',ctx='',target;
    let host;
    function reset(switched){
      state=null;balances=[];previous=ctx='';target=null;offline=false;
      reader.reset(switched);
      if(notice){notice='';badge();}
    }
    function load(data,history,now){
      state=P.load(data,now);
      balances=history?.balances||[];
    }
    function stop(){previous=ctx='';}
    function sample(r,d){
      if(previous===ctx)P.measure(state,r,d,ctx);
    }
    function kill(r){
      const currentActor=reader.actor();
      previous=ctx;
      ctx=P.context(state,r,currentActor,reader.bonus());
      P.signal(state,r.at,currentActor);
      offline=false;
    }
    function warning(book,now){
      const status=P.status(state,now,{paused:book.paused,taken:RotomSniperDOM.taken(),offline});
      const timers=state.timers.filter(t=>t.end>now-24*hour).sort((a,b)=>a.end-b.end);
      const urgent=timers.find(t=>t.end-now<=hour);
      const warning=book.paused?'':status||(!urgent?'':urgent.end<=now?'Conferir '+urgent.name:urgent.name+' ≤ 1h');
      return {status,timers,warning};
    }
    function check(book,now){
      if(!state)return false;
      const changed=!book.paused&&!RotomSniperDOM.taken()&&reader.read(state,now);
      const {warning:next}=warning(book,now);
      if(next!==notice){notice=next;badge();}
      return changed;
    }
    function mount(root,draw){
      host=root;
      host.innerHTML=`<style>
        #fm-progress{font-variant-numeric:tabular-nums}
        #fm-progress h3{font-size:13px;color:var(--accent);margin:0}
        #fm-progress .pg-line{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px}
        #fm-progress strong{font-size:16px;color:var(--positive)}
        #fm-progress .pg-meter{height:9px;border:1px solid #996072;border-radius:6px;background:#190f19;margin:6px 0;overflow:hidden}
        #fm-progress .pg-meter div{height:100%;background:linear-gradient(#96f3c2,#38ae94);border-radius:6px}
        #fm-progress .pg-meter.xp div{background:linear-gradient(#98d9ff,#559cfa)}
        #fm-progress input{width:81px;min-width:0;font-weight:bold;color:var(--text);background:var(--deep);padding:5px;border-radius:5px;border:1px solid #a5717a}
        #fm-progress summary{cursor:pointer;color:var(--accent);font-weight:700}
        #fm-progress .pg-day{padding:7px 0;border-top:1px solid var(--edge)}
      </style>
      <div class="rd-info rd-real" id="pg-warning" role="status" hidden></div>
      <div class="rd-grid">
        <div class="fm-card">
          <div class="pg-line"><h3 id="pg-trainer"></h3><label>Meta <input id="pg-target" type="number" inputmode="numeric" max="80000" step="1" aria-label="Nível desejado do treinador"></label></div>
          <div id="pg-level"></div>
        </div>
        <div class="fm-card" id="pg-initial"></div>
      </div>
      <div class="rd-info" id="pg-pick"></div>
      <details class="rd-group"><summary id="pg-bonuses"></summary><div id="pg-timers"></div></details>
      <details class="rd-group"><summary>Histórico diário · Brasília</summary><div id="pg-days"></div></details>
      <details class="rd-group"><summary id="pg-intervals"></summary><div id="pg-gaps"></div></details>`;
      const input=host.querySelector('#pg-target');
      input.oninput=()=>{target=input.valueAsNumber;draw();};
      input.onchange=()=>{if(!input.value){target=null;draw();}};
    }
    const meter=(value,max,kind='')=>`<div class="pg-meter ${kind}" role="meter" aria-label="${kind?'XP no nível':'Abates para o Ao2'}" aria-valuemin="0" aria-valuenow="${Math.min(value,max)}" aria-valuemax="${max}"><div style="width:${Math.min(100,100*value/max)}%"></div></div>`;
    const line=(title,value)=>`<div class="pg-line"><span>${title}</span><b>${value}</b></div>`;
    function draw(book,active,now){
      if(!host)return;
      host.hidden=!book||!state;
      if(host.hidden)return;
      const $=id=>host.querySelector('#pg-'+id);
      const {status,timers,warning:message}=warning(book,now);
      $('warning').hidden=!message;
      $('warning').textContent=message+(status?' · Confira a sessão e o local da caça.':' · Reabra o bônus de XP no jogo.');
      const level=RotomSniperDOM.trainer(),partial=reader.xp(level);
      const a=state.initial,actor=reader.actor();
      const same=!!a&&a.id===actor?.id;
      const recent=book.entries[0];
      const live=active&&!status&&recent&&F.tag(recent)===active;
      const matching=live&&ctx===P.context(state,recent,actor,reader.bonus());
      const pick=P.suggest(state,matching?ctx:'',recent?.slug,now,actor);
      const measured=live&&pick.active;
      const source=measured||(live&&F.ready(recent)?recent:null);
      const rate=source?F.rate(source,'xp'):null;
      const speed=source?F.rate(source,'kills'):null;
      const next=target??(level?Math.ceil((level+1)/50)*50:null);
      const input=$('target');
      input.min=level+1;
      if(target==null)input.value=next||'';
      $('trainer').textContent=level?'Treinador · Nv. '+fmt(level):'Aguardando nível';
      const eta=P.forecast(level,partial,next,rate);
      const bar=partial!=null?meter(partial,P.xp(level+1)-P.xp(level),'xp'):'';
      const one=P.forecast(level,partial,level+1,rate);
      const when=f=>(f.exact?'≈ ':'até ')+P.elapsed(f.ms);
      $('level').innerHTML=bar+(!level?'':!P.xp(next)||next<=level?
        '<small>Escolha um nível maior que o atual, até 80.000.</small>':eta?
        `<div class="pg-line"><strong>${when(eta)}</strong><span>${compact(rate)} XP/h</span></div>
         <small>Próximo nível em ${when(one)} · ${measured?'Média comparável':'Média da hunt de hoje'}</small>
         <small>${eta.exact?'Horas de caça no ritmo atual.':'Sem XP parcial. Prazo desde o início do nível.'} Bônus podem mudar.</small>`:
        '<small>Previsão após 5 min e 20 abates em uma hunt ativa.</small>');
      const count=a?Math.min(P.goal,a.count+a.extra):0;
      $('initial').innerHTML='<h3>Ao2'+(a?' · '+esc(a.name):' do inicial')+'</h3>'+(!a?
        '<small>Com o inicial em campo, abra a ficha dele no jogo e aguarde a leitura de Habilidades do Inicial.</small>':
        meter(count,P.goal)+`<div class="pg-line"><strong>${a.extra?'≈ ':''}${fmt(count)} / 150.000</strong><span>${(count/1500).toLocaleString('pt-BR',{maximumFractionDigits:1})}%</span></div>
        <small>${a.count>=P.goal?'Ao2 confirmado na ficha.':count>=P.goal?'Confira o desbloqueio na ficha.':!same?'Contagem suspensa. Confira o inicial em campo.':
          'Faltam '+fmt(P.goal-count)+(speed?' · ≈ '+P.elapsed((P.goal-count)*hour/speed)+' de caça':'')}</small>
        <small>Ficha de ${time(a.at)} · ${fmt(a.count)} abates${a.extra?' + '+fmt(a.extra)+' estimados':''}. Reabra para atualizar.</small>`);
      const r=pick.winner,metric=pick.metric;
      $('pick').innerHTML=!live?'Aguardando a caça para comparar hunts.':!r?
        '<b>'+esc(recent.name)+' · '+(metric==='kills'?'Prioridade ao Ao2':'Prioridade ao XP')+'</b><br>'+
        (pick.rows.length>=2&&pick.active?'Empate nas condições atuais.':!matching||!ctx?
          'Confira o Pokémon em campo, a bicicleta e o bônus de XP.':
          'Compare duas hunts com o mesmo Pokémon, bike e bônus. Mínimo de 5 min e 20 abates por hunt.'):
        '<b>'+(r.slug===recent.slug?'Continuar em ':'Testar ')+esc(r.name)+' · Nv. '+fmt(r.level)+'</b><br>'+
        (metric==='kills'?'Mais abates para o Ao2':'Mais XP para o treinador')+' · '+fmt(F.rate(r,'kills'))+' abates/h · '+compact(F.rate(r,'xp'))+' XP/h';
      $('bonuses').textContent=timers.length?'Bônus de XP · '+timers[0].name+' '+(timers[0].end>now?'≈ '+P.elapsed(timers[0].end-now):'a conferir'):'Bônus de XP · Ler prazos';
      $('timers').innerHTML=timers.map(t=>line(t.name,t.end<=now?'Prazo estimado passou':'≈ '+P.elapsed(t.end-now))).join('')+
        '<small>Abra XP +% no jogo para atualizar os prazos visíveis. Aviso no Guia na última hora.</small>';
      const days=P.daily(book.entries,balances,now);
      $('days').innerHTML=days.map(d=>{
        const levels=d.levels;
        return `<div class="pg-day">${line(dayLabel(d.day),levels.length?'Nv. '+fmt(levels[0])+(levels.length>1?' → '+fmt(levels.at(-1)):''):'')}
          <small>${d.ms?P.elapsed(d.ms)+' · '+compact(d.xp)+' XP · '+compact(F.rate(d,'xp'))+' XP/h':'Sem intervalos medidos'}</small>
          ${d.ms?'<small>'+fmt(d.kills)+' abates · '+(d.net==null?'Consumo incompleto':compact(d.net)+' Coins líquidos')+'</small>':''}</div>`;
      }).join('')+'<small>Primeiro e último níveis observados por dia. Até sete dias de dados locais.</small>';
      $('intervals').textContent='Lacunas na medição · '+state.gaps.length;
      $('gaps').innerHTML='<small>Mais de 90 s entre leituras. Pode ser uma mudança de área, interrupção do jogo ou da medição.</small>'+
        state.gaps.map(g=>line(dayLabel(Math.floor((g.from-3*hour)/(24*hour)))+' · '+clock(g.from)+' → '+clock(g.to),P.elapsed(g.to-g.from))).join('');
    }
    return {mount,draw,load,reset,stop,sample,kill,check,
      balances:value=>{balances=value;},connection:value=>{offline=value;},data:()=>state,highlight:()=>notice};
  }
  return {create};
})();
