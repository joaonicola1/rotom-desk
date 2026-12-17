'use strict';

// Work only through the currently rendered, ordinary game controls. There is
// no route from a market message, a saved listing or an alert to a click.
globalThis.RotomBuyDOM=(()=>{
  const C=RotomBuyCore,parser=globalThis.__FeiraLabOfferParser;
  const all=(s,parent=document)=>[...parent.querySelectorAll(s)];
  const only=nodes=>nodes.length===1?nodes[0]:null;
  const one=(s,parent=document)=>only(all(s,parent));
  const text=(s,parent)=>one(s,parent)?.textContent.trim()||'';
  const number=(s,parent)=>C.amount(text(s,parent));
  const visible=el=>!!(el?.isConnected&&el.getClientRects().length&&!el.closest('.hidden,[hidden],[inert],[aria-hidden="true"]')
    &&getComputedStyle(el).visibility==='visible');
  const usable=el=>visible(el)&&!el.matches(':disabled,[aria-disabled="true"],.cm-retido,[data-retido-ate]');
  const controls=(s,parent)=>{const el=one(s,parent);return usable(el)?el:null;};
  const account=()=>{
    const nick=one('#tr-nick'),name=nick?.textContent.trim();
    return visible(nick)&&name&&name!=='—'&&name!=='-'?name:'';
  };
  const balance=currency=>{
    const el=one(currency==='Coins'?'#tr-gold':'#tr-gemas');
    return visible(el)?C.amount(el.textContent):null;
  };
  const busy=except=>all('.modal,dialog[open],[role=alertdialog],.cm-folha').some(el=>el.id!=='modal'&&el!==except&&visible(el));
  const surface=()=>one('#modal:not(.hidden) #modal-corpo');
  function setUnits(input,n){
    if(!usable(input)||input.readOnly||input.type!=='number'||input.min!=='1'||!(C.amount(input.max)>=n))return false;
    input.value=String(n);
    input.dispatchEvent(new Event('input',{bubbles:true}));
    return input.valueAsNumber===n&&input.checkValidity();
  }
  function pokemon(card){
    const button=controls('.cm-botoes button.cm-btn.comprar',card);
    if(!button||card.querySelector('.cm-retencao,[data-retido-ate],.cm-btn.perigo'))return;
    const p=parser.parseCard(card),node=one('.cm-rodape .cm-preco',card);
    if(!p?.compatibleSchema||!p.complete||!node||!one('button.cm-fav[data-fav]',card))return;
    // Refuse rounded values (such as 1.5M) unless the exact title is present.
    if(C.amount(node.title||node.textContent)!==p.price)return;
    const level=C.amount(text('.cm-sub',card).match(/^(?:nv|nível)\s+([\d.]+)$/i)?.[1]);
    if(!level)return;
    const seller=text('.cm-vend b',card);
    return {button,row:{listingId:p.listingId,kind:'pokemon',observedState:'aberto',currency:p.currency,
      price:p.price,seller,pokemon:{species:p.species,power:p.power,shiny:p.shiny,level,
        note:p.note,ivTotal:p.iv,aoeTm:p.aoeTm,zMove:p.zMove,quality:p.quality,refinement:p.refinement}}};
  }
  function item(line){
    const button=controls('button.cmv-comprar[data-anuncio]',line),panel=line.closest('.cmi-painel.aberto');
    if(!button||!panel||line.matches('.meu,.cmv-cx'))return;
    const label=text('.cmp-tit b',panel),price=one('.cmv-preco .cm-preco',line);
    const seller=one('.cmv-quem',line)?.firstChild?.textContent.trim();
    const quantity=C.amount(text('.cmv-qtd',line).split('×')[0]);
    if(!price||!label||!seller||!quantity)return;
    const currency=parser.currencyOf(price);
    if(one('.cmp-switch',panel)?.dataset.moeda!==(currency==='Coins'?'gold':'orb'))return;
    return {button,row:{listingId:button.dataset.anuncio,kind:'item',itemName:label,currency,quantity,
      price:C.amount(price.textContent),seller,observedState:'aberto'}};
  }
  const shelf=p=>'compra:'+['bolas','potions','revives'][p.category];
  function supplies(p){
    if(one('#mk-corpo')?.dataset.tela!==shelf(p))return;
    const cards=all('#mk-corpo[data-aba="compra"] .mk-card.mk-pal[data-chave]')
      .filter(el=>RotomGuide.normalize(text('.mk-nome',el))===RotomGuide.normalize(p.name));
    const card=only(cards);
    if(!card||!visible(card)||!one('.mk-pal-preco .mk-moeda img[alt="ouro"]',card))return;
    const button=one('button.mk-pal-comprar',card);
    if(!button)return;
    const row={kind:'shop',currency:'Coins',name:p.name,price:number('.mk-pal-preco .mk-moeda',card),
      stock:C.amount(one('.mk-tem',card)?.dataset.tem)};
    return {button,card,row};
  }
  const stockGroup=p=>'#auto-'+['ball','potion','revive'][p.category]+'-opts';
  function watchStock(p,check){
    const host=one(stockGroup(p));
    if(!host)return;
    const observer=new MutationObserver(check);
    observer.observe(host,{subtree:true,childList:true,characterData:true});
    return observer;
  }
  function chips(p){
    const opts=all(stockGroup(p)+' button.auto-chip[title]').filter(el=>
      visible(el)&&RotomGuide.normalize(el.title.split(' —')[0])===RotomGuide.normalize(p.name));
    const chip=only(opts);
    return chip?number('.q',chip):null;
  }
  function next(p){
    if(busy())return null;
    const root=surface();
    if(!visible(root))return null;
    const funds=balance(p.currency);
    const list=one('#cm-lista',root);
    if(!visible(list)||list.classList.contains('cm-lista-leilao'))return null;
    const offers=[];
    for(const card of all('.cm-card.poke,.cmv-linha',list)){
      const data=card.matches('.cmv-linha')?item(card):pokemon(card);
      if(!data)continue;
      const plan=C.plan(p,data.row,funds);
      if(plan)offers.push({...data,plan});
    }
    return offers.sort((a,b)=>a.plan.price-b.plan.price)[0]||null;
  }
  // No asynchronous work between opening a confirmation and checking the
  // freshly created dialog. A dialog already on screen is never accepted.
  function checkout(candidate,p,authorized,diagnose,onReview){
    const blocked=reason=>{diagnose?.(reason);return null;};
    const {button,row,plan}=candidate;
    const safe=()=>{
      if(!authorized()||!usable(button)||balance(plan.currency)!==plan.balance||!surface()?.contains(button))return false;
      const card=button.closest('.cmv-linha,.cm-card,.mk-card');
      if(!card)return false;
      const current=row.kind==='shop'?supplies(p):row.kind==='pokemon'?pokemon(card):item(card);
      return current?.button===button&&JSON.stringify(current.row)===JSON.stringify(row)
        &&(row.kind!=='shop'||row.stock===chips(p));
    };
    if(!safe()||busy())return blocked(balance(plan.currency)!==plan.balance?'Saldo mudou antes da confirmação':'Vitrine mudou ou janela ocupada');
    if(row.kind==='shop'){
      const {card}=candidate;
      const field=one('.mk-qtd input',card);
      if(!setUnits(field,plan.units))return null;
      if(!safe()||busy()||field!==one('.mk-qtd input',card)||number('.mk-moeda',button)!==plan.total||
        !one('.mk-moeda img[alt="ouro"]',button))return null;
      return button;
    }
    const mon=row.kind==='pokemon',dialog=one('#confirmar');
    if(!dialog||!dialog.classList.contains('hidden')||document.querySelector('.cm-folha'))return blocked('Outra confirmação em andamento');
    button.click();
    const sheet=mon?dialog:one('#modal .cm-folha');
    if(!visible(sheet)||busy(sheet))return blocked('Janela de confirmação indisponível');
    const body=one(mon?'#confirmar-texto':'.cm-folha-corpo',sheet);
    if(!body||RotomGuide.normalize(text('.dlg-ator-nome',body))!==RotomGuide.normalize(plan.name))return blocked('Nome não confirmado');
    onReview?.(sheet,mon);
    if(!mon){
      const qty=one('#cm-qtd-host #qtd-num',body);
      if(!qty||!setUnits(qty,plan.units))return blocked('Quantidade do lote não confirmada');
      // Some quantity controls commit the input on change. Never set the
      // independent slider ourselves or accept a stale total after the event.
      if(onReview&&one('#qtd-barra',body)?.valueAsNumber!==plan.units&&safe()&&
         !busy(sheet)&&body.contains(qty)&&usable(qty))qty.dispatchEvent(new Event('change',{bubbles:true}));
      if(one('#cm-qtd-host #qtd-num',body)!==qty||qty.valueAsNumber!==plan.units||
        one('#qtd-barra',body)?.valueAsNumber!==plan.units)
        return blocked('Quantidade do lote não confirmada');
      if(text('.dlg-vendedor b',body)!==row.seller)return blocked('Vendedor não confirmado');
    }
    const cost=one('.dlg-custo',body);
    if(!cost||!visible(cost)||cost.matches('.falta,.ganha')||!one('.dlg-custo-moeda.'+(plan.currency==='Coins'?'ouro':'gema'),cost))
      return blocked('Custo ou moeda não confirmados');
    if(number('.dlg-custo-num',cost)!==plan.total)return blocked('Total divergente');
    if(number('.saldo > span',cost)!==plan.balance||number('.fim > b',cost)!==plan.left)return blocked('Saldo divergente');
    if(!safe()||busy(sheet)||!sheet.contains(body)||!visible(body)||
      RotomGuide.normalize(text('.dlg-ator-nome',body))!==RotomGuide.normalize(plan.name))
      return blocked('Condições mudaram durante a confirmação');
    const confirm=controls(mon?'button#confirmar-sim':'button#cm-confirmar',sheet);
    if(!confirm||!/^comprar$/i.test(confirm.textContent.trim()))return blocked('Botão de compra não confirmado');
    return confirm;
  }
  // Only the game's own refresh control, respecting its cooldown.
  function refresh(){
    const root=surface();
    if(busy()||!visible(root)||!one('#cm-lista',root))return;
    const r=globalThis.__FeiraLabRefreshControl.identify(document);
    if(r.ok&&!r.disabled&&root.contains(r.button)&&usable(r.button))r.button.click();
  }
  // Manage only a Market opened by this session. Do not navigate or
  // dismiss an existing modal, even if the player is already in the shop.
  function owned(s){
    return !!s.shop&&visible(s.shop)&&surface()?.contains(s.shop)&&one('#mk-corpo')===s.shop;
  }
  const blocked=s=>busy()||(!owned(s)&&!one('#modal')?.classList.contains('hidden'));
  function closeShop(s){
    if(!s.shop||busy())return;
    if(owned(s))controls('#modal-fechar',one('#modal'))?.click();
    s.shop=null;
  }
  function visitShop(s,p){
    if(busy())return 'Aguardando a outra janela fechar.';
    if(!owned(s)){
      s.shop=null;
      if(!one('#modal')?.classList.contains('hidden'))return 'Aguardando a janela do jogo fechar.';
      controls('button[data-modal="market"]')?.click();
      const root=surface();
      if(visible(root))s.shop=one('#mk-corpo',root);
      if(!owned(s)||busy())return 'Aguardando o Market.';
    }
    if(s.shop.dataset.aba!=='compra'){
      controls('#mk-modos button[data-aba="compra"]',surface())?.click();
      if(!owned(s)||busy()||s.shop.dataset.aba!=='compra')return 'Abrindo a loja…';
    }
    if(s.shop.dataset.tela!==shelf(p)){
      const tabs=all('.mk-lado button.mk-cat',s.shop);
      if(tabs.length===4&&usable(tabs[p.category]))tabs[p.category].click();
      if(!owned(s)||busy()||s.shop.dataset.tela!==shelf(p))return 'Buscando '+p.name+'…';
    }
    return '';
  }
  function restock(s,item,filling){
    const message=visitShop(s,item);
    if(message)return {message};
    const supply=supplies(item);
    if(!supply||!s.shop.contains(supply.card)||!supply.row.price)return {message:'Aguardando '+item.name+' na loja.'};
    const stock=chips(item);
    if(stock==null||supply.row.stock!==stock)return {message:'Aguardando atualização do estoque.'};
    const funds=balance('Coins');
    if(funds==null)return {message:'Aguardando o saldo.'};
    if(supply.row.price>C.shopPriceCeiling(item))return {message:'Preço acima do teto de 5 Coins por Poké Ball.'};
    const plan=C.refill(item,supply.row,funds,filling);
    if(plan)return {candidate:{...supply,plan}};
    if(C.batch(item,stock)*supply.row.price>funds)
      return {message:'Aguardando saldo para completar '+item.name+'.',price:supply.row.price};
    return {message:'Conferindo estoque…'};
  }
  function waitMessage(p){
    const funds=balance(p.currency);
    if(funds==null)return 'Deixe o saldo visível no jogo.';
    if(funds<=p.reserve)return 'Sem saldo acima da reserva.';
    if(busy())return 'Feche a outra janela do jogo.';
    const root=surface();
    const list=root&&one('#cm-lista',root);
    if(!visible(list)||list.classList.contains('cm-lista-leilao'))return 'Abra o RMT na lista de Pokémon ou nas ofertas do item.';
    return 'Aguardando uma oferta compatível na lista aberta.';
  }
  return {account,balance,next,checkout,restock,blocked,owned,closeShop,refresh,chips,watchStock,waitMessage,
    one,text,visible,controls,busy,surface,pokemon,item};
})();
