'use strict';
// Run the packaged extension in a throwaway Chrome profile. Only local HTML,
// synthetic controls and counters are used. No game socket is ever opened.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
const dir=path.resolve(process.env.ROTOM_EXTENSION);
const fixture=`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><style>.hidden,[hidden]{display:none!important}
body{margin:20px}.dir{width:380px;margin-left:auto}#modal{position:absolute;left:20px;width:490px;top:180px}
</style><main id="app"><span id="tr-nick">Teste</span>
<span id="tr-gold">2.000.000</span><span id="tr-gemas">150</span>
<div id="auto-ball-opts"><button class="auto-chip" title="Ultra Ball — eficiência ×4"><span class="q">210</span></button></div>
<div id="auto-potion-opts"><button class="auto-chip" title="Golden Potion"><span class="q">49</span></button></div>
<div id="auto-revive-opts"><button class="auto-chip" title="Max Revive — acabou"><span class="q">0</span></button></div>
<button data-modal="market">Market</button>
<aside class="col dir"></aside></main>
<div class="modal hidden" id="confirmar"><div id="confirmar-texto"></div><button id="confirmar-sim">Comprar</button></div>
<div id="modal" class="modal"><button id="modal-fechar">×</button><div id="modal-corpo"></div></div>
<script>
const $=s=>document.querySelector(s);
window.calls=[];window.opened=0;window.refreshes=0;
function price(currency,total,balance){
 const key=currency==='Coins'?'ouro':'gema';
 return '<div class="dlg-custo"><img class="dlg-custo-moeda '+key+'"><span class="dlg-custo-num">'+total+
  '</span><div class="saldo"><span>'+balance+'</span></div><div class="fim"><b>'+(balance-total)+'</b></div></div>';
}
window.draw=(type,option='')=>{
 const root=$('#modal-corpo');
 document.querySelector('.cm-folha')?.remove();
 $('#confirmar').className='modal hidden';
 $('#modal').className='modal';
 root.innerHTML='<button type="button" id="cm-atualizar" class="cm-atualizar" aria-label="Atualizar"></button><div id="cm-lista"></div>';
 $('#cm-atualizar').onclick=()=>window.refreshes++;
 if(type==='mon'){
  $('#cm-lista').innerHTML='<div class="cm-card poke shiny"><button class="cm-fav" data-fav="100"></button>'+
   '<div class="cm-info"><span class="cm-nome-txt">Magneton</span><span class="cm-sub">Nv 1.105</span>'+
   '<div class="pk-selos"><span class="cm-pot">P5</span><span class="pk-selo-iv">IV 134</span>'+
   '<span class="pk-selo-q">Q 1,500</span><span class="pk-selo-n">N 4,1</span></div></div>'+
   '<div class="cm-rodape"><span class="cm-preco" title="1.250.000"><span class="mk-moeda">1,25M</span></span>'+
   '<div class="cm-vend">de <b>Outro</b></div></div><div class="cm-botoes"><button class="cm-btn comprar">Comprar</button></div></div>';
  $('.cm-btn').onclick=()=>{
   window.opened++;
   $('#confirmar-texto').innerHTML='<div class="dlg-ator-nome">Magneton</div>'+price('Coins',option==='drift'?1250001:1250000,2000000);
   if(option==='replaced')$('.cm-fav').dataset.fav='992';
   $('#confirmar').classList.remove('hidden');
  };
  $('#confirmar-sim').onclick=()=>{calls.push('mon');$('#confirmar').classList.add('hidden')};
  if(option==='hold')$('.cm-btn').disabled=true;
  if(option==='dialog')$('#confirmar').classList.remove('hidden');
 }
 if(type==='item'){
  $('#cm-lista').innerHTML='<aside class="cmi-painel aberto"><div class="cmp-tit"><b>Leaf Stone</b></div>'+
    '<div class="cmp-switch" data-moeda="orb"></div><div class="cmv-linha"><span class="cmv-quem">Outro<i>7 d</i></span>'+
    '<span class="cmv-qtd">7× unidades</span><span class="cmv-preco"><span class="cm-preco orb">12</span></span>'+
    '<button class="cmv-comprar" data-anuncio="107">Comprar</button></div></aside>';
  $('.cmv-comprar').onclick=()=>{
   window.opened++;
   const modal=document.createElement('div');modal.className='cm-folha';
   modal.innerHTML='<div class="cm-folha-corpo"><span class="dlg-ator-nome">Leaf Stone</span>'+
    '<div class="dlg-vendedor"><b>Outro</b></div><div id="cm-qtd-host">'+
    '<input id="qtd-barra" type="range" min="1" max="7" value="1"><input id="qtd-num" type="number" min="1" max="7" value="1"></div>'+
    '<div id="cm-resumo"></div><button id="cm-confirmar">Comprar</button></div>';
   $('#modal').append(modal);
   $('#qtd-num').oninput=e=>{
    $('#qtd-barra').value=e.target.value;
    $('#cm-resumo').innerHTML=price(option==='wrong'?'Coins':'Gemas',12*Number(e.target.value),150);
   };
   $('#cm-confirmar').onclick=()=>{calls.push('item:'+$('#qtd-num').value);modal.remove()};
  };
 }
 if(type==='shop'){
  $('#modal').classList.add('hidden');
  const keys=['ball','potion','revive'],shelves=['bolas','potions','revives'];
  const prices=[130,2500,2500];
  const chip=i=>$('#auto-'+keys[i]+'-opts .q');
  window.setStock=(i,n)=>{chip(i).textContent=n;};
  let tab=0;
  $('#modal-fechar').onclick=()=>{$('#modal').classList.add('hidden');root.innerHTML='';};
  $('[data-modal=market]').onclick=()=>{
   window.opened++;
   $('#modal').classList.remove('hidden');
   root.innerHTML='<div id="mk-corpo" data-aba="compra"></div>';
   function paint(i){
    tab=i;
    const shop=$('#mk-corpo'),name=['Ultra Ball','Golden Potion','Max Revive'][i];
    shop.dataset.tela='compra:'+shelves[i];
    shop.innerHTML='<div class="mk-lado">'+shelves.concat('ovos').map(n=>'<button class="mk-cat">'+n+'</button>').join('')+'</div>'+
     '<div class="mk-card mk-pal" data-chave="item'+i+'"><div class="mk-nome">'+name+'</div><div class="mk-tem"></div>'+
     '<div class="mk-pal-preco"><span class="mk-moeda"><img alt="ouro">'+prices[i]+'</span></div>'+
     '<div class="mk-qtd"><input type="number" min="1" max="9999" value="1"></div>'+
     '<button class="mk-pal-comprar"><span class="mk-moeda"></span></button></div>';
    shop.querySelectorAll('.mk-cat').forEach((b,j)=>b.onclick=()=>paint(j));
    $('.mk-tem').dataset.tem=option==='stale'?'999':chip(i).textContent;
    $('.mk-qtd input').oninput=e=>{
     const total=prices[i]*Number(e.target.value);
     $('.mk-pal-comprar .mk-moeda').innerHTML='<img alt="ouro">'+(option==='drift'?total+1:total);
     if(option==='consume')setStock(i,199);
    };
    $('.mk-pal-comprar').onclick=()=>{
     const n=Number($('.mk-qtd input').value);
     calls.push(name+':'+n);
     if(option!=='delayed'){
      setStock(i,Number(chip(i).textContent)+n);
      $('#tr-gold').textContent=Number($('#tr-gold').textContent.replaceAll('.',''))-prices[i]*n;
      paint(i);
     }
    };
   }
   paint(tab);
  };
 }
};
draw('mon');
</script></html>`;
(async()=>{
 const ctx=await chromium.launchPersistentContext('',{channel:'chrome',headless:true,viewport:{width:1280,height:920},
    args:['--enable-unsafe-extension-debugging','--disable-background-networking','--no-first-run'],
    ignoreDefaultArgs:['--disable-extensions']});
 const errors=[];
 try{
  const cdp=await ctx.browser().newBrowserCDPSession();
  const {id}=await cdp.send('Extensions.loadUnpacked',{path:dir});
  await ctx.route(/^https?:/,r=>{
    if(r.request().url()==='https://pokeidle.io/app')return r.fulfill({contentType:'text/html',body:fixture});
    errors.push('external request');return r.abort();
  });
  await ctx.routeWebSocket(/.*/,s=>{errors.push('unexpected socket');s.close();});
  const popup=await ctx.newPage();
  await popup.goto('chrome-extension://'+id+'/popup.html');
  const rules=[{name:'Magneton',shiny:true,power:5,note:4,minLevel:1000,ceilings:{Coins:1300000}},
    {name:'Leaf Stone',ceilings:{Gemas:12}}];
  await popup.evaluate(r=>chrome.storage.local.set({'rotom:rules':r,
    'rotom:restock:Teste':[{name:'Ultra Ball',category:0,min:220,goal:400}]}),rules);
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
  const until=async(fn,ms=4600)=>{
    const end=Date.now()+ms;
    while(Date.now()<end){if(await fn())return;await page.waitForTimeout(70);}
    throw Error('Timeout '+fn+' '+JSON.stringify(errors)+' '+await run('globalThis.ui?.("buy-warning")?.textContent+" "+globalThis.ui?.("buy-status")?.textContent+" "+globalThis.RotomBuyer?.snapshot()?.session?.hint'));
  };
  const open=async()=>{
    await page.waitForSelector('[data-rotom-tool=guia]',{state:'attached'});
    await run('globalThis.ui=id=>chrome.dom.openOrClosedShadowRoot(document.querySelector("[data-rotom-tool=guia]")).getElementById(id);ui("toggle").click()');
    await until(()=>run('!!ui("home")&&ui("view").textContent.length>30'));
    if(await run('!ui("buy")'))return false;
    if(await run('!!ui("go-buy")'))await run('ui("go-buy").click()');
    else await run('ui("buy").click()');
    return true;
  };
  await page.goto('https://pokeidle.io/app');
  const hubzy=require(path.join(dir,'manifest.json')).content_scripts.at(-1).js.includes('hubzy/buyer.js');
  assert.equal(await open(),hubzy);
  const active=async()=>{
    assert.equal(await page.locator('[data-rotom-order]').count(),0,'No floating strip over the game');
    return Number(await run('!!globalThis.RotomBuyerPanel?.active()'));
  };
  const clicks=()=>page.evaluate(()=>window.calls);
  await page.waitForTimeout(900);
  assert.equal(await active(),0);assert.equal(await page.evaluate(()=>window.opened),0);
  if(!hubzy){assert.equal(await run('typeof globalThis.RotomBuyer'),'undefined');console.log('Chrome: no buyer module or controls');return;}
  const trusted=async id=>{
    const pt=await run('(()=>{const b=ui("buy-'+id+'");b.scrollIntoView({block:"center"});const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()');
    await page.mouse.click(...pt);
  };
  const fill=(key,v)=>run('(()=>{const el=ui("buy-'+key+'");el.value="'+v+'";el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}))})()');
  const show=(type,option)=>page.evaluate(([t,o])=>window.draw(t,o),[type,option]);
  const shot=async name=>{
    if(!process.env.ROTOM_SCREEN_DIR)return;
    await page.screenshot({path:path.join(process.env.ROTOM_SCREEN_DIR,name+'.png'),
      clip:await run('ui("guide").getBoundingClientRect().toJSON()')});
  };
  const fits=async()=>{
    assert.ok(await run('ui("view").scrollWidth<=ui("view").clientWidth+1'));
  };
  // Legacy preferences never rearm a buyer.
  await popup.evaluate(()=>chrome.storage.local.remove('rotom:restock:Teste'));
  await shot('compras');
  await fits();
  await trusted('sim');await until(()=>run('!!ui("supply-run")'));
  assert.equal(await run('ui("balance").value'),'2000000');
  await run('ui("buy").click()');
  await trusted('market');
  await fill('price',200);await fill('reserve',50);
  await trusted('Gemas');
  assert.equal(await run('ui("buy-price").value+ui("buy-reserve").value'),'');
  await trusted('back');
  async function shopForm(){
    await trusted('shop');
    await until(()=>run('!!ui("buy-refills")'));
  }
  await shopForm();
  assert.equal(await run('ui("buy-start").disabled'),true);
  assert.equal(await run('!!ui("buy-budget")||!!ui("buy-reserve")||!!ui("buy-price")||!!ui("buy-time")'),false);
  await trusted('use-0');
  await fill('min-0',220);await fill('goal-0',10);
  await trusted('start');
  assert.equal(await active(),0);
  assert.match(await run('ui("buy-warning").textContent'),/mínimo/);
  await fill('goal-0',400);
  await run('ui("buy-start").click()');
  assert.equal(await active(),0);
  await trusted('back');
  assert.deepEqual(await clicks(),[]);
  async function prepare(type){
    await trusted(type==='mon'?'rule-0':'rule-1');
    await fill('budget',type==='mon'?1300000:48);
    await fill('units',type==='mon'?1:6);
    await fill('reserve',type==='mon'?700000:110);
    await fits();
    await shot('limites-'+type);
    await trusted('review');
    assert.equal(await run('ui("buy-confirm").hidden'),false,await run('ui("buy-warning").textContent'));
    assert.equal(await run('ui("buy-start").disabled'),true);
    await fits();
    await shot('revisao-'+type);
    await trusted('agree');
    assert.equal(await run('ui("buy-start").disabled'),false);
  }
  async function start(type){
    await prepare(type);await trusted('start');
  }
  const finished=()=>until(async()=>!(await active())&&await run('ui("buy-status")?.textContent==="Desligada" && !!ui("buy-last")'));
  await trusted('market');await trusted('review');
  assert.ok(await run('ui("buy-confirm").hidden'));
  await trusted('back');
  await prepare('mon');await run('ui("buy-start").click()');assert.equal(await active(),0);
  await fill('reserve',2000000);assert.equal(await run('ui("buy-confirm").hidden'),true);
  await trusted('back');
  await prepare('item');
  await trusted('back');
  assert.equal(await run('ui("buy-price").value'),'12');
  await trusted('review');
  assert.equal(await run('ui("buy-start").disabled'),true);
  await trusted('agree');
  await page.evaluate(()=>document.querySelector('#tr-gemas').textContent='149');
  await trusted('start');
  assert.equal(await active(),0);
  assert.ok(await run('ui("buy-warning").textContent.includes("mudou")'));
  await page.evaluate(()=>document.querySelector('#tr-gemas').textContent='150');
  await trusted('back');
  await page.evaluate(()=>new Promise(ready=>{
    navigator.locks.request('rotom-desk-compra',()=>new Promise(done=>{window.release=done;ready();}));
  }));
  await start('mon');
  await until(()=>run('ui("buy-last")?.textContent.includes("Outra aba")'));
  await page.evaluate(()=>window.release());
  assert.deepEqual(await clicks(),[]);
  await show('mon','dialog');await start('mon');await until(active);
  await page.waitForTimeout(900);assert.deepEqual(await clicks(),[]);
  assert.match(await run('ui("buy-wait").textContent'),/Feche a outra janela/);
  await run('ui("home").click()');
  await page.waitForTimeout(850);
  assert.equal(await run('!!ui("go-buy")'),true);
  await run('ui("go-buy").click()');
  assert.equal(await run('ui("buy-status").textContent'),'Ativa');
  await page.keyboard.press('Escape');await finished();
  await run('ui("toggle").click();ui("buy").click()');
  await show('mon','hold');await start('mon');await until(active);
  await until(()=>page.evaluate(()=>window.refreshes===1));
  await page.evaluate(()=>document.querySelector('#tr-nick').textContent='Outro');
  await until(async()=>!(await active()));assert.deepEqual(await clicks(),[]);
  assert.equal(await run('ui("buy-status").textContent'),'Desligada');
  await page.evaluate(()=>document.querySelector('#tr-nick').textContent='Teste');
  await run('ui("buy").click()');
  await show('mon','drift');await start('mon');await finished();assert.deepEqual(await clicks(),[]);
  await show('mon','replaced');await start('mon');await finished();assert.deepEqual(await clicks(),[]);
  await show('item','wrong');await start('item');await finished();assert.deepEqual(await clicks(),[]);
  assert.equal(await page.evaluate(()=>window.opened),3);
  console.log('Off by default, trusted opt-in, foreign dialog, Escape, retention, account, price and currency guards OK');
  await show('mon');await start('mon');await finished();assert.deepEqual(await clicks(),['mon']);
  await page.waitForTimeout(1100);assert.deepEqual(await clicks(),['mon']);
  await show('item');await start('item');await finished();assert.deepEqual(await clicks(),['mon','item:3']);
  console.log('Mock RMT: one submission, Coins, Gemas, quantity and minimum reserve OK');
  await show('mon','hold');await start('mon');await until(active);
  await popup.evaluate(()=>chrome.storage.local.set({'rotom:radarPaused':true}));
  await finished();await popup.evaluate(()=>chrome.storage.local.set({'rotom:radarPaused':false}));
  await until(()=>run('!!ui("buy-rule-0")'));
  await start('mon');await until(active);
  await page.reload();await open();await page.waitForTimeout(1000);
  assert.equal(await active(),0);assert.deepEqual(await clicks(),[]);
  await popup.evaluate(()=>chrome.storage.local.remove('rotom:rules'));
  await until(()=>run('!ui("buy-rule-0")'));
  for(const width of [375,320,1280]){
    await page.setViewportSize({width,height:740});
    await page.waitForTimeout(150);
    await fits();
    await trusted('market');await fits();
    await fill('name','Magneton');await fill('price','1.250.000');
    await trusted('zero');
    await shot('direta-'+width);
    await trusted('review');await fits();
    assert.match(await run('ui("buy-summary").textContent'),/750.000 Coins/);
    if(width!==1280){await trusted('back');await trusted('back');}
  }
  await trusted('agree');await trusted('start');await finished();
  assert.deepEqual(await clicks(),['mon']);
  assert.deepEqual(await popup.evaluate(()=>chrome.storage.local.get('rotom:rules')),{});
  console.log('Direct purchase without saved alerts, automatic budget, reapproval and mobile layout OK');
  await show('shop');
  await shopForm();
  for(const i of [0,1,2])await trusted('use-'+i);
  await fill('min-0',210);await fill('goal-0',400);
  await fill('min-1',50);await fill('goal-1',100);
  await fill('min-2',10);await fill('goal-2',20);
  for(const width of [320,375,1280]){
    await page.setViewportSize({width,height:820});
    await page.waitForTimeout(150);
    await run('ui("view").closest(".inside").scrollTop=0');
    await fits();await shot('estoque-'+width);
  }
  await trusted('start');await until(active);
  assert.equal(await run('ui("pi-mini").textContent'),'Reposição');
  await run('ui("toggle").click()');
  await until(async()=>(await clicks()).length===3,11000);
  assert.deepEqual(await clicks(),['mon','Golden Potion:51','Max Revive:20']);
  await until(()=>page.evaluate(()=>document.querySelector('#modal').classList.contains('hidden')));
  assert.equal(await active(),1);
  // Simulate a hidden game, an elapsed day and a reconnect in the isolated world.
  await run(`globalThis.originalClock=Date.now;Date.now=()=>originalClock()+86400000;
    Object.defineProperty(document,'hidden',{value:true,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'))`);
  const connection=state=>page.evaluate(state=>window.dispatchEvent(new CustomEvent('feira-lab:bridge-status',
    {detail:JSON.stringify({state})})),state);
  await connection('disconnected');
  await page.evaluate(()=>window.setStock(0,209));
  await page.waitForTimeout(1550);
  assert.equal((await clicks()).length,3);
  assert.equal(await active(),1);
  await connection('ready');
  await until(async()=>(await clicks()).length===4,8000);
  await until(()=>page.evaluate(()=>document.querySelector('#modal').classList.contains('hidden')));
  await page.evaluate(()=>{
    document.querySelector('#modal').classList.remove('hidden');
    window.setStock(0,100);
  });
  await page.waitForTimeout(7600);
  assert.equal((await clicks()).length,4);
  assert.equal(await run('ui("pi-mini").textContent'),'Reposição em fila');
  assert.ok(await page.evaluate(()=>!document.querySelector('#modal').classList.contains('hidden')));
  await page.evaluate(()=>document.querySelector('#modal').classList.add('hidden'));
  await until(async()=>(await clicks()).length===5,4500);
  assert.deepEqual(await clicks(),['mon','Golden Potion:51','Max Revive:20','Ultra Ball:191','Ultra Ball:300']);
  await run('delete document.hidden;Date.now=originalClock;ui("toggle").click()');
  await until(()=>run('!!ui("buy-stop")'));
  await until(()=>run('ui("buy-wait").textContent.includes("Estoque em dia")'));
  await shot('estoque-ativo');await fits();
  await trusted('stop');await finished();
  console.log('Three categories, minimum equality, repeated replenishment, guide closed and no overlay OK');
  await page.reload();await open();await show('shop','delayed');await shopForm();
  assert.equal(await active(),0);
  assert.equal(await run('ui("buy-use-2").checked && ui("buy-goal-0").value'),'400');
  await trusted('use-1');await trusted('use-2');
  await fill('min-0',220);
  await trusted('start');await until(active);
  await until(async()=>(await clicks()).length===1);
  await page.waitForTimeout(2800);
  assert.deepEqual(await clicks(),['Ultra Ball:190']);
  // Reload with a submitted order. The new page must wait, even with the Guide closed.
  await page.reload();await show('shop','delayed');
  await until(active);await page.waitForTimeout(1600);
  assert.deepEqual(await clicks(),[]);
  await open();
  await until(()=>run('ui("buy-wait").textContent.includes("confirmação")'));
  await page.evaluate(()=>window.setStock(0,400));
  await until(()=>run('ui("buy-recent").textContent.includes("400")'));
  await page.keyboard.press('Escape');assert.equal(await active(),1);
  await page.reload();await show('shop');
  await until(async()=>(await clicks()).length===1);
  assert.deepEqual(await clicks(),['Ultra Ball:190']);
  await open();
  await trusted('stop');await finished();
  console.log('Reload with pending order, no duplicate, Escape and automatic restock without opening Guide OK');
  for(const option of ['drift','consume']){
    await show('shop',option);
    await page.evaluate(()=>window.setStock(0,210));
    await shopForm();await trusted('start');
    await until(()=>run('ui("buy-wait")?.textContent.includes("pedido mudou")'));
    assert.deepEqual(await clicks(),['Ultra Ball:190']);
    await trusted('stop');await finished();
  }
  await show('shop','stale');await shopForm();await trusted('start');await until(active);
  await page.waitForTimeout(1350);assert.deepEqual(await clicks(),['Ultra Ball:190']);
  await trusted('stop');await finished();
  await show('shop');
  await page.evaluate(()=>{window.setStock(0,210);document.querySelector('#tr-gold').textContent='100';});
  await shopForm();await trusted('start');await until(active);
  await page.waitForTimeout(1400);
  assert.deepEqual(await clicks(),['Ultra Ball:190']);
  await page.evaluate(()=>document.querySelector('#tr-gold').textContent='2000000');
  await until(async()=>(await clicks()).length===2,6000);
  await page.evaluate(()=>document.querySelector('#tr-nick').textContent='Outra');
  await until(async()=>!(await active()));
  await shopForm();
  assert.equal(await run('ui("buy-use-0").checked'),false);
  console.log('Price, stock, account isolation, insufficient funds and recovery OK');
  await page.evaluate(()=>{document.querySelector('#tr-gold').textContent='5000000';window.setStock(0,0);});
  await trusted('use-0');await fill('goal-0',11000);
  await page.evaluate(()=>document.querySelector('[data-modal=market]').click());
  await trusted('start');await until(active);
  await page.waitForTimeout(1500);
  assert.equal((await clicks()).length,2,'Leave a manually opened shop alone');
  await page.evaluate(()=>document.querySelector('#modal-fechar').click());
  await until(async()=>(await clicks()).length===4,9000);
  assert.deepEqual((await clicks()).slice(-2),['Ultra Ball:9999','Ultra Ball:1001']);
  // Returning to Teste must restore its own settings, never Outra's 11,000 goal.
  await page.reload();await show('shop');
  await until(async()=>(await clicks()).length===1);
  assert.deepEqual(await clicks(),['Ultra Ball:190']);
  await open();assert.equal(await active(),1);
  const second=await ctx.newPage();
  await second.goto('https://pokeidle.io/app');
  await second.evaluate(()=>window.draw('shop'));
  const locks=()=>second.evaluate(async()=>{
    const {held,pending}=await navigator.locks.query();
    return [held,pending].map(list=>list.filter(x=>x.name==='rotom-desk-compra').length);
  });
  await until(async()=>(await locks()).join()==='1,1');
  assert.deepEqual(await second.evaluate(()=>window.calls),[]);
  await page.bringToFront();
  await trusted('stop');await finished();
  await until(async()=>(await locks()).join()==='0,0');
  assert.deepEqual(await second.evaluate(()=>window.calls),[]);
  await second.close();
  console.log('One buyer across two tabs, waiting page honors stop OK');
  await page.reload();await open();await show('shop');
  await page.waitForTimeout(1600);
  assert.equal(await active(),0);assert.deepEqual(await clicks(),[]);
  await page.evaluate(()=>{
    window.setStock(0,10);
    document.querySelector('#tr-gold').textContent='100';
    document.querySelector('#tr-nick').textContent='Outra';
  });
  await until(active);
  await until(()=>run('ui("buy-wait")?.textContent.includes("saldo")'));
  assert.equal(await run('RotomBuyer.snapshot().session.p.items[0].goal'),11000);
  await trusted('stop');await finished();
  console.log('Trainer isolation, saved off switch, delayed trainer and split order OK');
  assert.deepEqual(errors,[]);
  console.log('RMT reload revoked, shop switch persistent. No external traffic.');
 }finally{await ctx.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
