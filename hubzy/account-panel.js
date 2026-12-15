'use strict';

globalThis.RotomAccountPanel=(()=>{
  const A=RotomAccount,D=RotomBuyDOM,P=RotomSniperDOM;
  function create({db,esc,fmt,time,dex}){
    let root,shown='',busy=Promise.resolve(),last='',lastAt=0;
    const connected=()=>root?.isConnected&&!root.closest('.hidden');
    const number=n=>n==null?'—':fmt(n);
    const signed=n=>(n>0?'+':'')+fmt(n);
    const date=t=>t?time(t):'Sem leitura';
    function inventory(){
      const items=RotomSeller.owned(dex).map(x=>({...x,stock:RotomBuyCore.amount(x.stock)}));
      RotomMarketRadar.equipment.forEach(([,choices],category)=>{
        for(const name of Object.keys(choices)){
          const stock=D.chips({name,category});
          if(stock!=null)items.push({source:'Consumo',name,stock});
        }
      });
      return items;
    }
    function refresh({team,share,strategy,force=false}={}){
      const nick=D.account(),at=Date.now();
      if(connected()&&shown!==nick){
        shown='';root.textContent='Aguardando o treinador…';
      }
      if(!nick||P.taken())return;
      if(!force&&last===nick&&at-lastAt<60000)return;
      const key=A.key(nick);
      const update=async()=>{
        if(nick!==D.account()||P.taken())return;
        const keys=A.keys(nick,at),data=await db.get(connected()?keys:key);
        if(nick!==D.account()||P.taken())return;
        const book=A.record(data[key],{at,coins:D.balance('Coins'),gems:D.balance('Gemas'),
          level:P.trainer(),items:inventory(),team,share,strategy});
        await db.set({[key]:book});
        last=nick;lastAt=at;
        if(connected()&&nick===D.account()){
          shown=nick;
          draw(A.report({...data,[key]:book},nick,at),book.share,book.strategy);
        }
      };
      busy=busy.then(()=>navigator.locks?navigator.locks.request(key,update):update()).catch(()=>{
        if(connected())root.textContent='Não foi possível atualizar a conta. Reabra o painel para tentar de novo.';
      });
    }
    const line=(left,right)=>`<div class="ac-row"><span>${left}</span><strong>${right}</strong></div>`;
    const detail=(id,title,body)=>`<details id="ac-${id}"><summary>${title}</summary>${body}</details>`;
    function draw({assets,pvp,sniper,farm,tips},sharing,strategy){
      const {balances,inventory,listedAt,listings}=assets;
      const w=balances.at(-1),first=balances[0],current=pvp.windows[0],hunt=farm.hunts[0];
      const opened=[...root.querySelectorAll('details[open]')].map(d=>d.id);
      const lineup=t=>t.team.map(x=>line(esc(x.name)+' · Nv. '+number(x.level),'⚔ '+number(x.pvp))).join('');
      const results=t=>`${t.wins}V · ${t.losses}D · ${signed(t.pr)} PR`;
      const total=currency=>listings.reduce((s,r)=>s+(r.currency===currency?r.price*r.quantity:0),0);
      const amount=(title,key)=>`<div>${title}<b>${number(w?.[key])}</b><small>${balances.length>1?
        signed(w[key]-first[key]):'Primeira hora'}</small></div>`;
      root.innerHTML=`<style>
        #account{color:#fff1d6;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
        #account small{display:block;line-height:1.45;font-size:12px;color:#efd5c8}
        #account .ac-wallet{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:6px;margin:7px 0}
        #account .ac-wallet div{padding:9px;background:#372430;border:1px solid #946065;border-radius:7px}
        #account .ac-wallet b{display:block;color:#ffd979;font-size:16px;margin:4px 0}
        #account .ac-wallet div+div b{color:#98f2dd}
        #account .ac-row{display:flex;justify-content:space-between;align-items:baseline;gap:6px;margin:5px 0}
        #account .ac-row strong{text-align:right;color:#ffdd97}
        #account details{border-top:1px solid #86525b;margin-top:8px;padding:7px 0 0}
        #account summary{cursor:pointer;color:#ffe3b2;font-weight:bold;padding:4px 0}
        #account p{margin:7px 0;line-height:1.45}
        #account label{display:flex;align-items:center;gap:7px;margin:11px 0 4px;cursor:pointer}
        #account input{width:17px;height:17px;flex-shrink:0}
      </style>
      <div class="ac-row"><b>Minha conta · Nv. ${number(w?.level)}</b><button id="ac-update">Atualizar</button></div>
      <small>Saldo observado · ${date(w?.at)}</small>
      <div class="ac-wallet">${amount('Coins','coins')}${amount('Gemas','gems')}</div>
      <div data-switch></div><section data-part="now">
      <small>${balances.length>1?'Variação desde '+date(first.at):'A cada hora, guardamos o último saldo por até 7 dias.'}</small>
      ${detail('balances','Histórico de saldo',balances.slice().reverse().map(x=>line(date(x.at),number(x.coins)+' Coins · '+number(x.gems)+' Gemas')).join(''))}
      <h3>PvP · esta semana</h3>
      ${current?line('⚔ '+number(current.power),results(current)):'<small>Sem formação lida.</small>'}
      ${current?detail('pvp','Ver formações',pvp.windows.map(t=>`<p>Desde ${date(t.from)} · ${results(t)}</p>${lineup(t)}`).join('')):''}
      <small>Estimativa pela última equipe lida no Sniper. Trocas entre leituras podem alterar o resultado. Partidas · ${date(pvp.fetchedAt)}${pvp.gaps?' · há lacunas':''}</small>
      ${line('Sniper',sniper.enabled?(sniper.armed?'Compra autorizada':'Só avisos'):'Desligado')}
      <h3>Farm · última medição</h3>
      ${hunt?line(esc(hunt.name),number(hunt.xpHour)+' XP/h')+
        `<small>${esc(hunt.bike)} · ${number(hunt.netHour)} Coins líquidos/h · ${date(hunt.at)}</small>`:'<small>Sem medições recentes.</small>'}
      ${tips.length?'<h3>Próximos passos</h3>'+tips.map(t=>`<p>${esc(t)}</p>`).join(''):''}
      </section><section data-part="stock"><h3>Patrimônio observado</h3>
      <small>Parcial. Abra a Mochila e o Depósito no jogo para registrar os itens e Pokémon visíveis. Estoques podem se repetir entre telas.</small>
      ${inventory.map((g,i)=>detail('list-'+i,g.source+' · '+g.rows.length,`<small>${date(g.at)}</small>`+
        g.rows.map(x=>line((x.shiny?'✨ ':'')+esc(x.name),x.level?'Nv. '+number(x.level):number(x.stock))).join(''))).join('')}
      ${detail('market',listedAt?'Anúncios · '+listings.length:'Anúncios · sem leitura',
        listedAt?`<small>${date(listedAt)} · valores brutos, fora do saldo</small>`+line('Coins',fmt(total('Coins')))+line('Gemas',fmt(total('Gemas')))+
        listings.map(r=>line(number(r.quantity)+' × '+esc(r.name),number(r.price)+' '+r.currency+' / un.')).join(''):'Abra Meu mercado e atualize seus anúncios.')}
      </section><section data-part="access">
      <div class="rd-info">${sharing?strategy?'Resumo e relatório disponíveis para a IA':'Apenas o resumo está disponível para a IA':'Compartilhamento desligado'} · ${esc(shown)}</div>
      <label><input id="ac-share" type="checkbox" ${sharing?'checked':''}>Compartilhar resumo com IA via MCP</label>
      <small>Clientes MCP locais vinculados a este treinador podem consultar saldos, estoque, anúncios, PvP, farm e avisos deste treinador. O cliente pode enviar respostas ao seu provedor de IA.</small>
      <label><input id="ac-strategy" type="checkbox" ${strategy?'checked':''} ${sharing?'':'disabled'}>Compartilhar também o relatório estratégico</label>
      <small>Inclui coleção, planos, torneios, períodos de farm, diagnóstico do sniper e simulações. Requer o resumo acima. Desligar o resumo revoga ambos. O relatório no Guia funciona com as duas opções desligadas.</small></section>`;
      PiTools.sections(root,'Minha conta',{now:['Resumo','dex'],stock:['Inventário','feira'],access:['IA local','guia']});
      for(const id of opened){const d=root.querySelector('#'+id);if(d)d.open=true;}
      root.querySelector('#ac-update').onclick=()=>refresh({force:true});
      root.querySelector('#ac-share').onclick=e=>{
        if(!e.isTrusted||shown!==D.account()||P.taken()){e.preventDefault();return;}
        e.target.disabled=true;
        refresh({force:true,share:e.target.checked});
      };
      root.querySelector('#ac-strategy').onclick=e=>{
        if(!e.isTrusted||!sharing||shown!==D.account()||P.taken()){e.preventDefault();return;}
        e.target.disabled=true;
        refresh({force:true,strategy:e.target.checked});
      };
    }
    function mount(host){
      root=document.createElement('div');root.id='account';
      root.textContent='Aguardando o treinador…';host.replaceChildren(root);
      refresh({force:true});
    }
    // Capture a short visit to a storage panel without opening it or polling
    // the entire inventory on every game tick.
    let visibleGroup='';
    setInterval(()=>{
      const group=['#bolsa-corpo .bolsa-card','#centro-depot-modal:not(.hidden) #depot-guardados .pl-nome']
        .filter(selector=>D.visible(document.querySelector(selector))).join('|');
      refresh({force:!!group&&group!==visibleGroup});
      visibleGroup=group;
    },2000);
    return {mount,recordTeam:team=>refresh({team,force:true})};
  }
  return {create};
})();
