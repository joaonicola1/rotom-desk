'use strict';

globalThis.RotomCommonCatch=(()=>{
  const D=RotomBuyDOM;
  const all=selector=>[...document.querySelectorAll(selector)];
  const button=document.createElement('button');
  const note=document.createElement('small');
  const reserve=10;
  let nick='', pending=null, nextAt=0, bodies;
  const pokeBall=element=>/^Pok[eé] Ball\b/i.test(element.title);
  const manual=()=>['#auto-ball-captura','#auto-ball-sem-parar']
    .every(selector=>document.querySelector(selector)?.checked===false);
  const count=()=>{
    const chips=all('#auto-ball-opts button.auto-chip').filter(pokeBall);
    return chips.length===1?ShinyMetrics.parseCount(chips[0].querySelector('.q')?.textContent):null;
  };
  function paint(){
    button.textContent=nick?'Parar auto catch':'Auto catch · Poké Ball';
    button.setAttribute('aria-pressed',String(!!nick));
  }
  function stop(message){
    nick='';pending=null;note.textContent=message;paint();
  }
  button.type='button';
  button.id='rotom-common-catch';
  button.title='Captura na hunt atual. Preserva 10 Poké Balls e usa uma por alvo.';
  button.onclick=()=>{
    if(nick)return stop('Auto catch parado.');
    const account=D.account();
    if(!account||!manual()||!(count()>reserve))return stop('Confira o estoque e desligue o auto catch do jogo.');
    nick=account;
    bodies=PilotCore.createQueue();
    note.textContent='Auto catch ligado. Reserva de 10 Poké Balls.';
    paint();
  };
  function tick(){
    const panel=document.querySelector('#auto-ball-opts');
    if(panel&&button.previousElementSibling!==panel)panel.after(button,note);
    if(!nick)return;
    if(D.account()!==nick||RotomSniperDOM.taken()||!manual())return stop('Auto catch interrompido.');
    const now=Date.now(), stock=count();
    if(pending){
      if(stock===pending.stock-1)pending=null;
      else if(stock!==pending.stock||now-pending.at>10000)return stop('Débito da Poké Ball não confirmado.');
      else return;
    }
    if(!Number.isSafeInteger(stock)||stock<=reserve)return stop('Reserva de Poké Balls atingida.');
    if(now<nextAt||document.hidden||!RotomSniperDOM.free())return;
    const chips=all('#caidos-bolas button.caidos-bola');
    const common=chips.filter(pokeBall);
    if(common.length!==1||!D.visible(common[0])||common[0].disabled)return;
    const rows=all('#caidos-lista button.caido[data-slot]').filter(el=>D.visible(el)&&!el.disabled)
      .flatMap(el=>{
        const width=el.querySelector('.caido-tempo i')?.style.width;
        const percent=width?.endsWith('%')?Number.parseFloat(width):NaN;
        return percent>=0&&percent<=101?[{el,slot:el.dataset.slot,remaining:percent*300}]:[];
      });
    const target=bodies.scan(rows,now,now);
    if(!target)return;
    const chip=common[0];
    if(!chip.classList.contains('on')){
      nextAt=now+1300;chip.click();return;
    }
    if(chips.filter(el=>el.classList.contains('on')).length!==1)return;
    target.entry.sent=true;
    pending={stock,at:now};
    nextAt=now+1300;
    target.row.el.click();
  }
  document.addEventListener('click',event=>{
    if(nick&&event.isTrusted&&event.target.closest?.('#caidos button,#auto-ball-opts button,#auto-ball-sem-parar,#auto-ball-captura')){
      stop('Controle de captura acionado.');
    }
  },true);
  paint();
  setInterval(tick,500);
  return {get active(){return !!nick;}};
})();
