'use strict';
// Run only against a new temporary profile with mocked HTTPS and WebSocket endpoints.
const {chromium}=require('playwright-core');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const dir=path.resolve(process.env.ROTOM_EXTENSION || path.join(root,'extension'));
const errors=[], unexpected=[], frames=[],requests=[];
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,ms=4500){
  const end=Date.now()+ms;
  do {if(await fn()) return;await pause(90);}while(Date.now()<end);
  throw Error('Timeout: '+fn.toString().slice(0,130));
}
const html='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><style>body{background:#251a23;margin:24px}.dir{width:368px;margin-left:auto}</style><main id="app"><span id="tr-nick">Teste</span><aside class="col dir"></aside></main><script>window.gameSocket=new WebSocket("wss://pokeidle.io/mock")</script></html>';
(async()=>{
 const ctx=await chromium.launchPersistentContext('',{channel:'chrome',headless:true,viewport:{width:1280,height:800},
   args:['--enable-unsafe-extension-debugging','--disable-background-networking','--no-first-run'],ignoreDefaultArgs:['--disable-extensions']});
 try{
  const browser=ctx.browser(), cdp=await browser.newBrowserCDPSession();
  const {id}=await cdp.send('Extensions.loadUnpacked',{path:dir});
  const base='chrome-extension://'+id+'/';
  console.log('Chrome',browser.version(),'MV3 loaded');
  ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  await ctx.route(/^https?:/,route=>{
    const url=new URL(route.request().url());
    if(url.origin==='https://pokeidle.io' && url.pathname==='/app') return route.fulfill({contentType:'text/html',body:html});
    if(url.origin==='https://pokeidle.io' && url.pathname==='/tracker/api/partidas'){
      requests.push(url.searchParams.get('nick'));return route.fulfill({json:{nick:'Teste',partidas:[]}});
    }
    if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
    unexpected.push(url.origin+url.pathname);return route.abort();
  });
  await ctx.routeWebSocket(/.*/,ws=>{
    if(ws.url()!=='wss://pokeidle.io/mock'){unexpected.push(ws.url());return ws.close();}
    ws.onMessage(raw=>{
      const msg=JSON.parse(raw);
      frames.push(msg);
      const query=msg.pedidos?.[0];
      if(query?.t==='market.listar'){
        ws.send(JSON.stringify({t:'market',aba:'vitrine',pagina:query.pagina,moeda:query.moeda,total:1,
          linhas:[{id:731,tipo:'pokemon',preco:1250000,moeda:query.moeda,ficha:{nome:'Magneton',nota:4.1,shiny:true}}]}));
      }
    });
  });
  const popup=await ctx.newPage();
  await popup.goto(base+'popup.html');
  await popup.waitForSelector('fieldset:enabled');
  assert.equal(await popup.locator('#coffee').isVisible(),!!process.env.ROTOM_SUPPORT);
  assert.equal(await popup.locator('input[type=checkbox]:checked').count(),4);
  await popup.locator('#guia').uncheck();
  await popup.waitForFunction(async()=> (await chrome.storage.local.get('rotomDesk:views'))['rotomDesk:views']?.guia===false);
  console.log('Popup and local preferences OK');
  const page=await ctx.newPage();
  const session=await ctx.newCDPSession(page);
  let world;
  session.on('Runtime.executionContextCreated',({context})=>{
    if(context.origin===base.slice(0,-1)||context.origin===base)world=context.id;
  });
  session.on('Runtime.exceptionThrown',e=>errors.push(e.exceptionDetails.exception?.description||e.exceptionDetails.text));
  await session.send('Runtime.enable');
  await page.goto('https://pokeidle.io/app');
  await page.waitForFunction(()=>document.querySelectorAll('[data-rotom-tool]').length===4,null,{timeout:6000});
  const run=async expression=>{
    const r=await session.send('Runtime.evaluate',{expression,contextId:world,awaitPromise:true,returnByValue:true});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception.description);
    return r.result.value;
  };
  assert.ok(world);
  await run('globalThis.tool=(k,s)=>chrome.dom.openOrClosedShadowRoot(document.querySelector("[data-rotom-tool="+k+"]")).querySelector(s);true');
  const call=(key,selector,prop='click()')=>run('tool("'+key+'","'+selector+'").'+prop);
  const guide=(selector,prop)=>call('guia',selector,prop);
  const fill=(id,v)=>guide('#'+id,'value='+JSON.stringify(v));
  assert.equal(await page.locator('[data-rotom-tool=guia]').isVisible(),false);
  await popup.locator('#guia').check();
  await page.locator('[data-rotom-tool=guia]').waitFor({state:'visible',timeout:3000});
  await guide('#toggle');
  await until(()=>run('!!tool("guia","#example")'));
  await guide('#example');await guide('#apply');
  await fill('level',100);await guide('#level','dispatchEvent(new Event("change"))');
  await fill('search','Onix');await guide('#search','dispatchEvent(new Event("input"))');
  assert.match(await guide('#routes','textContent'),/Onix/);
  await guide('[data-record]');await fill('xp',10000);await fill('coins',500);await fill('attempts',45);
  await guide('#record');
  assert.match(await guide('#samples','textContent'),/60.000 XP/);
  await guide('#team');assert.match(await guide('#body','textContent'),/200 duelos/);
  await guide('#radar');await fill('name','Magneton');await fill('limit',2000000);await guide('#watch');
  await until(async()=> (await guide('#rules','textContent')).includes('Magneton'));
  console.log('Hunts, sample, team, radar rule OK');
  for(const width of [375,1280,320,430,768,1280]){
    await page.setViewportSize({width,height:740});
    await page.locator('.dir').evaluate((node,w)=>node.style.width=w<500?'290px':'368px',width);
    await pause(90);
    const box=await guide('#guide','getBoundingClientRect().toJSON()');
    assert.ok(box.x>=0 && box.right<=width && box.bottom<=740,JSON.stringify(box));
  }
  await call('pvp','#toggle');
  assert.equal(await guide('#toggle','getAttribute("aria-expanded")'),'false');
  await pause(300);assert.equal(requests.length,0);
  await call('pvp','.top2000-tracker summary');
  await until(()=>requests.length===1);
  assert.deepEqual(requests,['Teste']);
  await call('bolas','#toggle');
  await call('feira','#toggle');
  await call('feira','[data-tab=data]');
  assert.equal(await call('feira','#continuous','checked'),false);
  assert.equal(await call('feira','#history-enabled','checked'),false);
  assert.deepEqual(frames,[]);
  await call('feira','#continuous');
  await until(()=>frames.length>0,15000);
  await until(async()=>await guide('#toast','hidden')===false);
  assert.equal(await call('feira','#history-enabled','checked'),false);
  await call('feira','#continuous');
  assert.ok(frames.every(f=>f.t==='market.atualizar' && f.pedidos.length===1 && f.pedidos[0].t==='market.listar'));
  console.log('Tracker opt-in, viewport, read-only WebSocket, alert OK');
  await guide('#toast');
  await guide('#price');await fill('name','Magneton');await guide('#check');
  await until(async()=> (await guide('#prices','textContent')).includes('1.250.000'));
  const separate=await ctx.newPage();
  await separate.goto(base+'guide.html');
  await separate.waitForFunction(()=>chrome.dom.openOrClosedShadowRoot(document.getElementById('standalone'))?.textContent.includes('Onix'),null,{timeout:4000});
  await separate.goto(base+'privacy.html');
  assert.equal(await separate.locator('h1').innerText(),'Privacidade');
  await page.goto('https://pokeidle.io/app');
  await page.waitForFunction(()=>document.querySelectorAll('[data-rotom-tool]').length===4,null,{timeout:6000});
  await pause(300);
  assert.equal(await popup.evaluate(async()=> (await chrome.storage.local.get('feiraLab:global-enabled'))['feiraLab:global-enabled']),false);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  console.log('Price comparison, separate guide, privacy, reload OK. No external traffic from the test pages.');
 }catch(e){console.error('Errors',errors.slice(0,3),'frames',frames.map(f=>f.pedidos?.[0]?.t),'unexpected',unexpected);throw e;}
 finally{await ctx.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
