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
  const trainerLevel=()=>{
    const level=RotomSniperDOM.trainer();
    if(level>0)return level;
    const header=document.querySelector('#tr-nick')?.parentElement?.innerText||'';
    return Number(header.match(/\bNv\.?\s*([\d.]+)/i)?.[1].replace(/\./g,''));
  };
  const mapRoot=()=>document.querySelector('#modal:not(.hidden) #mapa-principal');
  const area=(name,level)=>{
    const expected=name+' — nível '+level;
    const slug=name.toLowerCase();
    return unique(all('#mapa-mundi button.marcador,#ml-corpo button.ml-linha').filter(el=>{
      if(!usable(el)||el.matches('.travado,.travada,[data-travado="1"]'))return false;
      const names=[el.title,el.getAttribute('aria-label'),el.getAttribute('data-tooltip')];
      if(names.some(value=>/precisa de nível/i.test(value||'')))return false;
      return names.some(value=>value===expected||value?.startsWith(expected+' '))||
        [slug,'kanto-'+slug].includes(el.dataset.slug)&&label(el)===String(level);
    }));
  };
  const current=()=>route.find(([,name])=>visibleButtons().some(el=>
    [el.title,el.getAttribute('aria-label')].includes('Abrir a ficha de '+name+' na Pokedex')));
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
    const map=D.controls('.menu-topo button[data-modal=mapa]')||
      unique(visibleButtons().filter(el=>[label(el),el.title,el.getAttribute('aria-label')].includes('Mapa')));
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
    if(!target||!from){status='Aguardando nível e hunt atual reconhecidos';return;}
    if(target[0]<=from[0]||!safe()||Date.now()-lastInput<1500)return;
    if(!RotomSniperDOM.free()){status='Aguardando o fechamento da janela do jogo';return;}
    running=true;
    retryAt=Date.now()+60000;
    try{
      map.click();
      await new Promise(resolve=>setTimeout(resolve,350));
      if(!safe())return;
      if(!mapRoot()){status='O mapa não abriu';return;}
      const kanto=D.controls('#f-regiao button[data-regiao="kanto"]');
      if(kanto&&kanto.getAttribute('aria-selected')!=='true'){
        kanto.click();
        await new Promise(resolve=>setTimeout(resolve,350));
      }
      if(!safe()||!mapRoot())return;
      const next=area(target[1],target[0]);
      if(next){
        next.click();
        status='Destino solicitado: '+target[1]+' Nv. '+target[0];
      }else{
        status='Aguardando destino desbloqueado no mapa: '+target[1];
        D.controls('#modal-fechar')?.click();
      }
    }finally{running=false;}
  }
  setInterval(()=>void tick(),5000);
})();
