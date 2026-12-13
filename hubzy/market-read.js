'use strict';

// Use the game's own read controls and keep our place in the market. Never
// dismiss a modal that the trainer had open or took over while we were reading.
globalThis.RotomMarketRead=(()=>{
  const D=RotomBuyDOM,M=RotomBook;
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const signal=detail=>window.dispatchEvent(new CustomEvent('feira-lab:book-read',{detail}));
  async function read(name,alive){
    const result=await RotomBuyer.exclusive(name,async safe=>{
      const listen=['pointerdown','keydown','wheel'];
      let manual=false,opened=false,changed=false,sheet=null;
      const takeover=e=>{if(e.isTrusted)manual=true;};
      const valid=()=>safe()&&alive()&&!manual&&!document.hidden&&D.account()===name;
      const market=()=>D.controls('#cm-meus',D.surface()||document);
      const waitFor=async test=>{
        const deadline=Date.now()+6500;
        while(valid()&&Date.now()<deadline){
          if(test())return;
          await sleep(85);
        }
        throw Error('Não consegui confirmar a leitura. Feche os menus e tente novamente.');
      };
      async function page(type,action){
        let data;
        function receive(e){
          try{data=M.clean(JSON.parse(e.detail),type);}catch{}
        }
        window.addEventListener('feira-lab:book-result',receive);
        try{
          signal(type);
          action();
          await waitFor(()=>data);
          return data;
        }finally{signal('');window.removeEventListener('feira-lab:book-result',receive);}
      }
      if(!valid()||!RotomSniperDOM.free())throw Error('Feche os menus do jogo antes de atualizar.');
      for(const event of listen)window.addEventListener(event,takeover,true);
      try{
        const button=D.controls('button[data-modal="community"]');
        if(!button)throw Error('RMT indisponível.');
        const own=await page('meus',()=>{
          opened=true;button.click();
          const tab=market();
          if(valid()&&tab&&!tab.classList.contains('on')&&!D.busy()){tab.click();changed=true;}
        });
        await waitFor(()=>market()?.classList.contains('on')&&!D.busy());
        const sales=await page('historico',()=>{
          D.controls('#cm-historico',D.surface())?.click();
          sheet=D.one('#cm-hist-corpo')?.closest('.cm-folha');
        });
        if(!valid()||!D.visible(sheet)||!market()?.classList.contains('on'))throw Error('O RMT mudou durante a leitura.');
        return {own,sales};
      }finally{
        for(const event of listen)window.removeEventListener(event,takeover,true);
        if(opened&&!manual&&D.account()===name){
          if(D.visible(sheet))D.controls('.cm-fechar',sheet)?.click();
          if(!D.busy()&&changed&&market()?.classList.contains('on'))market().click();
          if(!D.busy()&&market())D.controls('#modal-fechar')?.click();
        }
      }
    });
    if(!result)throw Error('Aguarde a automação em andamento terminar e tente de novo.');
    return result;
  }
  return {read};
})();
