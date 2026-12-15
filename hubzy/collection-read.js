'use strict';

// Observe the trainer's own cards. Neither a market listing nor chat can
// populate these boxes. A filtered page never replaces a complete reading.
globalThis.RotomCollectionRead=(()=>{
  const C=RotomCollection,D=RotomBuyDOM,P=RotomSniperDOM;
  const text=el=>el?.innerText?.replace(/\s+/g,' ').trim()||'';
  const norm=RotomGuide.normalize;
  const all=(root,query)=>[...root.querySelectorAll(query)].filter(D.visible);
  const trainer=()=>P.taken()?'':D.account();
  function card(el,byName){
    const p=RotomSeller.pokemon(el,byName);
    if(!p||!byName.has(norm(p.name)))return null;
    const root=RotomSeller.pokemonCard(el);
    const id=RotomMoves[p.name]?.[0];
    const special=!id||id>=2000||RotomCombat.isLegendary(id)||!!root.querySelector('.tm-selo,.shiny,[title*="Refino"]');
    const xp=/\bXP\b|exp\.\s*share/i.test(text(root));
    return {name:p.name,level:p.level,power:p.power,ivTotal:p.ivTotal,quality:p.quality,note:p.note,shiny:p.shiny,special,xp};
  }
  function depot(root){
    if(!D.visible(root))return null;
    const labels=all(root,'[role=tab],button,h2,h3,[role=heading]');
    const tabs=labels.map(el=>({el,m:norm(text(el)).match(/^(depot|colecao)\s*\(?([\d.]+)\)?$/)})).filter(x=>x.m);
    const selected=tabs.find(({el})=>el.getAttribute('aria-selected')==='true');
    const title=labels.map(el=>norm(text(el))).find(s=>/^(depot|colecao)$/.test(s));
    const name=selected?.m[1]||title;
    const tab=tabs.find(({m})=>m[1]===name);
    if(!tab)return null;
    const source=name==='depot'?'depot':'collection';
    const count=Number(tab.m[2].replaceAll('.',''));
    const list=root.querySelector('#depot-guardados');
    if(!Number.isSafeInteger(count)||!list)return null;
    // Check the destination as well as the tab. While changing tabs the
    // old rows can still be present for one frame.
    const content=norm(text(root));
    const marker=source==='depot'?'entram na venda':'fora da venda';
    if(!content.includes(marker))return null;
    if(count===0&&!/nada guardado|nenhum pokemon|vazi[ao]|nenhum guardado/.test(content))return null;
    return {source,count,list};
  }
  function observe({db,dex,changed}){
    const names=new Map(dex.map(p=>[norm(p.name),p.name]));
    let previous={},account='',pending=false,nextFarm=0,openFor=null;
    async function tick(force=false){
      if(pending||document.hidden)return;
      const nick=trainer();
      if(account!==nick){previous={};account=nick;nextFarm=0;changed();}
      if(!nick)return;
      const now=Date.now(),root=document.querySelector('#centro-depot-modal');
      if(!D.visible(root))openFor=null;
      else if(!openFor)openFor=nick;
      // A trainer switch can precede closing the previous trainer's dialog.
      const box=openFor===nick?depot(root):null;
      if(!box){
        delete previous.depot;delete previous.collection;
        if(!force&&now<nextFarm)return;
      }
      pending=true;
      try{
        const changes={},marks={};
        function collect(source,root,count){
          if(!root)return;
          const labels=all(root,'.pl-nome');
          if(source==='farm'&&!labels.length)return;
          const rows=labels.slice(0,1000).map(el=>card(el,names)).filter(Boolean);
          const partial=rows.length!==count||labels.length!==count||rows.some(p=>!C.valid(p));
          const mark=JSON.stringify([rows,partial,count]);
          if(!force&&previous[source]?.mark===mark&&now-previous[source].at<3600000)return;
          marks[source]={at:now,mark};
          changes[source]={rows,partial,at:now,count};
        }
        if(force||now>=nextFarm){
          const team=document.querySelector('#time');
          if(team)collect('farm',team,5);
          nextFarm=now+15000;
        }
        if(box)collect(box.source,box.list,box.count);
        if(!Object.keys(changes).length)return;
        const key=C.key(nick);
        const save=async()=>{
          const data=(await db.get(key))[key]||{};
          if(nick!==trainer()||document.hidden)return;
          for(const [source,next] of Object.entries(changes)){
            const old=data[source];
            if(old?.at>now)continue;
            data[source]=next.partial&&old?.rows?.length?{...old,partial:true}:next;
          }
          await db.set({[key]:data});
          if(account===nick)Object.assign(previous,marks);
        };
        if(navigator.locks)await navigator.locks.request(key,save);
        else await save();
      }catch{changed('Falha na leitura local. Abra o Depot novamente.');}
      finally{pending=false;}
    }
    setInterval(tick,1250);
    void tick();
    return tick;
  }
  // Limit interception to manual choices in the Pokémon listing picker
  // and the explicit "move to Depot" buttons. Never replay the event.
  function intent(target){
    const button=target.closest('button,[role=button]');
    if(!button||!D.visible(button)||button.matches(':disabled,[aria-disabled=true]'))return;
    if(/ver ficha/i.test(button.title+' '+button.getAttribute('aria-label')))return;
    if(button.closest('#centro-depot-modal')){
      const title=[button.title,button.getAttribute('aria-label'),text(button)].find(s=>/^(?:mandar para|devolver ao) (?:o )?depot\b/i.test(s));
      if(!title)return;
      let el=button.parentElement;
      while(el&&!el.querySelector('.pl-nome')&&el.id!=='centro-depot-modal')el=el.parentElement;
      return {type:'depot',label:el?.querySelectorAll('.pl-nome').length===1?text(el.querySelector('.pl-nome')):''};
    }
    const sheet=button.closest('.cm-folha,#modal-corpo');
    if(!sheet||!D.visible(sheet)||!/qual pok[eé]mon\?/i.test(text(sheet)))return;
    const label=text(button);
    if(!/\bNv\.?\s*[\d.]+/i.test(label))return;
    return {type:'market',label,code:globalThis.RotomProofDOM?.identity(button)};
  }
  function guard(getRows,deals){
    window.addEventListener('click',e=>{
      if(!e.isTrusted||!(e.target instanceof Element))return;
      const action=intent(e.target);
      if(!action)return;
      const rows=getRows(trainer());
      const m=action.label.match(/\bNv\.?\s*([\d.]+)/i);
      const name=norm(action.label.split(/\bNv\.?\s*\d/i)[0].replace(/^i\s+/,'').replace('✨','').trim());
      const matches=rows.filter(p=>norm(p.name)===name&&p.level===Number(m?.[1].replaceAll('.','')));
      const row=matches.length===1?matches[0]:null;
      const why=row?row.name+' · Nv. '+row.level+' · '+C.roles[row.role]+'\n'+row.why:
        'Não foi possível identificar uma ficha única. Confira o exemplar.';
      const question=action.type==='market'?'Continuar a seleção para anúncio no RMT?':
        'Mover para o Depot? Lá o Pokémon pode ser vendido ao NPC.';
      let confirmed=false;
      try{confirmed=window.confirm('Rotom Desk · Revisão da coleção\n'+why+'\n\n'+question);}
      finally{if(!confirmed){e.preventDefault();e.stopImmediatePropagation();}}
      if(action.type==='market')deals?.select(confirmed?row:null,action.code);
    },true);
  }
  return {observe,trainer,guard,intent,depot};
})();
