'use strict';
// Temporary headless Chromium profile. All game traffic is intercepted in memory.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
const dir=path.resolve(process.env.ROTOM_EXTENSION);
const week=require('../extension/src/capture/top-catch').weekAt(Date.now());
const html=`<!doctype html><style>aside.dir{width:355px}.hidden,[hidden]{display:none!important}</style>
<div id="tr-nick">Teste</div><aside class="col dir"></aside>
<input type="checkbox" id="auto-ball-captura"><input type="checkbox" id="auto-ball-sem-parar">
<div id="auto-ball-opts"><button class="auto-chip" title="Ultra Ball"><span class="q">304</span></button>
<button class="auto-chip" title="Beast Ball"><span class="q">40</span></button></div>
<div class="menu-topo"><button data-modal="mapa">Mapa</button><button data-modal="dex" onclick="document.querySelector('#modal').classList.remove('hidden')">Dex</button></div>
<div id="modal" class="modal hidden"><button id="close" onclick="this.parentElement.classList.add('hidden')">Fechar</button><div id="mapa-principal"><div id="f-regiao">
<button data-regiao="kanto" aria-selected="true">Kanto</button></div>
<div id="mapa-mundi"><button class="marcador" data-slug="onix">Onix</button>
<button class="marcador" data-slug="char">Charmander</button></div></div></div>
<div id="caidos" class="hidden"><div id="caidos-bolas">
<button class="caidos-bola on" title="Beast Ball">Beast</button>
<button class="caidos-bola" title="Ultra Ball">Ultra</button></div>
<div id="caidos-lista"><button class="caido" data-slot="2"><span class="caido-quem">Squirtle <b>Nv 20</b></span></button>
<button class="caido" data-slot="wild:3"><span class="caido-quem">Charmander <b>Nv 20</b></span><span class="caido-tempo"><i style="width:91%"></i></span></button>
<button class="caido acabando" data-slot="old"><span class="caido-quem">Charmander <b>Nv 20</b></span><span class="caido-tempo"><i style="width:14%"></i></span></button></div></div>
<script>
const $=s=>document.querySelector(s);
const game=new WebSocket('wss://pokeidle.io/mock');
$('.menu-topo button').onclick=()=>$('#modal').classList.remove('hidden');
for(const el of document.querySelectorAll('.marcador'))el.onclick=()=>{
  $('#modal').classList.add('hidden');
  $('#caidos').classList.add('hidden');
  if(el.dataset.slug==='char')setTimeout(()=>$('#caidos').classList.remove('hidden'),11500);
  game.send(JSON.stringify({mock:'travel',slug:el.dataset.slug}));
};
$('.caidos-bola[title="Ultra Ball"]').onclick=e=>{
  $('.caidos-bola.on').classList.remove('on');
  e.target.classList.add('on');
};
window.throwTimes=[];
for(const el of document.querySelectorAll('.caido'))el.onclick=()=>{
 window.throwTimes.push(performance.now());
 game.send(JSON.stringify({mock:'throw',ball:$('.caidos-bola.on').title,slot:el.dataset.slot}));
 const stock=$('.auto-chip .q');stock.textContent=String(Number(stock.textContent)-1);
 if(stock.textContent==='302'){
   const reused=$('[data-slot="old"]');
   setTimeout(()=>{reused.querySelector('i').style.width='99%';reused.classList.remove('acabando');},1800);
 }
};
</script>`;
(async()=>{
 const ctx=await chromium.launchPersistentContext('',{channel:'chrome',headless:true,viewport:{width:1320,height:920},
  args:['--enable-unsafe-extension-debugging','--disable-background-networking','--no-first-run'],ignoreDefaultArgs:['--disable-extensions']});
 const errors=[],actions=[],requests=[];
 let pulse,read;
 try{
  const cdp=await ctx.browser().newBrowserCDPSession();
  const {id}=await cdp.send('Extensions.loadUnpacked',{path:dir});
  await ctx.route(/^https?:/,r=>{
    const u=r.request().url();
    if(u==='https://pokeidle.io/app')return r.fulfill({contentType:'text/html',body:html});
    if(u.endsWith('favicon.ico'))return r.fulfill({status:204});
    errors.push(u);return r.abort();
  });
  let here='onix',stock=304,score=5;
  await ctx.routeWebSocket(/.*/,ws=>{
    if(ws.url()!=='wss://pokeidle.io/mock'){errors.push(ws.url());return ws.close();}
    const send=m=>ws.send(JSON.stringify(m));
    const state=()=>({nick:'Teste',huntSlug:here,noCentro:false,level:200,automation:{autoBall:false},servidorAgora:Date.now(),centroLivreEm:0,balls:{3:stock}});
    pulse=setInterval(()=>{
      if(here==='onix')send({t:'estado',estado:state()});
      else send({t:'batalha',ev:[{k:'morte',quem:'selvagem',xp:25}]});
    },2300);
    send({t:'welcome',estado:state(),catalogoBolas:[{nome:'Ultra Ball',id:3,catchRate:5}],
      hunts:[{slug:'onix',nome:'Onix',nivel:40,especies:[{pokeId:95,nome:'Onix'}]},
        {slug:'char',nome:'Charmander',nivel:20,especies:[{pokeId:4,nome:'Charmander'}]}]});
    ws.onMessage(raw=>{
      const m=JSON.parse(raw);
      if(m.mock){
        actions.push(m);
        if(m.mock==='travel'){
          here=m.slug;send({t:'estado',estado:state()});
        }else{
          stock--;
          const ok=stock===301;
          const ev=[{k:'bola',slot:m.slot,ballId:3,sucesso:ok}];
          if(ok)ev.push({k:'topCatchNova',s:week,chave:'4',n:++score,pontua:true});
          if(stock===302)setTimeout(()=>send({t:'batalha',ev:[{k:'morte',quem:'selvagem',xp:25}]}),1500);
          send({t:'batalha',ev});
          send({t:'estado',estado:state()});
        }
        return;
      }
      requests.push(m);
      if(m.t==='topcatch.pedir')send({t:'topCatch',s:week,n:score,e:[95,10,11,12,13,4].slice(0,score).map(n=>[String(n),200])});
      else if(m.t==='ranking.pedir')send({t:'ranking',aba:'capturas',semana:week,linhas:Array.from({length:100},(_,i)=>({valor:100-i}))});
      else errors.push(m);
    });
  });
  const page=await ctx.newPage(),session=await ctx.newCDPSession(page);
  let world;
  session.on('Runtime.executionContextCreated',({context})=>{if(context.origin.startsWith('chrome-extension://'+id))world=context.id;});
  session.on('Runtime.exceptionThrown',e=>errors.push(e.exceptionDetails.exception?.description||e.exceptionDetails.text));
  await session.send('Runtime.enable');
  await page.goto('https://pokeidle.io/app');
  await page.waitForSelector('[data-rotom-tool=bolas]',{state:'attached'});
  const run=async expression=>{
    const r=await session.send('Runtime.evaluate',{expression,contextId:world,returnByValue:true});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description);
    return r.result.value;
  };
  await run('globalThis.el=s=>chrome.dom.openOrClosedShadowRoot(document.querySelector("[data-rotom-tool=bolas]")).querySelector(s);true');
  read=(s,prop='textContent')=>run('el("'+s+'").'+prop);
  const wait=async(fn,ms=15000)=>{
    const end=Date.now()+ms;
    while(Date.now()<end){if(await fn())return;await page.waitForTimeout(110);}
    throw Error('Timeout '+fn);
  };
  await read('#toggle','click()');await read('#weekly-tab','click()');
  await wait(async()=>!await read('#tc-start','disabled'));
  await read('#tc-target','value=""');await read('#tc-target','dispatchEvent(new Event("change"))');
  await read('#tc-start','click()');await read('#pilot summary','click()');
  await wait(async()=>!await read('#pilot-start','disabled'),5000);
  await read('#pilot-start','click()');
  assert.equal(await page.locator('#rotom-pilot-stop').count(),0);
  const pt=await run('(()=>{const b=el("#pilot-start");b.scrollIntoView({block:"center"});const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()');
  await page.mouse.click(...pt);
  await page.waitForSelector('#rotom-pilot-stop',{timeout:2000});
  await read('#toggle','click()');
  await wait(()=>actions.length===1,16000);
  await page.locator('[data-modal=dex]').click();
  await wait(async()=> (await read('#pilot-eta-mean')).includes('em média'),23500);
  assert.match(await read('#pilot-eta-odds'),/4 tentativa/);
  assert.match(await read('#pilot-eta-limit'),/Até o limite/);
  const strip=page.locator('#pi-tools-dock [data-rotom-status]');
  assert.match(await strip.locator('.readout').textContent(),/Charmander.*≈.*%/);
  assert.equal(await strip.evaluate(el=>getComputedStyle(el).position),'static');
  if(process.env.ROTOM_PREVIEW)await page.locator('#pi-tools-dock').screenshot({path:process.env.ROTOM_PREVIEW});
  await strip.locator('.readout').click();
  assert.equal(await read('#weekly','hidden'),false);
  await read('#toggle','click()');
  await wait(()=>actions.filter(a=>a.mock==='throw').length===3,14000);
  await wait(async()=> (await read('#pilot-state')).includes('Feche o menu'),5500);
  assert.equal(actions.length,4);
  await page.locator('#close').click();
  await wait(()=>actions.length>=5,5500);
  await wait(async()=> (await read('#pilot-state')).includes('Meta atingida'),5500);
  assert.deepEqual(actions,[{mock:'travel',slug:'char'},{mock:'throw',ball:'Ultra Ball',slot:'old'},
    {mock:'throw',ball:'Ultra Ball',slot:'wild:3'},{mock:'throw',ball:'Ultra Ball',slot:'old'},{mock:'travel',slug:'onix'}]);
  // Measure the clicks themselves. Delivery to the Node mock may be batched.
  const throws=await page.evaluate(()=>window.throwTimes);
  assert.equal(throws.length,3);
  const intervals=throws.slice(1).map((t,i)=>t-throws[i]);
  assert.ok(intervals.every(ms=>ms>=1200),JSON.stringify(intervals));
  assert.match(await read('#pilot-counts'),/3 alvos vistos · 3 Ultra confirmadas/);
  assert.match(await read('#pilot-history'),/Chegada confirmada · Charmander/);
  assert.match(await read('#pilot-history'),/Aguardando Charmander no chão/);
  await page.locator('#rotom-pilot-stop').click();
  await page.waitForTimeout(800);
  assert.equal(await page.locator('#rotom-pilot-stop').count(),0);
  assert.equal(actions.length,5);
  assert.deepEqual(requests,[{t:'topcatch.pedir'},{t:'ranking.pedir',aba:'capturas'}]);
  assert.deepEqual(errors,[]);
  console.log('Pilot OK: trusted opt-in, map locks, correct Ultra and species, point, home, emergency stop, isolated game.');
 }catch(e){
  console.error(errors.slice(0,4),actions,requests,read&&await read('#pilot-ready'),read&&await read('#pilot-state'));throw e;
 }finally{clearInterval(pulse);await ctx.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
