'use strict';

// Read only the active card and the two dialogs the trainer opens. Never open,
// dismiss, or scrape the contents of an arbitrary dialog (e.g. chat or RMT).
globalThis.RotomProgressRead=(()=>{
  const P=RotomProgress,D=RotomBuyDOM;
  const clean=s=>s?.replace(/\s+/g,' ').trim()||'';
  const norm=s=>RotomGuide.normalize(clean(s));
  const fieldSelector='[title*="ver a ficha completa" i],[aria-label*="ver a ficha completa" i]';
  function actorFrom(text){
    const name=clean(text.match(/^\s*(?:✨\s*)?([\p{L} .’'♀♂:\-\d]+?)\s*Nv\.?\s*[\d.]+/iu)?.[1]);
    const power=text.match(/\bP\s*([1-5])\b/i)?.[1];
    const iv=text.match(/\bIV\s*(\d{1,3})\b/i)?.[1];
    const quality=text.match(/\bQ\s*(\d[.,]\d{1,3})/i)?.[1];
    if(!name||name.length>60||!power||!iv||!quality)return null;
    return {name,id:[norm(name),power,iv,Number(quality.replace(',','.')),text.includes('✨')?1:0].join('|')};
  }
  function create(){
    let field,bar,multiplier,blocked=false,seen='',timerText='';
    function actor(){
      if(!field?.isConnected||!field.matches(fieldSelector))field=document.querySelector(fieldSelector);
      return field&&D.visible(field)?actorFrom(clean(field.innerText)):null;
    }
    function xp(level){
      if(!bar?.isConnected)bar=document.querySelector('[title*="xp para o nível" i],[aria-label*="xp para o nível" i]');
      return P.current(level,bar?.title||bar?.getAttribute('aria-label')||'');
    }
    function bonus(){
      if(!multiplier?.isConnected)multiplier=document.querySelector('[title*="Bônus de XP valendo" i],[aria-label*="Bônus de XP valendo" i]');
      const value=(multiplier?.title||multiplier?.getAttribute('aria-label')||'').match(/\+([\d.,]+)%/);
      return value?Math.round(Number(value[1].replaceAll('.','').replace(',','.'))*100):null;
    }
    function reset(switched){
      seen=timerText='';field=bar=multiplier=null;
      blocked=switched&&!!document.querySelector('#modal:not(.hidden),.modal:not(.hidden),dialog[open]');
    }
    function read(state,now){
      const windows=document.querySelectorAll('#modal:not(.hidden),.modal:not(.hidden),dialog[open],[role=dialog]:not(.hidden)');
      if(!windows.length){seen=timerText='';blocked=false;return false;}
      if(blocked)return false;
      for(const el of windows){
        if(!D.visible(el)||el.querySelector('[data-modal="community"]'))continue;
        const heading=norm(el.querySelector('#modal-titulo,h2,[role=heading]')?.innerText);
        if(heading==='bonus de xp'||[...el.querySelectorAll('h3')].some(x=>norm(x.innerText)==='bonus de xp')){
          const text=clean(el.querySelector('#modal-corpo')?.innerText||el.innerText);
          if(text===timerText)continue;
          const list=P.timers(text,now);
          if(list){state.timers=list;timerText=text;return true;}
        }
        const section=[...el.querySelectorAll('h3')].find(x=>norm(x.innerText).startsWith('habilidades do inicial'));
        if(!section||!D.visible(section))continue;
        const a=actor();
        if(!a||heading!==norm(a.name))continue;
        const n=P.starter(clean(el.innerText));
        if(n==null||seen===a.id+'|'+n)continue;
        P.confirm(state,a,n,now);
        seen=a.id+'|'+n;
        return true;
      }
      return false;
    }
    return {actor,xp,bonus,read,reset};
  }
  return {create,actorFrom};
})();
