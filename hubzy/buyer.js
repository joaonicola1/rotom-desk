'use strict';

// Hubzy only. A manual opt-in follows this trainer across documents.
// RMT orders remain single-use and are never persisted.
globalThis.RotomBuyer=(()=>{
  const C=RotomBuyCore,D=RotomBuyDOM;
  const RULES='rotom:rules', PAUSED='rotom:radarPaused';
  const fmt=n=>n.toLocaleString('pt-BR');
  const preference=account=>'rotom:restock:'+account;
  const checkpoint=account=>'rotom:restockProgress:'+account;
  const db=chrome.storage.local;
  let checked='',closing=false,reserved=false;
  let session=null,render=null,progress=null,last=null,badge=null,disconnected=false;
  let priority=()=>false;
  const view=()=>({account:D.account(),online:navigator.onLine&&!disconnected,visible:!document.hidden,now:Date.now()});
  const taken=()=>!!globalThis.RotomSniperDOM?.taken?.();
  const permitted=s=>!taken()&&session===s&&!s.stopping&&!closing&&C.allowed(s.p,view())&&!document.querySelector('[data-rotom-status="pilot"]');
  function finish(msg){
    const s=session;
    if(!s)return;
    session=null;
    clearInterval(s.timer);
    for(const job of s.jobs)job.pending?.observer?.disconnect();
    s.controller?.abort();
    s.release?.();
    if(s.p.mode==='shop')D.closeShop(s);
    last={account:s.p.account,text:new Date().toLocaleTimeString('pt-BR')+' · '+msg};
    badge?.();
    render?.();
  }
  // Only an explicit stop changes the stored switch. A disconnect, page
  // transition or trainer change merely releases this document's lock.
  async function stop(){
    const s=session;
    if(!s||s.p.mode!=='shop')return finish('Compra automática interrompida.');
    if(s.stopping)return;
    s.stopping=true;
    const key=preference(s.p.account);
    try{
      await db.set({[key]:{...s.config,enabled:false},[checkpoint(s.p.account)]:null});
      if(session===s)finish('Reposição desligada.');
    }catch{
      if(session!==s)return;
      s.stopping=false;
      pause(s,'Não foi possível salvar o desligamento. Tente desligar novamente.');
    }
  }
  function pause(s,message){
    if(session!==s)return;
    s.paused=true;
    s.hint=message;
    D.closeShop(s);
    progress?.();
  }
  // Keep in-flight orders separate so a late stock update cannot re-enable a
  // trainer after stop. Never store DOM references, credentials or balances.
  function record(s){
    const jobs=s.jobs.map(j=>j.pending?{before:j.pending.before}:j.filling?{filling:true}:null);
    return {[checkpoint(s.p.account)]:{id:s.config.id,jobs}};
  }
  function sameConfig(s,value){
    const p=C.restore(value,s.p.account,RotomMarketRadar.equipment);
    return !!p&&value.id===s.config.id&&p.items.length===s.p.items.length&&
      p.items.every((x,i)=>['name','category','min','goal'].every(k=>x[k]===s.p.items[i][k]));
  }
  function saveProgress(s){
    return db.set(record(s)).catch(()=>{
      pause(s,'Reposição pausada. Falha ao salvar o andamento. Desligue e ative novamente.');
    });
  }
  async function unchanged(p){
    if(p.mode==='shop')return true;
    const saved=await chrome.storage.local.get([RULES,PAUSED]);
    return !saved[PAUSED]&&JSON.stringify(saved[RULES]??[])===JSON.stringify(p.rules);
  }
  // Capture short-lived increases even if the game consumes more items
  // between ticks. Only the regular loop can submit a purchase.
  function observeDelivery(s,job){
    const {item,pending}=job;
    if(!pending||!permitted(s))return;
    const stock=job.stock=D.chips(item);
    if(stock==null||stock<=pending.before)return;
    pending.observer?.disconnect();
    job.pending=null;
    job.filling=pending.more&&stock<item.goal;
    saveProgress(s);
    s.recent='Estoque de '+item.name+' atualizado para '+fmt(stock)+'.';
  }
  async function inventory(s){
    const now=Date.now(),v=view();
    if(v.account&&v.account!==s.p.account)return finish('Conta alterada.');
    if(!v.online||!v.account)return 'Aguardando a conta e a conexão do jogo.';
    if(taken())return 'Jogo pausado em outra sessão.';
    if(!permitted(s))return 'Aguardando o piloto parar.';
    const balance=D.balance('Coins');
    if(balance==null)return 'Aguardando o saldo em Coins.';
    let waiting='',next=null;
    for(const job of s.jobs){
      if(job.pending)observeDelivery(s,job);
      const {item}=job,stock=job.stock=D.chips(item);
      if(stock==null){waiting||='Aguardando o estoque de '+item.name+'.';continue;}
      if(job.pending){waiting||='Aguardando confirmação de '+item.name+'.';continue;}
      if(job.filling&&stock>=item.goal){job.filling=false;saveProgress(s);}
      if(!job.filling&&stock>=item.min)continue;
      if(job.price&&C.batch(item,stock)*job.price>balance){
        waiting||='Aguardando saldo para '+item.name+'.';
        continue;
      }
      if(job.retry>now){waiting||=job.reason;continue;}
      next??=job;
    }
    // Keep observing deliveries. A pending purchase must settle before lending
    // the lock, but we can defer the next batch and release our own shelf.
    if(priority(s.p.account)){
      D.closeShop(s);
      return 'Aguardando o sniper de PvP.';
    }
    if(!next){
      D.closeShop(s);
      return waiting||'Estoque em dia. Monitorando…';
    }
    const {item}=next;
    // A player-owned window is not a shop failure. Retry on the next tick
    // after it closes, with a new stock and balance check.
    if(D.blocked(s)){
      s.focus=null;
      return 'Reposição em fila · Feche a janela do jogo para repor '+item.name+'.';
    }
    const {candidate,message,price}=D.restock(s,item,next.filling);
    if(!candidate){
      if(price){
        next.price=price;s.focus=null;
        D.closeShop(s);
        return message;
      }
      if(s.focus!==item){s.focus=item;s.since=now;}
      // Let the other categories run if this shelf has not synchronized.
      if(now-s.since>5000){
        next.retry=now+15000;next.reason=message;s.focus=null;
        D.closeShop(s);
      }
      return message;
    }
    s.focus=null;
    // Persist the pending quantity before the click. After a reload we
    // must see the inventory rise before sending another order for this item.
    const {row,plan}=candidate;
    const authorized=()=>permitted(s)&&!s.paused&&D.owned(s);
    next.pending={before:row.stock,more:row.stock+plan.units<item.goal};
    await saveProgress(s);
    if(session!==s||s.stopping||s.paused)return;
    const key=preference(s.p.account);
    const saved=await db.get(key);
    if(session!==s||s.stopping)return;
    if(!sameConfig(s,saved[key]))return finish('Configuração alterada.');
    if(priority(s.p.account)){
      next.pending=null;
      D.closeShop(s);
      await saveProgress(s);
      return 'Aguardando o sniper de PvP.';
    }
    const button=authorized()&&D.checkout(candidate,item,authorized);
    if(!button||!authorized()){
      next.pending=null;
      D.closeShop(s);
      await saveProgress(s);
      next.retry=Date.now()+5000;
      return next.reason='O pedido mudou. Aguardando uma nova leitura da loja.';
    }
    next.price=null;
    next.pending.observer=D.watchStock(item,()=>observeDelivery(s,next));
    button.click();
    observeDelivery(s,next);
    D.closeShop(s);
    return next.pending?'Aguardando '+fmt(plan.units)+' × '+item.name+'.':'Monitorando o estoque…';
  }
  async function tick(s){
    if(session!==s||s.busy||s.stopping||s.paused||reserved)return;
    s.busy=true;
    try{
      const p=s.p;
      if(p.mode==='shop'){
        const hint=await inventory(s);
        if(!s.paused){
          s.hint=hint;
          const queued=hint?.startsWith('Reposição em fila');
          if(s.queued!==queued){s.queued=queued;badge?.();}
        }
        if(session===s)progress?.();
        return;
      }
      if(!permitted(s))return finish('Prazo encerrado ou jogo indisponível. Ative de novo para continuar.');
      const now=Date.now();
      const time=Math.ceil((p.start+C.ttl-now)/1000);
      s.remaining=Math.floor(time/60)+':'+String(time%60).padStart(2,'0');
      const ready=D.next(p);
      s.hint=ready?'Conferindo o pedido…':D.waitMessage(p);
      progress?.();
      if(!ready){
        if(now>=s.refresh){s.refresh=now+15000;D.refresh();}
        return;
      }
      const ok=await unchanged(p);
      if(session!==s)return;
      if(!ok||!permitted(s))return stop();
      const candidate=D.next(p);
      if(!candidate)return;
      const button=D.checkout(candidate,p,()=>permitted(s));
      if(session!==s)return;
      if(!button||!permitted(s))return finish('Divergência na confirmação. Nenhum pedido enviado. Confira a janela do jogo.');
      const {plan:q}=candidate;
      // A market order consumes its authorization before the game's handler.
      finish('Tentativa de compra de '+fmt(q.units)+' × '+q.name+' por '+fmt(q.total)+' '+q.currency+'. Confira o resultado no jogo.');
      button.click();
    }catch{
      if(s.p.mode==='shop')pause(s,'Reposição pausada. Não foi possível validar o pedido. Confira a loja.');
      else if(session===s)finish('Não foi possível validar a compra. Confira o jogo antes de reativar.');
    }finally{s.busy=false;}
  }
  function arm(p,event){
    if(!event?.isTrusted||session||reserved||!navigator.locks||C.validate(p)||document.hidden)return;
    if(!C.allowed(p,view()))return render?.('Sem conexão com o jogo ou conta alterada. Tente novamente.');
    if(p.mode==='shop'){
      const config={v:1,id:crypto.randomUUID(),enabled:true,account:p.account,items:p.items};
      if(C.restore(config,p.account,RotomMarketRadar.equipment))start(p,config,false);
    }else start(p);
  }
  function start(p,config,resuming=false){
    const shop=p.mode==='shop';
    const s=session={p,config,refresh:Date.now()+1000,jobs:shop?p.items.map(item=>({item})):[]};
    checked=p.account;
    const options={ifAvailable:true};
    if(resuming){
      s.controller=new AbortController();
      options.signal=s.controller.signal;
      delete options.ifAvailable;
      s.hint='Aguardando a liberação da compra por outra aba…';
    }
    badge?.();render?.();
    navigator.locks.request('rotom-desk-compra',options,async lock=>{
      if(session!==s||s.stopping)return;
      if(!lock)return finish('Outra aba já está comprando neste perfil.');
      if(resuming){
        // Another tab may have submitted a purchase while this one waited.
        const key=preference(p.account),orders=checkpoint(p.account);
        const data=await db.get([key,orders]);
        if(session!==s||s.stopping)return;
        if(!sameConfig(s,data[key]))return finish('Configuração alterada.');
        const jobs=C.resumeJobs(p.items,config.id,data[orders]);
        if(!jobs)return pause(s,'Andamento indisponível. Confira o estoque antes de desligar e ativar novamente.');
        s.jobs=jobs;
      }else{
        const ok=await unchanged(p);
        if(session!==s||s.stopping)return;
        if(!ok||!permitted(s))return finish('O jogo ou a configuração mudou. Tente novamente.');
        if(shop)await db.set({[preference(p.account)]:config,...record(s)});
      }
      if(session!==s||s.stopping)return;
      const hold=new Promise(done=>{s.release=done;});
      s.locked=true;
      s.timer=setInterval(()=>tick(s),shop?1200:700);
      tick(s);
      return hold;
    }).catch(()=>{
      if(session!==s)return;
      if(resuming)pause(s,'Não foi possível retomar a reposição. Confira o armazenamento do Hubzy.');
      else finish('Não foi possível salvar ou iniciar a compra.');
    });
  }
  // The trainer often appears after the extension loads. Read storage once
  // per account change, even if the Guide was never opened.
  async function restore(){
    if(closing||reserved||!navigator.locks||!globalThis.RotomMarketRadar)return;
    const account=D.account();
    if(session&&account&&session.p.account!==account)finish('Conta alterada.');
    if(session||!account||checked===account)return;
    checked=account;
    const key=preference(account);
    try{
      const saved=(await db.get(key))[key];
      if(session||closing||checked!==account)return;
      if(D.account()!==account){checked='';return;}
      const p=C.restore(saved,account,RotomMarketRadar.equipment);
      if(p)start(p,saved,true);
    }catch{checked='';}
  }
  setInterval(restore,1000);
  setTimeout(restore,0);
  const stopMarket=()=>{if(session?.p.mode==='market')stop();};
  window.addEventListener('pagehide',()=>{closing=true;finish('Página fechada.');});
  window.addEventListener('pageshow',()=>{if(closing){closing=false;checked='';restore();}});
  window.addEventListener('offline',stopMarket);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopMarket();});
  window.addEventListener('keydown',e=>{if(e.key==='Escape')stopMarket();},true);
  // Yield the native shop to the player if they interact with it.
  document.addEventListener('pointerdown',e=>{
    if(session?.shop&&e.isTrusted&&e.target.closest?.('#modal'))session.shop=null;
  },true);
  window.addEventListener('feira-lab:bridge-status',e=>{
    try{
      const {state}=JSON.parse(e.detail);
      if(['connecting','disconnected','error'].includes(state)){disconnected=true;stopMarket();}
      if(state==='ready')disconnected=false;
    }catch{stopMarket();}
  });
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local')return;
    if(changes[RULES]||changes[PAUSED])stopMarket();
    const change=changes[preference(session?.p.account||D.account())];
    if(!change)return;
    if(session?.p.mode==='shop'&&!sameConfig(session,change.newValue))finish('Reposição desligada.');
    if(!session){checked='';restore();}
  });
  // A running restock already holds this profile's purchase lock. Lend it
  // only between ticks, with no shelf or unconfirmed delivery in flight.
  function canReserve(){
    const s=session;
    return !reserved&&!!navigator.locks&&(!s||s.p.mode==='shop'&&s.locked&&!s.busy&&!s.shop&&
      !s.stopping&&!s.paused&&!s.jobs.some(j=>j.pending));
  }
  async function exclusive(account,work){
    if(!canReserve())return;
    const s=session;
    const safe=()=>!closing&&!disconnected&&navigator.onLine&&session===s&&!s?.stopping&&
      D.account()===account&&!document.querySelector('[data-rotom-status="pilot"]');
    if(!safe())return;
    reserved=true;
    try{
      if(s)return await work(safe);
      return await navigator.locks.request('rotom-desk-compra',{ifAvailable:true},
        lock=>lock&&safe()?work(safe):undefined);
    }finally{reserved=false;}
  }
  return {arm,stop,exclusive,canReserve,preference,priority:account=>priority(account),prioritize(check){priority=check;},
    snapshot:()=>({session,last}),bind(draw,update){render=draw;progress=update;},
    onStatus(fn){badge=fn;}};
})();
