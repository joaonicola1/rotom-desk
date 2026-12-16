'use strict';
// Isolated Chrome, synthetic arena and market. All external requests blocked.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),path=require('node:path');
const dir=path.resolve(process.env.ROTOM_EXTENSION);
// Check the rendered text against both opaque stops of the Guide's LCD gradient.
function summaryLayout(){
  const screen=ui('sn-mode').closest('.screen');
  function luminance(rgb){
    const [r,g,b]=rgb.match(/\d+/g).map(n=>n/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  }
  const stops=getComputedStyle(screen).backgroundImage.match(/rgb\([^)]+\)/g)||[];
  const text=[...screen.querySelectorAll('*')].filter(el=>el.childElementCount===0&&el.getClientRects().length&&el.textContent.trim());
  const ratios=text.flatMap(el=>stops.map(stop=>{
    const fg=luminance(getComputedStyle(el).color),bg=luminance(stop);
    return (Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);
  }));
  const price=[...screen.querySelectorAll('dd')].find(el=>el.textContent.includes('Coins'));
  // The decorative ball intentionally extends past the right edge.
  const bounds=screen.getBoundingClientRect();
  const overflow=text.some(el=>{
    const range=document.createRange();
    range.selectNodeContents(el);
    return [...range.getClientRects()].some(r=>r.left<bounds.left||r.right>bounds.right);
  });
  return {contrast:Math.min(...ratios),overflow,
    priceLines:price?Math.round(price.offsetHeight/parseFloat(getComputedStyle(price).lineHeight)):0};
}
const row={currency:'Coins',kind:'pokemon',observedState:'aberto',listingId:'101',price:18000000,quantity:1,
  pokemon:{species:'Dragonite',level:1091,power:3,quality:1.577,note:3.61,ivTotal:133,
    individualIVs:{hp:31,atk:27,def:14,spatk:3,spdef:29,speed:29},shiny:false,refinement:0,zMove:false,aoeTm:false}};
const fixture=`<!doctype html><meta charset="utf-8">
<style>.hidden,[hidden]{display:none!important}.dir{width:340px;margin-left:auto}#modal{width:400px}</style>
<main id="app"><span id="tr-nick">Teste</span><b id="tr-level">1.430</b><b id="tr-gold">68.000.000</b><b id="tr-gemas">100</b>
<button data-modal="pvp">PvP</button><button data-modal="community">RMT</button>
<div id="auto-ball-opts"><button class="auto-chip" title="Ultra Ball — eficiência"><span class="q">220</span></button></div>
<aside class="col dir"></aside></main>
<div id="modal" class="modal hidden"><button id="modal-fechar">Fechar</button><div id="modal-corpo"></div></div>
<div id="ficha" class="modal hidden"><button id="ficha-fechar">Fechar</button>
<div class="fi-nome">Dragonite</div><span class="fi-nivel-chip">Nv 1.091</span>
<div class="fi-placas-heroi"><div class="fi-placa"><small><span>Poder no PvP</span></small><b>⚔ 30.039</b></div></div></div>
<div id="confirmar" class="modal hidden"><div id="confirmar-texto"><b class="dlg-ator-nome">Dragonite</b><span class="dlg-ator-sub">Nv 1.091 P3</span>
<div class="dlg-custo"><img class="dlg-custo-moeda ouro"><span class="dlg-custo-num">18.000.000</span>
<div class="saldo"><span>68.000.000</span></div><div class="fim"><b>50.000.000</b></div></div>
<p class="dlg-sub">De <b>Outro</b></p></div><button id="confirmar-sim">Comprar</button></div>
<script>
const $=s=>document.querySelector(s),hide=id=>$(id).classList.add('hidden'),show=id=>$(id).classList.remove('hidden');
window.calls=[];window.variant='';
$('#modal-fechar').onclick=()=>{
  if($('#cm-busca'))window.restored=[$('#cm-busca').value,$('#cm-nivel-min').value,$('#cm-preco-max').value,
    $('#cm-agregar').classList.contains('on'),$('.cm-moeda.on').dataset.moedaFiltro,$('#cm-p5').classList.contains('on')];
  hide('#modal');$('#modal-corpo').replaceChildren();
};
$('#ficha-fechar').onclick=()=>hide('#ficha');
$('#confirmar-sim').onclick=()=>{calls.push('confirmed');hide('#confirmar')};
$('[data-modal=pvp]').onclick=()=>{
  show('#modal');
  $('#modal-corpo').innerHTML='<div class="pvp-equipe-tab"><div class="pvp-slots">'+
   ['Venusaur','Tyranitar','Garchomp','Charizard','Lucario'].map((name,i)=>
    '<div class="pvp-slot cheio" data-pk="'+(variant==='other'&&i===3?42:i+1)+'"><span class="pvp-slot-nome">'+name+
    '</span><span class="pvp-slot-nv">Nv'+[1435,621,357,403,1005][i]+' · ⚔ '+['32.869','11.279','4.459','3.245','14.283'][i]+'</span></div>'
   ).join('')+'</div></div>';
};
$('[data-modal=community]').onclick=()=>{
  calls.push('market');show('#modal');
  $('#modal-corpo').innerHTML='<button data-tipo="pokemon" class="cm-filtro on">Pokemon</button>'+
    '<button data-moeda-filtro="gold" class="cm-moeda">Coins</button><button data-moeda-filtro="orb" class="cm-moeda on">Gemas</button>'+
    '<button id="cm-agregar" class="on">Agrupar</button><button id="cm-p5" class="on">P5</button>'+
    '<input id="cm-nivel-min" type="number" value="1005"><input aria-label="Nível — máx" type="number"><input id="cm-preco-max" value="90000000">'+
    '<button id="cm-limpar">Limpar</button><input id="cm-busca" value="Lucario"><section id="cm-lista"></section>';
  if(variant.startsWith('gem')){
    $('.cm-moeda.on').classList.remove('on');
    $('.cm-moeda').classList.add('on');
  }
  $('#cm-limpar').onclick=()=>{
    for(const id of ['#cm-nivel-min','#cm-preco-max','#cm-busca'])$(id).value='';
    for(const id of ['#cm-agregar','#cm-p5'])$(id).classList.remove('on');
  };
  $('#modal-corpo').onclick=e=>{
    const b=e.target;
    if(b.matches('.cm-moeda')){
      $('.cm-moeda.on').classList.remove('on');b.classList.add('on');
      $('#cm-agregar').replaceWith($('#cm-agregar').cloneNode(true));
    }
    if(b.matches('#cm-agregar,#cm-p5'))b.classList.toggle('on');
  };
  $('#cm-busca').oninput=()=>{
    if($('#cm-busca').value!=='Dragonite')return;
    window.narrowed=[$('#cm-nivel-min').value,$('input[aria-label*="máx"]').value];
    $('#cm-lista').innerHTML='<div class="cm-card poke"><button class="cm-fav" data-fav="101">Fav</button>'+
      '<div class="cm-info"><span class="cm-nome-txt">Dragonite</span><span class="cm-sub">Nv 1.091</span>'+
      '<div class="pk-selos"><span class="cm-pot">P3</span><span class="pk-selo-iv">IV 133</span>'+
      '<span class="pk-selo-q">Q 1,577</span><span class="pk-selo-n">N 3,610</span></div></div>'+
      '<button class="cm-ficha">Ver ficha</button><div class="cm-rodape"><span class="cm-preco" title="18.000.000"><span class="mk-moeda">18M</span></span>'+
      '<div class="cm-vend">de <b>Outro</b></div></div><div class="cm-botoes"><button class="cm-btn comprar" disabled data-retido-ate="1">Comprar</button></div></div>';
    if(variant.startsWith('gem')){
      window.searchUnit=$('.cm-moeda.on').dataset.moedaFiltro;
      const price=$('.cm-preco');
      price.classList.add('orb');price.title=price.textContent='25';
      if(variant!=='gem-drift')$('.dlg-custo-moeda').className='dlg-custo-moeda gema';
      $('.dlg-custo-num').textContent='25';
      $('.saldo span').textContent='100';$('.fim b').textContent='75';
    }
    $('.cm-ficha').onclick=()=>{calls.push('ficha');show('#ficha');};
    const bt=$('.cm-btn');
    bt.onclick=()=>{calls.push('review');show('#confirmar');if(variant==='drift')$('.dlg-custo-num').textContent='18.000.001';};
    setTimeout(()=>{
      // An interrupted checkout may have closed this fixture or opened
      // another lot before the original simulated countdown finished.
      if(!bt.isConnected)return;
      let live=bt;
      if(variant==='replace'){
        const card=bt.closest('.cm-card'),copy=card.cloneNode(true);
        copy.querySelector('.cm-ficha').onclick=$('.cm-ficha').onclick;
        copy.querySelector('.comprar').onclick=bt.onclick;
        card.replaceWith(copy);
        live=copy.querySelector('.cm-btn');
      }
      live.disabled=false;delete live.dataset.retidoAte;
      window.released=performance.now();
    },variant==='hold'?3000:620);
  };
};
</script>`;
(async()=>{
 const ctx=await chromium.launchPersistentContext('',{channel:'chrome',headless:true,viewport:{width:1240,height:890},
    args:['--enable-unsafe-extension-debugging','--disable-background-networking','--no-first-run'],
    ignoreDefaultArgs:['--disable-extensions']});
 const errors=[];
 try{
  const cdp=await ctx.browser().newBrowserCDPSession();
  const {id}=await cdp.send('Extensions.loadUnpacked',{path:dir});
  await ctx.route(/^https?:/,r=>{
    if(r.request().url()==='https://pokeidle.io/app')return r.fulfill({contentType:'text/html',body:fixture});
    if(r.request().url().endsWith('/favicon.ico'))return r.fulfill({status:204});
    errors.push('external request');return r.abort();
  });
  await ctx.routeWebSocket(/.*/,s=>{errors.push('unexpected socket');s.close();});
  const popup=await ctx.newPage();
  await popup.goto('chrome-extension://'+id+'/popup.html');
  const key='rotom:sniper:v1:Teste';
  const read=()=>popup.evaluate(async k=>(await chrome.storage.local.get(k))[k],key);
  const history=()=>popup.evaluate(async()=>(
    await chrome.storage.local.get('rotom:sniper:history:v1:Teste'))['rotom:sniper:history:v1:Teste']||[]);
  await popup.evaluate(()=>chrome.storage.local.set({'rotom:restock:Teste':{
    enabled:true,id:'shop',v:1,account:'Teste',items:[{category:0,name:'Ultra Ball',min:100,goal:300}]},
    'rotom:restockProgress:Teste':{id:'shop',jobs:[null]}}));
  const page=await ctx.newPage(),session=await ctx.newCDPSession(page);
  let world;
  session.on('Runtime.executionContextCreated',({context})=>{if(context.origin.startsWith('chrome-extension://'+id))world=context.id;});
  session.on('Runtime.exceptionThrown',e=>errors.push(e.exceptionDetails.exception?.description||e.exceptionDetails.text));
  await session.send('Runtime.enable');
  const run=async expression=>{
    const r=await session.send('Runtime.evaluate',{expression,contextId:world,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description);
    return r.result.value;
  };
  const until=async(fn,ms=6400)=>{
    const end=Date.now()+ms;
    while(Date.now()<end){if(await fn())return;await page.waitForTimeout(70);}
    throw Error('Timeout '+fn+' '+JSON.stringify(errors)+' '+await run('ui("view").textContent.slice(-900)')+' '+JSON.stringify(await calls()));
  };
  const calls=()=>page.evaluate(()=>window.calls);
  const click=async(selector)=>{
    const [x,y]=await run('(()=>{const el=ui("view").querySelector('+JSON.stringify(selector)+');el.scrollIntoView({block:"center"});const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()');
    await page.mouse.click(x,y);
  };
  const open=async()=>{
    await page.waitForSelector('[data-rotom-tool=guia]',{state:'attached'});
    await run('globalThis.ui=id=>chrome.dom.openOrClosedShadowRoot(document.querySelector("[data-rotom-tool=guia]")).getElementById(id);ui("toggle").click()');
    await until(()=>run('!!ui("go-sniper")'));await run('ui("go-sniper").click()');
    await until(()=>run('!!ui("sn-read")&&!ui("sn-read").disabled'));
  };
  const observe=overrides=>run('RotomRadar.observe(['+JSON.stringify({...row,...overrides})+'],{page:0,requestedAt:0,receivedAt:performance.now()})');
  const shot=async label=>{
    if(!process.env.ROTOM_SHOTS)return;
    const rect=await run('ui("guide").getBoundingClientRect().toJSON()');
    await page.screenshot({path:path.join(process.env.ROTOM_SHOTS,label+'.png'),
      clip:{x:rect.x-5,y:rect.y-5,width:rect.width+10,height:rect.height+15}});
  };
  const checkSummary=async enabled=>{
    const layout=await run('('+summaryLayout.toString()+')()');
    assert.ok(Number.isFinite(layout.contrast)&&layout.contrast>=4.5,'Sniper summary contrast: '+layout.contrast);
    assert.equal(layout.overflow,false);
    assert.equal(layout.priceLines,enabled?1:0);
  };
  await page.goto('https://pokeidle.io/app');await open();
  await require('./check_high_value.cjs')({page,run,until,click,open,shot,calls,row});
  await require('./check_fair.cjs')({page,run,until,click,open,shot,calls,row});
  assert.deepEqual(errors,[]);
  if(process.env.ROTOM_FAIR_ONLY)return;
  await page.reload();await open();
  await checkSummary(false);
  assert.equal(await read(),undefined);
  await until(()=>run('!!RotomBuyer.snapshot().session?.locked'));
  await click('#sn-read');
  await until(()=>run('!!ui("sn-arm")'));
  await click('#sn-confirm summary');
  await run('ui("sn-arm").click()');
  assert.equal(await read(),undefined);
  await click('#sn-arm');
  await until(async()=>!!(await read())?.order);
  assert.deepEqual((await read()).slots,['3','4']);
  const authorization=await read();
  await run('__FeiraLabGlobalCollector.toggle(false)');
  await until(()=>run('!ui("sn-recovery").hidden'));
  await run('ui("sn-resume").click()');
  assert.equal(await run('__FeiraLabGlobalCollector.status().enabled'),false);
  await click('#sn-resume');
  await until(()=>run('__FeiraLabGlobalCollector.status().enabled&&__FeiraLabGlobalCollector.status().history.enabled'));
  assert.deepEqual(await read(),authorization);
  await page.reload();await open();
  await until(()=>run('!!RotomBuyer.snapshot().session?.locked&&RotomRadar.priority()'));
  await page.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<div id="sessao-tomada"><button id="sessao-tomada-jogar">Jogar aqui</button></div>'));
  await until(()=>run('ui("toggle").title.includes("Jogo pausado")'));
  await observe({});
  assert.equal(await run('RotomRadar.priority()'),false);
  assert.deepEqual(await calls(),[]);
  assert.ok((await read()).order);
  await page.evaluate(()=>document.querySelector('#sessao-tomada').remove());
  await until(()=>run('RotomRadar.priority()&&!ui("toggle").title.includes("Jogo pausado")'));
  assert.deepEqual(await calls(),[]);
  const smaller={listingId:'888',pokemon:{...row.pokemon,level:400}};
  await observe(smaller);
  assert.match(await run('ui("sn-near").textContent'),/sem compra automática.*Dragonite.*Abaixo.*4× de Gelo/s);
  assert.equal(await run('ui("sn-list").textContent'),'');
  assert.deepEqual(await calls(),[]);
  assert.ok((await read()).order);
  await observe({retainedUntil:Date.now()+60000});
  assert.match(await run('ui("sn-list").textContent'),/Retido/);
  assert.match(await run('ui("sn-speed").textContent'),/Mediana .* ms/);
  assert.match(await run('ui("sn-speed").textContent'),/Menor preço/);
  await run('ui("sn-speed").parentElement.open=true');
  await shot('speed');
  await checkSummary(true);
  await page.setViewportSize({width:320,height:708});
  await checkSummary(true);
  await page.setViewportSize({width:1240,height:890});
  await page.waitForTimeout(300);
  assert.deepEqual(await calls(),[]);
  await page.evaluate(()=>document.querySelector('.fi-placa b').textContent='⚔ 2.000');
  await observe({});
  await until(()=>run('ui("sn-msg").textContent.includes("Ficha ou poder divergente")'));
  await until(async()=>(await history())[0]?.reason==='Ficha ou poder divergente.');
  assert.deepEqual(await calls(),['market','ficha']);
  const restored=['Lucario','1005','90000000',true,'orb',true];
  assert.deepEqual(await page.evaluate(()=>window.restored),restored);
  assert.ok((await read()).order);
  await page.reload();await open();
  await until(()=>run('!!RotomBuyer.snapshot().session?.locked&&RotomRadar.priority()'));
  await page.evaluate(()=>window.variant='hold');
  await observe({retainedUntil:Date.now()+16500});
  await until(async()=>(await calls()).includes('ficha'),2500);
  assert.deepEqual(await calls(),['market','ficha']);
  await page.keyboard.press('ArrowDown');
  await until(async()=>(await history())[0]?.reason?.includes('Interação manual'));
  assert.ok((await read()).order);
  assert.equal(await page.locator('#modal').isVisible(),true);
  assert.equal(await page.locator('#cm-busca').inputValue(),'Dragonite');
  assert.match(await run('ui("sn-msg").textContent'),/restauração foi interrompida/);
  assert.deepEqual(await calls(),['market','ficha']);
  await page.reload();await open();
  await until(()=>run('!!RotomBuyer.snapshot().session?.locked&&RotomRadar.priority()'));
  // A manual page is read-only. It can give the sniper priority but never
  // authorizes taking over a visible RMT, even at the release deadline.
  const manual=offset=>page.evaluate(({row,offset})=>{
    window.dispatchEvent(new CustomEvent('feira-lab:sniper-page',{
      detail:JSON.stringify({rows:[row],receivedAt:Date.now()+offset})}));
  },{row,offset});
  await manual(0);
  assert.equal(await run('ui("sn-list").textContent'),'');
  await page.evaluate(()=>{
    document.querySelector('#modal').classList.remove('hidden');
    document.querySelector('#modal-corpo').innerHTML='<div class="modal-caixa" data-modal="community">Manual</div>';
  });
  await manual(-10000);
  assert.equal(await run('ui("sn-list").textContent'),'');
  await manual(0);
  await until(()=>run('RotomBuyer.snapshot().session.hint.includes("sniper")'));
  assert.match(await run('ui("sn-status").textContent'),/RMT manual/);
  assert.match(await run('ui("sn-list").textContent'),/Dragonite/);
  assert.deepEqual(await calls(),[]);
  assert.ok((await read()).order);
  await page.evaluate(()=>{
    window.variant='replace';
    document.querySelector('#modal-fechar').click();
  });
  await until(async()=>(await calls()).includes('ficha'));
  assert.ok((await read()).order);
  assert.ok(!(await calls()).includes('review'));
  await until(async()=>(await calls()).includes('confirmed'));
  assert.equal((await read()).order,null);
  assert.equal((await read()).receipt.price,18000000);
  await observe({});await page.waitForTimeout(500);
  assert.deepEqual(await calls(),['market','ficha','ficha','review','confirmed']);
  assert.deepEqual(await page.evaluate(()=>window.restored),restored);
  await until(async()=>(await history())[0]?.sent);
  const entry=(await history())[0];
  assert.equal(entry.manual,true);
  assert.ok(entry.reaction>=0&&entry.reaction<entry.total);
  for(const k of ['queue','team','search','power','release','save','submit'])assert.ok(entry.stages[k]>=0,k);
  assert.doesNotMatch(JSON.stringify(entry),/Outro|token|68\.000\.000/);
  await until(()=>run('!RotomBuyer.snapshot().session.hint.includes("sniper")'));
  await run('ui("sn-history").parentElement.open=true;ui("sn-history").querySelector("details").open=true');
  await run('ui("sn-history").querySelector("details").scrollIntoView({block:"center"})');
  await shot('history');
  await page.setViewportSize({width:320,height:708});
  assert.ok(await run('ui("sn-history").scrollWidth<=ui("sn-history").clientWidth'));
  await shot('history-compact');
  await page.setViewportSize({width:1240,height:890});
  await page.reload();await open();
  await until(()=>run('RotomRadar.priority()'));
  await observe({});assert.equal(await run('ui("sn-mode").textContent'),'Só avisos');
  await checkSummary(true);
  assert.match(await run('ui("sn-history").textContent'),/Botão liberado até o clique/);
  assert.deepEqual(await calls(),[]);
  // Farm is off in this profile. Comparing PvP must work without a hunt team.
  await run(`__FeiraLabGlobalCollector.exportHistoryRows=async()=>Array.from({length:7},(_,i)=>({
    saleId:'test'+i,kind:'pokemon',currency:'Coins',at:Date.now()-(i+1)*60000,
    unitPrice:24000000,quantity:1,pokemon:${JSON.stringify(row.pokemon)}}))`);
  await observe({listingId:'102',price:31900000,pokemon:{species:'Brave Venusaur',level:795,
    power:2,note:3.867,quality:1.796,ivTotal:141,individualIVs:{hp:26,atk:30,def:22,spatk:25,spdef:22,speed:16},
    shiny:false,zMove:false,aoeTm:false,refinement:0}});
  await observe(smaller);
  assert.match(await run('ui("sn-slot-alert").textContent'),/Destaque na vaga/);
  await run('ui("sn-jump").click()');
  await shot('sniper-opportunities');
  await click('#sn-browse');
  await until(()=>run('ui("up-tab-review")?.getAttribute("aria-pressed")==="true"&&ui("up-options").textContent.includes("Dragonite")'));
  assert.match(await run('ui("up-options").textContent'),/Só análise/);
  await shot('sniper-review');
  await click('#up-tab-excluded');
  await until(()=>run('!!ui("up-options")&&ui("up-options").textContent.includes("Brave Venusaur")'));
  const review=await run('ui("up-options").textContent');
  for(const word of ['Dispensável','Lutador','Terra','Ataque 17/18','Defesa 17/18','tipos de Venusaur'])
    assert.ok(review.includes(word),review);
  await shot('reject');
  await page.setViewportSize({width:320,height:708});
  assert.ok(await run('ui("pane-upgrades").scrollWidth<=ui("pane-upgrades").clientWidth+1'));
  await shot('reject-compact');
  await click('#up-tab-good');
  await until(()=>run('ui("up-options").textContent.includes("24.000.000")'));
  const pass=await run('ui("up-options").textContent');
  for(const word of ['Dragonite','+40,5%','Interessante','25% abaixo','7 vendas','confiança média'])
    assert.ok(pass.includes(word),pass);
  await shot('pvp-compact');
  assert.deepEqual(await calls(),[]);
  assert.ok(!(await read()).order);
  await page.setViewportSize({width:1240,height:890});
  await click('#up-sniper');
  await click('#sn-setup summary');await click('#sn-confirm summary');await click('#sn-arm');
  await until(async()=>!!(await read()).order);
  // The old hit is eligible on paper and an order is armed. A manual
  // reconfirmation can never promote that hit to the automatic queue.
  await run(`__FeiraLabGlobalCollector.visitPokemon=async visit=>visit({...${JSON.stringify(row)},lastSeenAt:Date.now()-7200000});
    ui("sn-archive").parentElement.open=true`);
  const token=(await read()).order.token;
  await click('#sn-archive');
  await until(()=>run('!!ui("sn-results").querySelector("button")'));
  await click('#sn-results button');
  await until(()=>run('ui("sn-results").textContent.includes("Confirmado no RMT")'));
  assert.deepEqual(await calls(),['market','ficha']);
  assert.equal((await read()).order.token,token);
  assert.deepEqual(await page.evaluate(()=>window.narrowed),['1091','1091']);
  await shot('archive');
  await page.evaluate(()=>{window.calls.length=0;window.variant='drift';});
  await observe({});
  await until(async()=>(await calls()).includes('review'));
  await until(async()=>(await history())[0]?.reason?.includes('Pedido divergente'));
  assert.equal((await read()).order,null);
  assert.ok(!(await calls()).includes('confirmed'));
  await page.reload();await open();await click('#sn-setup summary');await click('#sn-confirm summary');await click('#sn-arm');
  await until(async()=>!!(await read()).order);
  await page.evaluate(()=>window.variant='other');
  await observe({});
  await until(async()=>!(await read()).enabled);
  assert.deepEqual(await calls(),[]);
  // Both feeds are advisory until a trusted, currency-specific opt-in.
  await page.reload();await open();
  const gem={currency:'Gemas',price:25};
  const setGem=value=>run('(()=>{const input=ui("sn-gem-cap");input.value='+JSON.stringify(value)+';input.dispatchEvent(new Event("input"))})()');
  assert.equal(await run('ui("sn-arm-gems").hidden'),true);
  await setGem('0');
  assert.ok(await run('ui("sn-watch").disabled&&ui("sn-arm-gems").disabled'));
  await setGem('30');
  await click('#sn-watch');
  await until(()=>run('RotomRadar.gems()&&!RotomRadar.armed()'));
  await page.reload();await open();
  await until(()=>run('RotomRadar.gems()'));
  assert.equal((await read()).gemLimit,30);
  await observe(gem);
  await observe({listingId:'103'});
  assert.match(await run('ui("sn-list").textContent'),/18\.000\.000 Coins.*25 Gemas/s);
  assert.deepEqual(await calls(),[]);
  await page.setViewportSize({width:320,height:708});
  const compact=await run('('+summaryLayout.toString()+')()');
  assert.ok(compact.contrast>=4.5&&!compact.overflow);
  await shot('dual-compact');
  await click('#sn-units [data-unit="Gemas"]');
  assert.doesNotMatch(await run('ui("sn-list").textContent'),/Coins/);
  await click('#sn-units [data-unit=""]');
  assert.match(await run('ui("sn-list").textContent'),/18\.000\.000 Coins/);
  await run('ui("sn-past").open=true');
  await until(()=>run('ui("sn-alerts").textContent.includes("25 Gemas")'));
  assert.match(await run('ui("sn-alerts").textContent'),/18\.000\.000 Coins/);
  await run('ui("sn-past").open=false');
  await click('#sn-review');await click('#up-tab-good');await click('#up-Gemas');
  await until(()=>run('ui("up-options").textContent.includes("25 Gemas")'));
  assert.doesNotMatch(await run('ui("up-options").textContent'),/Coins/);
  await shot('gem-radar');
  await click('#up-sniper');await click('#sn-setup summary');await click('#sn-confirm summary');
  assert.ok(await run('ui("sniper-pvp").scrollWidth<=ui("sniper-pvp").clientWidth+1'));
  assert.match(await run('ui("sn-arm-gems").textContent'),/30 Gemas/);
  await run('ui("sn-arm-gems").scrollIntoView({block:"center"});ui("sn-arm-gems").click()');
  assert.equal((await read()).order,null);
  await shot('gem-authorization');
  await page.setViewportSize({width:1240,height:890});
  for(const variant of ['gem-drift','gem']){
    await click('#sn-arm-gems');
    await until(async()=>(await read()).order?.currency==='Gemas');
    await page.reload();await open();
    await until(()=>run('RotomRadar.orderCurrency()==="Gemas"&&!!RotomBuyer.snapshot().session?.locked'));
    if(variant==='gem-drift'){
      const original=await read();
      await click('#sn-wide');
      await until(()=>run('ui("sn-wide").checked&&ui("sniper-pvp").querySelector("dl").textContent.includes("200.000.000")'));
      await page.reload();await open();
      assert.ok(await run('ui("sn-wide").checked&&RotomRadar.armed()'));
      await observe({listingId:'810',price:67000000});
      assert.match(await run('ui("sn-list").textContent'),/Teto ampliado/);
      assert.deepEqual(await read(),original);
      assert.deepEqual(await calls(),[]);
    }
    await page.evaluate(v=>window.variant=v,variant);
    await observe({}); // Same id and eligible in Coins.
    await observe({...gem,price:31});
    assert.deepEqual(await calls(),[]);
    await observe(gem);
    await until(async()=>(await calls()).includes('review'));
    await until(async()=>(await history())[0]?.currency==='Gemas'&&(await read()).order===null);
    assert.equal(await page.evaluate(()=>window.searchUnit),'orb');
    assert.equal((await read()).receipt.currency,'Gemas');
    if(variant==='gem-drift'){
      assert.ok(!(await calls()).includes('confirmed'));
      // A foreign confirmation still blocks the RMT. Never click through it to restore filters.
      assert.match(await run('ui("sn-msg").textContent'),/restauração foi interrompida/);
      await page.reload();await open();await click('#sn-setup summary');await click('#sn-confirm summary');
    }else{
      await until(async()=>(await history())[0].sent);
      assert.deepEqual(await page.evaluate(()=>window.restored),['Lucario','1005','90000000',true,'gold',true]);
      await observe(gem);
      assert.deepEqual(await calls(),['market','ficha','review','confirmed']);
      await page.reload();await open();
      await observe(gem);
      assert.deepEqual(await calls(),[]);
      assert.match(await run('ui("sn-history").textContent'),/25 Gemas/);
    }
  }
  await page.evaluate(()=>{
    const reply=(aba,linhas)=>window.dispatchEvent(new CustomEvent('feira-lab:book-result',
      {detail:JSON.stringify(RotomBook.project({t:'market',aba,linhas}))}));
    document.querySelector('[data-modal=community]').onclick=()=>{
      const modal=document.querySelector('#modal'),body=modal.querySelector('#modal-corpo');
      modal.classList.remove('hidden');
      body.innerHTML='<button id="cm-meus">Meus</button><button id="cm-historico">Vendas</button>';
      const mine=body.querySelector('#cm-meus');
      mine.onclick=()=>{
        if(mine.classList.toggle('on'))reply('meus',[{tipo:'item',nome:'Leaf Stone',moeda:'gold',id:72,preco:110000,qtd:3}]);
      };
      body.querySelector('#cm-historico').onclick=()=>{
        const sheet=document.createElement('div');
        sheet.className='cm-folha';sheet.innerHTML='<div id="cm-hist-corpo">Vendas</div><button class="cm-fechar">X</button>';
        modal.append(sheet);sheet.querySelector('button').onclick=()=>sheet.remove();
        reply('historico',[{tipo:'pokemon',descricao:'Floatzel',moeda:'gold',em:Date.now(),bruto:28000000}]);
      };
    };
  });
  await run(`(()=>{
    const item={kind:'item',currency:'Coins',observedState:'aberto',lastSeenAt:Date.now()-4000,quantityKnown:true};
    __FeiraLabGlobalCollector.recentRows=async()=>[
      {...item,listingId:'72',price:110000,itemName:'Leaf Stone',quantity:3},
      {...item,listingId:'73',price:120000,itemName:'Leaf Stone',quantity:5},
      {...item,listingId:'74',price:10000,itemName:'Cocoon Stone',quantity:7}];
    __FeiraLabGlobalCollector.exportHistoryRows=async()=>Array.from({length:8},(_,i)=>({
      kind:'item',itemName:'Cocoon Stone',currency:'Coins',unitPrice:13000,quantity:3,at:Date.now()-(i+1)*120000}));
    ui("home").click();ui("go-trade").click();
  })()`);
  await until(()=>run('!ui("trd-sync").disabled'));
  await run('ui("trd-sync").click()');
  assert.equal(await run('RotomSniperDOM.free()'),true);
  await click('#trd-sync');
  await until(()=>run('!ui("trd-sync").disabled'));
  assert.equal(await run('ui("trd-msg").textContent'),'');
  assert.match(await run('ui("trd-content").textContent'),/3× Leaf Stone/);
  assert.match(await run('ui("trd-content").textContent'),/10\.000 Coins abaixo/);
  await shot('own');
  assert.equal(await run('RotomSniperDOM.free()'),true);
  const beforeFilter=await run('ui("trd-content").querySelectorAll("article").length');
  await click('#trd-lower');
  assert.ok(await run('ui("trd-content").querySelectorAll("article").length')<=beforeFilter);
  await click('#trd-lower');
  assert.equal(await run('ui("trd-content").querySelectorAll("article").length'),beforeFilter);
  await click('[data-tab=sales]');
  assert.match(await run('ui("trd-content").textContent'),/Floatzel28\.000\.000 Coins/);
  await shot('sales');
  await click('[data-tab=resale]');
  assert.match(await run('ui("trd-content").textContent'),/7\.350 Coins/);
  await shot('resale');
  await page.setViewportSize({width:320,height:708});
  await shot('resale-compact');
  assert.ok(await run('ui("rd-trade").scrollWidth<=ui("rd-trade").clientWidth'));
  await run('ui("home").click();ui("go-account").click()');
  await until(()=>run('!!ui("ac-share")'));
  assert.match(await run('ui("account").textContent'),/68\.000\.000/);
  assert.match(await run('ui("ac-market").textContent'),/330\.000/);
  assert.match(await run('ui("ac-pvp").textContent'),/Garchomp/);
  await shot('account-compact');
  await page.evaluate(()=>document.querySelector('main').insertAdjacentHTML('beforeend',
    '<div id="bolsa-corpo"><div class="bolsa-card"><b class="mk-nome">Water Stone</b><i class="bolsa-qtd"><b>3</b></i></div>'+
    '<div class="bolsa-card"><span class="mk-nome">Venom Stone</span><i class="bolsa-qtd"><b>1</b></i></div></div>'));
  await until(()=>run('ui("account").textContent.includes("Venom Stone")'));
  await page.evaluate(()=>document.querySelector('#bolsa-corpo').remove());
  await run('ui("ac-pvp").open=true;ui("ac-market").open=true;ui("ac-share").click()');
  assert.equal(await run('ui("ac-share").checked'),false);
  assert.ok(await run('ui("account").scrollWidth<=ui("account").clientWidth'));
  const sharing=()=>popup.evaluate(async()=>(
    await chrome.storage.local.get('rotom:account:v1:Teste'))['rotom:account:v1:Teste']?.share);
  assert.equal(await sharing(),false);
  await click('#account [data-pane="access"]');
  await click('#ac-share');
  await until(sharing);
  await until(()=>run('!ui("ac-share").disabled'));
  const strategy=()=>popup.evaluate(async()=>(
    await chrome.storage.local.get('rotom:account:v1:Teste'))['rotom:account:v1:Teste']?.strategy);
  assert.equal(await strategy(),false);
  await run('ui("ac-strategy").click()');
  assert.equal(await strategy(),false);
  await click('#ac-strategy');
  await until(strategy);
  await until(()=>run('!ui("ac-strategy").disabled'));
  await click('#account [data-pane="access"]');
  await click('#ac-share');
  await until(async()=>!(await sharing()));
  assert.equal(await strategy(),false);
  await run('ui("home").click();ui("go-trade").click()');
  await until(()=>run('!!ui("trd-sync")&&!ui("trd-sync").disabled'));
  await page.evaluate(()=>document.querySelector('#tr-nick').textContent='Outra');
  await until(()=>run('ui("rd-trade").textContent.includes("Treinador mudou")'));
  assert.deepEqual(await calls(),[]);
  assert.deepEqual(errors,[]);
  console.log('OK: Coins/Gemas opt-in, PvP snapshot, retention, power, one checkout across reloads, restock, drift and lineup guard');
 }finally{await ctx.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
