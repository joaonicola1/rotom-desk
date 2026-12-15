'use strict';
// Isolated profile, local fixtures only. No live game, wallet or network.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),path=require('node:path');
const extension=path.resolve(process.env.ROTOM_EXTENSION||'extension');
const names=['Venusaur','Tyranitar','Charizard','Garchomp','Gyarados'];
const fixture=`<!doctype html><meta charset="utf-8">
<style>body{margin:12px;background:#375bca;color:white}.dir{position:absolute;top:8px;right:10px;width:min(calc(100% - 20px),360px)}</style><main id="app">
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

 try{
  const cdp=await ctx.browser().newBrowserCDPSession();
  const {id}=await cdp.send('Extensions.loadUnpacked',{path:extension});
  await ctx.route(/^https?:/,route=>{
   if(route.request().url()==='https://pokeidle.io/app')return route.fulfill({contentType:'text/html',body:fixture});
   if(route.request().url().endsWith('/favicon.ico'))return route.fulfill({status:204});
   errors.push('external request');return route.abort();
  });
  await ctx.routeWebSocket(/.*/,ws=>{ws.onMessage(raw=>messages.push(JSON.parse(raw).t));});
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
  const shots=process.env.ROTOM_SHOTS;
  await popup.waitForSelector('fieldset:enabled');
  await popup.setViewportSize({width:352,height:600});
  if(shots)await popup.locator('body').screenshot({path:path.join(shots,'popup.png')});
  const shot=async (name,element='ui("guide")')=>{
    if(!shots)return;
    const r=await run(element+'.getBoundingClientRect().toJSON()');
    const {width,height}=page.viewportSize();
    const x=Math.max(r.left-7,0),y=Math.max(r.top-7,0);
    await page.screenshot({path:path.join(shots,name+'.png'),clip:{x,y,width:Math.min(width,r.right+7)-x,height:Math.min(height,r.bottom+10)-y}});
  };
  const open=async()=>{
    await page.waitForSelector('[data-rotom-tool=guia]',{state:'attached'});
    await run('globalThis.tool=k=>chrome.dom.openOrClosedShadowRoot(document.querySelector("[data-rotom-tool="+k+"]"));globalThis.ui=id=>tool("guia").getElementById(id);ui("toggle").click()');
    await until('!!ui("go-team")');
  };
  const type=value=>run('ui("tool-search").value='+JSON.stringify(value)+';ui("tool-search").dispatchEvent(new Event("input"))');
  await page.goto('https://pokeidle.io/app');
  await open();
  const hubzy=await run('!!ui("go-sniper")');
  assert.match(await popup.locator('#edition').innerText(),hubzy?/Compras opcionais/:/Somente simulação/);
  if(hubzy){
    const sample=[55,12,20,8,5];
    const pks=names.map((nome,i)=>({nome,dano:sample[i]*1000,recebido:5000,abates:+(i===0),caiu:i===2}));
    await run(`(async()=>{
      const now=Date.now(),eu={pks:${JSON.stringify(pks)}};
      await RotomArena.record(chrome.storage.local,'Teste',[
        {em:now-1,venci:true,delta:10,eu},{em:now-2,venci:false,delta:-6,eu}],now);
      await chrome.storage.local.set({[RotomCompetition.key('Teste')]:{pvp:{benchAt:now,
        cells:eu.pks.map((p,i)=>({cell:i+1,name:p.nome}))}}});
    })()`);
  }
  await shot('dock','document.getElementById("pi-tools-dock")');
  const checkPanel=async (selector,label,width)=>{
    const layout=await run(`(()=>{
      const panel=${selector},body=panel.querySelector(".inside");
      const check=()=>{
        const r=panel.getBoundingClientRect();
        return r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&body.clientHeight>35&&
          body.scrollWidth<=body.clientWidth+1;
      };
      function panes(){
        for(const nav of body.querySelectorAll("[data-switch]")){
          if(!nav.offsetHeight)continue;
          const initial=nav.querySelector('[aria-pressed=true]');
          for(const b of nav.children){
            b.click();
            if(!check()||b.getAttribute("aria-pressed")!=="true"||
              ![...body.querySelectorAll('[data-part]')].some(p=>p.dataset.part.split(" ").includes(b.dataset.pane)&&!p.classList.contains('rd-away')))return b.dataset.pane;
          }
          initial.click();
        }
        return check()?"ok":"overflow";
      }
      const compact=panes(),button=panel.querySelector("#expand-panel");
      if(innerWidth<720)return button.offsetWidth?"mobile":compact;
      button.click();
      return panel.offsetWidth>600&&compact==="ok"?panes():"expand "+compact;
    })()`);
    assert.equal(layout,'ok',label+' '+width+' '+layout);
    if(width>=720){
      if(['central','account','matches','collection','upgrades','price','feira','bolas','pvp'].includes(label))
        await shot(label+'-wide',selector);
      await run(selector+'.querySelector("#expand-panel").click()');
    }
  };
  const pages=await run('[...ui("directory").querySelectorAll(".tool-row")].map(row=>row.dataset.id)');
  for(const width of [1280,320]){
    await page.setViewportSize({width,height:860});
    await page.waitForTimeout(80);
    await shot('home-'+width);
    for(const key of pages){
      if(['bolas','feira','pvp'].includes(key))continue;
      await run('ui("go-'+key+'").click()');
      await page.waitForTimeout(85);
      if(key==='deals'){
        await until('ui("dl-body")?.textContent.includes("sinais")');
        for(const i of [1,2,3,0]){
          await run('ui("dl-'+i+'").click()');
          assert.ok(await run('ui("deals").scrollWidth<=ui("deals").clientWidth+1&&ui("dl-body").childElementCount>0'),key+' '+width+' '+i);
        }
      }
      if(key==='matches'){
        await until('ui("ar-body")?.querySelectorAll(".ar-member").length===5');
        assert.match(await run('ui("ar-body").textContent'),/55% do dano/);
        assert.match(await run('ui("ar-body").textContent'),/Casa 1/);
      }
      const layout=await run(`(()=>{
        const panel=ui("guide"),r=panel.getBoundingClientRect(),body=panel.querySelector(".inside");
        return {fits:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,
          overflow:body.scrollWidth-body.clientWidth,filled:ui("view").childElementCount>0&&ui("view").offsetHeight>0};
      })()`);
      await shot(key+'-ui-'+width);
      await checkPanel('ui("guide")',key,width);
      assert.ok(layout.fits&&layout.overflow<=1&&layout.filled,key+' '+width+' '+JSON.stringify(layout));
      await run('ui("guide-back").click()');
      assert.ok(await run('!!ui("tool-search")'));
    }
  }
  await run('ui("view").parentElement.scrollTop=300');
  const scroll=await run('ui("view").parentElement.scrollTop');
  await run('ui("go-price").click();ui("guide-back").click()');
  assert.equal(await run('ui("view").parentElement.scrollTop'),scroll);
  await run('ui("view").parentElement.scrollTop=0');
  await type('pReCos');
  assert.equal(await run('ui("go-price").getClientRects().length'),1);
  assert.equal(await run('ui("go-team").getClientRects().length'),0);
  await run('ui("tool-search").focus()');
  await page.keyboard.press('Enter');
  await until('!!ui("check")');
  await run('ui("guide-back").click()');
  assert.equal(await run('ui("tool-search").value'),'pReCos');
  await run('ui("tool-search").focus()');
  await page.keyboard.press('Escape');
  assert.equal(await run('ui("tool-search").value'),'');
  assert.equal(await run('ui("toggle").getAttribute("aria-expanded")'),'true');
  await type('semcorrespondencia');
  assert.match(await run('ui("directory-status").textContent'),/Nenhum/);
  await run('ui("find-clear").click()');
  const replace=hubzy?'central':'price',next=hubzy?'price':'upgrades';
  await run('ui("pin-'+next+'").click()');
  assert.match(await run('ui("replace-pin").textContent'),/substituir/);
  await run('ui("replace-pin").lastElementChild.click()');
  assert.ok(await run('!!ui("favorite-'+replace+'")'));
  await run('ui("pin-'+next+'").click();ui("replace-pin").querySelectorAll("button")['+(hubzy?0:1)+'].click()');
  assert.ok(await run('!!ui("favorite-'+next+'")&&!ui("favorite-'+replace+'")'));
  await run('ui("pin-'+next+'").click()');
  assert.ok(await run('!ui("favorite-'+next+'")'));
  await run('ui("pin-'+next+'").click()');
  await until('chrome.storage.local.get("rotomDesk:favorites").then(r=>r["rotomDesk:favorites"]?.includes("'+next+'"))');
  await page.reload();
  await open();
  assert.ok(await run('!!ui("favorite-'+next+'")&&!ui("favorite-'+replace+'")'));
  assert.deepEqual(messages,[]);
  for(const key of ['bolas','feira','pvp']){
    await run('tool("'+key+'").getElementById("toggle").click()');
    for(const width of [320,1280]){
      await page.setViewportSize({width,height:820});
      await page.waitForTimeout(75);
      const selector='tool("'+key+'").querySelector(".panel")';
      assert.ok(await run('(()=>{const panel='+selector+',body=panel.querySelector(".inside");return panel.offsetHeight>0&&body.scrollWidth<=body.clientWidth+1})()'),key+' '+width);
      await shot(key+'-'+width,selector);
      await checkPanel(selector,key,width);
      if(key==='feira'){
        for(const id of ['trial','data','manual','prefs','auto']){
          await run(selector+'.querySelector("[data-tab='+id+']").click()');
          await checkPanel(selector,key+'-'+id,width);
        }
      }
    }
  }
  assert.ok(messages.every(type=>type==='pvp.mensal'));
  assert.deepEqual(errors,[]);
  console.log('OK',hubzy?'Hubzy':'Chrome',pages.length,'tools, 320/1280, navigation, search and saved pins, local fixtures only');
 }finally{await ctx.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
