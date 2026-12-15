'use strict';

globalThis.RotomHighValuePanel=(()=>{
  const H=RotomHighValue,M=RotomBook,B=RotomBuyDOM,D=RotomSniperDOM;
  function create({db,collector,readMarket,paused,fmt,esc,time,badge}){
    let nick='',epoch=0,enabled=false,busy=false,offline=false,loading=false,root,error='';
    let renderedHistory=null;
    let checked=0,priced=0,last=0,previous=[],lastBadge='';
    const live=new Map(),pending=new Map();
    const identity=()=>nick&&nick===B.account();
    const ready=()=>{
      if(!identity())return 'Aguardando treinador';
      if(!enabled)return 'Desligado';
      if(D.taken()||offline||!navigator.onLine)return 'Jogo pausado ou desconectado';
      if(paused())return 'Radar pausado';
      const s=collector.status();
      if(!s.enabled||!s.history?.enabled)return 'Coleta ou histórico pausado';
      if(!D.trainer()||!B.balance('Coins'))return 'Aguardando nível e saldo';
      return '';
    };
    const active=()=>!ready();
    const fresh=()=>{
      const now=Date.now(),balance=B.balance('Coins'),level=D.trainer();
      return [...live.values()].filter(h=>now-h.at<H.age&&h.cost<=balance&&h.level<=level).sort(H.rank);
    };
    const highlight=()=>{
      if(!live.size||!active())return '';
      const top=fresh()[0];
      return top?.strong?'Revenda · '+top.name:'';
    };
    const summary=()=>ready()||highlight()||(!last?'Aguardando ofertas':Date.now()-last>=H.age?'Sem leituras há 2 min':'Ligado · só avisos');
    function refresh(){
      const status=summary();
      if(lastBadge!==status){lastBadge=status;badge();}
      draw();
    }
    async function sync(){
      const name=B.account(),e=++epoch;
      nick=name;enabled=false;loading=!!name;previous=[];live.clear();pending.clear();
      checked=priced=last=0;error='';refresh();
      if(!name)return;
      try{
        const pref=H.key(name),log=H.historyKey(name),data=await db.get([pref,log]);
        if(e!==epoch||!identity())return;
        enabled=data[pref]===true;
        previous=H.remember(data[log],[]);
      }catch{if(e===epoch)error='Falha ao ler preferências locais.';}
      finally{if(e===epoch){loading=false;refresh();}}
    }
    // A burst is coalesced by listing ID. Only pages with affordable,
    // complete Pokémon trigger a read of the shared market cache.
    function observe(rows,timing){
      if(timing?.manual||!Array.isArray(rows)||timing?.currency&&timing.currency!=='Coins'||!active())return;
      if(!rows.some(H.coinMon))return;
      const now=Date.now(),env={now,level:D.trainer(),balance:B.balance('Coins')};
      for(const row of rows){
        if(!H.coinMon(row))continue;
        last=now;
        const r={...row,lastSeenAt:now};
        if(H.candidate(r,env))pending.set(row.listingId,r);
        else {pending.delete(row.listingId);live.delete(row.listingId);}
      }
      if(pending.size&&!busy)void drain();
    }
    async function drain(){
      busy=true;
      const e=epoch,name=nick;
      try{
        const batch=[...pending.values()];pending.clear();
        const key=M.key(name),[[offers,sales],stored]=await Promise.all([readMarket(),db.get(key)]);
        if(e!==epoch||!active())return;
        const env={now:Date.now(),level:D.trainer(),balance:B.balance('Coins')};
        const result=H.scan(batch,offers,sales,stored[key],env);
        error='';checked+=result.checked;priced+=result.priced;
        for(const r of batch)live.delete(r.listingId);
        for(const h of [...result.hits,...result.study])live.set(h.id,h);
        const additions=result.hits.filter(h=>!previous.some(a=>a.id===h.id&&a.cost===h.cost));
        if(additions.length){
          const log=H.historyKey(name);
          const write=async()=>{
            const old=(await db.get(log))[log];
            if(epoch===e&&active())await db.set({[log]:H.remember(old,additions)});
          };
          await (navigator.locks?navigator.locks.request(log,write):write());
        }
      }catch{if(e===epoch)error='Leitura ou registro de avisos indisponível. A próxima página será reavaliada.';}
      finally{
        busy=false;refresh();
        if(pending.size&&active())void drain();
      }
    }
    const $=k=>root.querySelector('#hv-'+k);
    function mount(host){
      root=document.createElement('div');root.id='high-value';
      root.innerHTML=`<style>
        #high-value small{display:block;line-height:1.45;font-size:12px}
        #high-value .screen{color:#163738;margin:6px 0}
        #high-value .screen :is(strong,small){color:inherit;text-shadow:none}
        #high-value .screen strong{font-size:16px}
        #high-value article{border:1px solid #84594d;border-radius:8px;background:#301e29;padding:10px;margin:8px 0}
        #high-value article b{display:block;color:#a4edc6;margin:4px 0}
        #high-value article.study b{color:#ffd588}
        #high-value summary{cursor:pointer;font-weight:bold;padding:8px 0}
        #high-value #hv-toggle{width:100%;margin:6px 0}
        #high-value #hv-error{color:#ffd588}
      </style>
      <div class="screen"><strong id="hv-mode"></strong>
      <small id="hv-owner"></small><small>Acima de 1 milhão até 200 milhões de Coins · margem líquida mínima de 15%</small></div>
      <small>Só avisos. Usa as leituras públicas da Feira. Não compra, não anuncia e não reserva saldo.</small>
      <button id="hv-toggle"></button><small id="hv-error" role="status"></small>
      <div id="hv-stats" class="rd-stats"></div><small id="hv-last"></small>
      <div id="hv-now" aria-live="polite"></div>
      <details><summary id="hv-study-title"></summary><small>Poucas vendas ou baixa confiança. Estas estimativas não geram alerta.</small><div id="hv-study"></div></details>
      <details><summary id="hv-history-title"></summary><small>Últimos 30 avisos salvos. Confira se o anúncio ainda existe no RMT.</small><div id="hv-history"></div></details>
      <details><summary>Como calculamos</summary><small>Pokémon compatíveis com seu nível e saldo, vistos há menos de 2 min, inclusive durante a retenção. Preços em Coins, sem leilões ou anúncios próprios.</small>
      <small>A saída usa o menor entre o primeiro quartil de vendas comparáveis em 14 dias e 1 Coin abaixo do concorrente mais barato. Exigimos confiança média ou alta e 2 vendas em 24 h. Em estudo, com 3 ou 4 vendas, usamos a menor delas.</small>
      <small>Descontamos 15% e um dia de pensão. Cada dia a mais custa 100.000 Coins. A venda e o lucro são incertos.</small></details>`;
      renderedHistory=null;host.replaceChildren(root);
      $('toggle').onclick=async event=>{
        if(!event.isTrusted||loading||!identity())return;
        const e=epoch;
        loading=true;draw();
        try{await db.set({[H.key(nick)]:!enabled});}
        catch{if(e===epoch)error='Falha ao salvar a preferência.';}
        finally{if(e===epoch){loading=false;refresh();}}
      };
      draw();
    }
    function card(h,old=false){
      const roi=(h.profit*100/h.cost).toLocaleString('pt-BR',{maximumFractionDigits:1});
      const waiting=!old&&h.release>Date.now();
      return `<article class="${h.strong?'hit':'study'}">
        <strong>${esc(h.name)}${h.shiny?' ★':''} · ${fmt(h.cost)} Coins</strong>
        <small>Nv. ${fmt(h.level)} · P${fmt(h.power)} · IV ${fmt(h.iv)} · #${esc(h.id)}</small>
        <b>+${fmt(h.profit)} Coins estimados · ${roi}%</b>
        <small>Saída ${fmt(h.exit)} · Taxa ${fmt(h.fee)} · Pensão ${fmt(h.pension)}</small>
        <small>${h.thin?'Menor venda':'1º quartil'} ${fmt(h.low)} · ${h.floor?'Concorrente '+fmt(h.floor):'Sem concorrente comparável'}</small>
        <small>${fmt(h.count)} vendas · ${fmt(h.daily)} em 24 h · Confiança ${esc(h.confidence)}</small>
        <small>${waiting?'Retido até '+new Date(h.release).toLocaleTimeString('pt-BR'):'Visto em '+time(h.at)} · ${old?'Histórico':'Conferir no RMT'}</small></article>`;
    }
    function draw(){
      if(!root?.isConnected||root.closest('.hidden'))return;
      const text=(id,v)=>{if($(id).textContent!==v)$(id).textContent=v;};
      const html=(id,v)=>{if($(id).innerHTML!==v)$(id).innerHTML=v;};
      const state=ready(),list=state?[]:fresh(),hits=list.filter(h=>h.strong),study=list.filter(h=>!h.strong);
      text('mode',loading?'Carregando…':summary());
      text('owner',identity()?nick+' · Pokémon para revenda':'');
      text('toggle',enabled?'Desligar avisos de revenda':'Ativar avisos de revenda');
      $('toggle').disabled=loading||!identity();
      text('error',error);
      html('stats',[[checked,'Leituras'],[priced,'Com preço'],[hits.length,'Alertas']].map(([n,t])=>`<div><b>${fmt(n)}</b>${t}</div>`).join(''));
      text('last',last?'Nesta sessão · última leitura às '+new Date(last).toLocaleTimeString('pt-BR'):'');
      html('now',hits.length?hits.map(h=>card(h)).join(''):state?'':'<small>Nenhum alerta recente com margem e vendas suficientes.</small>');
      text('study-title','Em estudo · '+study.length);
      html('study',study.map(h=>card(h)).join(''));
      text('history-title','Histórico de alertas · '+previous.length);
      if(renderedHistory!==previous||!identity()){
        html('history',identity()?previous.map(h=>card(h,true)).join(''):'');
        renderedHistory=identity()?previous:null;
      }
    }
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(!nick||area!=='local')return;
      if(changes[H.key(nick)])void sync();
      else if(changes[H.historyKey(nick)]){previous=H.remember(changes[H.historyKey(nick)].newValue,[]);draw();}
    });
    window.addEventListener('feira-lab:bridge-status',event=>{
      try{
        const {state}=JSON.parse(event.detail);
        if(state==='ready')offline=false;
        if(['disconnected','connecting','error'].includes(state))offline=true;
      }catch{offline=true;}
    });
    setInterval(()=>{
      if(nick!==B.account()){void sync();return;}
      if(!enabled)return;
      if(!active()){live.clear();pending.clear();}
      for(const [id,h] of live)if(Date.now()-h.at>=H.age)live.delete(id);
      refresh();
    },2000);
    void sync();
    return {mount,observe,active,summary,highlight};
  }
  return {create};
})();
