'use strict';
// Isolated profile, local fixtures only. No live game, wallet or network.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),path=require('node:path');
const extension=path.resolve(process.env.ROTOM_EXTENSION||'extension');
const names=['Venusaur','Tyranitar','Charizard','Garchomp','Gyarados'];
const fixture=`<!doctype html><meta charset="utf-8">
<style>.dir{width:360px;margin-left:auto}</style><main id="app">
<div><b id="tr-nick">Teste</b><span id="tr-level">Nv 1.419</span></div>
<span id="tr-gold">126.000.000</span>
<div id="time">${names.map((name,i)=>`<div><div class="pl-nome">${name} <span class="pl-lv">Nv ${[1423,615,396,348,455][i]}</span></div>
<span>P3</span><span>IV 130</span><span>N 3,705</span><span>Q 1,800</span></div>`).join('')}</div>
<aside class="col dir"></aside></main><script>window.socket=new WebSocket("wss://pokeidle.io/mock")</script>`;
(async()=>{
 const ctx=await chromium.launchPersistentContext('',{channel:'chrome',headless:true,
   viewport:{width:1280,height:800},args:['--enable-unsafe-extension-debugging','--disable-background-networking'],
   ignoreDefaultArgs:['--disable-extensions']});
 const errors=[],messages=[];
 let listed=true;
 try{
  const cdp=await ctx.browser().newBrowserCDPSession();
  const {id}=await cdp.send('Extensions.loadUnpacked',{path:extension});
  await ctx.route(/^https?:/,route=>{
   if(route.request().url()==='https://pokeidle.io/app')return route.fulfill({contentType:'text/html',body:fixture});
   if(route.request().url().endsWith('/favicon.ico'))return route.fulfill({status:204});
   errors.push('external request');return route.abort();
  });
  await ctx.routeWebSocket(/.*/,ws=>ws.onMessage(raw=>{
    const m=JSON.parse(raw),q=m.pedidos?.[0];messages.push(m.t);
    if(m.t!=='market.atualizar'){errors.push(m.t);return;}
    if(q?.t==='market.listar'){
      const linhas=listed&&q.moeda==='gold'?[{id:731,tipo:'pokemon',preco:90000000,moeda:q.moeda,
        ficha:{nome:'Lucario',level:1005,nota:3.704,potencia:1,iv:140,quality:1.8,shiny:false,
          ivs:{hp:22,atk:18,def:30,spatk:21,spdef:18,speed:31},refinoTotal:0,zMove:false,tmAoe:false}}]:[];
      ws.send(JSON.stringify({t:'market',aba:'vitrine',pagina:q.pagina,moeda:q.moeda,total:linhas.length,linhas}));
    }
  }));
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
    throw Error('Timeout '+exp+' '+JSON.stringify(errors)+' '+await run('["warn","stats","name","status"].map(k=>ui("up-"+k)?.textContent)'));
  };
  const open=async()=>{
    await page.waitForSelector('[data-rotom-tool=guia]',{state:'attached'});
    await run('globalThis.ui=id=>chrome.dom.openOrClosedShadowRoot(document.querySelector("[data-rotom-tool=guia]")).getElementById(id);ui("toggle").click()');
    await until('!!ui("go-upgrades")');
    await run('ui("go-upgrades").click()');
    await until('!ui("up-start").disabled');
  };
  await page.goto('https://pokeidle.io/app');await open();
  assert.equal(await run('ui("up-status").textContent'),'Desligado');
  assert.equal(messages.length,0);
  await run('ui("up-start").click()');
  await until('ui("up-status").textContent==="Ligado"');
  await run('ui("close").click()');
  await until('ui("toggle").title.includes("1 opções")||ui("toggle").title.includes("1 opção")',17000);
  await run('ui("toggle").click();ui("show-upgrades").click()');
  await until('ui("up-list").textContent.includes("Lucario")');
  const text=await run('ui("up-list").textContent');
  assert.match(text,/Gyarados/);assert.match(text,/36\.000\.000/);
  const header='Data;Tipo;Item;Quantidade;Moeda;Valor total;Valor unitário;Vendedor;Comprador;Nível;Shiny;Nota;IV total;Potência;Qualidade';
  const lines=Array.from({length:5},(_,i)=>new Date(Date.now()-(185+i)*60000).toISOString().slice(0,16).replace('T',' ')+
    ';Pokemon;Lucario Nv 1005;1;Coins;90000000;90000000;name1;name2;1005;;3,704;140;1;1,8');
  await run('const files=new DataTransfer();files.items.add(new File(['+JSON.stringify([header,...lines].join('\n'))+'],"prices.csv"));ui("up-csv").files=files.files;ui("up-csv").dispatchEvent(new Event("change"))');
  await until('ui("up-csv-info").textContent.includes("5 vendas importadas")');
  await until('ui("up-list").querySelector("details").textContent.includes("90.000.000 Coins · ")');
  const priced=await run('ui("up-list").querySelector("details").textContent');
  assert.ok(Number(priced.match(/90\.000\.000 Coins · (\d+) vendas/)[1])>=5);
  assert.doesNotMatch(priced,/name1|name2/);
  await run('ui("up-list").querySelector("details").open=true');
  for(const width of [320,375,1280]){
    await page.setViewportSize({width,height:820});await page.waitForTimeout(120);
    assert.ok(await run('ui("up-list").scrollWidth<=ui("up-list").clientWidth+1'));
    if(process.env.ROTOM_SHOT)await page.screenshot({path:path.join(process.env.ROTOM_SHOT,'upgrades-'+width+'.png')});
  }
  assert.equal(await run('ui("toast").hidden'),true);
  await page.reload();await open();
  await until('ui("up-status").textContent==="Ligado"&&ui("up-list").textContent.includes("Lucario")');
  assert.match(await run('ui("up-csv-info").textContent'),/5 vendas importadas/);
  listed=false;
  await run('ui("close").click()');
  // Mirror the collector's storage batch while the guide is closed. No new
  // listing page should be needed to clear either the count or the card.
  const offer=await popup.evaluate(async()=>{
    const key='feira-lab:global:v1:listing:731',prefix='feira-lab:history:v1:';
    const db=chrome.storage.local,rows=await db.get([key,prefix+'index']),r=rows[key];
    const {aoeTm,...p}=r.pokemon;
    await db.set({[prefix+'index']:{...rows[prefix+'index'],ids:['mock'],pokemonCount:1,itemCount:0,pagesRead:1},
      [prefix+'sale:mock']:{kind:'pokemon',currency:'Coins',at:Date.now(),unitPrice:r.lastPrice,
        gross:r.lastPrice,quantity:1,pokemon:{...p,tmAoe:aoeTm}}});
    return r;
  });
  await until('ui("toggle").title.includes("Upgrades · Buscando")');
  await run('ui("toggle").click();ui("show-upgrades").click()');
  await until('ui("up-stats").textContent.includes("1 anúncio oculto")&&!ui("up-list").querySelector("article")');
  await page.reload();await open();
  await until('ui("up-stats").textContent.includes("1 anúncio oculto")&&!ui("up-list").querySelector("article")');
  assert.match(await run('ui("toggle").title'),/Upgrades · Buscando/);
  await run('RotomRadar.observe(['+JSON.stringify(offer)+'])');
  await until('ui("up-list").textContent.includes("Lucario")&&ui("toggle").title.includes("1 opção")');
  await run('ui("up-form").open=true;ui("up-limit").value=80000000;ui("up-apply").click()');
  await until('ui("up-summary").textContent.includes("80.000.000")&&!ui("up-list").textContent.includes("Lucario")');
  await page.evaluate(()=>document.querySelector('#tr-nick').textContent='Outro');
  await until('ui("up-name").textContent.includes("Outro")&&ui("up-status").textContent==="Desligado"',9000);
  await page.evaluate(()=>document.querySelector('#tr-nick').textContent='Teste');
  await until('ui("up-name").textContent.includes("Teste")&&ui("up-status").textContent==="Ligado"',9000);
  assert.match(await run('ui("up-summary").textContent'),/80\.000\.000/);
  await run('ui("up-start").click()');await until('ui("up-status").textContent==="Desligado"');
  await page.reload();await open();
  assert.equal(await run('ui("up-status").textContent'),'Desligado');
  const saved=await popup.evaluate(()=>chrome.storage.local.get(['rotom:rules','feiraLab:global-enabled','feiraLab:history-enabled']));
  assert.deepEqual(saved,{'feiraLab:global-enabled':true,'feiraLab:history-enabled':true});
  assert.deepEqual(errors,[]);assert.ok(messages.length);
  console.log('Upgrade radar OK · mock listing, closed guide, matched sale, reload, reappearance, mobile, filters, trainer isolation, persisted off, no trading or external traffic');
 }finally{await ctx.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
