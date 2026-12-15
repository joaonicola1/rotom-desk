'use strict';

globalThis.RotomCompetitionPanel=(()=>{
  const C=RotomCompetition,A=RotomAccount,D=RotomBuyDOM,S=RotomSniperCore;
  const css=`
    #competition{font-variant-numeric:tabular-nums;color:#fff1dc;overflow-wrap:anywhere}
    #competition small{font-size:12px;line-height:1.45;color:#eacabc;display:block}
    #competition .cp-nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin:6px 0 10px}
    #competition .cp-nav button{padding:7px 3px;font-size:12px;color:#ffe3bc;background:#522d3a}
    #competition .cp-nav button[aria-pressed=true]{background:#ffda87;color:#351727;text-shadow:none}
    #competition .cp-nav button::before{display:none}
    #competition .cp-hero{border-radius:8px;background:#332231;padding:9px 10px;border:1px solid #8f5b67}
    #competition .cp-row{display:flex;align-items:baseline;justify-content:space-between;gap:6px;margin:4px 0}
    #competition .cp-row strong{color:#ffe09b;text-align:right}
    #competition .cp-power{font-size:18px}
    #competition .cp-good{color:#a2ecc6}
    #competition .cp-warning{color:#ffcb8f}
    #competition .cp-t{font-size:13px;line-height:1.42;margin:7px 0}
    #competition .cp-roster>div{border-bottom:1px solid #77485a;padding:3px 0}
    #competition .cp-roster b{font-size:13px}
    #competition select{font-size:13px}
    #competition .cp-list{padding:5px 0}
    #competition summary{cursor:pointer}
    #competition input[type=range]{padding:0;accent-color:#ffd576;box-shadow:none}
    #competition .cp-odds{padding:7px 9px;background:#3b2737;border-radius:7px}
    #competition .cp-row>span{min-width:0}
    #competition .cp-row strong{flex-shrink:0}
    #competition button{max-width:100%;white-space:normal}
  `;
  function create({db,esc,fmt,time,find,matrix,readMarket,openSniper}){
    let root,host,mode='pvp',owner='',epoch=0,lastError='',book={},loading=false;
    const $=id=>root?.querySelector('#cp-'+id);
    const pct=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:3})+'%';
    const row=(label,value)=>`<div class="cp-row"><span>${label}</span><strong>${value}</strong></div>`;
    const note=s=>`<small>${s}</small>`;
    const clock=at=>new Date(at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'});
    const live=()=>root?.isConnected&&owner===D.account()&&!RotomSniperDOM.taken();
    const personal=(nick,category)=>'rotom:lineup:v1:'+category+':'+encodeURIComponent(nick);
    function summary(){
      if(owner!==D.account())return '';
      return ['amador','showdown','mundial'].filter(k=>book[k]?.start>Date.now()).map(k=>C.modes[k]+' #'+book[k].edition).join(' · ');
    }
    const read=RotomCompetitionRead.observe({db,find,changed:error=>{
      lastError=error||'';
      if(live()&&mode!=='free')void load();else void refresh();
    }});
    async function refresh(){
      const nick=D.account();
      if(!nick)return;
      const key=C.key(nick);
      const next=await db.get(key).catch(()=>({}));
      if(nick===D.account()){owner=nick;book=next[key]||{};}
    }
    setInterval(()=>{
      if(owner===D.account())return;
      owner=D.account();book={};epoch++;mode='pvp';lastError='';
      if(root?.isConnected){$('detail').textContent='Aguardando o treinador…';void load();}
      else void refresh();
    },1500);
    void refresh();
    function mount(view){
      host=view;root=document.createElement('div');root.id='competition';
      host.prepend(root);
      root.innerHTML=`<style>${css}</style><div class="cp-nav" id="cp-nav"></div><div id="cp-detail"></div>`;
      owner=D.account();void load();
    }
    function nav(){
      const tabs={pvp:'PvP',amador:'Amador',showdown:'Showdown',...(book.mundial?{mundial:'Mundial'}:{}),free:'Elenco livre'};
      $('nav').innerHTML=Object.entries(tabs).map(([id,name])=>
        `<button id="cp-${id}" data-mode="${id}" aria-pressed="${id===mode}">${name}${book[id]?.start>Date.now()?' #'+Number(book[id].edition):''}</button>`).join('');
      for(const b of $('nav').querySelectorAll('button'))b.onclick=()=>{
        mode=b.dataset.mode;void load();
      };
      for(const child of host.children)if(child!==root)child.hidden=mode!=='free';
      // The original roster's sibling selector still controls the team preview.
      if(mode==='free')$('detail').replaceChildren();
    }
    function chances(event){
      const {count,seed}=event;
      const odds=C.chances(count,seed,.5);
      if(!odds)return note('Faltam inscrições ou posições válidas para simular a chave.');
      return `<h3>Chances no torneio</h3>
        <div class="cp-odds">
          <label for="cp-rate">Vitória por partida · hipótese de <b id="cp-value"></b></label>
          <input id="cp-rate" type="range" min="10" max="90" step="5" value="50">
          <div id="cp-forecast" aria-live="polite"></div>
          ${note('Cenário hipotético. A posição na chave e o poder não medem a chance real.')}
        </div>
        <details><summary>Como interpretar</summary>
        <p class="cp-t">${odds.bye?'Com a classificação observada, você passaria direto pela primeira rodada.':'Com a classificação observada, você jogaria a primeira rodada.'}
        A rota invicta precisaria de ${odds.rounds} vitórias, incluindo a final.</p>
        ${note('Simulação de eliminação dupla com final única, cruzamentos espelhados e a mesma chance por partida nas duas chaves. A chave oficial pode mudar. Não considera oponentes, casas, passivas ou mudanças de equipe.')}
        </details>`;
    }
    function simulate(event){
      if(!$('rate'))return;
      $('rate').oninput=()=>{
        const p=Number($('rate').value),odds=C.chances(event.count,event.seed,p/100);
        $('value').textContent=p+'%';
        $('forecast').innerHTML=row('Chegar à final',pct(100*odds.final))+row('Conquistar o título',odds.title<.00001?'&lt;0,001%':pct(100*odds.title));
      };
      $('rate').oninput();
    }
    function stats(snapshot,team){
      if(!snapshot||C.signature(snapshot.team.map(x=>({...x,power:x.pvp})))!==C.signature(team))return note('Sem partidas associadas a esta formação. Leia o PvP no Sniper.');
      const n=snapshot.wins+snapshot.losses;
      return `<h3>Partidas registradas</h3>${row(snapshot.wins+'V · '+snapshot.losses+'D · '+(snapshot.pr>0?'+':'')+snapshot.pr+' PR',n?pct(100*snapshot.wins/n):'—')}
        ${note('Nesta semana, desde a leitura da formação. Atribuição por horário, sujeita a lacunas. Não é uma previsão para torneios.')}`;
    }
    function totals(t){
      return `<div class="cp-row"><b class="cp-power">⚔ ${fmt(t.total)}</b><b>${t.ranged} à distância</b></div>`+
        row('Ataque · defesa',t.attack.length+'/18 · '+t.safe.length+'/18');
    }
    function roster(team,cells=[]){
      const positions=team.length===5&&cells.length===5&&team.every(t=>cells.some(c=>c.name===t.name));
      return `<div class="cp-roster">${team.map(t=>{
        const cell=positions?cells.find(c=>c.name===t.name).cell:null;
        const reach=RotomGuide.range(find(t.name));
        return row(`<b>${esc(t.name)}</b>${note((cell?'Casa '+Number(cell)+' · ':'')+'Nv. '+fmt(t.level)+(mode==='showdown'&&t.level>150?' → 150':'')+' · '+(reach===1?'Contato':'Alcance '+reach))}`,'⚔ '+fmt(t.power));
      }).join('')}</div>`;
    }
    function tournament(e,now){
      const expired=e.lock&&e.lock<=now;
      return `<div class="cp-hero">${row(C.modes[mode]+' #'+Number(e.edition),'Seed '+fmt(e.seed)+' / '+fmt(e.count))}
        ${note((e.provisional?'Classificação provisória':'Classificação observada')+(mode==='showdown'?' · PvP ranqueado':mode==='amador'?' · PR mensal':''))}
        <div class="cp-t">${e.lock?(expired?'Trava prevista para ':'Equipe trava em ')+clock(e.lock)+'<br>':''}Lutas · ${clock(e.start)} (Brasília)</div>
        ${note(e.inherited?'Usa o PvP ranqueado. Mudanças podem afetar esta inscrição.':'Verifique o tabuleiro específico no jogo.')}
        </div>
        ${mode==='showdown'?note('Nível máximo 150. Sem shiny, P5, lendários, míticos, Outland, Z-Move ou TM AoE.'):
          mode==='amador'?note('Sem shiny, P5 ou lendários.') :''}
        ${e.slots<5?'<p class="cp-warning">Atenção · '+e.slots+'/5 no tabuleiro. Confira os impedimentos no torneio.</p>':''}`;
    }
    function compare(team,profile){
      const div=$('market'),nick=owner,gen=epoch;
      const limits={Gemas:profile?.gemLimit||30,Coins:profile?.limit||60000000};
      div.innerHTML=`<details><summary>Testar reforços da Feira</summary>
        ${note('Usa os titulares lidos e a última hora do catálogo. Só mostra ganhos sem perder tipos cobertos nem reduzir o número de atacantes à distância.')}
        <label>Moeda<select id="cp-unit"><option>Gemas</option><option>Coins</option></select></label>
        <label>Teto desta simulação<input type="number" id="cp-limit" min="1" step="1" value="${Number(limits.Gemas)}"></label>
        <div class="buttons"><button id="cp-search">Comparar sem comprar</button></div>
        ${note('O limite e as autorizações do Sniper ficam intactos.')}
        <div id="cp-results" aria-live="polite"></div></details>`;
      const clean=()=>{$('results').replaceChildren();};
      $('unit').onchange=()=>{clean();$('limit').value=limits[$('unit').value];};
      $('limit').oninput=clean;
      $('search').onclick=async()=>{
        if(!live()||nick!==D.account()||gen!==epoch)return;
        const out=$('results'),currency=$('unit').value,limit=$('limit').valueAsNumber;
        const balance=D.balance(currency),level=RotomSniperDOM.trainer();
        if(!Number.isSafeInteger(limit)||limit<1){out.textContent='Informe um teto inteiro positivo.';return;}
        if(balance==null||!level){out.textContent='Aguardando o nível e o saldo no jogo.';return;}
        const button=$('search');
        button.disabled=true;out.textContent='Consultando fichas…';
        try{
          const [rows,sales]=await readMarket();
          if(!live()||gen!==epoch||limit!==$('limit').valueAsNumber||currency!==$('unit').value)return;
          const now=Date.now();
          const list=C.market(team,mode,rows,sales,{now,level,balance,limit,currency,find,matrix,moves:RotomMoves});
          out.innerHTML=list.length?list.slice(0,5).map(h=>`<div class="cp-list">
            ${row(esc(h.name)+' · P'+h.tier,fmt(h.price)+' '+currency)}
            ${note('Nv. '+fmt(h.level)+' · IV '+fmt(h.iv)+' · ⚔ '+fmt(h.power)+' estimado')}
            ${note('Sai '+esc(h.out)+' · +'+pct(100*h.delta/C.total(team))+' no time')}
            ${note('#'+esc(h.listingId)+' · '+time(h.at)+(now-h.at>=120000?' · reconfirmar':''))}</div>`).join(''):
            'Sem reforços compatíveis nas fichas avaliáveis.';
          out.insertAdjacentHTML('beforeend',note('Confira a oferta e as regras no jogo. Refino e fichas incompletas podem impedir o cálculo.'));
        }catch{out.textContent='Catálogo indisponível. Confira a coleta da Feira.';}
        finally{button.disabled=false;}
      };
    }
    function planner(team,bench,stored,tournamentId){
      const target=$('plan');
      const baseline=C.describe(team,find,matrix);
      const pool=[...new Map([...team,...bench].map(x=>[C.identity(x),x])).values()];
      const valid=stored?.scope===tournamentId&&stored.ids?.length===5?stored.ids.map(id=>pool.find(x=>C.identity(x)===id)):[];
      let draft=valid.length===5&&valid.every(Boolean)&&new Set(valid.map(x=>x.name)).size===5?valid:team;
      function paint(){
        const current=C.describe(draft,find,matrix),changed=C.signature(draft)!==C.signature(team);
        const all=C.swaps(draft,pool,find,matrix);
        const better=all.find(h=>h.better);
        const suggestion=better?esc(better.entry.name)+' por '+esc(better.out.name)+' · +'+fmt(better.delta)+' de poder sem perder cobertura ou alcance de equipe.':
          'Manter os cinco. Nenhuma troca individual observada aumenta o poder preservando cobertura e número de atacantes à distância.';
        target.innerHTML=`<h3>${changed?'Meu plano local':'Simular escalação'}</h3>
          ${changed?totals(current)+roster(draft)+row('Diferença na equipe',pct((current.total/baseline.total-1)*100)):''}
          ${note(suggestion)}
          <label>Trocar uma vaga<select id="cp-swap">${all.map((h,i)=>`<option value="${i}">${esc(h.entry.name)} Nv. ${fmt(h.entry.level)} por ${esc(h.out.name)} (${h.delta>0?'+':''}${fmt(h.delta)})</option>`).join('')}</select></label>
          <div id="cp-impact"></div>
          <div class="buttons"><button id="cp-save">Guardar no plano</button>${changed?'<button id="cp-clear">Desfazer plano</button>':''}</div>
          ${note('Só neste Guia. O jogo, as inscrições e o Sniper não mudam. Confira o exemplar e a casa no próprio tabuleiro.')}`;
        if(!all.length){target.textContent='Sem outras opções nesta leitura.';return;}
        const choice=()=>all[Number($('swap').value)];
        $('swap').onchange=()=>{
          const h=choice();
          $('impact').innerHTML=totals(h.after)+
            note('Poder da troca · '+pct(100*h.delta/current.total))+
            (h.lost.length?note('Perde ataque · '+esc(h.lost.join(', '))):'')+
            (h.unsafe.length?note('Perde defesa · '+esc(h.unsafe.join(', '))):'')+
            (h.after.ranged<current.ranged?note('Perde um atacante à distância.'):'');
        };
        $('swap').onchange();
        const save=async(next)=>{
          if(!live()||loading)return;
          loading=true;
          const key=personal(owner,mode),gen=epoch;
          try{
            if(next)await db.set({[key]:{scope:tournamentId,ids:next.map(C.identity)}});
            else await db.remove(key);
            if(live()&&gen===epoch){draft=next||team;paint();}
          }catch{if(live()&&gen===epoch)$('impact').textContent='Não foi possível salvar o plano.';}
          finally{loading=false;}
        };
        $('save').onclick=()=>save(choice().next);
        if($('clear'))$('clear').onclick=()=>save(null);
      }
      paint();
    }
    async function load(){
      const gen=++epoch;
      nav();
      if(mode==='free')return;
      const nick=owner,now=Date.now();
      $('detail').textContent='Lendo as formações…';
      if(!nick||!live()){$('detail').textContent='Aguardando o treinador.';return;}
      const key=C.key(nick),pk=personal(nick,mode),sk=S.key(nick);
      const keys=A.keys(nick,now);
      try{
        const saved=await db.get([key,pk,sk,keys[0],keys[5]]);
        if(gen!==epoch||!live())return;
        book=saved[key]||{};nav();
        const e=book[mode],pvp=mode==='pvp',active=e&&now<e.start+86400000;
        const profile=saved[sk];
        const history=A.report(saved,nick,now).pvp.windows[0];
        const ranked=history?.team||(S.valid(profile,nick,find)?profile.team.map(t=>({name:t.name,level:t.level,pvp:t.pvp})):[]);
        const team=pvp?ranked.map(t=>({name:t.name,level:t.level,power:t.pvp})):active?e.team:[];
        const t=C.describe(team,find,matrix);
        const available=e?.benchAt&&now-e.benchAt<86400000?e.bench:[];
        const at=pvp?history?.seen:e?.at;
        const how=pvp?'No Sniper, use Atualizar equipe do PvP. Para incluir reservas, abra o editor da equipe ranqueada no jogo.':
          'No jogo, abra Torneio → '+C.modes[mode]+' → sua edição inscrita. Para ver o banco, abra também Editar tabuleiro por alguns segundos.';
        const intro=pvp?'Última leitura do PvP':active?'Equipe do torneio':'Sem inscrição lida';
        $('detail').innerHTML=`${!pvp&&active?tournament(e,now):''}
          <div data-switch></div><div data-part="team"><h3>${intro}</h3>
          ${at?note('Leitura · '+time(at)+(now-at>3600000?' · confira novamente no jogo':'')):''}
          ${t?`<div class="cp-hero">${totals(t)}</div>${roster(team,e?.benchAt&&now-e.benchAt<86400000?e.cells:[])}`:
            note(!pvp&&active?'Sem ficha completa. Confira os cinco titulares no jogo.':'Abra o painel correspondente para começar.')}
          ${pvp?stats(history,team):active&&e.slots===5?chances(e):''}
          </div><div data-part="plan" id="cp-plan"></div><div data-part="market" id="cp-market"></div>
          ${note(lastError||how)}
          ${pvp?'<div class="buttons"><button id="cp-read">Abrir Sniper de upgrades</button></div>':''}
          <details><summary>Sobre estas leituras</summary>${note('Base local por treinador. A cobertura usa tipos e alcance base. O banco registra fichas visíveis. Não reconstrói passivas ou posições não lidas. Uma nova leitura da edição atualiza a equipe inscrita. O Elenco livre é um treino por espécies.')}</details>`;
        if(t&&team.length===5){
          const items={team:['Equipe','pvp']};
          if(available?.length)items.plan=['Escalar','bolas'];
          items.market=['Reforços','feira'];
          PiTools.sections($('detail'),'Formação',items);
        }
        if($('read'))$('read').onclick=openSniper;
        if(!pvp&&active)simulate(e);
        if(t&&team.length===5)compare(team,profile);
        if(t&&team.length===5&&available?.length)planner(team,available,saved[pk],(e.edition||mode)+'/'+C.signature(team));
      }catch{if(gen===epoch&&root?.isConnected)$('detail').textContent='Não foi possível carregar os times. Reabra o Guia.';}
    }
    return {mount,summary,read};
  }
  return {create};
})();
