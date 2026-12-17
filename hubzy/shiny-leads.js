'use strict';

globalThis.RotomShinyLeads=(()=>{
  const day=86400000;
  const normalize=value=>String(value??'').trim().toLowerCase();
  const capturePattern=/^([\p{L}\p{N}_-]{1,32}) capturou um Shiny (.{1,75})!$/u;

  function parse(text,find){
    const match=String(text??'').trim().replace(/\s+/g,' ').match(capturePattern);
    const species=match&&find(match[2])?.name;
    return species?{player:match[1],species}:null;
  }

  function saleIntent(text,player,find){
    if(typeof player!=='string'||!/^[\p{L}\p{N}_-]{1,32}$/u.test(player))return null;
    const line=String(text??'').trim().replace(/\s+/g,' ');
    if(line.length>180)return null;
    const start=line.match(/^\d{2}:\d{2}\s+(.+?)\s*\[\d+\]\s*:\s*(.+)$/u);
    if(!start||start[1].split(' ').at(-1)!==player)return null;
    const offer=start[2].match(/^(?:vendo|quero vender|estou vendendo|v>)\s+(?:o |um |uma )?(?:shiny\s+(.+?)|(.+?)\s+shiny)[.!]?$/iu);
    const species=offer&&find(offer[1]??offer[2])?.name;
    return species?{player,species,selling:true}:null;
  }

  function linkedSale(text,find){
    const line=String(text??'').trim().replace(/\s+/g,' ');
    const match=line.match(/^estou anunciando 1x de ✨\s*(.{1,75}?) Nv [\d.]+ por [\d.]+ (?:Coins|Gemas), confira meu anúncio!(?:\s*Ver anúncio\s*›)?$/u);
    return match?find(match[1])?.name??null:null;
  }

  function listingAuthor(line){
    return line.match(/(?:^|\s|\d{2}:\d{2})([\p{L}\p{N}_-]{1,32})\s*\[\s*[\d.]+\s*\]\s*[:：]?\s*estou anunciando/iu)?.[1]??null;
  }

  function comparable(rows,species,currency,now){
    const prices=rows.filter(row=>row.kind==='pokemon'&&row.currency===currency&&
      row.at<=now&&row.at>=now-7*day&&row.pokemon?.shiny===true&&
      normalize(row.pokemon.species)===normalize(species)&&Number.isSafeInteger(row.unitPrice)&&row.unitPrice>0)
      .map(row=>row.unitPrice).sort((a,b)=>a-b);
    const quartile=prices[Math.floor((prices.length-1)/4)];
    return {count:prices.length,low:prices[0],high:prices.at(-1),
      offer:prices.length>=3?Math.max(1,Math.floor(quartile*.85)):null};
  }

  const standardMessage=species=>'Oi! Vi seu anúncio do '+species+' shiny. Você aceita propostas pelo RMT?';
  const visible=element=>element.getClientRects().length>0&&getComputedStyle(element).visibility==='visible';
  const label=element=>(element.innerText||element.textContent).replace(/\s+/g,' ').trim();
  async function waitFor(read,active){
    for(let attempt=0;attempt<20&&active();attempt++){
      const result=read();
      if(result)return result;
      await new Promise(resolve=>setTimeout(resolve,150));
    }
    return null;
  }

  function scope(element,match){
    for(let depth=0;depth<6&&element;depth++,element=element.parentElement){
      const line=label(element);
      if(line.length>1600)break;
      if(match(line))return element;
    }
    return null;
  }

  function listingDm({player,species}){
    const expected='Conversar com '+player+' sobre este anúncio';
    const buttons=[...document.querySelectorAll('button[title],button[aria-label]')].filter(button=>
      visible(button)&&!button.disabled&&[button.title,button.getAttribute('aria-label')].includes(expected)&&
      scope(button.parentElement,text=>text.includes(species)&&text.includes(player)&&/shiny|✨/i.test(text)));
    return buttons.length===1?buttons[0]:null;
  }

  function matchesNegotiation(text,{player,species}){
    const seller=text.match(/Vendedor:\s*([\p{L}\p{N}_-]+)/u)?.[1];
    return seller===player&&text.includes('Chat de negociação')&&
      text.includes(species+' · Nv');
  }

  function privateChat({player,species},expectedDraft=''){
    const chats=[];
    for(const input of document.querySelectorAll('input[placeholder],textarea[placeholder]')){
      if(!/^Enviar mensagem(?:…|\.\.\.)$/.test(input.placeholder)||
          input.value!==expectedDraft||!visible(input))continue;
      const room=scope(input.parentElement,text=>matchesNegotiation(text,{player,species}));
      if(!room)continue;
      const buttons=[...room.querySelectorAll('button')].filter(button=>visible(button)&&
        [label(button),button.getAttribute('aria-label'),button.title].includes('Enviar'));
      if(buttons.length===1)chats.push({room,input,send:buttons[0]});
    }
    return chats.length===1?chats[0]:null;
  }

  function create({db,find,dex,history,fmt,onAlert}){
    const account=RotomBuyDOM.account;
    let trainer='', watched=[], copied={}, alerts=[], root, ready=false, revision=0;
    let automatic=false, sending=false, lastAttempt=0;
    let attempted=new WeakSet(), dmStatus='';
    function report(hit,message){
      dmStatus=hit.species+' · '+hit.player+' · '+message;
      const status=root?.querySelector('#sh-dm-status');
      if(status)status.textContent=dmStatus;
    }
    const key=name=>'rotom:shiny-leads:v1:'+encodeURIComponent(name);
    async function sync(){
      const name=account();
      if(name===trainer&&ready)return;
      const version=++revision;
      trainer=name;ready=false;automatic=false;watched=[];copied={};alerts=[];attempted=new WeakSet();dmStatus='';
      if(name){
        const saved=(await db.get(key(name)))[key(name)];
        if(version!==revision||account()!==name)return;
        automatic=saved?.automatic===true;
        watched=Array.isArray(saved?.watched)?saved.watched.slice(0,30):[];
        copied=Object.fromEntries(Object.entries(saved?.copied??{}).filter(([,at])=>at>Date.now()-30*day));
      }
      ready=true;
    }

    const save=()=>db.set({[key(trainer)]:{watched,copied,automatic}});
    async function sendStandard(hit){
      const nick=trainer, seller=normalize(hit.player);
      const active=()=>automatic&&trainer===nick&&account()===nick&&
        document.visibilityState==='visible'&&!RotomSniperDOM.taken();
      if(attempted.has(hit.listing)||!automatic||trainer!==nick||account()!==nick||
          !hit.listing?.isConnected||copied[seller])return;
      if(sending||Date.now()-lastAttempt<60000)return;
      if(!active())return report(hit,'Jogo em segundo plano ou pausado');
      if(document.activeElement?.matches('input,textarea,[contenteditable="true"]')||
          [...document.querySelectorAll('[role="dialog"],dialog[open]')].some(visible)){
        return report(hit,'Há um campo de texto em uso ou uma janela aberta');
      }
      report(hit,'Abrindo o anúncio');
      attempted.add(hit.listing);
      sending=true;lastAttempt=Date.now();
      try{
        if(listingDm(hit)||privateChat(hit))return report(hit,'Anúncio ou negociação já aberta');
        hit.listing.click();
        const dm=await waitFor(()=>listingDm(hit),active);
        if(!dm||!active())return report(hit,'Botão de DM não confirmado no anúncio');
        dm.click();
        const chat=await waitFor(()=>privateChat(hit),active);
        if(!chat||!active())return report(hit,'Não consegui validar o vendedor e o campo da conversa');
        const proto=chat.input instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
        const message=standardMessage(hit.species);
        Object.getOwnPropertyDescriptor(proto,'value').set.call(chat.input,message);
        chat.input.dispatchEvent(new Event('input',{bubbles:true}));
        const sendReady=()=>{
          const current=privateChat(hit,message);
          return current?.input===chat.input&&!current.send.disabled&&
            current.send.getAttribute('aria-disabled')!=='true'?current.send:null;
        };
        if(!await waitFor(sendReady,active)||!active())return report(hit,'O jogo não habilitou Enviar para o rascunho');
        // Reserve only once the game accepts the draft, before dispatching the click.
        const reservation=Date.now();
        copied[seller]=reservation;
        await save();
        const button=active()&&sendReady();
        if(!button){
          if(trainer===nick&&copied[seller]===reservation){
            delete copied[seller];
            await save();
          }
          return;
        }
        button.click();
        report(hit,'Clique em Enviar efetuado. Confira a mensagem na conversa.');
      }catch{
        report(hit,'Falha ao preparar ou registrar o envio');
      }finally{sending=false;}
    }

    function record(hit,live=false){
      if(!hit||normalize(hit.player)===normalize(trainer)||!watched.includes(hit.species))return;
      const player=normalize(hit.player),now=Date.now();
      if(copied[player]>now-30*day)return;
      if(live&&hit.listing&&hit.minute===new Intl.DateTimeFormat('pt-BR',{
        timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
      }).format(now))void sendStandard(hit);
      const previous=alerts.find(old=>normalize(old.player)===player);
      if(previous&&(!hit.selling||previous.listing?.isConnected||previous.selling&&!hit.listing))return;
      alerts=[{...hit,at:now},...alerts.filter(old=>old!==previous)].slice(0,30);
      onAlert?.(hit);
    }

    const controls='button,[role="button"],a';
    function observeListings(node,live=false){
      const buttons=node.matches(controls)?[node]:node.querySelectorAll(controls);
      const counts={links:0,watched:0,authors:0};
      for(const listing of buttons){
        const species=[listing.innerText,listing.textContent,listing.getAttribute('aria-label')]
          .map(value=>linkedSale(value,find)).find(Boolean);
        if(!species)continue;
        counts.links++;
        if(!watched.includes(species))continue;
        counts.watched++;
        let row=listing.parentElement;
        for(let depth=0;row&&depth<7;depth++,row=row.parentElement){
          const line=(row.innerText||row.textContent).trim().replace(/\s+/g,' ');
          if(line.length>350)break;
          const replies=[...row.querySelectorAll(response)];
          if(replies.length>1)break;
          const reply=replies[0];
          const label=reply&&[reply.title,reply.getAttribute('aria-label')]
            .find(value=>value?.startsWith('Responder a @'));
          const player=label?.match(/^Responder a @([\p{L}\p{N}_-]{1,32})$/u)?.[1]||
            listingAuthor(line)||listingAuthor(row.textContent.replace(/\s+/g,' ').trim());
          if(!player)continue;
          const minute=(line.match(/^\s*(\d{2}:\d{2})(?!\d)/)||
            row.textContent.match(/^\s*(\d{2}:\d{2})(?!\d)/))?.[1];
          if(!minute&&live)continue;
          counts.authors++;
          record({player,species,selling:true,listing,minute},live);
          break;
        }
      }
      return counts;
    }

    const response='button[title^="Responder a @"],button[aria-label^="Responder a @"]';
    function observe(node){
      if(!ready||!trainer||account()!==trainer||!watched.length||node.nodeType!==1)return;
      observeListings(node,true);
      const selector='h1,h2,h3,h4,h5,h6,[role="heading"]';
      const headings=node.matches(selector)?[node]:[...node.querySelectorAll(selector)];
      for(const heading of headings)record(parse(heading.textContent,find));

      const buttons=node.matches(response)?[node]:[...node.querySelectorAll(response)];
      for(const button of buttons){
        const label=[button.title,button.getAttribute('aria-label')].find(value=>value?.startsWith('Responder a @'));
        const player=label?.slice('Responder a @'.length);
        let message=button.parentElement;
        for(let depth=0;message&&depth<4;depth++,message=message.parentElement){
          if(message.querySelectorAll(response).length!==1)break;
          const line=message.textContent;
          if(line.length>240)break;
          const author=line.trim().match(/^\d{2}:\d{2}\s+(.+?)\s*\[\d+\]\s*:/u)?.[1];
          if(author?.split(/\s+/).at(-1)===player){
            const links=[...message.querySelectorAll('button')].filter(link=>linkedSale(link.textContent,find));
            if(links.length===1){
              const [listing]=links;
              record({player,species:linkedSale(listing.textContent,find),selling:true,listing});
              break;
            }
          }
          const hit=saleIntent(line,player,find);
          if(hit){record(hit);break;}
        }
      }
    }
    const observer=new MutationObserver(records=>{
      for(const mutation of records){
        if(!mutation.addedNodes.length)continue;
        for(const node of mutation.addedNodes)observe(node);
        const target=mutation.target;
        if(ready&&trainer&&account()===trainer&&watched.length&&target.nodeType===1&&
          target.textContent.length<=350&&target.querySelectorAll(response).length===1){
          observeListings(target,true);
        }
      }
    });
    observer.observe(document.body,{childList:true,subtree:true});
    void sync().catch(()=>{});
    addEventListener('pagehide',()=>observer.disconnect(),{once:true});

    async function mount(container){
      root=container;
      root.innerHTML='<p>Carregando alertas…</p>';
      try{await sync();}catch{root.textContent='Não foi possível ler as preferências locais.';return;}
      if(!root.isConnected)return;
      root.innerHTML='<p>Alertas de capturas públicas e anúncios explícitos de venda nas espécies escolhidas. Revise e copie a proposta para enviar manualmente.</p>'+
        '<label>Espécies de interesse <input id="sh-watch" list="sh-dex" placeholder="Ex. Charmander, Dratini"></label>'+
        '<datalist id="sh-dex"></datalist><button id="sh-save">Salvar espécies</button> '+
        '<label><input type="checkbox" id="sh-auto"> Enviar DM padrão para novos anúncios da lista</label>'+
        '<small>Oi! Vi seu anúncio do [Pokémon] shiny. Você aceita propostas pelo RMT?</small>'+
        '<button id="sh-refresh">Atualizar capturas</button><p id="sh-status" role="status"></p><p id="sh-dm-status" role="status"></p>'+
        '<div id="sh-list"></div>';
      const get=id=>container.querySelector('#sh-'+id);
      const watch=get('watch'),status=get('status'),list=get('list');
      get('dm-status').textContent=dmStatus;
      watch.value=watched.join(', ');
      const auto=get('auto');
      auto.checked=automatic;
      auto.onchange=async()=>{
        if(!trainer||account()!==trainer)return;
        if(auto.checked){
          for(const listing of document.querySelectorAll(controls)){
            if(linkedSale(listing.textContent,find))attempted.add(listing);
          }
          observeListings(document.body);
        }
        automatic=auto.checked;
        try{await save();status.textContent=automatic?'Envio automático habilitado.':'Envio automático desativado.';}
        catch{automatic=false;auto.checked=false;status.textContent='Não foi possível salvar o envio automático.';}
      };
      for(const species of dex){
        const option=document.createElement('option');
        option.value=species.name;
        get('dex').append(option);
      }
      function draw(){
        list.replaceChildren();
        const fresh=alerts.filter(hit=>hit.at>=Date.now()-day&&!copied[normalize(hit.player)]&&watched.includes(hit.species));
        if(!fresh.length)list.textContent='Nenhuma captura da lista nesta sessão.';
        for(const hit of fresh){
          const card=document.createElement('p'),button=document.createElement('button');
          button.textContent='Preparar proposta';
          card.append(document.createTextNode(hit.species+' shiny · '+hit.player+(hit.selling?' · Quer vender ':' ')),button);
          button.onclick=()=>void draft(card,hit,button);
          if(hit.listing?.isConnected){
            const openListing=document.createElement('button');
            openListing.textContent='Abrir anúncio e localizar DM';
            openListing.onclick=()=>{
              if(account()!==trainer||!hit.listing.isConnected){
                status.textContent='O anúncio saiu do chat.';
                return;
              }
              hit.listing.click();
              status.textContent='No anúncio, use DM e confira o vendedor '+hit.player+' antes de enviar.';
            };
            card.append(' ',openListing);
          }
          list.append(card);
        }
      }
      async function draft(card,hit,button){
        button.disabled=true;
        try{
          const rows=await history(), now=Date.now();
          if(!card.isConnected||account()!==trainer)return;
          const currency=document.createElement('select'), price=document.createElement('input');
          for(const name of ['Gemas','Coins'])currency.add(new Option(name,name));
          price.type='number';price.min='1';price.step='1';price.setAttribute('aria-label','Valor da proposta');
          currency.setAttribute('aria-label','Moeda da proposta');
          const evidence=document.createElement('small'), message=document.createElement('textarea');
          message.setAttribute('aria-label','Rascunho editável');
          const copy=document.createElement('button');
          copy.textContent='Copiar rascunho e registrar abordagem';
          const make=()=>{const value=Number(price.value);
            message.value=Number.isSafeInteger(value)&&value>0?
              'Oi, '+hit.player+'! '+(hit.selling?'Vi seu anúncio do '+hit.species+' shiny. Posso oferecer ':'Parabéns pelo '+hit.species+' shiny. Se estiver pensando em vender, posso oferecer ')+fmt(value)+' '+currency.value+'.':'';
            copy.disabled=!message.value;
          };
          const update=()=>{
            const market=comparable(rows,hit.species,currency.value,now);
            evidence.textContent=market.count+' vendas observadas em 7 dias'+(market.count?' · '+fmt(market.low)+'–'+fmt(market.high)+' '+currency.value:'')+
              '. Comparação por espécie e shiny. Confira nível e atributos na ficha.'+
              (market.offer?' Proposta inicial estimada em 85% do primeiro quartil.':' Sem amostra suficiente para sugerir um valor.');
            price.value=market.offer??'';make();
          };
          currency.onchange=update;price.oninput=make;
          message.oninput=()=>{copy.disabled=!message.value.trim();};
          copy.onclick=async()=>{
            if(account()!==trainer||copied[normalize(hit.player)]||!message.value.trim())return;
            copy.disabled=true;
            try{
              await navigator.clipboard.writeText(message.value);
              copied[normalize(hit.player)]=Date.now();
              await save();status.textContent='Rascunho copiado. Envie somente se quiser fazer a proposta.';draw();
            }catch{status.textContent='Não foi possível copiar ou registrar a abordagem.';copy.disabled=false;}
          };
          card.append(document.createElement('br'),currency,price,evidence,message,copy);update();
        }catch{status.textContent='Histórico de vendas indisponível.';button.disabled=false;}
      }
      get('save').onclick=async()=>{
        if(!trainer||account()!==trainer)return;
        const names=watch.value.split(',').map(name=>name.trim()).filter(Boolean);
        const resolved=names.map(name=>find(name)?.name);
        if(resolved.includes(undefined)||names.length>30){status.textContent='Informe até 30 espécies reconhecidas, separadas por vírgula.';return;}
        watched=[...new Set(resolved)];
        try{await save();status.textContent='Espécies salvas.';draw();}
        catch{status.textContent='Não foi possível salvar as espécies.';}
      };
      const refresh=()=>{
        if(account()===trainer&&watched.length){
          const counts=observeListings(document.body);
          status.textContent=counts.links+' anúncios shiny visíveis · '+counts.watched+' da sua lista · '+counts.authors+' com vendedor identificado';
        }
        draw();
      };
      get('refresh').onclick=refresh;
      refresh();
    }
    return {mount};
  }
  return {create,parse,saleIntent,linkedSale,listingAuthor,comparable,standardMessage,matchesNegotiation};
})();
if(typeof module!=='undefined')module.exports=globalThis.RotomShinyLeads;
