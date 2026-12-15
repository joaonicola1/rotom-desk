'use strict';

globalThis.RotomStrategyPanel=(()=>{
  const R=RotomStrategy,C=RotomCollection,T=RotomCompetition;
  const style=`
    #strategy{color:#fff3dd;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
    #strategy small{color:#e8cbbd;display:block;font-size:12px;line-height:1.5}
    #strategy header,#strategy .st-line{display:flex;align-items:center;justify-content:space-between;gap:6px}
    #strategy header b{font-size:16px}
    #strategy .st-line{margin-block:5px 2px;font-size:13px}
    #strategy .st-line strong{color:#ffda8d;text-align:right}
    #strategy .st-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
    #strategy .st-card,#strategy details{border:1px solid #86515e;background:#382632;border-radius:8px;padding:9px;margin:7px 0}
    #strategy .st-grid .st-card{margin:0}
    #strategy .st-card b{display:block;color:#ffdf95;font-size:16px}
    #strategy .st-grid .st-card:first-child{background:#213f3d;border-color:#4c8371}
    #strategy .st-grid .st-card:first-child b,#strategy .st-ok{color:#a8f3cf}
    #strategy .st-warn{color:#ffcc89}
    #strategy details summary{font-size:13px;cursor:pointer}
    #strategy input,#strategy select,#strategy button{font-size:13px}
    #strategy input,#strategy select{box-sizing:border-box;max-width:100%;min-width:0;color-scheme:dark}
    #strategy [hidden]{display:none!important}
    #strategy #st-run{width:100%;margin-block:6px}
    #strategy #st-message{margin:4px 0 8px}
    #strategy #st-sim{border-color:#8a7960}
    #strategy .st-meta{margin:8px 0 3px;color:#f6c899}
  `;
  function create({db,find,matrix,readMarket,esc,fmt}){
    const hour=3600000,minute=60000;
    const trainer=()=>RotomSniperDOM.taken()?'':RotomBuyDOM.account();
    const num=n=>Number.isFinite(n)?fmt(n):'—';
    const date=at=>at?new Date(at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',
      month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'sem leitura';
    const minuteField=at=>new Date(at-3*hour).toISOString().slice(0,16);
    const parse=value=>value?Date.parse(value+':00-03:00'):NaN;
    const duration=ms=>Math.floor(ms/hour)+' h '+Math.floor(ms%hour/minute)+' min '+Math.floor(ms%minute/1000)+' s';
    const note=(s,color='')=>`<small class="${color}">${esc(s)}</small>`;
    const row=(a,b)=>`<div class="st-line"><span>${esc(a)}</span><strong>${esc(b)}</strong></div>`;
    const card=(name,value)=>`<div class="st-card">${note(name)}<b>${esc(value)}</b></div>`;
    const detail=(id,title,body)=>`<details id="st-${id}"><summary>${esc(title)}</summary>${body}</details>`;
    const roster=team=>team.map(p=>p.name+' '+num(p.level)).join(' · ');
    let root,owner='',seq=0,timer;
    const $=id=>root.querySelector('#st-'+id);
    const live=gen=>root?.isConnected&&owner&&owner===trainer()&&gen===seq;
    function range(now){
      const choice=$('period').value;
      if(choice==='custom')return R.period(now,parse($('from').value),parse($('to').value));
      if(choice==='yesterday')return R.period(now,R.midnight(now)-24*hour,R.midnight(now));
      return R.period(now,choice==='today'?undefined:Math.floor(now/minute)*minute-Number(choice)*hour);
    }
    function summary(view){
      const {farm:f,teams:t,collection:c,opportunities:o,sniper:s,tips}=view;
      const active=Array.from($('result').querySelectorAll('details[open]'),d=>d.id);
      const plans=c.rows.filter(p=>p.role==='project');
      const named=p=>p.name+' Nv. '+num(p.level)+' · IV '+num(p.iv);
      const stats=f.ms?
        `<div class="st-grid">${card('Coins líquidos',num(f.net))}${card('XP do treinador',num(f.trainerXp))}
          ${card('XP do Pokémon',num(f.pokemonXp))}${card('Capturas',num(f.catches))}</div>`+
        note(duration(f.ms)+' medidos · '+num(f.kills)+' abates')+
        (f.unpriced?note(num(f.unpriced)+' usos sem preço. Líquido indisponível.','st-warn'):''):
        note('Sem abates medidos no período. A série por minuto começa na v2.7.','st-warn');
      $('result').innerHTML='<div data-switch></div><div data-part="farm">'+stats+
        detail('breakdown','Farm por hunt',row('Coins brutos',num(f.gross))+row('Consumo conhecido',num(f.cost))+
          row('Coins líquidos/h',num(f.netHour))+row('Shiny · Auto Venda',num(f.shiny)+' · '+num(f.autoSold))+
          f.hunts.map(r=>row(r.name+' · Nv. '+num(r.level),num(r.net)+' Coins')+
          note(r.bike+' · '+(r.bonus?'evento '+r.bonus.join('/')+'%':'sem evento')+' · '+num(r.kills)+' abates · '+duration(r.ms))).join('')+
          note(f.drops.map(d=>num(d.qty)+'× '+d.name).join(' · ')||'Sem drops registrados.')+
          note('Intervalos atribuídos ao minuto do abate final. Pausas e períodos sem leitura ficam fora da medição.'))+
        '</div><div data-part="team">'+detail('pvp',!t.fetchedAt&&!t.wins&&!t.losses?'PvP · sem leitura':'PvP · '+num(t.wins)+'V / '+num(t.losses)+'D · '+num(t.pr)+' PR',
          note('Partidas observadas · '+date(t.fetchedAt)+' · '+num(t.unassigned)+' sem equipe atribuída. Formações estimadas entre leituras.')+
          (t.partial?note('Coleta parcial neste período.','st-warn'):'')+
          t.formations.map((v,i)=>row(i?'Formação '+(i+1):'Mais vitórias',num(v.wins)+'V · '+num(v.losses)+'D · '+v.rate+'%')+
            note(roster(v.team))).join(''))+
        '</div><div data-part="market">'+detail('missed','Oportunidades passadas · '+o.length,
          note('Ordenadas por ganho estimado. Aviso antigo não confirma venda. O histórico é limitado aos últimos 40 avisos e 20 tentativas.')+
          o.slice(0,8).map(r=>row(r.name+' · '+num(r.price)+' '+r.currency,r.gain==null?'Sem estimativa':'+'+r.gain+'%')+
          note(r.status+' · vaga de '+r.slot+' · '+date(r.at))).join(''))+
        note('Estado atual · '+date(view.at),'st-meta')+
        `<div class="st-card">${row('Sniper',!s.enabled?'Desligado':s.armed?'Uma compra autorizada':'Só avisos')}
        ${s.units.map(u=>note(u.currency+' · '+u.status+' · '+date(u.lastAuto),u.status==='Recebendo fichas'?'st-ok':'st-warn')).join('')}
        ${note('Sinal · '+date(s.at)+' · Coleta '+(s.collecting===null?'sem confirmação':s.collecting?'ligada':'pausada'))}</div>`+
        '</div><div data-part="team">'+detail('boards','Formações e torneios · '+t.boards.length,t.boards.map(b=>
          row(b.label+(b.edition?' #'+b.edition:''),num(b.power)+' de poder')+
          note(roster(b.team)||'Equipe incompleta')+(b.planned.length?note('Plano local · '+roster(b.planned)):'')+
          (b.edition?note('Posição '+num(b.seed)+' de '+num(b.count)+' · Lutas '+date(b.start)+(b.lock?' · Trava '+date(b.lock):'')):'')+
          note('Leitura · '+date(b.at),b.stale?'st-warn':'')).join('')||note('Abra a equipe de PvP e as inscrições no jogo.'))+
        detail('boxes','Coleção e equipe · '+c.total+' fichas',Object.entries(c.counts).filter(([,n])=>n)
          .map(([k,n])=>row(C.roles[k],num(n))).join('')+plans.slice(0,6).map(p=>note(named(p))).join('')+
          note('Confira fichas e reservas no Gestor de coleção. Nenhuma venda automática.'))+
        '</div>'+(tips.length?`<div class="st-card"><strong>Para conferir</strong>${tips.map(s=>note(s)).join('')}</div>`:'');
      PiTools.sections($('result'),'Relatório',{farm:['Farm','grass'],team:['Time','pvp'],market:['Sniper','radar']});
      for(const id of active){const item=root.querySelector('#'+id);if(item)item.open=true;}
      $('sim').hidden=false;
    }
    async function load(simulate=false){
      const gen=++seq,now=Date.now(),windowRange=range(now);
      const inputs={mode:$('mode').value,currency:$('unit').value,limit:$('budget').valueAsNumber};
      $('options').textContent='';
      if(!windowRange){
        $('message').textContent='Verifique o início e o fim. Escolha um período nos últimos sete dias.';
        $('result').replaceChildren();$('sim').hidden=true;return;
      }
      if(!live(gen))return;
      $('message').textContent='Lendo dados locais…';
      try{
        const data=await db.get(R.keys(owner,now,windowRange));
        if(!live(gen))return;
        const view=R.report(data,owner,now,windowRange);
        summary(view);
        $('message').textContent=date(windowRange.from)+' → '+date(windowRange.to)+' · Brasília';
        if(!simulate)return;
        if(!Number.isSafeInteger(inputs.limit)||inputs.limit<1){$('options').textContent='Informe um valor inteiro positivo.';return;}
        $('options').textContent='Consultando o catálogo local…';
        const [offers,sales]=await readMarket();
        if(!live(gen))return;
        const result=R.invest(view,{offers,sales,moves:RotomMoves,find,matrix},inputs);
        $('options').innerHTML=(result.budget!=null?row('Teto efetivo',num(result.budget)+' '+inputs.currency):'')+
          note(result.reason)+result.options.map(h=>row(h.name+' · Nv. '+num(h.level),'+'+h.gain+'%')+
            note(num(h.price)+' '+inputs.currency+' · sai '+h.out+' · sobra '+num(h.balanceAfter))+
            note('P'+num(h.tier)+' · IV '+num(h.iv)+' · '+date(h.at))).join('');
      }catch{
        if(live(gen)){
          if(!simulate)$('result').replaceChildren();
          $(simulate?'options':'message').textContent='Leitura indisponível. Atualize e tente novamente.';
        }
      }
    }
    function mount(host){
      clearInterval(timer);seq++;owner=trainer();
      root=document.createElement('section');root.id='strategy';host.replaceChildren(root);
      root.innerHTML=`<style>${style}</style>
        <header><b>Resultados por período</b><button id="st-refresh">Atualizar</button></header>
        <label>Período<select id="st-period"><option value="today">Hoje</option><option value="yesterday">Ontem</option>
          <option value="1">Última hora</option><option value="8">Últimas 8 horas</option><option value="24">Últimas 24 horas</option>
          <option value="custom">Personalizado</option></select></label>
        <div id="st-custom" hidden><label>De · Brasília<input id="st-from" type="datetime-local"></label>
          <label>Até · Brasília<input id="st-to" type="datetime-local"></label></div>
        <small id="st-message" role="status"></small><div id="st-result"></div>
        <details id="st-sim" hidden><summary>Simular investimento</summary>
          <label>Formação<select id="st-mode">${Object.entries(T.modes).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
          <label>Moeda<select id="st-unit"><option>Coins</option><option>Gemas</option></select></label>
          <label>Orçamento<input id="st-budget" type="number" min="1" step="1" placeholder="Limite da simulação"></label>
          <button id="st-run">Comparar sem comprar</button>
          <small>Uma troca por vez, limitada ao saldo observado. Não altera os limites do sniper.</small>
          <div id="st-options" role="status"></div></details>`;
      $('from').value=minuteField(Date.now()-8*hour);$('to').value=minuteField(Date.now());
      $('period').onchange=()=>{$('custom').hidden=$('period').value!=='custom';void load();};
      $('refresh').onclick=$('from').onchange=$('to').onchange=()=>void load();
      $('run').onclick=()=>void load(true);
      for(const k of ['mode','unit','budget'])$(k).oninput=()=>{seq++;$('options').replaceChildren();};
      let refreshAt=Date.now()+30000;
      timer=setInterval(()=>{
        if(!root.isConnected){clearInterval(timer);return;}
        if(owner!==trainer()){
          seq++;root.textContent='Treinador mudou. Reabra o relatório.';clearInterval(timer);return;
        }
        if(Date.now()>=refreshAt&&!$('sim').open&&!document.hidden){
          refreshAt=Date.now()+30000;void load();
        }
      },500);
      if(owner)void load();else $('message').textContent='Aguardando o treinador. Reabra o relatório após conectar.';
    }
    return {mount};
  }
  return {create};
})();
