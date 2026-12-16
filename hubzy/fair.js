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
    const stats={cap:0,liquidity:0,confidence:0,other:0,prepared:0,full:0,expired:0,
      screen:0,priority:0,lock:0,resumed:0,early:0};
    const ahead=1500;
    let prepMs=0,wakeTimer,watch,retry=80,owner={},lastAnalysis=null;
    function focus(gems){
      if(!active()||state.kind==='pokemon'||status())return null;
      return {id:owner,cap:Math.min(state.cap,F.available(state,nick),B.balance('Coins')),
        gems,pokemon:state.kind==='all'};
    }
    function cancelWake(){
      clearTimeout(wakeTimer);wakeTimer=null;
      watch?.disconnect();watch=null;
    }
    // One wake for the next hold or a short local retry. Never poll the RMT.
    function schedule(delay=0){
      cancelWake();
      if(working||closed||!queue.size)return;
      const now=Date.now();
      let next=Infinity;
      for(const r of queue.values()){
        const due=(r.retainedUntil||0)-(plans.get(r.listingId)?.ready?ahead:0);
        next=Math.min(next,due>now?due-now:delay,r.lastSeenAt+F.age-now);
      }
      wakeTimer=setTimeout(process,Math.max(0,next));
    }
    function waiting(rows,reason){
      for(const r of rows)if(queue.get(r.listingId)===r&&!occupied.has(r.listingId)){
        occupied.add(r.listingId);stats[reason]++;
      }
    }
    function resume(reason){
      schedule(reason?retry:0);
      retry=reason?Math.min(320,retry*2):80;
      if(reason!=='screen'||!queue.size)return;
      const modal=document.querySelector('#modal:not(.hidden)');
      if(!modal)return;
      watch=new MutationObserver(()=>{if(modal.classList.contains('hidden'))schedule();});
      watch.observe(modal,{attributes:true,attributeFilter:['class']});
    }
    function obstacle(){
      if(RotomBuyer.priority(nick))return 'priority';
      if(!RotomBuyer.canReserve())return 'lock';
      return D.free()?'':'screen';
    }
    function drop(id){queue.delete(id);plans.delete(id);occupied.delete(id);}
    function expire(now){
      for(const [id,r] of queue)if(now-r.lastSeenAt>=F.age){drop(id);stats.expired++;}
    }
    function clear(){cancelWake();retry=80;queue.clear();plans.clear();occupied.clear();}
    const account=()=>B.account();
    const locked=(n,fn)=>navigator.locks.request(F.key(n),fn);
    const read=async n=>(await db.get(F.key(n)))[F.key(n)];
    const write=p=>db.set({[F.key(p.nick)]:p});
    const env=()=>({nick:account(),level:D.trainer(),now:Date.now(),balance:B.balance('Coins'),find,moves:RotomMoves});
    const active=()=>!closed&&!error&&!loading&&!stopping&&nick===account()&&F.available(state,nick)>0;
    const status=()=>{
      const s=collector.status();
      if(!navigator.locks)return 'Sem bloqueio exclusivo para comprar.';
      if(document.getElementById('desafio-humano'))return 'Feira em pausa. O jogo pediu uma verificação humana.';
      if(offline||D.taken()||!navigator.onLine)return 'Aguardando conexão com o jogo.';
      if(paused())return 'Radar de mercado pausado.';
      if(!s.enabled||!s.history?.enabled)return 'Ative a coleta e o histórico da Feira.';
      if(document.hidden)return 'Aguardando o jogo ficar visível.';
      if(!B.balance('Coins')||!D.trainer())return 'Aguardando saldo e nível.';
      return '';
    };
    function summary(){
      if(active())return document.getElementById('desafio-humano')?'Pausada · verificação humana':
        'Ligada · restam '+coins(F.available(state,nick));
      if(nick!==account()||!state?.orders?.length)return 'Desligada · compras em Coins';
      if(state.pending)return 'Envio incerto · confira o histórico do RMT';
      if(state.orders.at(-1).status==='blocked')return 'Desligada · confirmação bloqueada';
      return 'Teste encerrado · confira os pedidos';
    }
    const update=()=>{badge();view?.refresh();};
    async function reconcile(n,token,row,outcome,source,at){
      const valid=()=>!closed&&!stopping&&!loading&&nick===n&&account()===n&&!D.taken()&&state?.token===token;
      if(!valid()||!navigator.locks)return;
      try{
        await locked(n,async()=>{
          const key=F.key(n),proofKey=RotomProof.key(n);
          const snapshot=await db.get([key,proofKey]);
          if(!valid())return;
          const next=F.resolve(snapshot[key],n,token,row,outcome,source,at);
          if(!next)return;
          const attempts=(snapshot[proofKey]?.attempts||[]).filter(a=>a.mode==='Feira'&&a.listingId===row.listingId);
          if(attempts.some(a=>outcome==='lost'?a.delivered||a.result==='win':a.result==='loss')){
            notice='Resultado conflitante. A reserva foi mantida. Confira o histórico do RMT.';update();return;
          }
          await write(next);
          if(valid()){
            state=next;
            notice=row.name+' · '+(outcome==='lost'?'sem cobrança.':'entrega confirmada.');
            update();
          }
        });
      }catch{
        if(valid()){notice='Falha ao conferir o resultado. Consulte o histórico do RMT.';update();}
      }
    }
    function reset(){
      owner={};lastAnalysis=null;clear();tried.clear();for(const k in stats)stats[k]=0;prepMs=last=checked=0;notice='';attempting='';error=false;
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
      expire(now);
      for(const row of rows){
        if(!row||row.currency!=='Coins')continue;
        const r={...row,lastSeenAt:now};
        const prior=queue.get(r.listingId);
        const same=prior&&F.same(prior,r);
        r.detectedAt=same?prior.detectedAt:now;
        const waited=same&&occupied.has(r.listingId);
        drop(r.listingId);
        if(state.kind!=='all'&&r.kind!==state.kind||tried.has(r.listingId))continue;
        checked++;
        if(r.price*r.quantity>state.cap){stats.cap++;continue;}
        const wake=Math.max(now,r.retainedUntil||0);
        if(!F.eligible(state,r,{...e,now:wake}))continue;
        if(queue.size>=48){stats.full++;continue;}
        queue.set(r.listingId,r);
        if(waited)occupied.add(r.listingId);
        if(wake>now)held.push(r);
      }
      view?.refresh();
      void process();
      if(held.length)void prepare(held);
    }
    async function prices(n,rows){
      const [[offers,sales],data]=await Promise.all([readMarket(),db.get(M.key(n))]);
      return M.index(offers,sales,data[M.key(n)],Date.now(),rows);
    }
    async function prepare(rows){
      const n=nick,g=epoch,start=performance.now();
      try{
        const groups=await prices(n,rows);
        if(!active()||g!==epoch||state.nick!==n||status())return;
        const context={...env(),groups};
        for(const r of rows){
          if(queue.get(r.listingId)!==r)continue;
          const plan=F.preview(state,r,context);
          if(!plan)continue;
          plans.set(r.listingId,plan);stats.prepared++;
        }
        prepMs=Math.round(performance.now()-start);
        if(!working)schedule();
        view?.refresh();
      }catch{} // The release pass must still read and reprice independently.
    }
    async function process(){
      if(working)return; // The owner drains any arrivals after re-reading the grant.
      cancelWake();
      if(!queue.size)return;
      if(!active()||status()){clear();return;}
      const now=Date.now();
      expire(now);
      const rows=[...queue.values()];
      let batch=rows.filter(r=>!(r.retainedUntil>now));
      if(!batch.length)batch=rows.filter(r=>plans.get(r.listingId)?.ready&&r.retainedUntil<=now+ahead);
      if(!batch.length){schedule();return;}
      let blocked=obstacle();
      if(blocked){waiting(batch,blocked);resume(blocked);return;}
      const start=performance.now();
      const n=nick,g=epoch,grant=state;
      const current=()=>g===epoch&&n===account()&&!closed&&!stopping&&!error&&!status();
      working=true;
      try{
        const groups=await prices(n,batch);
        if(!current()||!active())return;
        const live=batch.filter(r=>queue.get(r.listingId)===r);
        blocked=obstacle();
        if(blocked){waiting(live,blocked);return;}
        const context={...env(),groups};
        let h=F.choose(grant,live,context);
        // A preview can open the exact card. It has no exit price or
        // debit authority. Only a new choose() after release can supply it.
        if(!h)for(const r of live){
          if(!(r.retainedUntil>context.now))continue;
          const plan=F.preview(grant,r,context);
          if(!plan?.ready){plans.delete(r.listingId);continue;}
          const candidate={...r,...plan,cost:r.price*r.quantity};
          if(!h||F.score(candidate,context.now)>F.score(h,context.now))h=candidate;
        }
        lastAnalysis=Math.round(performance.now()-start);
        if(!h){
          for(const r of live){
            if(r.retainedUntil>context.now)continue;
            stats[F.refusal(r,groups,Date.now())]++;
            drop(r.listingId);
          }
          return;
        }
        const selected=live.find(r=>r.listingId===h.listingId);
        const record='feira-lab:global:v1:listing:'+h.listingId;
        const preview=h.ready===true;
        const available=()=>current()&&!RotomBuyer.priority(n);
        const valid=()=>available()&&F.eligible(grant,h,env());
        const canOpen=()=>preview?available()&&F.eligible(grant,h,{...env(),now:Math.max(Date.now(),h.retainedUntil)}):valid();
        // exclusive() can decline without calling us. Keep only the exact
        // observation queued until ownership, never retry a started checkout.
        let started=false;
        await RotomBuyer.exclusive(n,async safe=>{
          if(queue.get(h.listingId)!==selected||!safe()||!canOpen()||!D.free())return;
          started=true;
          if(occupied.has(h.listingId))stats.resumed++;
          drop(h.listingId);
          const op=D.operation(()=>safe()&&available());
          const openedAt=Date.now();
          if(h.retainedUntil>openedAt)stats.early++;
          attempting=h.name;tried.add(h.listingId);notice='Conferindo '+h.name+' no RMT…';update();
          try{
            const item=h.kind==='item';
            const prepared=item?await op.prepareItem(h):await op.prepare(h,{mark(){}});
            if(!prepared||!op.valid())throw Error();
            if(preview){
              const wait=h.retainedUntil-Date.now();
              if(wait>0)await new Promise(resolve=>setTimeout(resolve,wait));
              if(!op.valid()||!valid())throw Error();
              const check=performance.now();
              const updated=await prices(n,[selected]);
              const fresh=F.choose(grant,[selected],{...env(),groups:updated});
              if(!fresh||!F.same(h,fresh)||h.pvp!==fresh.pvp||h.name!==fresh.name)throw Error();
              h=fresh;
              lastAnalysis=Math.round(performance.now()-check);
            }
            if(!op.valid()||!valid()||prepared.plan.total!==h.cost||
              prepared.plan.units!==h.quantity||prepared.plan.currency!=='Coins')throw Error();
            await locked(n,async()=>{
              const k=F.key(n),snapshot=await db.get([k,record,'rotom:radarPaused']);
              const stored=snapshot[k],latest=snapshot[record];
              if(!op.valid()||!valid()||snapshot['rotom:radarPaused']||
                 JSON.stringify(stored)!==JSON.stringify(grant)||!F.same(h,latest)||!F.eligible(stored,latest,env()))throw Error();
              const held=F.debit(stored,grant.token,h,env());
              if(!held)throw Error();
              Object.assign(held.orders.at(-1),{detectedAt:h.detectedAt,analysisMs:lastAnalysis,
                openedAt,releaseAt:h.retainedUntil||null});
              await write(held);
              if(g===epoch)state=held;
              // A partial write, navigation or interruption leaves this grant
              // disabled. Only one synchronous checkout can use this debit.
              let sent=false,skipped=false,reason='Sessão ou autorização mudou',draw;
              const diagnose=stage=>{reason=stage;};
              if(op.valid()&&valid()){
                reason='Anúncio ou ficha não reconfirmados';
                draw=proof?.beginDraw?.(h,n);
                sent=item?op.submitItem(h,prepared,diagnose,valid):op.submit(h,prepared,diagnose,valid);
                // An exception (including one during the click) leaves the
                // persisted pending reservation untouched, never refundable.
                skipped=sent===false&&op.valid()&&current()&&op.discard();
              }
              const sentAt=sent===true?Date.now():null;
              const next=skipped?F.skip(held,reason):F.finish(held,sent,sent?null:reason);
              if(sentAt)next.orders.at(-1).sentAt=sentAt;
              if(!current())next.enabled=false;
              await write(next);
              if(g===epoch){
                state=next;
                notice=sent?'Pedido enviado. Confira a entrega no jogo.':skipped?
                  'Lote ignorado sem envio. '+(next.enabled?'Buscando outras ofertas.':'Tentativa encerrada.'):
                  'Confirmação bloqueada. Teste interrompido.';
              }
              if(sent===true)proof?.sent('Feira',h,n,prepared.individual,sentAt,draw,
                (outcome,at)=>void reconcile(n,grant.token,next.orders.at(-1),outcome,'draw',at));
            });
          }catch{
            if(g===epoch)notice='Conferência interrompida. Confira o estado dos pedidos no jogo.';
          }finally{
            const restored=op.release();
            if(!restored&&g===epoch)notice+=' Confira os filtros do RMT.';
          }
        });
        if(!started&&queue.get(h.listingId)===selected){
          blocked=obstacle()||'lock';
          waiting([selected],blocked);
        }
      }catch{if(g===epoch){clear();notice='Falha de leitura. Aguardando nova página.';}}
      finally{
        attempting='';
        if(g===epoch){
          try{
            const p=await read(n);
            if(g===epoch){
              if(p?.token!==grant.token)clear();
              state=p?.nick===n?p:null;
            }
          }catch{if(g===epoch)error=true;}
        }
        working=false;
        if(!active()||status())clear();
        else if(queue.size)resume(g===epoch?blocked:'');
        else retry=80;
        update();
      }
    }
    function mount(host){
      const n=account(),root=document.createElement('section');
      root.id='fair-real';host.replaceChildren(root);
      const live=()=>root.isConnected&&n&&account()===n&&n===nick;
      const $=id=>root.querySelector('#fr-'+id);
      const small=s=>`<small>${esc(s)}</small>`;
      const reviewable=r=>r.status==='sent'&&!r.outcome&&r.sentAt&&Date.now()-r.sentAt>F.drawWindow;
      const entry=(r,review=false)=>{
        const status={lost:'Sem cobrança · sorteio perdido',delivered:'Entrega confirmada'}[r.outcome]||
          {sent:'Enviado · valor reservado',skipped:'Ignorado sem envio',blocked:'Confirmação bloqueada'}[r.status];
        return `<article><b>${esc(r.name)} × ${esc(String(r.quantity))} · ${esc(coins(r.cost))}</b>
          ${small(time(r.at)+' · #'+r.listingId+' · '+(status||'Interrompido, confira no jogo'))}
          ${r.resolvedAt?small((r.source==='review'?'Revisão manual':'Resultado do RMT')+' · '+time(r.resolvedAt)):''}
          ${r.detectedAt?small('Detectado '+time(r.detectedAt)+' · análise '+r.analysisMs+' ms'+
            (r.releaseAt?' · abertura '+(r.openedAt-r.releaseAt)+' ms da liberação':'')):''}
          ${r.sentAt?small('Envio '+(r.sentAt-(r.releaseAt||r.detectedAt))+' ms após '+(r.releaseAt?'a liberação prevista':'a detecção')):''}
          ${r.reason?small(r.reason):''}
          ${r.status==='sent'&&r.outcome!=='lost'?small('Alvo por unidade · '+coins(r.exit)+' · ganho estimado '+coins(r.profit)):''}
          ${review&&reviewable(r)?`<details class="fr-review" data-order="${esc(r.listingId)}">
            <summary>Revisar pedido</summary>
            ${small('Confira o resultado no RMT. A falta de recibo não prova derrota. Em caso de dúvida, mantenha a reserva.')}
            <label><input type="radio" name="review-${esc(r.listingId)}" value="delivered">Recebi o lote inteiro</label>
            <label><input type="radio" name="review-${esc(r.listingId)}" value="lost">Perdi e não paguei</label>
            <small role="status"></small><button disabled>Confirmar revisão</button></details>`:''}</article>`;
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
        #fair-real .fr-review label{display:flex;align-items:center;gap:7px;font-size:13px;margin:7px 0}
        #fair-real .fr-review input{width:16px;height:16px;flex:none}
        #fair-real .fr-review button{width:100%}
      </style>`;
      let lastState='';
      function refresh(){
        if(!root.isConnected){if(view?.refresh===refresh)view=null;return;}
        if(root.closest('.hidden')||document.hidden)return;
        if(!live()){root.textContent='Conta alterada. Reabra a Feira real.';return;}
        const p=state,on=!!p?.enabled;
        const totals=F.totals(p,n),review=on&&!p.once&&!!totals;
        const signature=JSON.stringify([p,loading,stopping,error,review&&p.orders.filter(reviewable).length]);
        if(lastState!==signature){
          lastState=signature;
          root.innerHTML=style+`<header><b>${on?"Compras ativas":"Feira real · Coins"}</b><button id="fr-sim">Simulação</button></header>
            ${small('Treinador · '+n)}<div id="fr-msg" role="status"></div>`;
          $('sim').onclick=()=>go('coins');
          if(loading||stopping){root.append('Conferindo a autorização…');return;}
          if(on){
            root.insertAdjacentHTML('beforeend',`<article class="fr-live"><strong>Restam ${coins(F.available(p,n))}</strong>
              <progress max="${p.budget}" value="${p.budget-F.available(p,n)}" aria-label="Limite utilizado"></progress>
              ${totals?small('Entregas confirmadas · '+coins(totals.confirmed))+small('Aguardando resultado · '+coins(totals.reserved))+
                (totals.released?small('Sem cobrança · '+coins(totals.released)):''):small('Confira o histórico do RMT.')}
              ${small(scope(p))}${small(labels[p.kind]+' · sem reinvestir')}
              ${p.once?'':small('Lotes recusados antes do envio ficam fora das próximas buscas e não consomem o limite.')}
              <div id="fr-live"></div><button class="fr-action" id="fr-stop">Desligar Feira real</button>
              <details><summary>Triagem e esperas da sessão</summary><div id="fr-stats"></div></details></article>`);
            $('stop').onclick=e=>{if(e.isTrusted&&live())void change(n,p.token,null);};
          }
          root.insertAdjacentHTML('beforeend',small('Margem estimada mínima de 15% após a comissão e um dia de pensão para Pokémon. Revenda manual. Pode haver prejuízo.')+
            small('O saldo do jogo não fica reservado. A autorização continua após recarregar até parar ou atingir o limite. Sem Gemas.')+
            (p?.orders?.length?`<h3>Histórico do teste</h3>${p.orders.slice().reverse().map(r=>entry(r,review)).join('')}`:'')+
            (p?.previous?.length?`<details><summary>Teste anterior · até 20 registros</summary>${p.previous.slice().reverse().map(r=>entry(r)).join('')}</details>`:''));
          for(const el of root.querySelectorAll('.fr-review')){
            const row=p.orders.find(r=>r.listingId===el.dataset.order);
            const button=el.querySelector('button'),info=el.querySelector('[role=status]');
            let choice='';
            el.onchange=e=>{
              choice=e.isTrusted?e.target.value:'';
              button.disabled=!choice;
              info.textContent=choice==='lost'?'Libera '+coins(row.cost)+' para novas compras automáticas.':
                choice==='delivered'?'Confirma o gasto de '+coins(row.cost)+' sem alterar o limite disponível.':'';
            };
            button.onclick=e=>{
              const selected=el.querySelector('input:checked');
              if(!e.isTrusted||!live()||!el.isConnected||!el.open||!choice||choice!==selected?.value||button.disabled)return;
              const outcome=choice;
              choice='';selected.checked=false;button.disabled=true;info.textContent='';
              void reconcile(n,p.token,row,outcome,'review',Date.now());
            };
          }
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
          small('Fila · '+queue.size+'/48 · '+[...plans.values()].filter(p=>p.ready).length+' com margem na fila')+
          (stats.prepared?small('Pré-avaliações · '+stats.prepared+' · '+prepMs+' ms na última'):'');
        const speed=collector.priorityStats?.();
        if($('stats'))$('stats').innerHTML=(speed?small('Resumos '+speed.summaries+' · '+speed.items+' itens no último · '+speed.drops+' quedas ou novas ofertas')+
          small('Detalhes '+speed.details+' · na espera '+speed.pending+(speed.delay==null?'':' · último em '+(speed.delay/1000).toFixed(1)+' s')+
            ' · Pokémon por menor preço '+speed.cheap):'')+
          small('Aberturas antecipadas '+stats.early+(lastAnalysis==null?'':' · última análise '+lastAnalysis+' ms'))+
          small('Acima do lote '+stats.cap+' · pouca liquidez '+stats.liquidity+
            ' · baixa confiança '+stats.confidence+' · outros filtros '+stats.other)+
          small('Primeira espera por lote · tela '+stats.screen+' · PvP '+stats.priority+' · outra compra '+stats.lock)+
          small('Retomados para conferência '+stats.resumed+' · fila cheia '+stats.full+' · expirados '+stats.expired);
      }
      view={refresh};refresh();
    }
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area!=='local'||!nick||working||stopping||loading)return;
      const change=changes[F.key(nick)];
      if(!change)return;
      const next=change.newValue;
      // Settling a sent order shouldn't discard the watch queue or telemetry.
      if(state&&next?.token===state.token&&next.enabled===state.enabled&&!next.pending&&
         next.orders?.length===state.orders.length&&F.totals(next,nick)){
        state=next;update();return;
      }
      void sync();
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
      if((!working&&!active())||status())clear();
      else if(queue.size&&!working&&!wakeTimer)void process();
      view?.refresh();
    },1000);
    void sync();
    return {observe,mount,summary,active,focus};
  }
  return {create};
})();
