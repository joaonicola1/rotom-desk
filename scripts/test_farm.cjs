'use strict';
// Isolated profile, local fixtures only. No live game, wallet or network.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),path=require('node:path');
const extension=path.resolve(process.env.ROTOM_EXTENSION||'extension');
const names=['Venusaur','Tyranitar','Charizard','Garchomp','Gyarados'];
const fixture=`<!doctype html><meta charset="utf-8">
<style>.dir{width:360px;margin-left:auto}</style><main id="app">
<div><b id="tr-nick">Teste</b><span id="tr-level">Nv 1.419</span></div>
<span id="tr-gemas">3.135</span><span id="tr-gold">126.000.000</span>
<div id="time">${names.map((name,i)=>`<div><div class="pl-nome">${name} <span class="pl-lv">Nv ${[1423,615,396,348,455][i]}</span></div>
<span>P3</span><span>IV 130</span><span>N 3,705</span><span>Q 1,800</span></div>`).join('')}</div>
<aside class="col dir"></aside></main><script>window.socket=new WebSocket("wss://pokeidle.io/mock")</script>`;
(async()=>{
 const ctx=await chromium.launchPersistentContext('',{channel:'chrome',headless:true,
   viewport:{width:1280,height:800},args:['--enable-unsafe-extension-debugging','--disable-background-networking'],
   ignoreDefaultArgs:['--disable-extensions']});
 const errors=[],messages=[];
 let game;
 try{
  const cdp=await ctx.browser().newBrowserCDPSession();
  const {id}=await cdp.send('Extensions.loadUnpacked',{path:extension});
  await ctx.route(/^https?:/,route=>{
   if(route.request().url()==='https://pokeidle.io/app')return route.fulfill({contentType:'text/html',body:fixture});
   if(route.request().url().endsWith('/favicon.ico'))return route.fulfill({status:204});
   errors.push('external request');return route.abort();
  });
  await ctx.routeWebSocket(/.*/,ws=>{game=ws;ws.onMessage(raw=>messages.push(JSON.parse(raw).t));});
  const popup=await ctx.newPage();
  await popup.goto('chrome-extension://'+id+'/popup.html');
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
  const until=async(exp,ms=6000)=>{
    const end=Date.now()+ms;
    while(Date.now()<end){if(await run(exp))return;await page.waitForTimeout(100);}
    throw Error('Timeout '+exp+' '+JSON.stringify(errors)+' '+await run('ui("view")?.textContent.slice(0,420)'));
  };
  const open=async()=>{
    await page.waitForSelector('[data-rotom-tool=guia]',{state:'attached'});
    await run('globalThis.ui=id=>chrome.dom.openOrClosedShadowRoot(document.querySelector("[data-rotom-tool=guia]")).getElementById(id);ui("toggle").click()');
    await until('!!ui("go-farm")');
    await run('ui("go-farm").click()');
    await until('!ui("fm-pause").disabled');
  };
  const shot=async label=>{
    if(!process.env.ROTOM_SHOTS)return;
    const rect=await run('ui("guide").getBoundingClientRect().toJSON()');
    await page.screenshot({path:path.join(process.env.ROTOM_SHOTS,label+'.png'),
      clip:{x:rect.x-3,y:rect.y-3,width:rect.width+6,height:rect.height+6}});
  };
  await page.goto('https://pokeidle.io/app');await open();
  await run('ui("close").click()');
  const send=m=>game.send(JSON.stringify(m));
  send({t:'welcome',estado:{nick:'Teste',huntSlug:'marshtomp',noCentro:false,bicicleta:{equipadaRar:null},
      evento:{terminaEm:Date.now()+100000,xpTreinadorPct:100,xpPokemonPct:100,farmPct:50}},
    catalogoBolas:[{id:1,priceGold:100}],itensNossos:[{id:3,npcPrice:70}],
    hunts:[{slug:'marshtomp',nivel:650,especies:[{nome:'Marshtomp'}]}]});
  const kill={k:'morte',quem:'selvagem',xpTreinador:386778,xpPokemon:386778,ouro:2171};
  send({t:'batalha',ev:[kill]});
  await page.waitForTimeout(1200);
  send({t:'batalha',ev:[{k:'cura',itemId:3},{k:'bola',ballId:1},{k:'capturado',vendidoAuto:70},kill]});
  await run('ui("toggle").click()');
  await until('ui("fm-money").textContent.includes("2.001 líquidos")');
  assert.match(await run('ui("fm-context").textContent'),/A pé · Evento/);
  await run('ui("fm-pause").click()');
  await page.reload();await open();
  await until('ui("fm-pause").textContent==="Retomar"');
  assert.match(await run('ui("fm-money").textContent'),/170 de consumo/);
  await run('ui("fm-pause").click()');
  // Seed two complete synthetic intervals to check rates and ranking.
  await run(`(()=>{
    let clock=Date.now(),at=clock-770000;
    const date=Date.now;Date.now=()=>at;
    try{
      for(const slug of ['barboach','marshtomp']){
        for(let i=0;i<81;i++){
          at+=4200;
          window.dispatchEvent(new CustomEvent('feira-lab:farm',{detail:JSON.stringify({
            nick:'Teste',slug,name:slug==='barboach'?'Barboach':'Marshtomp',level:slug==='barboach'?600:650,
            at,bike:'none',bonus:[100,100,50],fact:{type:'kill',gold:slug==='barboach'?1500:2171,
              xp:386778,mon:386778,drops:[]}})}));
        }
      }
    }finally{Date.now=date;}
  })()`);
  await until('ui("fm-pick").textContent.includes("Marshtomp")');
  for(const width of [320,1280]){
    await page.setViewportSize({width,height:820});
    assert.ok(await run('ui("rd-farm").scrollWidth<=ui("rd-farm").clientWidth+1'));
    await shot('farm-'+width);
  }
  await page.evaluate(()=>document.querySelector('#tr-nick').textContent='Outra');
  await until('ui("fm-data").hidden');
  await run('ui("home").click();ui("go-gems").click()');
  await until('!!ui("gm-on")&&!ui("gm-on").disabled');
  await run('__FeiraLabGlobalCollector.status=()=>({enabled:true,history:{}})');
  const prices=Object.fromEntries(Array.from({length:8},(_,i)=>['feira-lab:history:v1:sale:mock'+i,{
    at:Date.now()-60000*(i+1),kind:'item',saleId:String(i+1),currency:'Gemas',quantity:1,
    itemName:'Common Bicycle #000'+i,unitPrice:900}]));
  await popup.evaluate(rows=>chrome.storage.local.set(rows),prices);
  const bike={kind:'item',itemId:70080,itemName:'Common Bicycle',currency:'Gemas',price:600,listingId:'42',
    quantity:1,quantityKnown:true,observedState:'aberto'};
  const pageOf=rows=>run('RotomRadar.observe('+JSON.stringify(rows)+',{currency:"Gemas",itemId:70080})');
  await pageOf([bike,{...bike,listingId:'43',price:851}]);
  await until('ui("gm-list").textContent.includes("+122 Gemas")');
  assert.match(await run('ui("gm-list").textContent'),/equilíbrio · 706/);
  assert.equal(await run('RotomRadar.armed()'),false);
  for(const width of [320,1280]){
    await page.setViewportSize({width,height:820});
    assert.ok(await run('ui("rd-gems").scrollWidth<=ui("rd-gems").clientWidth+1'));
    await shot('gems-'+width);
  }
  await pageOf([]);
  assert.equal(await run('ui("gm-list").textContent.includes("Common Bicycle")'),false);
  await pageOf([{...bike,price:760},{...bike,listingId:'43',price:760}]);
  await run('ui("gm-all").click()');
  assert.match(await run('ui("gm-list").textContent'),/Sem lucro líquido/);
  assert.equal(await run('ui("toast").hidden'),true);
  assert.deepEqual(errors,[]);assert.deepEqual(messages,[]);
  console.log('OK: farm, goals, reload, pause, trainer, Gemas, empty pages, 320/1280 px, no traffic');
 }finally{await ctx.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
