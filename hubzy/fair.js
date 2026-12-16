'use strict';

globalThis.RotomFairPanel=(()=>{
  const F=RotomFair,M=RotomBook,B=RotomBuyDOM,D=RotomSniperDOM;
  const labels={pokemon:'Só Pokémon',item:'Só itens',all:'Pokémon e itens'};
  const coins=n=>n.toLocaleString('pt-BR')+' Coins';
  const scope=p=>p.once?'Uma tentativa de até '+coins(p.cap):
    'Até '+coins(p.budget)+' no total · '+coins(p.cap)+' por lote';
  function create({db,proof,readMarket,find,collector,badge,paused,go,esc,time}){
    let nick='',state,epoch=0,loading=false,working=false,stopping=false,offline=false,closed=false;
    let view,notice='',last=0,checked=0,attempting='',error=false;
    const queue=new Map(),tried=new Set(),plans=new Map(),occupied=new Set();
    const stats={cap:0,liquidity:0,confidence:0,busy:0,other:0,prepared:0};
    let prepMs=0,wakeTimer;
    function schedule(){
      clearTimeout(wakeTimer);
      const now=Date.now(),next=Math.min(...[...queue.values()].map(r=>r.retainedUntil).filter(t=>t>now));
      if(Number.isFinite(next))wakeTimer=setTimeout(()=>{void process();schedule();},next-now);
    }
    function drop(id){queue.delete(id);plans.delete(id);occupied.delete(id);}
    function clear(){clearTimeout(wakeTimer);queue.clear();plans.clear();occupied.clear();}
    const account=()=>B.account();
    const locked=(n,fn)=>navigator.locks.request(F.key(n),fn);
    const read=async n=>(await db.get(F.key(n)))[F.key(n)];
    const write=p=>db.set({[F.key(p.nick)]:p});
    const env=()=>({nick:account(),level:D.trainer(),now:Date.now(),balance:B.balance('Coins'),find,moves:RotomMoves});
    const active=()=>!closed&&!error&&!loading&&!stopping&&nick===account()&&F.available(state,nick)>0;
    const status=()=>{
      const s=collector.status();
      if(!navigator.locks)return 'Sem bloqueio exclusivo para comprar.';
      if(offline||D.taken()||!navigator.onLine)return 'Aguardando conexão com o jogo.';
      if(paused())return 'Radar de mercado pausado.';
      if(!s.enabled||!s.history?.enabled)return 'Ative a coleta e o histórico da Feira.';
      if(document.hidden)return 'Aguardando o jogo ficar visível.';
      if(!B.balance('Coins')||!D.trainer())return 'Aguardando saldo e nível.';
      return '';
    };
    function summary(){
      if(active())return 'Ligada · restam '+coins(F.available(state,nick));
      if(nick!==account()||!state?.orders?.length)return 'Desligada · compras em Coins';
      if(state.pending)return 'Envio incerto · confira o histórico do RMT';
      if(state.orders.at(-1).status==='blocked')return 'Desligada · confirmação bloqueada';
      return 'Teste encerrado · confira os pedidos';
    }
    const update=()=>{badge();view?.refresh();};
    function reset(){
      clear();tried.clear();for(const k in stats)stats[k]=0;prepMs=last=checked=0;notice='';attempting='';error=false;
    }
    async function sync(){
      const n=account(),g=++epoch;
      state=null;nick=n;reset();loading=!!n;update();
      if(!n)return;
      try{
        const stored=await read(n);
        if(g===epoch&&account()===n&&stored?.nick===n)state=stored;
      }catch{if(g===epoch)error=true;}
      finally{if(g===epoch){loading=false;update();}}
    }
    async function change(n,expected,proposal){
      if(!n||account()!==n||n!==nick||!navigator.locks||loading||stopping)return;
      const g=++epoch;
      stopping=true;clear();update();
      try{
        await locked(n,async()=>{
          const old=await read(n);
          if(g!==epoch||n!==account()||closed)return;
          if(proposal){
            if(status()||old?.enabled||old?.pending||old?.token!==expected||working)throw Error();
            // Keep the preceding test visible without importing any authority.
            const previous=old?.nick===n&&Array.isArray(old.orders)?old.orders.slice(-20):[];
            await write({...proposal,previous});
          }else if(old?.nick===n&&old.token===expected&&old.enabled){
            await write({...old,enabled:false});
          }
        });
      }catch{
        if(g===epoch){error=true;notice='Falha ao salvar. Confira a autorização antes de recarregar.';}
      }finally{
        stopping=false;
        if(g===epoch&&!error)await sync();else update();
      }
    }
    // Only new automatic pages can initiate a search. Never replay cached
    // stock, manually opened RMT screens or a virtual wallet's history.
    function observe(rows,timing){
      if(!active()||timing?.manual||timing?.currency!=='Coins'||!Array.isArray(rows)||status())return;
      const now=Date.now(),e=env(),held=[];
      last=now;
      for(const row of rows){
        if(!row||row.currency!=='Coins')continue;
        const r={...row,lastSeenAt:now};
        drop(r.listingId);
        if(state.kind!=='all'&&r.kind!==state.kind||tried.has(r.listingId))continue;
        checked++;
        if(r.price*r.quantity>state.cap){stats.cap++;continue;}
        const wake=Math.max(now,r.retainedUntil||0);
        if(!F.eligible(state,r,{...e,now:wake}))continue;
        if(queue.size>=48){stats.busy++;continue;}
        queue.set(r.listingId,r);
        if(wake>now)held.push(r);
      }
      view?.refresh();
      void process();
      if(held.length){schedule();void prepare(held);}
    }
    async function prices(n){
      const [[offers,sales],data]=await Promise.all([readMarket(),db.get(M.key(n))]);
      return M.index(offers,sales,data[M.key(n)],Date.now());
    }
    async function prepare(rows){
      const n=nick,g=epoch,start=performance.now();
      try{
        const groups=await prices(n);
        if(!active()||g!==epoch||state.nick!==n||status())return;
        const context={...env(),groups};
        for(const r of rows){
          if(queue.get(r.listingId)!==r)continue;
          const plan=F.preview(state,r,context);
          if(!plan)continue;
          plans.set(r.listingId,plan);stats.prepared++;
        }
        prepMs=Math.round(performance.now()-start);
        view?.refresh();
      }catch{} // The release pass must still read and reprice independently.
    }
    async function process(){
      if(!active()||!queue.size||status())return;
      const now=Date.now(),batch=[],blocked=working||!D.free()||RotomBuyer.priority(nick);
      for(const [id,r] of queue){
        if(now-r.lastSeenAt>=120000){drop(id);continue;}
        if(r.retainedUntil>now)continue;
        if(blocked){
          if(!occupied.has(id)){occupied.add(id);stats.busy++;}
          continue;
        }
        batch.push(r);
      }
      batch.sort((a,b)=>(plans.get(b.listingId)?.profit||0)-(plans.get(a.listingId)?.profit||0));
      if(!batch.length)return;
      const n=nick,g=epoch,grant=state;
      const current=()=>g===epoch&&n===account()&&!closed&&!stopping&&!error&&!status();
      working=true;
      try{
        const groups=await prices(n);
        if(!current()||!active()||!D.free()||RotomBuyer.priority(n))return;
        const live=batch.filter(r=>queue.get(r.listingId)===r);
        const ready=live.filter(r=>plans.get(r.listingId)?.ready);
        const context={...env(),groups};
        const h=(ready.length&&F.choose(grant,ready,context))||
          F.choose(grant,live.filter(r=>!plans.get(r.listingId)?.ready),context);
        if(!h){
          for(const r of live){
            stats[F.refusal(r,groups,Date.now())]++;
            drop(r.listingId);
          }
          return;
        }
        drop(h.listingId);
        const record='feira-lab:global:v1:listing:'+h.listingId;
        const valid=()=>current()&&!RotomBuyer.priority(n)&&F.eligible(grant,h,env());
        await RotomBuyer.exclusive(n,async safe=>{
          if(!safe()||!valid()||!D.free()){stats.busy++;return;}
          const op=D.operation(()=>safe()&&current());
          attempting=h.name;tried.add(h.listingId);notice='Conferindo '+h.name+' no RMT…';update();
          try{
            const item=h.kind==='item';
            const prepared=item?await op.prepareItem(h):await op.prepare(h,{mark(){}});
            if(!prepared||!op.valid()||!valid()||prepared.plan.total!==h.cost||
              prepared.plan.units!==h.quantity||prepared.plan.currency!=='Coins')throw Error();
            await locked(n,async()=>{
              const k=F.key(n),snapshot=await db.get([k,record,'rotom:radarPaused']);
              const stored=snapshot[k],latest=snapshot[record];
              if(!op.valid()||!valid()||snapshot['rotom:radarPaused']||
                 JSON.stringify(stored)!==JSON.stringify(grant)||!F.same(h,latest)||!F.eligible(stored,latest,env()))throw Error();
              const held=F.debit(stored,grant.token,h,env());
              if(!held)throw Error();
              await write(held);
              if(g===epoch)state=held;
              // A partial write, navigation or interruption leaves this grant
              // disabled. Only one synchronous checkout can use this debit.
              let sent=false,skipped=false,reason='Sessão ou autorização mudou';
              const diagnose=stage=>{reason=stage;};
              if(op.valid()&&valid()){
                reason='Anúncio ou ficha não reconfirmados';
                sent=item?op.submitItem(h,prepared,diagnose,valid):op.submit(h,prepared,diagnose,valid);
                // An exception (including one during the click) leaves the
                // persisted pending reservation untouched, never refundable.
                skipped=sent===false&&op.valid()&&current()&&op.discard();
              }
              const next=skipped?F.skip(held,reason):F.finish(held,sent,sent?null:reason);
              if(!current())next.enabled=false;
              await write(next);
              if(g===epoch){
                state=next;
                notice=sent?'Pedido enviado. Confira a entrega no jogo.':skipped?
                  'Lote ignorado sem envio. '+(next.enabled?'Buscando outras ofertas.':'Tentativa encerrada.'):
                  'Confirmação bloqueada. Teste interrompido.';
              }
              if(sent===true)proof?.sent('Feira',h,n,prepared.individual);
            });
          }catch{
            if(g===epoch)notice='Conferência interrompida. Confira o estado dos pedidos no jogo.';
          }finally{
            const restored=op.release();
            if(!restored&&g===epoch)notice+=' Confira os filtros do RMT.';
          }
        });
      }catch{if(g===epoch)notice='Falha de leitura. Aguardando nova página.';}
      finally{
        working=false;attempting='';
        if(g===epoch){
          try{
            const p=await read(n);
            if(g===epoch)state=p?.nick===n?p:null;
          }catch{if(g===epoch)error=true;}
        }
        update();
      }
    }
    function mount(host){
      const n=account(),root=document.createElement('section');
      root.id='fair-real';host.replaceChildren(root);
      const live=()=>root.isConnected&&n&&account()===n&&n===nick;
      const $=id=>root.querySelector('#fr-'+id);
      const small=s=>`<small>${esc(s)}</small>`;
      const entry=r=>{
        const status={sent:'Enviado, confira a entrega',skipped:'Ignorado sem envio',blocked:'Confirmação bloqueada'}[r.status];
        return `<article><b>${esc(r.name)} × ${esc(String(r.quantity))} · ${esc(coins(r.cost))}</b>
          ${small(time(r.at)+' · #'+r.listingId+' · '+(status||'Interrompido, confira no jogo'))}
          ${r.reason?small(r.reason):''}
          ${r.status==='sent'?small('Alvo por unidade · '+coins(r.exit)+' · ganho estimado '+coins(r.profit)):''}</article>`;
      };
      const style=`<style>
        #fair-real{color:#fff2de;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
        #fair-real header{display:flex;justify-content:space-between;align-items:center;gap:6px}
        #fair-real article{margin:9px 0;border:1px solid #845964;border-radius:8px;background:#3c2837;padding:10px}
        #fair-real .fr-live{border-color:#f6b467;background:#493222}
        #fair-real small{display:block;font-size:12px;color:#f5d5c2;margin:5px 0;line-height:1.42}
        #fair-real b{color:#ffdc93}#fair-real strong{font-size:17px;color:#ffe3ac;display:block}
        #fair-real select,#fair-real button{font-size:12px;max-width:100%;min-width:0}
        #fair-real button{padding:7px 9px}#fair-real .fr-action{width:100%;margin-top:8px}
        #fair-real #fr-stop{background:#ab3038;color:#fff}
        #fair-real #fr-check{display:flex;gap:8px;align-items:center;font-size:13px}
        #fair-real #fr-ack{flex:none;width:17px;height:17px}
      </style>`;
      let lastState='';
      function refresh(){
        if(!root.isConnected){if(view?.refresh===refresh)view=null;return;}
        if(root.closest('.hidden')||document.hidden)return;
        if(!live()){root.textContent='Conta alterada. Reabra a Feira real.';return;}
        const p=state,on=!!p?.enabled;
        const signature=JSON.stringify([p,loading,stopping,error]);
        if(lastState!==signature){
          lastState=signature;
          root.innerHTML=style+`<header><b>${on?"Compras ativas":"Feira real · Coins"}</b><button id="fr-sim">Simulação</button></header>
            ${small('Treinador · '+n)}<div id="fr-msg" role="status"></div>`;
          $('sim').onclick=()=>go('coins');
          if(loading||stopping){root.append('Conferindo a autorização…');return;}
          if(on){
            root.insertAdjacentHTML('beforeend',`<article class="fr-live"><strong>Restam ${coins(F.available(p,n))}</strong>
              <progress max="${p.budget}" value="${p.budget-F.available(p,n)}" aria-label="Limite utilizado"></progress>
              ${small('Limite utilizado · '+coins(p.budget-F.available(p,n))+' de '+coins(p.budget))}
              ${small(scope(p))}${small(labels[p.kind]+' · sem reinvestir')}
              ${p.once?'':small('Lotes recusados antes do envio ficam fora das próximas buscas e não consomem o limite.')}
              <div id="fr-live"></div><button class="fr-action" id="fr-stop">Desligar Feira real</button></article>`);
            $('stop').onclick=e=>{if(e.isTrusted&&live())void change(n,p.token,null);};
          }
          root.insertAdjacentHTML('beforeend',small('Margem estimada mínima de 15% após a comissão e um dia de pensão para Pokémon. Revenda manual. Pode haver prejuízo.')+
            small('O saldo do jogo não fica reservado. A autorização continua após recarregar até parar ou atingir o limite. Sem Gemas.')+
            (p?.orders?.length?`<h3>Histórico do teste</h3>${p.orders.slice().reverse().map(entry).join('')}`:'')+
            (p?.previous?.length?`<details><summary>Teste anterior · até 20 registros</summary>${p.previous.slice().reverse().map(entry).join('')}</details>`:''));
          root.insertAdjacentHTML('beforeend','<details><summary>Sorteios e entregas · Feira</summary><div id="fr-proof"></div></details>');
          proof?.mount($('proof'),n,'Feira');
          if(!on&&!error&&!p?.pending){
            root.insertAdjacentHTML('beforeend',`<article>
              <div class="rd-info rd-real"><b>Compras desligadas</b> · ativar permite gastar Coins do jogo.</div>
              <label>Operação<select id="fr-plan">${F.presets.map((v,i)=>`<option value="${i}">${v.once?'Uma de até '+coins(v.cap):'5 milhões · até 1 milhão por lote'}</option>`).join('')}</select></label>
              <label>Ofertas permitidas<select id="fr-kind">${Object.entries(labels).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
              <div id="fr-review"></div>
              <label id="fr-check"><input type="checkbox" id="fr-ack">Autorizo gastar Coins do jogo com essas compras.</label>
              <button class="fr-action" id="fr-arm" disabled>Ativar Feira real</button></article>`);
            let accepted='';
            const selection=()=>$('plan').value+'|'+$('kind').value;
            const preview=()=>{
              accepted='';$('ack').checked=false;$('arm').disabled=true;
              $('review').innerHTML=small(scope(F.presets[+$('plan').value])+' · '+labels[$('kind').value]+'. Sem reinvestir.');
            };
            $('kind').onchange=$('plan').onchange=preview;preview();
            $('ack').onchange=e=>{
              accepted=e.isTrusted&&$('ack').checked?selection():'';
              $('arm').disabled=!accepted;
            };
            $('arm').onclick=e=>{
              if(!e.isTrusted||!live()||accepted!==selection()||!$('ack').checked||$('arm').disabled||working)return;
              if(status()){notice=status();refresh();return;}
              const grant=F.initial(n,+$('plan').value,$('kind').value,crypto.randomUUID(),Date.now());
              if(grant)void change(n,p?.token,grant);
            };
          }
        }
        if($('msg'))$('msg').textContent=error?'Autorização indisponível. Verifique o armazenamento.':
          state?.pending?'Ordem interrompida. Compras bloqueadas. Confira o histórico do jogo.':notice;
        if($('live'))$('live').innerHTML=small(status()||(attempting?'Conferindo '+attempting:
          checked?checked+(checked===1?' oferta lida · ':' ofertas lidas · ')+time(last):'Aguardando novas ofertas em Coins.'))+
          small('Pré-avaliações · '+stats.prepared+' · '+prepMs+' ms na última · '+[...plans.values()].filter(p=>p.ready).length+' com margem na fila')+
          small('Triagem da sessão · acima do lote '+stats.cap+' · pouca liquidez '+stats.liquidity+
            ' · baixa confiança '+stats.confidence+' · outros filtros '+stats.other+' · fila ocupada '+stats.busy);
      }
      view={refresh};refresh();
    }
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area!=='local'||!nick||working||stopping||loading)return;
      if(changes[F.key(nick)])void sync();
    });
    window.addEventListener('pagehide',()=>{closed=true;clear();epoch++;});
    window.addEventListener('pageshow',()=>{if(closed){closed=false;void sync();}});
    window.addEventListener('feira-lab:bridge-status',e=>{
      try{
        const s=JSON.parse(e.detail).state;
        if(['connecting','disconnected','error'].includes(s))offline=true;
        if(s==='ready')offline=false;
      }catch{offline=true;}
      if(offline)clear();
    });
    window.addEventListener('keydown',e=>{
      if(e.isTrusted&&e.key==='Escape'&&attempting&&state?.enabled)void change(nick,state.token,null);
    },true);
    setInterval(()=>{
      if(closed)return;
      if(nick!==account()){void sync();return;}
      if(!active()||status())clear();else void process();
      view?.refresh();
    },1000);
    void sync();
    return {observe,mount,summary,active};
  }
  return {create};
})();
