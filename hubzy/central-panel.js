'use strict';

globalThis.RotomCentral=(()=>{
  const E=globalThis.RotomEconomy??require('./economy-core');
  const A=globalThis.RotomArena??require('./arena-core');
  const M=globalThis.RotomBook??require('./market-book');
  const trainer=()=>RotomSniperDOM.taken()?'':RotomBuyDOM.account();
  const fmt=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:2});
  const unit=(n,c='Coins')=>fmt(n)+' '+c;
  const gain=n=>(n>0?'+':'')+fmt(n);
  const swapText=s=>A.replacement(s.entry,s.out)+' · '+gain(s.delta)+' de poder';
  const proposal=(h,b)=>A.replacement(h,b.team?.find(t=>t.name===h.out));
  function upgrade(x,pvp){
    if(!pvp)return ['Leia a equipe de PvP no Sniper.'];
    const result=[];
    if(pvp.swap)result.push('Sem compra · '+swapText(pvp.swap));
    const min=x.account.sniper.gain||15;
    for(const h of pvp.options){
      if(h.delta*100<min*pvp.board.power)continue;
      const matches=x.offers.filter(o=>o.currency===h.currency&&o.lastSeenAt===h.at&&o.pokemon?.species===h.name&&
        o.pokemon.level===h.level&&o.pokemon.power===h.tier&&o.pokemon.ivTotal===h.iv&&(o.lastPrice??o.price)===h.price);
      const offer=matches.length===1?matches[0]:null;
      const market=offer&&M.compare({...offer,name:h.name},x.groups,x.now);
      const fair=market?.prices&&['média','alta'].includes(market.confidence);
      const label=!fair?'Conferir preço':h.price>market.prices[1]?'Acima da mediana, aguarde':'Vale conferir';
      result.push(label+' · '+proposal(h,pvp.board)+' · '+unit(h.price,h.currency)+' · +'+fmt(h.gain)+'%'+
        (fair?' · mediana '+unit(market.prices[1],h.currency):' · histórico insuficiente'));
    }
    if(!result.length)result.push(pvp.reason||'Aguarde. Nenhum reforço observado alcança +'+fmt(min)+'% no time.');
    return result;
  }
  function automation(x,state){
    const {sniper:s,farm}=x.view;
    const lines=[];
    if(!state.online)lines.push('Jogo sem conexão.');
    if(!state.collecting||!state.history)lines.push('Feira · coleta ou histórico pausado.');
    else if(x.listings.some(l=>l.cheaper)&&x.latest)lines.push('Há concorrência abaixo do seu preço.');
    if(state.paused)lines.push('Radar de mercado pausado.');
    if(farm.paused)lines.push('Medição de farm pausada.');
    if(s.enabled){
      lines.push(s.armed?'Sniper · uma compra autorizada.':'Sniper · só avisos.');
      for(const u of s.units)if(u.status!=='Recebendo fichas')lines.push(u.currency+' · '+u.status);
      if(x.account.sniper.aligned===false)lines.push('Confira a referência do PvP no Sniper.');
    }else lines.push('Sniper desligado.');
    if(state.refill)lines.push(state.refill);
    if(state.fair)lines.push('Feira real · '+state.fair);
    if(!x.view.teams.fetchedAt||x.now-x.view.teams.fetchedAt>300000)lines.push('PvP sem leitura de partidas nos últimos 5 min.');
    if(Object.values(x.wallets).some(w=>w.open.some(p=>p.kind==='pokemon'&&x.now-p.at>=86400000)))
      lines.push('Há capital virtual preso com pensão vencida.');
    return lines;
  }
  function daily(x,state){
    const {farm:f,collection:c,range}=x.view;
    const net=E.receipts(x.ledger,range.from,range.to);
    const revenue=[f.net==null?(f.ms?'Farm com consumo sem preço.':'Sem farm medido hoje.'):
      'Farm líquido · '+unit(f.net)+' em '+fmt(Math.floor(f.ms/60000))+' min'];
    if(net.complete){
      revenue.push('Revenda · '+unit(net.Coins)+' e '+unit(net.Gemas,'Gemas'));
      if(f.net!=null)revenue.unshift('Total apurado · '+unit(f.net+net.Coins)+' e '+unit(net.Gemas,'Gemas'));
    }else revenue.push('Nenhum lucro de venda apurado hoje.');
    if(net.pending)revenue.push('Vendas com custos pendentes · '+fmt(net.pending));
    const farm=x.account.farm;
    const pick=farm.hunts.filter(r=>r.name===farm.best&&r.score!=null).sort((a,b)=>b.score-a.score)[0];
    const hunt=farm.best?[farm.best+' · melhor equilíbrio medido',
      pick?unit(pick.netHour)+'/h · '+fmt(pick.xpHour)+' XP/h · '+pick.bike:'Compare as taxas em Farm inteligente.']:
      ['Continue medindo duas hunts com o mesmo bônus e bicicleta.'];
    const project=x.projects.find(h=>h.p.role==='project');
    const evolution=project?[project.p.name+' → '+project.target,
      'Estimativa · '+gain(project.result.pvp.delta)+' PvP · '+gain(project.result.pve.delta)+' farm. Confira IVs e custo.']:
      ['Sem plano de evolução com ganho estimado.',fmt(x.projects.length)+' rotas com ganho para simular.'];
    const allowed=c.recheck.length?[]:c.rows.filter(p=>p.role==='sale');
    const sell=c.recheck.length?['Aguarde a leitura de '+c.recheck.join(', ')+'.']:
      allowed.length?['Duplicatas para conferir · '+fmt(allowed.length),
        ...allowed.slice(0,3).map(p=>p.name+' · Nv. '+fmt(p.level)+' · IV '+p.iv+' · '+p.source)]:
        ['Nenhuma duplicata liberada para avaliação.'];
    const events=x.boards.filter(r=>r.board.mode!=='pvp').map(r=>{
      const h=r.options[0];
      const plan=r.swap?swapText(r.swap):h?'Conferir '+proposal(h,r.board)+' · '+unit(h.price,h.currency)+' · +'+fmt(h.gain)+'%':
        r.available===false?'Confira os reservas no editor.':r.reason;
      return r.board.label+' #'+r.board.edition+' · '+plan;
    });
    return [
      {part:'today',sprite:'coin',title:'Quanto ganhamos hoje?',lines:revenue,links:[['strategy','Relatório'],['sales','Vendas reais']]},
      {part:'today',sprite:'grass',title:'Onde farmar?',lines:hunt,links:[['farm','Comparar hunts']]},
      {part:'team',sprite:'dex',title:'Quem evoluir?',lines:evolution,links:[['arena','Simular custos']]},
      {part:'market',sprite:'feira',title:'Quem avaliar para venda?',lines:sell,links:[['collection','Conferir proteções'],['assets','Patrimônio']]},
      {part:'market team',sprite:'radar',title:'Qual upgrade vale a pena?',lines:upgrade(x,x.boards.find(b=>b.board.mode==='pvp')),
        links:[['events','Conferir opções'],['sniper','Sniper']]},
      {part:'team',sprite:'pvp',title:'Como melhorar nos torneios?',lines:events.length?events:['Abra as inscrições no jogo para conferir cada modalidade.'],
        links:[['events','Torneios'],['matches','Partidas']]},
      {part:'today market',sprite:'guia',title:'Como estão as automações?',lines:automation(x,state),links:[['fair','Feira real'],['buy','Reposição'],['ads','Anúncios'],['economy','Feira em Gemas']]}
    ];
  }
  function create({arena,db,go,time,esc,fair,paused,collector}){
    async function status(nick){
      const B=RotomBuyer,k=B.preference(nick),saved=(await db.get(k))[k];
      const {session:s}=B.snapshot();
      let refill='';
      if(s?.p.account===nick){
        if(s.p.mode==='shop')refill=s.paused?'Reposição pausada.':s.jobs.some(j=>j.pending)?
          'Reposição aguardando entrega.':'Reposição ligada · '+(s.hint||'verificando estoque.');
        else refill='Pedido avulso do RMT ativo.';
      }else if(saved?.enabled&&saved.account===nick)refill='Reposição configurada, sem sessão ativa.';
      const current=collector.status();
      return {online:navigator.onLine,collecting:current.enabled,history:current.history?.enabled,refill,fair:fair?.summary(),paused:paused()};
    }
    function mount(host){
      const root=document.createElement('section'),nick=trainer();
      root.id='central';host.replaceChildren(root);
      root.innerHTML=`<style>
        #central{font-variant-numeric:tabular-nums;overflow-wrap:anywhere;color:#ffefd9}
        #central header{display:flex;align-items:center;justify-content:space-between;gap:5px;font-size:15px}
        #central button{font-size:12px;padding:6px 8px}
        #central small{display:block;font-size:12px;color:#e9c8ba;line-height:1.45;margin:5px 0}
        #central article{padding:10px;border:1px solid #754959;border-radius:9px;background:#382633;margin:8px 0}
        #central article:first-child{background:#203d3a;border-color:#4c7e76}
        #central article b{color:#ffda88;font-size:14px}
        #central article:first-child b{color:#aaf5d6}
        #central p{color:#fff0df;font-size:13px;line-height:1.38;margin:5px 0}
        #central nav{display:flex;gap:5px;flex-wrap:wrap;margin-top:8px}</style>
        <header><b>Decisões do dia</b><button id="cc-refresh">Atualizar</button></header>
        <small id="cc-time" role="status">Lendo o dia…</small><div data-switch></div><div id="cc-cards"></div>`;
      const $=id=>root.querySelector('#cc-'+id);
      const live=()=>root.isConnected&&nick&&nick===trainer();
      let next=0;
      async function load(){
        if(!live()||$('refresh').disabled)return;
        $('refresh').disabled=true;
        try{
          const [x,state]=await Promise.all([arena.read(nick),status(nick)]);
          if(!live())return;
          const cards=daily(x,state);
          $('time').textContent='Hoje em Brasília · '+time(x.now)+' · dados parciais. Ganhos sem as carteiras virtuais.';
          $('cards').innerHTML=cards.map(c=>`<article data-part="${c.part}"><b class="rd-label">${PiTools.icon(c.sprite,22)}${esc(c.title)}</b>
            ${c.lines.map(v=>`<p>${esc(v)}</p>`).join('')}
            <nav>${c.links.map(([k,v])=>`<button data-open="${k}">${v}</button>`).join('')}</nav></article>`).join('');
          PiTools.sections(root,'Decisões do dia',{today:['Hoje','dex'],team:['Equipe','pvp'],market:['Mercado','feira']});
          for(const button of root.querySelectorAll('[data-open]'))button.onclick=()=>{if(live())go(button.dataset.open);};
        }catch{
          if(live()){$('cards').replaceChildren();$('time').textContent='Dados indisponíveis. Confira a sessão e atualize.';}
        }finally{next=Date.now()+60000;if(live())$('refresh').disabled=false;}
      }
      $('refresh').onclick=load;void load();
      const timer=setInterval(()=>{
        if(!live()){clearInterval(timer);root.textContent='Sessão alterada. Reabra a Central de comando.';return;}
        if(!document.hidden&&!root.closest('.hidden')&&Date.now()>=next)void load();
      },500);
    }
    return {mount};
  }
  return {create,daily};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomCentral;
