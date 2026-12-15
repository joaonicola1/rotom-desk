'use strict';

globalThis.RotomFarmPanel=(()=>{
  const F=RotomFarm;
  const duration=ms=>Math.floor(ms/60000)+' min '+String(Math.floor(ms/1000)%60).padStart(2,'0')+' s';
  const label=r=>r.name+(r.level?' · Nv. '+r.level:'');
  const amount=(n,one,many=one+'s')=>n.toLocaleString('pt-BR')+' '+(n===1?one:many);
  const conditions=r=>(r.incomplete?'Custos incompletos · ':'')+F.bikes[r.bike]+' · '+(!r.bonus?'Sem evento':
    'Evento · XP '+r.bonus.slice(0,2).map(n=>'+'+n+'%').join(' / ')+' · farm +'+r.bonus[2]+'%');
  function create({db,esc,fmt,time,history,badge}){
    const account=RotomBuyDOM.account;
    const progress=RotomProgressPanel.create({esc,fmt,time,badge});
    let minutes=[];
    const track=F.track((r,d)=>{minutes=F.recordMinute(minutes,r,d);progress.sample(r,d);},progress.kill);
    let nick='',book,gen=0,selected='',active='',last=0,root,error='',sales=null,reading=false;
    const $=id=>root.querySelector('#fm-'+id);
    const visible=()=>root?.isConnected&&!root.closest('.hidden');
    const reset=()=>{track.stop();progress.stop();active='';last=0;};
    const save=(interval=false)=>{
      const g=gen;
      const update={[F.key(nick)]:book,[RotomProgress.key(nick)]:progress.data()};
      if(interval&&minutes.length)update[F.hourKey(nick,minutes[0].at)]=minutes;
      db.set(update).catch(()=>{if(gen===g)error='Erro ao gravar o histórico local.';});
    };
    async function sync(){
      const name=account();
      if(name===nick)return;
      const g=++gen;
      progress.reset(g>1);
      reset();nick=name;selected='';book=null;minutes=[];error='';sales=null;reading=false;draw();
      if(!nick)return;
      try{
        const key=F.key(nick),bucket=F.hourKey(nick,Date.now()),local=RotomProgress.key(nick),wallet=RotomAccount.key(nick);
        const data=await db.get([key,bucket,local,wallet]);
        if(g!==gen||nick!==account())return;
        if(!data[local]&&!data[key]?.paused&&data[key]?.entries?.length){
          const now=Date.now(),trainer=nick;
          const hours=await db.get(F.hourKeys(trainer,now-86400000,now));
          if(g!==gen||trainer!==account())return;
          data[local]={gaps:RotomProgress.gaps(hours,trainer,now)};
        }
        book=F.load(data[key],Date.now());
        progress.load(data[local],data[wallet],Date.now());
        minutes=data[bucket]||[];
      }catch{if(g===gen)error='Não foi possível ler o histórico local.';}
      draw();
    }
    function receive(e){
      if(account()!==nick){void sync();return;}
      if(!book||book.paused||!nick)return;
      if(!e.detail||e.detail.length>32000||RotomSniperDOM.taken()){reset();return;}
      try{
        const r=JSON.parse(e.detail);
        if(!r){reset();return;}
        const now=Date.now();
        if(track.read(book,r,nick,now)){
          active=F.tag(r);last=now;save(true);draw();
        }
      }catch{reset();}
    }
    window.addEventListener('feira-lab:farm',receive);
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area!=='local'||!book||!nick)return;
      const wallet=changes[RotomAccount.key(nick)];
      if(wallet)progress.balances(wallet.newValue?.balances||[]);
    });
    window.addEventListener('feira-lab:bridge-status',e=>{
      try{
        const state=JSON.parse(e.detail).state;
        if(['connecting','error','disconnected'].includes(state)){reset();progress.connection(true);}
        if(state==='ready')progress.connection(false);
      }catch{reset();}
    });
    window.addEventListener('pagehide',reset);
    function tick(){
      if(account()!==nick){void sync();return;}
      if(!book)return;
      if(last&&(Date.now()-last>90000||RotomSniperDOM.taken()))reset();
      const changed=progress.check(book,Date.now());
      if(changed)save();
      if(visible()&&(changed||!active))draw();
    }
    void sync();setInterval(tick,3000);
    const metric=(r,k)=>F.rate(r,k)===null?'—':fmt(F.rate(r,k));
    function summary(){
      if(!book||nick!==account())return 'Medir as hunts deste treinador';
      const r=book.entries[0];
      return progress.highlight()||(book.paused?'Medição pausada':!active||!r?'Aguardando abates':r.name+' · '+metric(r,'kills')+' abates/h');
    }
    async function prices(){
      if(!book||reading||account()!==nick||!visible())return;
      const g=gen;reading=true;$('prices').disabled=true;$('prices').textContent='Consultando…';
      try{
        const list=await history();
        if(g===gen&&account()===nick)sales=list.filter(r=>r.kind==='item'||r.kind==='pokemon');
      }catch{if(g===gen)sales=false;}
      finally{if(g===gen){reading=false;draw();}}
    }
    function draw(){
      if(!visible())return;
      const ready=!!book&&account()===nick,rows=ready?F.totals(book.entries,Date.now()):[];
      const r=rows.find(x=>F.tag(x)===selected)||rows[0];
      $('status').textContent=error||(!ready?'Aguardando treinador':book.paused?'Medição pausada':
        active&&Date.now()-last<=90000?'Medindo · '+nick:'Aguardando dois abates na mesma hunt');
      $('pause').disabled=!ready;$('pause').textContent=book?.paused?'Retomar':'Pausar';
      $('data').hidden=!r;
      progress.draw(r?book:null,active,Date.now());
      if(!r)return;
      const opts='<option value="">Última hunt medida</option>'+rows.map(x=>
        `<option value="${esc(F.tag(x))}">${esc(label(x)+' · '+conditions(x))}</option>`).join('');
      if($('hunt').dataset.items!==opts){$('hunt').innerHTML=opts;$('hunt').dataset.items=opts;}
      if(!rows.some(x=>F.tag(x)===selected))selected='';
      $('hunt').value=selected;$('goal').value=book.goal;
      $('name').textContent=label(r);
      $('context').textContent=conditions(r);
      $('time').textContent=duration(r.ms)+' · '+amount(r.kills,'abate')+' · '+time(r.at);
      $('stats').innerHTML=['net','kills','xp','mon'].map(k=>
        `<div><small>${F.goals[k]}/h</small><b>${metric(r,k)}</b></div>`).join('');
      $('money').textContent=fmt(r.gold)+' Coins brutos − '+fmt(r.cost)+' de consumo'+
        (r.unknown?' · '+fmt(r.unknown)+' usos sem preço. Líquido indisponível.':' = '+fmt(r.gold-r.cost)+' líquidos');
      $('used').textContent=[amount(r.bola,'bola'),amount(r.cura,'poção','poções'),amount(r.revive,'revive')].join(' · ');
      $('loot').textContent=amount(r.caught,'captura')+' · '+amount(r.shiny,'shiny capturado','shinies capturados')+' · '+amount(r.drops.reduce((a,b)=>a+b.qty,0),'drop');
      $('stored').textContent=amount(r.auto,'venda automática','vendas automáticas')+' · '+amount(r.kept.length,'ficha')+' para avaliar';
      $('prices').hidden=!r.drops.length&&!r.kept.length;$('prices').disabled=reading;
      $('prices').textContent=reading?'Consultando…':sales?'Atualizar revenda':'Estimar revenda';
      $('value').innerHTML=sales===false?'Histórico indisponível.':sales?F.value(r,sales,Date.now()).map(x=>{
        const refs=Object.entries(x.money).map(([c,v])=>fmt(v.net)+' '+c+' ('+fmt(v.count)+' vendas)'+
          (c==='Gemas'&&v.pension?' − '+fmt(v.pension)+' Coins de pensão':''));
        return `<small>${fmt(x.quantity)}× ${esc(x.name)} · ${refs.join(' ou ')||'Sem referência confiável'}</small>`;
      }).join(''):r.drops.map(x=>`<small>${fmt(x.qty)}× ${esc(x.name)}</small>`).join('');
      const balanced=F.optimize(rows,r);
      $('balanced').innerHTML=balanced.length?
        '<b>'+(balanced[0].score>balanced[1].score?'Equilíbrio · '+esc(balanced[0].row.name):'Empate no equilíbrio')+'</b>'+
        balanced.map(x=>`<div class="fm-row"><span>${esc(label(x.row))}<small>${fmt(x.rates.xp)} XP · ${fmt(x.rates.net)} Coins líquidos/h</small>
          <small>${x.rates.caught.toFixed(1)} capturas · ${x.rates.drops.toFixed(1)} drops/h</small></span><b>${x.score} pts</b></div>`).join(''):
        '<b>Equilíbrio</b><small>Compare duas hunts com custos completos, mesma bike e evento, 5 min e 20 abates cada.</small>';
      const {winner,ordered}=F.rank(rows,r,book.goal);
      $('pick').textContent=winner?'Melhor média observada · '+winner.name+' · '+metric(winner,book.goal)+'/h':
        !F.ready(r)?'Amostra inicial. Meça ao menos 5 min e 20 abates por hunt.':
        ordered.length<2?'Meça outra hunt com a mesma bike e o mesmo evento para comparar.':'Sem vantagem clara entre as hunts medidas.';
      const list=rows.filter(x=>F.context(x)===F.context(r));
      const ranked=[...ordered,...list.filter(x=>!ordered.includes(x))];
      $('rank').innerHTML=ranked.map(x=>`<div class="fm-row"><span>${esc(label(x))}
        <small>${duration(x.ms)} · ${amount(x.kills,'abate')}${F.ready(x)?'':' · parcial'}</small></span>
        <b>${metric(x,book.goal)}/h</b></div>`).join('');
      $('other').textContent=rows.length===list.length?'':(rows.length-list.length)+' medições em outras condições. Use o seletor de hunt para vê-las.';
    }
    function mount(host){
      root=document.createElement('section');root.id='rd-farm';host.replaceChildren(root);
      root.innerHTML=`<style>
        #rd-farm{font-size:12px;line-height:1.45;overflow-wrap:anywhere}
        #rd-farm small{display:block;color:#f2d9c6;margin:3px 0;font-size:11.5px}
        #rd-farm .fm-row{display:flex;justify-content:space-between;align-items:center;gap:4px;flex-wrap:wrap;margin:6px 0}
        #rd-farm .fm-row b,#fm-name{font-size:14px;color:#ffe29f}
        #rd-farm .fm-card{background:#2a1c28;border:1px solid #87525e;border-radius:8px;padding:10px;margin:8px 0}
        #rd-farm button{padding:6px 9px;font-size:12px}
        #rd-farm select{width:100%;font-size:12px}
        #fm-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin:8px 0}
        #fm-stats div{background:#482e3e;padding:6px 8px;border-radius:5px}
        #fm-stats b{color:#fff4db;font-size:15px}
        #fm-stats div:first-child b,#fm-loot,#fm-pick{color:#a4edc8}
        #fm-rank .fm-row{border-bottom:1px solid #794e59;padding-top:5px}
        @container (max-width:440px){
          #fm-data .rd-switch{grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr))}
          #fm-data .rd-switch button{flex-direction:row;font-size:12px;gap:6px}
        }
        #rd-farm [hidden]{display:none!important}
      </style>
      <div class="fm-row"><b>Hunt e rendimento</b><button id="fm-pause"></button></div>
      <small id="fm-status" role="status"></small>
      <div id="fm-data" hidden>
        <div data-switch></div>
        <div data-part="progress" id="fm-progress"></div>
        <select data-part="now compare loot" aria-label="Hunt e condições" id="fm-hunt"></select>
        <div class="fm-card" data-part="now"><b id="fm-name"></b><small id="fm-context"></small><small id="fm-time"></small>
          <div id="fm-stats"></div><small id="fm-money"></small><small id="fm-used"></small>
        </div>
        <div class="rd-group" data-part="loot"><b id="fm-loot"></b><small id="fm-stored"></small><div id="fm-value"></div><button id="fm-prices"></button></div>
        <div data-part="compare" class="rd-grid"><div class="fm-card" id="fm-balanced"></div>
        <div class="fm-card"><label>Comparar por<select id="fm-goal">${Object.entries(F.goals).map(([k,v])=>`<option value="${k}">${v} por hora</option>`).join('')}</select></label>
        <div id="fm-pick"></div><div id="fm-rank"></div><small id="fm-other"></small></div></div>
      </div>
      <details><summary>Como medimos</summary>
        <small>Equilíbrio dá peso igual a XP do treinador, Coins líquidos, capturas e quantidade de drops por hora. Cada média é dividida pelo maior valor absoluto do grupo. Métricas zeradas em todas as hunts ficam de fora. O preço dos drops não entra no cálculo.</small>
        <small>Até 7 dias de intervalos entre abates. Uma pausa de mais de 90 s, troca de hunt, bike ou evento inicia uma nova amostra. O primeiro abate marca o início. Outros bônus e mudanças no time podem afetar as médias.</small>
        <small>Consumo pelo preço de loja. Revenda separada do lucro da caça, com comissão e um dia de pensão para Pokémon. Até 24 fichas recentes por grupo com dados de avaliação. Auto-vendas ficam fora dessa projeção.</small>
      </details>`;
      PiTools.sections($('data'),'Farm',{progress:['Progresso','dex'],now:['Medição','grass'],compare:['Comparar','guia'],loot:['Drops','feira']});
      progress.mount($('progress'),draw);
      $('hunt').onchange=()=>{selected=$('hunt').value;draw();};
      $('goal').onchange=()=>{if(book&&account()===nick){book.goal=$('goal').value;save();draw();}};
      $('pause').onclick=()=>{if(book&&account()===nick){
        book.paused=!book.paused;reset();progress.data().last=0;progress.check(book,Date.now());save();draw();
      }};
      $('prices').onclick=prices;
      tick();draw();
    }
    return {mount,summary,highlight:progress.highlight};
  }
  return {create};
})();
