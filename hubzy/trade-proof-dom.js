'use strict';

// Intentional history/identity reads only. No game actions or network calls.
globalThis.RotomProofDOM=(()=>{
  const P=RotomProof,D=RotomBuyDOM,normal=RotomGuide.normalize;
  const visible=el=>D.visible(el)&&!document.hidden;
  const text=el=>el?.innerText?.replace(/\s+/g,' ').trim()||'';
  const trainer=()=>RotomSniperDOM.taken()?'':D.account();
  const linked=new WeakMap();
  // The game's release lottery has its own window, separate from the
  // market modal. Bind a new window to a single checkout before clicking.
  function beginDraw(h,owner){
    if(!P.id(h.listingId)||h.currency!=='Coins'||owner!==trainer()||!owner)return null;
    const selector='body > #smk.smk > section.smk-janela[data-id="'+h.listingId+'"]';
    if(document.querySelector(selector))return null;
    const amount=RotomBuyCore.amount;
    let windowSeen=null,ambiguous=false;
    return ()=>{
      if(ambiguous||owner!==trainer()||document.hidden)return null;
      const windows=document.querySelectorAll(selector);
      if(windows.length>1||windowSeen&&windows[0]!==windowSeen){ambiguous=true;return null;}
      const el=windows[0];
      if(!visible(el))return null;
      windowSeen=el;
      const me=D.one('.smk-nicks > .smk-nick.eu',el);
      const price=D.one('.smk-merc-preco > .cm-preco',el);
      const result=D.one(':scope > .smk-res[role="status"]',el);
      const lot=D.one('.smk-merc-pedido',el);
      const level=D.one('.smk-merc-sub',el);
      if(!me||me.dataset.nick!==owner.toLowerCase()||D.text('.smk-nick-txt',me).toLowerCase()!==me.dataset.nick||
         !visible(price)||price.matches('.orb')||!D.one('.mk-moeda',price)||price.querySelector('.orb,.gema')||
         amount(price.textContent)!==h.price||h.price*h.quantity!==h.cost||
         D.text('.smk-merc-nome',el)!==h.name||!result)return null;
      if(h.kind==='pokemon'){
        if(lot||h.quantity!==1||amount(text(level).match(/^Nv\.?\s*([\d.]+)$/)?.[1])!==h.pokemon.level)return null;
      }else{
        if(level||h.kind!=='item')return null;
        if(h.quantity>1){
          const q=text(lot).match(/^Seu pedido:\s*([\d.]+) de ([\d.]+)$/);
          if(!q||amount(q[1])!==h.quantity||amount(q[2])!==h.quantity)return null;
        }else if(lot)return null;
      }
      const facts={entered:true},count=amount(D.text('.smk-quem-n b',el));
      if(count)facts.participants=count;
      if(!visible(result)||!el.classList.contains('acabou')||el.matches('.sorteando,.pedindo')||
         result.matches('.erro,.info,.ganhou.perdeu'))return facts;
      const won=me.classList.contains('levou');
      if(result.matches('.perdeu')&&!won&&text(D.one('span > small',result))==='Você não pagou nada.'&&
         !result.querySelector('b'))return {...facts,result:'loss'};
      if(result.matches('.ganhou')&&won&&D.text('span > b',result)==='Você levou!'&&
         (h.quantity===1||D.text('.smk-nick-qtd',me)==='×'+h.quantity.toLocaleString('pt-BR'))&&
         text(result).includes(h.kind==='pokemon'?'Já está na sua Coleção':'Já está com você:'))
        return {...facts,result:'win',delivered:true};
      return facts;
    };
  }
  function identity(button){
    const saved=linked.get(button);
    const candidates=[button?.dataset.pk,button?.dataset.pokemonId,P.code(text(button)),
      saved?.owner===trainer()&&saved.label===text(button)&&Date.now()-saved.at<120000?saved.code:null].filter(P.id);
    return new Set(candidates).size===1?candidates[0]:null;
  }
  // Inline badges can have no whitespace between them in innerText.
  // Rebuild only the visible fields of this one receipt, never the table.
  function fields(el){
    const words=[];
    function visit(node){
      if(node.nodeType===Node.TEXT_NODE)words.push(node.textContent.trim());
      else if(node instanceof HTMLElement&&visible(node))node.childNodes.forEach(visit);
    }
    visit(el);
    return words.filter(Boolean).join(' ');
  }
  function purchase(target,sheet,report){
    for(let el=target;el&&el!==sheet;el=el.parentElement){
      if(!visible(el))continue;
      const s=text(el);
      if(s.length>512)break;
      const price=el.querySelector('.cm-preco,.mk-moeda,[data-moeda]');
      const ifCoins=el.querySelector('img.ouro,.mk-moeda,[data-moeda="gold"]');
      const ifGems=el.querySelector('img.gema,.orb,[data-moeda="orb"]');
      if(ifCoins&&ifGems)return null;
      let currency=ifGems?'Gemas':ifCoins?'Coins':__FeiraLabOfferParser.currencyOf(price||el);
      if(currency==='Unknown')currency=__FeiraLabOfferParser.currencyOf(el);
      if(!/\d\d\/\d\d\/\d{4}/.test(s))continue;
      const row=P.purchase(s,currency,Date.now())||P.purchase(fields(el),currency,Date.now());
      report(currency==='Unknown'?'Moeda não identificada.':'Data, nível ou valor não reconhecido.');
      if(row)return {...row,listingId:P.id(el.dataset.anuncio)?el.dataset.anuncio:null};
    }
    return null;
  }
  function create(db){
    const panels=new Map();
    const write=(owner,fn)=>{
      if(!owner||!navigator.locks)return;
      const k=P.key(owner);
      void navigator.locks.request(k,async()=>{
        const prior=(await db.get(k))[k]||{attempts:[],receipts:[]};
        const next=fn(prior);
        if(owner===trainer()&&next!==prior)await db.set({[k]:next});
      }).catch(()=>render(owner,null,true));
    };
    function render(owner,book,error=false){
      for(const [mode,view] of panels){
        const {node,nick}=view;
        if(!node.isConnected){panels.delete(mode);continue;}
        if(nick!==trainer()){node.replaceChildren();continue;}
        if(owner!==nick)continue;
        const rows=(book?.attempts||[]).filter(r=>r.mode===mode);
        const lines=rows.map(r=>{
          const state=r.result==='win'?'Vitória':r.result==='loss'?'Derrota':r.entered?'Entrou no sorteio':'Pedido enviado';
          const facts=[new Date(r.at).toLocaleString('pt-BR'),r.name+' · #'+r.listingId,r.gross.toLocaleString('pt-BR')+' '+r.currency,
            r.lag==null?'':r.lag+' ms da liberação prevista',r.enteredAt?'Entrada em '+(r.enteredAt-r.at)+' ms':'',
            state,r.resultAt?'Resultado em '+(r.resultAt-r.at)+' ms':'',
            r.deliveredAt?'Entrega em '+(r.deliveredAt-r.at)+' ms':'',r.participants?r.participants+' participantes':'',
            r.delivered?'Entrega confirmada':r.result==='loss'?'':'Entrega pendente'];
          const line=document.createElement('small');
          line.textContent=facts.filter(Boolean).join(' · ');
          return line;
        });
        node.replaceChildren(...(error?['Falha de leitura ou gravação. Confira no jogo.']:lines.length?lines:['Nenhum pedido registrado nesta versão.']));
      }
    }
    function mount(node,nick,mode){
      if(!nick||nick!==trainer()||!node)return;
      panels.set(mode,{node,nick});
      const k=P.key(nick);
      void db.get(k).then(data=>render(nick,data[k])).catch(()=>render(nick,null,true));
    }
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area!=='local'||!panels.size)return;
      const owner=trainer();
      if(changes[P.key(owner)])render(owner,changes[P.key(owner)].newValue);
    });
    // Never attach a receipt to a different click, stale modal or trainer.
    let generation=0,feedback;
    const status=()=>feedback?.owner===trainer()?feedback.message:'';
    const report=message=>{feedback={owner:trainer(),message};};
    window.addEventListener('click',event=>{
      if(!event.isTrusted||!(event.target instanceof Element))return;
      const key=++generation,target=event.target,owner=trainer();
      const sheet=target.closest('.cm-folha,[role=dialog],#modal-corpo');
      if(!sheet||!owner||!visible(sheet)||visible(D.one('#ficha')))return;
      const heading=normal(text(sheet).slice(0,150));
      const history=heading.includes('historico de compras');
      const picker=heading.includes('qual pokemon?');
      if(!history&&!picker)return;
      if(history&&target.closest('button')&&!/Nv\.?\s*\d/i.test(text(target.closest('button'))))return;
      if(history)report('Linha de compra não reconhecida.');
      const entry=history?purchase(target,sheet,report):null;
      if(entry)report('Aguardando o código individual da ficha.');
      const button=target.closest('button,[role=button]');
      if(!entry&&(!picker||!button||!/ver ficha/i.test(button.title+' '+button.getAttribute('aria-label'))))return;
      let choice;
      if(picker)for(let el=button;el&&el!==sheet;el=el.parentElement){
        const options=[...el.querySelectorAll('button,[role=button]')].filter(b=>/\bNv\.?\s*\d/i.test(text(b)));
        if(options.length){if(options.length===1)choice=options[0];break;}
      }
      const end=Date.now()+2500;
      function inspect(){
        if(key!==generation||owner!==trainer()||document.hidden||Date.now()>end)return;
        const ficha=D.one('#ficha');
        const code=visible(ficha)&&(P.code(text(ficha))||P.code(fields(ficha)));
        if(!code){setTimeout(inspect,100);return;}
        const name=normal(D.text('.fi-nome',ficha));
        const level=Number(D.text('.fi-nivel-chip',ficha).match(/Nv\.?\s*([\d.]+)/i)?.[1]?.replaceAll('.',''));
        if(entry&&(!name||name!==normal(entry.name)||entry.level!==level)){
          report('Espécie ou nível da ficha não confere com o recibo.');return;
        }
        if(!name||!level)return;
        if(entry)write(owner,b=>{
          const next=P.record(b,{...entry,code});
          report('Recibo conferido · #'+code);
          return next;
        });
        if(choice?.isConnected&&normal(text(choice)).includes(name)&&
          Number(text(choice).match(/Nv\.?\s*([\d.]+)/i)?.[1]?.replaceAll('.',''))===level)
          linked.set(choice,{owner,label:text(choice),code,at:Date.now()});
      }
      setTimeout(inspect,0);
    },true);
    function sent(mode,h,owner,code,at=Date.now(),draw,onDraw){
      const row=P.attempt(mode,h,at,code);
      if(!row||!owner||owner!==trainer())return;
      write(owner,b=>({...b,attempts:[row,...b.attempts].slice(0,40)}));
      // A short check of visible RMT messages after this exact submit.
      // A balance delta, a missing card or even a win cannot prove delivery.
      const end=at+12000;
      let seen={};
      function record(change){
        if(!change||Object.keys(change).every(k=>seen[k]===change[k]))return;
        const now=Date.now();
        if(change.entered&&!seen.entered)change.enteredAt=now;
        if(change.result&&!seen.result)change.resultAt=now;
        if(change.delivered&&!seen.delivered)change.deliveredAt=now;
        seen={...seen,...change};
        write(owner,b=>({...b,attempts:b.attempts.map(a=>a.mode===mode&&a.at===row.at&&a.listingId===row.listingId?
          {...a,...change}:a)}));
      }
      function check(){
        if(owner!==trainer()||document.hidden||Date.now()>end)return;
        const facts=draw?.();
        if(facts?.result){
          if(seen.result&&seen.result!==facts.result||seen.delivered&&facts.result==='loss')return;
          record(facts);
          onDraw?.(facts.result==='loss'?'lost':'delivered',Date.now());
          return;
        }
        if(facts){
          record(facts);
          setTimeout(check,150);
          return;
        }
        // Legacy free-text messages are informational only. They can never
        // release Coins, even when a winner or another nickname is shown.
        const selector='.cm-folha,.cm-sorteio,#cm-sorteio,[id*="sorteio"],[class*="disputa"],[role="alert"],.toast';
        for(const el of document.querySelectorAll(selector)){
          if(!visible(el)||el.closest('#chat,[data-chat]'))continue;
          const s=text(el);
          const ids=[...s.matchAll(/(?:an[uú]ncio|oferta|lote)\s*#\s*(\d+)\b/gi)].map(m=>m[1]);
          if(el.dataset.anuncio)ids.push(el.dataset.anuncio);
          if(!ids.length||ids.some(id=>id!==row.listingId))continue;
          const hint=P.evidence(s,row.listingId,owner,seen.entered);
          if(mode!=='Feira'||hint?.result!=='loss')record(hint);
        }
        if(!seen.delivered&&seen.result!=='loss')setTimeout(check,150);
      }
      setTimeout(check,0);
    }
    // An optional status display must never interrupt the debit or its final write.
    return {mount,status,beginDraw,sent(...args){
      try{sent(...args);}catch{render(args[2],null,true);}
    }};
  }
  return {create,identity};
})();
