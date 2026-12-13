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
  const free=()=>one('#modal')?.classList.contains('hidden')&&!busy();
  function operation(safe){
    let owner='',manual=false;
    const valid=()=>safe()&&!manual&&!document.hidden;
    const takeover=e=>{if(e.isTrusted)manual=true;};
    for(const event of ['pointerdown','keydown','wheel'])window.addEventListener(event,takeover,true);
    const owned=()=>owner&&visible(one('#modal:not(.hidden) '+owner));
    function close(){
      if(!manual&&owned()&&!busy())controls('#modal-fechar')?.click();
      owner='';
    }
    function release(){
      close();
      for(const event of ['pointerdown','keydown','wheel'])window.removeEventListener(event,takeover,true);
    }
    async function until(test,ms){
      const deadline=Date.now()+ms;
      while(valid()&&Date.now()<=deadline){
        const value=test();
        if(value)return value;
        await wait(110);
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
    async function search(hit){
      if(!await open('community','#cm-lista'))return null;
      // Clearing the RMT filters also turns off grouping. Search a specific
      // species to avoid depending on its position on the unfiltered page.
      for(const selector of ['.cm-filtro[data-tipo="pokemon"]:not(.on)','#cm-limpar:not(.hidden)',
        '#cm-agregar.on','.cm-moeda[data-moeda-filtro="gold"]:not(.on)']){
        if(!valid()||!owned()||busy())return null;
        const el=controls(selector,surface());
        if(el){el.click();await wait(180);}
      }
      if(!valid()||!owned()||busy())return null;
      const field=controls('input#cm-busca',surface());
      if(!field||field.readOnly||!one('.cm-filtro.on[data-tipo="pokemon"]',surface())||
        !one('.cm-moeda.on[data-moeda-filtro="gold"]',surface())||one('#cm-agregar.on',surface()))return null;
      field.value=hit.name;
      field.dispatchEvent(new Event('input',{bubbles:true}));
      return until(()=>card(hit),4400);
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
      const balance=D.balance('Coins');
      if(!balance||balance<hit.price||trainer()<hit.pokemon.level)return null;
      const plan={name:hit.name,currency:'Coins',price:hit.price,units:1,total:hit.price,balance,left:balance-hit.price};
      return {...current,plan};
    }
    async function prepare(hit){
      const el=await search(hit);
      if(!el||!checkPower(el,hit))return null;
      // Ignore a collector countdown for execution. The game removes the
      // actual retention seal and enables the native button when ready.
      return until(()=>card(hit)===el&&candidate(hit),Math.min(16000,
        Math.max(3000,(hit.retainedUntil||0)-Date.now()+3500)));
    }
    function submit(hit,prepared){
      const live=candidate(hit);
      if(!live||live.button!==prepared.button||JSON.stringify(live.row)!==JSON.stringify(prepared.row))return false;
      const confirm=D.checkout(live,null,valid);
      const sheet=one('#confirmar:not(.hidden)');
      if(!confirm||!sheet||!valid()||!owned()||!sheet.contains(confirm)||
        text('#confirmar-texto .dlg-sub b',sheet)!==live.row.seller||
        level(text('#confirmar-texto .dlg-ator-sub',sheet))!==hit.pokemon.level)return false;
      confirm.click();
      return true;
    }
    return {valid,release,capture,prepare,submit};
  }
  return {readTeam,free,trainer,operation};
})();
