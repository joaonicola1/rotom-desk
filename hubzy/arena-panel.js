'use strict';
globalThis.RotomArenaPanel=(()=>{
  const A=RotomArena,T=RotomCompetition;
  const trainer=()=>RotomSniperDOM.taken()?'':RotomBuyDOM.account();
  function create({db,economy,find,matrix,esc,fmt,time,go}){
    const lab=A.engine({find,matrix,moves:RotomMoves});
    const change=n=>(n>0?'+':'')+fmt(n);
    const txt=s=>`<small>${esc(s)}</small>`;
    const pair=(s,t)=>`<div class="ar-line"><b>${esc(s)}</b><strong>${esc(t)}</strong></div>`;
    const coins=x=>x==null?'Pendente':fmt(x)+' Coins';
    const ratio=x=>x==null?'—':x.toLocaleString('pt-BR',{maximumFractionDigits:2});
    const rules={showdown:'Nível limitado a 150 · confira as restrições a melhorias.',
      amador:'Sem P5, shiny ou lendários.',mundial:'Use os poderes lidos para o Mundial.',pvp:'Poder ajustado ao PvP.'};
    async function read(nick){
      const k=A.key(nick);
      const [x,raw]=await Promise.all([economy.read(nick,false),db.get(k)]);
      if(!nick||nick!==trainer())throw Error();
      const matches=A.performance(raw[k],x.now);
      return {...x,matches,projects:lab.projects(x.view),boards:lab.advice(x,x.data[T.key(nick)])};
    }
    function competitions(x){
      return txt('Cada troca parte dos titulares atuais e preserva a cobertura e o número de atacantes à distância.')+
        (x.boards.length?'':txt('Abra o PvP e as inscrições no jogo para ler as formações.'))+
        '<div class="rd-grid">'+x.boards.map(({board:b,swap,options,available,reason})=>`<article>
          ${pair(b.label+(b.edition?' #'+b.edition:''),b.power?fmt(b.power)+' poder':'—')}
          ${txt(rules[b.mode])}
          ${b.seed?txt('Seed '+fmt(b.seed)+' de '+fmt(b.count)+(b.lock?' · trava em '+time(b.lock):' · início '+time(b.start))):''}
          ${b.inherited?txt('Usa a equipe ranqueada. Verifique o vínculo antes de mudar o PvP.'):''}
          ${swap?pair(A.replacement(swap.entry,swap.out),change(swap.delta))+txt('Priorize esta reserva. Custo de compra zero.'):
            available===false?txt('Abra o editor desta modalidade para ler os reservas.'):available?txt('Sem ganho seguro no banco lido.') :''}
          ${options.map(h=>pair(A.replacement(h,b.team.find(p=>p.name===h.out)),change(h.delta))+
            txt('Nv. '+fmt(h.level)+' · '+fmt(h.price)+' '+h.currency+' · +'+ratio(h.gain)+'% · '+time(h.at))).join('')}
          ${reason?txt(reason):''}</article>`).join('')+'</div>'+
        txt('Ofertas abertas há menos de 15 min, limitadas ao saldo e aos tetos disponíveis. O poder não prevê o vencedor.')+
        '<button id="ar-team">Abrir Montar time</button>';
    }
    function members(x){
      const sample=A.recent(trainer(),Date.now());
      if(!sample)return txt('Abra PvP mensal → Partidas e atualize esta tela. O detalhamento exige uma leitura completa na última hora.');
      const {players,count,at}=sample;
      const board=x.data[T.key(trainer())]?.pvp;
      const cells=board?.cells;
      const aligned=board?.benchAt<=x.now&&x.now-board.benchAt<86400000&&Array.isArray(cells)&&cells.length===5&&
        new Set(cells.map(c=>c.cell)).size===5&&players.every(p=>cells.some(c=>c.name===p.name));
      const total=players.reduce((sum,p)=>sum+p.damage,0);
      return txt('Último quinteto com dados completos · '+count+(count===1?' partida':' partidas')+' · consulta de '+time(at))+
        '<article>'+[...players].sort((a,b)=>b.damage-a.damage).map(p=>{
          const share=total?100*p.damage/total:null;
          return `<div class="ar-member">
            ${pair(p.name,share===null?'Sem dano':ratio(Math.round(share*10)/10)+'% do dano')}
            ${total?`<progress max="${total}" value="${p.damage}" aria-label="Dano de ${esc(p.name)}"></progress>`:''}
            ${txt(fmt(p.taken)+' de dano recebido · '+p.kos+' '+(p.kos===1?'abate':'abates')+' · sobreviveu '+p.alive+'/'+count)}
          </div>`;
        }).join('')+'</article>'+
        (aligned?'<details><summary>Casas na última leitura</summary>'+
          txt(time(board.benchAt)+' · Posições do editor. As partidas agrupam as espécies em qualquer posição.')+
          [...cells].sort((a,b)=>a.cell-b.cell).map(c=>pair('Casa '+fmt(c.cell),c.name)).join('')+'</details>':'');
    }
    function matches(x){
      const h=x.matches,teams=x.view.teams;
      const count=(n,label)=>fmt(n)+' '+label+(n===1?'':'s');
      const formations=h.formations.length?h.formations:teams.formations;
      const rate=(wins,total)=>total?ratio(Math.round(1000*wins/total)/10)+'%':'—';
      return `<article class="ar-main">${pair('PvP observado · 7 dias',rate(h.matches-h.losses,h.matches))}
        ${txt(count(h.matches-h.losses,'vitória')+' · '+count(h.losses,'derrota')+' · '+count(h.matches,'partida'))}</article>`+
        txt('Amostra parcial do Tracker. Abra as partidas no PvP mensal para atualizar o histórico.')+
        '<div data-switch></div><div data-part="lineups"><h3>Formações</h3>' +txt(h.formations.length?'Mesmas cinco espécies, em qualquer posição e com qualquer exemplar.':
          'Nenhum quinteto confirmado. As estimativas de hoje usam as leituras do time.')+
        formations.map(f=>`<article>${pair(f.wins+' V · '+f.losses+' D',rate(f.wins,f.wins+f.losses)+' · '+change(f.pr)+' PR')}
          ${txt(f.team.map(p=>p.name||p).join(' · '))}</article>`).join('')+
        '</div><div data-part="roles"><h3>Desempenho individual</h3>'+members(x)+
        '</div><div data-part="losses"><h3>Adversários nas derrotas</h3>'+txt('Seu retrospecto contra cada rival.')+
        (h.opponents.slice(0,10).map(o=>pair(o.name,o.wins+' V · '+o.losses+' D')).join('')||txt('Sem adversários observados.'))+
        '<h3>Dano recebido nas derrotas</h3>'+txt(h.known+' de '+h.losses+' derrotas com golpes conhecidos. O tipo do golpe sozinho não explica o resultado.')+
        h.damage.map(d=>pair(d.name,fmt(d.damage)+' · '+d.count+' partidas')).join('')+'</div>';
    }
    function simulator(x,body,$){
      const rows=x.view.collection.rows.filter(p=>lab.simulate(p));
      if(!rows.length){
        body.innerHTML=txt('Atualize a equipe, a Coleção e o Depot para ler fichas com nível, potência, qualidade e IV total.')+
          '<button id="ar-collection">Abrir Gestor de coleção</button>';
        $('collection').onclick=()=>go('collection');return;
      }
      const input=(name,id,n,max)=>`<label>${name}<input type="number" min="0" max="${max}" id="ar-${id}" value="${n}"></label>`;
      body.innerHTML=`<div class="rd-grid"><div><label>Exemplar<select id="ar-pick">${rows.map((p,i)=>`<option value="${i}">${esc(p.name)} · Nv. ${fmt(p.level)} · P${p.power} · IV ${p.iv} · ${esc(p.source)}</option>`).join('')}</select></label>
        <div class="ar-grid"><label>Destino<select id="ar-target"></select></label>
        <label>Objetivo<select id="ar-goal"><option value="pvp">PvP</option><option value="pve">Farm</option></select></label></div>
        <label id="ar-pay">Pedra e outros custos da evolução em Coins<input type="number" id="ar-cost" min="0" placeholder="Informe o custo total"></label>
        <details><summary>Refinamento por atributo</summary>
          <div class="ar-attrs"><small>Atributo</small><small>Atual</small><small>Adicionar</small>
            ${A.stats.slice(0,5).map((s,i)=>`<b>${s}</b>${input('', 'base'+i,0,9999)}${input('', 'add'+i,0,9999)}`).join('')}</div></details>
        <details><summary>Conferir IVs individuais</summary>
          <div class="ar-grid">${A.stats.map((s,i)=>input(s,'iv'+i,0,32)).join('')}</div></details>
        </div><div id="ar-result" role="status"></div></div>
        ${txt('Projeção com mesmo nível, potência e qualidade. Verifique no jogo a rota, requisitos, outros bônus e IVs. Nenhum recurso é usado.')}`;
      const card=()=>rows[+$('pick').value];
      const select=()=>{
        const p=card(),names=[...lab.paths(p),p.name];
        $('target').replaceChildren(...names.map(n=>new Option(n===p.name?'Só refinar':n,n)));
        $('cost').value='';
        A.distribute(p.iv).forEach((n,i)=>{$('iv'+i).value=n;});
        for(let i=0;i<5;i++)$('base'+i).value=$('add'+i).value=0;
      };
      const draw=()=>{
        const p=card(),target=$('target').value,goal=$('goal').value;
        $('pay').hidden=target===p.name;
        const read=(field,n=5)=>Array.from({length:n},(_,i)=>$(field+i).valueAsNumber);
        const ivs=read('iv',6),expense=target===p.name||$('cost').value===''?null:$('cost').valueAsNumber;
        const h=lab.simulate(p,{target,ivs,expense,base:read('base'),add:read('add')});
        const output=$('result');
        if(!h){output.textContent='Confira os valores inteiros e a soma dos IVs de 1 a 32. Total esperado · '+fmt(p.iv);return;}
        const best=lab.compare(h,x,goal);
        output.innerHTML=`<article class="ar-main">${pair('PvP · '+fmt(h.before.pvp)+' → '+fmt(h.after.pvp),change(h.pvp.delta))}
          ${pair('Farm · '+fmt(h.before.pve)+' → '+fmt(h.after.pve),change(h.pve.delta))}
          ${txt(ivs.every((v,i)=>v===A.distribute(p.iv)[i])?'IVs distribuídos por estimativa.':'IVs ajustados manualmente.')}
          ${pair('Custo de refino',coins(h.refino))}${pair('Custo total',coins(h.total))}
          ${txt(h[goal].delta<=0?'Sem ganho no objetivo selecionado.':h.total==null?'Informe o custo da evolução para comparar.':
            ratio(h[goal].perPoint)+' Coins por ponto de poder no objetivo.')}</article>
          <h3>Comprar pronto</h3>${best?pair(target+' · Nv. '+fmt(best.level),coins(best.price))+
          txt(fmt(best.power)+' poder · '+ratio(best.perPoint)+' Coins/ponto · '+time(best.at))+
          (h.total==null?'':txt(h.total===best.price?'Mesmo desembolso.':(h.total<best.price?'Melhorar':'Comprar pronto')+
            ' poupa '+coins(Math.abs(h.total-best.price))+' para alcançar o alvo.')):txt('Sem ficha aberta e acessível com poder equivalente ou maior. Confira o saldo e a coleta das últimas ofertas.')}
          ${txt('Compara o desembolso em Coins nos últimos 15 min. Sem descontar a venda do atual.')}`;
      };
      const first=x.projects[0];
      if(first)$('pick').value=rows.indexOf(first.p);
      select();if(first)$('target').value=first.target;
      body.oninput=e=>{
        if(e.target===$('pick'))select();
        if(e.target===$('target'))$('cost').value='';
        draw();
      };
      draw();
    }
    function mount(host,initial='sim'){
      const nick=trainer(),root=document.createElement('section');
      root.id='arena';host.replaceChildren(root);
      const $=id=>root.querySelector('#ar-'+id);
      let mode=initial,x;
      const live=()=>root.isConnected&&nick&&nick===trainer();
      root.innerHTML=`<style>
        #arena{color:#fff0d9;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
        #arena small{display:block;font-size:12px;color:#f1cebc;line-height:1.45;margin:4px 0}
        #arena nav,#arena .ar-attrs,#arena .ar-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:center;gap:4px}
        #arena .ar-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
        #arena button,#arena input,#arena select{min-width:0;padding:6px 3px;font-size:12px}
        #arena nav button[aria-pressed=true]{background:#fcda90;color:#361926;text-shadow:none}
        #arena article{padding:9px;border-radius:8px;background:#432b38;border:1px solid #845461;margin:6px 0}
        #arena .ar-line{display:flex;justify-content:space-between;align-items:center;gap:5px;font-size:13px;margin:5px 0}
        #arena strong{color:#ffda88;text-align:right}
        #arena .ar-member+.ar-member{border-top:1px solid var(--edge);margin-top:9px;padding-top:4px}
        #arena progress{margin:5px 0;height:7px}
        #arena .ar-main{background:#203d3a;border-color:#4b7d75}
        #arena .ar-main strong{color:#aaf5d6}
        #arena summary{font-size:13px;cursor:pointer}
        #arena [hidden]{display:none}</style>
        <div class="ar-line"><b>Evolução e competição</b><button id="ar-reload">Atualizar</button></div>
        <nav><button data-tab="sim">Simulador</button><button data-tab="matches">Partidas</button><button data-tab="events">Torneios</button></nav>
        <small id="ar-time" role="status">Lendo fichas…</small><div id="ar-body"></div>`;
      function draw(){
        if(!x||!live())return;
        for(const b of root.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===mode));
        const body=$('body');body.oninput=null;
        if(mode==='sim')simulator(x,body,$);
        if(mode==='matches'){
          body.innerHTML=matches(x);
          PiTools.sections(body,'Análise PvP',{lineups:['Quintetos','pvp'],roles:['Individual','bolas'],losses:['Derrotas','radar']});
        }
        if(mode==='events'){body.innerHTML=competitions(x);$('team').onclick=()=>go('team');}
      }
      for(const b of root.querySelectorAll('[data-tab]'))b.onclick=()=>{mode=b.dataset.tab;draw();};
      $('reload').onclick=()=>mount(host,mode);
      read(nick).then(result=>{
        if(!live())return;
        x=result;$('time').textContent='Leitura local · '+time(x.now);draw();
      }).catch(()=>{if(live())$('time').textContent='Leitura indisponível. Atualize os dados no Guia.';});
      const timer=setInterval(()=>{
        if(!live()){clearInterval(timer);root.textContent='Treinador mudou. Reabra o painel.';}
      },500);
    }
    return {mount,read};
  }
  return {create};
})();
