'use strict';

// Only UI owned by this operation. All purchases use the ordinary, visible
// RMT card, exact game power and existing checkout, never a socket command.
globalThis.RotomSniperDOM=(()=>{
  const D=RotomBuyDOM,S=RotomSniperCore,C=RotomBuyCore;
  const {one,visible,text,controls,surface,busy}=D;
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const level=s=>C.amount(s.match(/^Nv\.?\s*([0-9.]+)/i)?.[1]);
  const trainer=()=>C.amount(text('#tr-level').replace(/^Nv\.?\s*/i,''));
  const teamSelector='.pvp-equipe-tab .pvp-slots';
  function readTeam(){
    const root=one('#modal:not(.hidden) '+teamSelector);
    if(!visible(root))return [];
    return [...root.querySelectorAll('.pvp-slot.cheio[data-pk]')].filter(visible).map(el=>{
      const stats=text('.pvp-slot-nv',el);
      return {id:el.dataset.pk,name:text('.pvp-slot-nome',el),level:level(stats),
        pvp:C.amount(stats.match(/⚔\s*([0-9.]+)/)?.[1])};
    });
  }
  const taken=()=>visible(one('#sessao-tomada'))||visible(one('#sessao-tomada-jogar'));
  const free=()=>!taken()&&one('#modal')?.classList.contains('hidden')&&!busy();
  function operation(safe){
    let owner='',manual=false,filters=null,secondary=null,individual=null,narrowed=false;
    let review=null,stale=false;
    const valid=()=>safe()&&!manual&&!document.hidden&&!taken();
    const takeover=e=>{if(e.isTrusted)manual=true;};
    for(const event of ['pointerdown','keydown','wheel'])window.addEventListener(event,takeover,true);
    const owned=()=>owner&&visible(one('#modal:not(.hidden) '+owner));
    function close(){
      if(!manual&&owned()&&!busy())controls('#modal-fechar')?.click();
      owner='';
    }
    function release(){
      try{
        if(!filters)return true;
        const safe=()=>valid()&&owned()&&!busy();
        const restored=!secondary||RotomSniperFilters.restore(secondary,safe);
        return RotomSniperFilters.restore(filters,safe)&&restored;
      }catch{return false;}
      finally{
        if(!taken())close();
        for(const event of ['pointerdown','keydown','wheel'])window.removeEventListener(event,takeover,true);
      }
    }
    // Observe only the modal we opened. The timer covers missed style changes,
    // loss of focus, revocation and replacement of the entire observed subtree.
    async function until(test,ms,watch=one('#modal')){
      const deadline=performance.now()+ms;
      while(valid()&&performance.now()<=deadline){
        const value=test();
        if(value)return value;
        await new Promise(resolve=>{
          function finish(){
            observer.disconnect();
            clearTimeout(timer);
            resolve();
          }
          const observer=new MutationObserver(finish);
          const timer=setTimeout(finish,110);
          if(watch)observer.observe(watch,{subtree:true,childList:true,attributes:true,characterData:true,
            attributeFilter:['class','disabled','data-retido-ate','hidden','aria-disabled','aria-hidden']});
        });
      }
      return null;
    }
    async function open(name,marker){
      if(!valid()||!free())return false;
      const button=controls('button[data-modal="'+name+'"]');
      if(!button)return false;
      owner=marker;
      button.click();
      return !!await until(()=>owned()&&!busy(),3200);
    }
    async function capture(){
      if(!await open('pvp',teamSelector))return [];
      const team=await until(()=>{const t=readTeam();return t.length===5?t:null;},1600);
      close();
      return team||[];
    }
    function card(hit){
      const root=one('#modal:not(.hidden) #cm-lista:not(.cm-lista-itens):not(.cm-lista-leilao)');
      if(!valid()||!visible(root)||!owned())return null;
      const fav=one('button.cm-fav[data-fav="'+hit.listingId+'"]',root);
      const el=fav?.closest('.cm-card.poke');
      return visible(el)?el:null;
    }
    async function search(hit,exactLevel=false){
      const filter=hit.currency==='Gemas'?'orb':hit.currency==='Coins'?'gold':null;
      if(!filter||!await open('community','#cm-lista'))return null;
      filters=RotomSniperFilters.capture(surface());
      if(!filters)return null;
      // Clearing the RMT filters also turns off grouping. Search a specific
      // species to avoid depending on its position on the unfiltered page.
      for(const selector of ['.cm-filtro[data-tipo="pokemon"]:not(.on)','#cm-limpar:not(.hidden)',
        '#cm-agregar.on','.cm-moeda[data-moeda-filtro="'+filter+'"]:not(.on)']){
        if(!valid()||!owned()||busy())return null;
        const el=controls(selector,surface());
        if(el){
          el.click();await wait(180);
          if(exactLevel&&selector.startsWith('.cm-filtro')&&valid()&&owned()&&!busy())
            secondary=RotomSniperFilters.capture(surface());
        }
      }
      if(!valid()||!owned()||busy())return null;
      // Narrow a manual lookup by level without hiding repriced offers.
      const F=RotomSniperFilters;
      const ranges=(secondary||filters).levels;
      if(exactLevel&&ranges.min!=null&&ranges.max!=null){
        for(const bound of ['min','max']){
          if(!valid()||!owned()||busy()||!F.setLevel(surface(),bound,String(hit.pokemon.level)))return null;
        }
        narrowed=['min','max'].every(b=>F.level(surface(),b)?.value===String(hit.pokemon.level));
      }
      const field=controls('input#cm-busca',surface());
      if(!field||field.readOnly||!one('.cm-filtro.on[data-tipo="pokemon"]',surface())||
        !one('.cm-moeda.on[data-moeda-filtro="'+filter+'"]',surface())||one('#cm-agregar.on',surface()))return null;
      field.value=hit.name;
      field.dispatchEvent(new Event('input',{bubbles:true}));
      return until(()=>card(hit),4400);
    }
    // Whole commodity lot, never a box, special serial or partial purchase.
    function itemCandidate(hit){
      const list=one('#modal:not(.hidden) #cm-lista.cm-lista-itens:not(.cm-lista-leilao)');
      if(!valid()||!owned()||!visible(list)||busy()||hit.currency!=='Coins'||
         !one('.cm-filtro.on[data-tipo="item"]',surface())||
         !one('.cmi-linha.on[data-item="'+hit.itemId+'"]',list))return null;
      const line=one('button.cmv-comprar[data-anuncio="'+hit.listingId+'"]',list)?.closest('.cmv-linha');
      if(!line||line.querySelector('.cm-retencao,[data-retido-ate],.cm-retido'))return null;
      const data=D.item(line),balance=D.balance('Coins');
      if(!data||!balance||balance<hit.cost)return null;
      const r=data.row;
      if(r.currency!=='Coins'||r.listingId!==hit.listingId||r.itemName!==hit.name||r.price!==hit.price||
        r.quantity!==hit.quantity||r.quantity*r.price!==hit.cost||!r.seller||
        RotomGuide.normalize(r.seller)===RotomGuide.normalize(D.account()))return null;
      return {...data,plan:{name:hit.name,currency:'Coins',price:r.price,units:r.quantity,total:hit.cost,
        balance,left:balance-hit.cost}};
    }
    async function prepareItem(hit){
      if(!Number.isSafeInteger(hit.itemId)||hit.itemId<1||!/^[1-9]\d{0,19}$/.test(hit.listingId)||
          hit.currency!=='Coins'||!await open('community','#cm-lista'))return null;
      filters=RotomSniperFilters.capture(surface());
      if(!filters)return null;
      // Filter changes can replace the list. Wait for the actual selected
      // category and its controls instead of sleeping after each click.
      const items=()=>owned()&&!busy()&&one('.cm-filtro.on[data-tipo="item"]',surface())&&
        one('#cm-lista.cm-lista-itens:not(.cm-lista-leilao)',surface());
      if(!valid()||!owned()||busy())return null;
      controls('.cm-filtro[data-tipo="item"]:not(.on)',surface())?.click();
      if(!await until(items,3000)||!valid()||!items())return null;
      controls('#cm-limpar:not(.hidden)',surface())?.click();
      const choice=await until(()=>items()&&!one('input#cm-busca',surface())?.value&&
        controls('#cm-lista.cm-lista-itens .cmi-linha[data-item="'+hit.itemId+'"]',surface()),3000);
      if(!choice||text('.cmi-nome b',choice)!==hit.name||!valid())return null;
      if(!choice.classList.contains('on'))choice.click();
      const gold=await until(()=>owned()&&!busy()&&text('.cmi-painel.aberto .cmp-tit b',surface())===hit.name&&
        controls('.cmi-painel.aberto .cmp-switch button[data-swmoeda="gold"]',surface()),2200);
      if(!gold||!valid())return null;
      if(!gold.classList.contains('on'))gold.click();
      const left=Math.max(0,(hit.retainedUntil||0)-Date.now());
      return until(()=>!(hit.retainedUntil>Date.now())&&itemCandidate(hit),3600+Math.min(left,1500));
    }
    // Remember the exact confirmation opened by the fair. A different sheet,
    // a manual takeover or a missing close control must never count as a skip.
    function remember(sheet,mon){
      const closeSelector=mon?'button#confirmar-nao':'button.cm-fechar';
      review={sheet,mon,closeSelector,cancel:controls(closeSelector,sheet)};
    }
    function discard(){
      if(!valid()||!owned())return false;
      if(stale)return !busy();
      if(!review)return false;
      const {sheet,mon,cancel,closeSelector}=review;
      review=null;
      if(!cancel||!visible(sheet)||busy(sheet)||cancel!==controls(closeSelector,sheet)||
        sheet!==one(mon?'#confirmar:not(.hidden)':'#modal .cm-folha')||
        !one(mon?'button#confirmar-sim':'button#cm-confirmar',sheet)||
        cancel.matches('#confirmar-sim,#cm-confirmar')||cancel.form&&cancel.type==='submit'||
        !/^(?:×|✕|x|fechar|cancelar|não)$/i.test(cancel.textContent.trim()))return false;
      cancel.click();
      return valid()&&owned()&&!visible(sheet)&&!busy();
    }
    function checkout(live,prepared,diagnose,guard){
      if(!live||live.button!==prepared.button||JSON.stringify(live.row)!==JSON.stringify(prepared.row)){
        stale=true;
        diagnose?.('Oferta mudou antes de abrir a confirmação');
        return null;
      }
      return D.checkout(live,null,()=>valid()&&(!guard||guard()),diagnose,guard?remember:null);
    }
    function submitItem(hit,prepared,diagnose,guard){
      const confirm=checkout(itemCandidate(hit),prepared,diagnose,guard);
      if(!confirm||!valid()||!owned()||!one('#modal .cm-folha')?.contains(confirm)||
        guard&&(!guard()||!review?.sheet.contains(confirm)))return false;
      review=null;
      confirm.click();
      return true;
    }
    function checkPower(el,hit){
      const ficha=one('#ficha.hidden');
      const button=controls('button.cm-ficha',el);
      if(!valid()||!ficha||!button||busy()||card(hit)!==el)return false;
      button.click();
      if(!visible(ficha))return false;
      try{
        const plates=[...ficha.querySelectorAll('.fi-placas-heroi .fi-placa')].filter(x=>
          RotomGuide.normalize(text('small span',x))==='poder no pvp');
        if(plates.length!==1||!visible(plates[0]))return false;
        const raw=text('b',plates[0]).match(/^⚔\s*([\d.]+)$/)?.[1]||
          plates[0].title.match(/^⚔\s*([\d.]+) ·/)?.[1];
        individual=globalThis.RotomProof?.code(ficha.innerText)||null;
        return C.amount(raw)===hit.pvp&&level(text('.fi-nivel-chip',ficha))===hit.pokemon.level&&
          text('.fi-nome',ficha)===hit.name&&valid()&&!busy(ficha);
      }finally{if(!manual)controls('#ficha-fechar',ficha)?.click();}
    }
    function candidate(hit){
      const el=card(hit);
      if(!el||busy()||el.querySelector('.selo-refino'))return null;
      const current=D.pokemon(el);
      if(!current||!S.matches(hit,current.row)||!current.row.seller||
         RotomGuide.normalize(current.row.seller)===RotomGuide.normalize(D.account()))return null;
      const balance=D.balance(hit.currency);
      if(!balance||balance<hit.price||trainer()<hit.pokemon.level)return null;
      const plan={name:hit.name,currency:hit.currency,price:hit.price,units:1,total:hit.price,balance,left:balance-hit.price};
      return {...current,plan,individual};
    }
    async function prepare(hit,trace){
      let el=await search(hit);
      trace.mark('search');
      if(!el)throw Error('Anúncio não localizado na vitrine.');
      const seller=text('.cm-vend b',el);
      if(!seller||!checkPower(el,hit))throw Error('Ficha ou poder divergente.');
      trace.mark('power');
      // The countdown only bounds preparation. The game must remove the seal
      // and enable the real button. A replaced card needs a fresh power check.
      const result=await until(()=>{
        const next=card(hit);
        if(!next)return null;
        if(text('.cm-vend b',next)!==seller)throw Error('Vendedor mudou.');
        if(next!==el){
          if(!checkPower(next,hit))throw Error('Ficha ou poder divergente.');
          el=next;
        }
        if(next.querySelector('.cm-retencao,[data-retido-ate],.cm-retido')||
          !controls('.cm-botoes button.cm-btn.comprar',next))return null;
        trace.mark('release');
        const current=candidate(hit);
        if(!current)throw Error('Preço, saldo ou dados do anúncio divergentes.');
        return current;
      },Math.min(S.prepareAhead+4000,Math.max(3500,(hit.retainedUntil||0)-Date.now()+3500)),surface());
      if(!result)throw Error(card(hit)?'Compra não liberada a tempo.':'Anúncio saiu da vitrine.');
      return result;
    }
    function submit(hit,prepared,diagnose,guard){
      const live=candidate(hit);
      const confirm=checkout(live,prepared,diagnose,guard);
      const sheet=one('#confirmar:not(.hidden)');
      if(!confirm||!sheet||!valid()||!owned()||!sheet.contains(confirm)||
        guard&&(!guard()||review?.sheet!==sheet)||
        text('#confirmar-texto .dlg-sub b',sheet)!==live.row.seller||
        level(text('#confirmar-texto .dlg-ator-sub',sheet))!==hit.pokemon.level)return false;
      review=null;
      confirm.click();
      return true;
    }
    async function verify(hit){
      const el=await search(hit,true);
      if(!el||!valid())return narrowed?'missing':'partial';
      const row=await until(()=>{const current=card(hit);return current&&D.pokemon(current)?.row;},1800);
      if(!row||row.listingId!==hit.listingId)return 'unavailable';
      const changed=row.currency!==hit.currency||row.price!==hit.price;
      const current={...hit,price:row.price,currency:row.currency};
      if(!S.matches(current,row))return 'different';
      if(!checkPower(card(hit),current))return 'power';
      const fresh=card(hit),latest=fresh&&D.pokemon(fresh)?.row;
      if(!latest||!S.matches(current,latest)||!latest.seller||
        RotomGuide.normalize(latest.seller)===RotomGuide.normalize(D.account()))return null;
      return changed?{price:row.price,currency:row.currency}:candidate(hit)?'confirmed':null;
    }
    return {valid,release,capture,verify,prepare,submit,prepareItem,submitItem,discard,interrupted:()=>manual};
  }
  return {readTeam,free,trainer,operation,taken};
})();
