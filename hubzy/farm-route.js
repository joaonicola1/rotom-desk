'use strict';

(()=>{
  const D=RotomBuyDOM;
  const route=[[1,'Geodude'],[10,'Diglett'],[20,'Sandshrew'],[40,'Graveler'],[60,'Onix']];
  const label=element=>element.textContent.trim();
  const unique=nodes=>nodes.length===1?nodes[0]:null;
  const all=selector=>[...document.querySelectorAll(selector)];
  const usable=el=>D.visible(el)&&!el.matches(':disabled,[aria-disabled=true]');
  const visibleButtons=()=>all('button').filter(usable);
  const account=()=>D.account();
  const key=nick=>'rotom:farm-route:kanto:'+nick;
  const enabled=nick=>nick&&localStorage.getItem(key(nick))==='on';
  const trainerLevel=()=>Number(document.querySelector('#tr-level, #tr-lv, #tr-nivel')
    ?.textContent.match(/^(?:Nv\.?\s*)?([\d.]+)$/i)?.[1].replace(/\./g,''));
  const area=(name,level)=>unique(all('button[title],button[aria-label]').filter(button=>
    usable(button)&&[button.title,button.getAttribute('aria-label')]
      .includes(name+' — nível '+level)));
  const mapHeading=()=>unique(all('h1,h2,h3,[role="heading"]')
    .filter(element=>D.visible(element)&&label(element)==='MAPA'));
  const huntTitle=([level,name])=>'Abrir a ficha de '+name+' na Pokedex';
  const current=()=>route.find(step=>visibleButtons().some(button=>
    [button.title,button.getAttribute('aria-label')].includes(huntTitle(step))&&
    label(button).startsWith(step[1]+' · nível '+step[0])));
  const button=document.createElement('button');
  button.type='button';
  button.title='Kanto: Geodude 1, Diglett 10, Sandshrew 20, Graveler 40, Onix 60';
  let running=false, retryAt=0, status='', lastInput=0;
  for(const event of ['pointerdown','keydown'])window.addEventListener(event,e=>{
    if(e.isTrusted)lastInput=Date.now();
  },true);
  button.onclick=()=>{
    const nick=account();
    if(!nick)return;
    localStorage.setItem(key(nick),enabled(nick)?'off':'on');
    status='';retryAt=0;
    void tick();
  };
  async function tick(){
    const nick=account();
    const on=enabled(nick);
    const map=unique(visibleButtons().filter(el=>[label(el),el.title,el.getAttribute('aria-label')].includes('Mapa')));
    if(map&&button.previousElementSibling!==map){
      button.className=map.className;
      map.after(button);
    }
    const caption='Rota Kanto '+(on?'ligada':'desligada');
    if(button.textContent!==caption)button.textContent=caption;
    button.setAttribute('aria-pressed',String(!!on));
    button.title=status||'Kanto: Geodude 1, Diglett 10, Sandshrew 20, Graveler 40, Onix 60';
    if(running||!on||!map||Date.now()<retryAt)return;
    const from=current(),target=route.findLast(([level])=>trainerLevel()>=level);
    const started=lastInput;
    const safe=()=>account()===nick&&enabled(nick)&&!document.hidden&&
      !RotomSniperDOM.taken()&&lastInput===started;
    if(!from||!target||target[0]<=from[0]||!safe()||!RotomSniperDOM.free()||mapHeading()||
        Date.now()-lastInput<1500)return;
    running=true;
    retryAt=Date.now()+60000;
    try{
      map.click();
      await new Promise(resolve=>setTimeout(resolve,350));
      if(!safe()||!mapHeading())return;
      const next=area(target[1],target[0]);
      if(next&&current()===from){
        next.click();
        status='Destino solicitado: '+target[1]+' Nv. '+target[0];
      }else{
        status='Aguardando destino desbloqueado no mapa: '+target[1];
        const close=unique([...mapHeading().parentElement.querySelectorAll('button')]
          .filter(el=>usable(el)&&label(el)==='×'));
        close?.click();
      }
    }finally{running=false;}
  }
  setInterval(()=>void tick(),5000);
})();
