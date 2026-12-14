'use strict';

// Read only the visible competition dialog. Never scrape chat, participants,
// order forms or a hidden tab. Game buttons are never triggered here.
globalThis.RotomCompetitionRead=(()=>{
  const C=RotomCompetition;
  const squish=s=>String(s||'').replace(/\s+/g,' ').trim();
  const txt=el=>squish(el?.innerText);
  const visible=el=>!!el?.getClientRects().length&&el.checkVisibility({checkVisibilityCSS:true});
  const all=(el,q)=>[...el.querySelectorAll(q)];
  function readEvent(find,now){
    const dialog=document.querySelector('#modal:not(.hidden) #modal-corpo');
    if(!visible(dialog))return null;
    const heading=txt(document.querySelector('#modal-titulo'))||txt(dialog.querySelector('h3'));
    if(!/torneio|showdown|campeonato|amador|mundial/i.test(heading)&&!dialog.querySelector('[title*="⚔"],[aria-label*="⚔"]')&&
       !dialog.querySelector('[class*="torn"],[class*="camp"]'))return null;
    const text=txt(dialog).slice(0,2800);
    if(!/sua seed/i.test(text))return null;
    const labels=all(dialog,'[title*="⚔"],[aria-label*="⚔"]').filter(visible)
      .map(el=>[el.title,el.getAttribute('aria-label')].find(t=>t?.includes('⚔')&&t.includes('Nv')));
    return C.event({text,labels},find,now);
  }
  function readEditor(find){
    // The ranked summary and its editor both say "Sua equipe de PvP".
    // Only a visible editor has a board with individually labelled cells.
    const board=all(document,'[aria-label="Arena do tabuleiro"],[aria-label^="Casa "]').find(visible);
    if(!board)return null;
    let root=board.parentElement,heading;
    while(root&&root!==document.body){
      heading=all(root,'h2,h3,[role="heading"]').find(el=>
        visible(el)&&/^(?:sua )?equipe (?:do|da|de) (?:showdown|campeonato|amador|mundial|pvp)\b/i.test(txt(el)));
      if(heading)break;
      root=root.parentElement;
    }
    if(!heading)return null;
    const text=txt(root).slice(0,800);
    const mode=RotomGuide.normalize(txt(heading)).match(/\b(showdown|amador|mundial|pvp)\b/)?.[1]||
      RotomGuide.normalize(text).match(/\b(showdown|amador|mundial)\b/)?.[1]||
      (/campeonato/i.test(txt(heading))?'championship':null);
    if(!mode)return null;
    const bench=new Map();
    const nodes=all(root,'[draggable="true"],[title^="Arraste"],[aria-label^="Arraste"],[aria-label="Ver ficha"],[title="Ver ficha"]');
    for(const node of nodes.slice(0,400)){
      if(!visible(node))continue;
      let card=node;
      while(card&&card!==root){
        const content=txt(card);
        if(content.length>350)break;
        if(content.includes('⚔')&&content.includes('Nv')&&/\bIV\s*\d/i.test(content)){
          const m=C.member(content,mode,find);
          if(m)bench.set(C.identity(m),m);
          break;
        }
        card=card.parentElement;
      }
    }
    if(!bench.size)return null;
    const cells=all(root,'[aria-label^="Casa "]').map(el=>el.getAttribute('aria-label').match(/^Casa (\d+): (.+)$/i))
      .filter(Boolean).map(m=>({cell:Number(m[1]),name:find(m[2])?.name})).filter(t=>t.name&&t.cell>=1&&t.cell<=30);
    return {mode,bench:[...bench.values()].slice(0,100),cells};
  }
  function observe({db,find,changed}){
    let previous='',pending=false,lastEvent=null;
    async function tick(){
      if(pending||document.hidden||RotomSniperDOM.taken())return;
      const now=Date.now(),nick=txt(document.querySelector('#tr-nick'));
      if(!nick||nick==='—'||nick==='-')return;
      pending=true;
      try{
        const editor=readEditor(find);
        const event=editor?null:readEvent(find,now);
        if(event)lastEvent={mode:event.mode,at:now,nick};
        if(editor?.mode==='championship'){
          if(lastEvent?.nick!==nick||now-lastEvent.at>300000||!['amador','mundial'].includes(lastEvent.mode))return;
          editor.mode=lastEvent.mode;
        }
        if(!event&&!editor){previous='';return;}
        const mark=JSON.stringify([nick,event&&{...event,at:0},editor]);
        if(mark===previous)return;
        const key=C.key(nick);
        const save=async()=>{
          const old=(await db.get(key))[key]||{};
          if(txt(document.querySelector('#tr-nick'))!==nick||RotomSniperDOM.taken())return;
          const mode=event?.mode||editor.mode;
          const last=old[mode];
          let next;
          if(event){
            const same=last?.edition===event.edition;
            next={...(same?last:{}),...event};
            if(same&&!event.team.length&&event.slots===5&&last.power===event.power)next.team=last.team;
          }else{
            if(mode!=='pvp'&&(!last||last.start<now||now-last.at>3600000))return;
            const cells=last?.cells&&last.benchAt&&now-last.benchAt<300000?last.cells:editor.cells;
            next={...last,bench:editor.bench,cells,benchAt:now};
          }
          await db.set({[key]:{...old,[mode]:next}});
          previous=mark;
          changed();
        };
        if(navigator.locks)await navigator.locks.request(key,save);
        else await save();
      }catch{changed('Não foi possível registrar a equipe. Abra a edição novamente.');}
      finally{pending=false;}
    }
    setInterval(tick,1300);
    return tick;
  }
  return {readEditor,readEvent,observe};
})();
