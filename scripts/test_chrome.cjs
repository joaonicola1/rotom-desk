'use strict';
// Run only against a new temporary profile with mocked HTTPS and WebSocket endpoints.
const {chromium}=require('playwright-core');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const dir=path.resolve(process.env.ROTOM_EXTENSION || path.join(root,'extension'));
const errors=[], unexpected=[], frames=[],requests=[];
let game;
const week=require('../extension/src/capture/top-catch').weekAt(Date.now());
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,ms=4500){
  const end=Date.now()+ms;
  do {if(await fn()) return;await pause(90);}while(Date.now()<end);
  throw Error('Timeout: '+fn.toString().slice(0,130));
}
const team=`<div id="time">
  <div>
    <div><div class="pl-nome">✨ Venusaur <span class="tm-selo">GRASS</span> <span class="tm-selo aoe">AoE</span> <span class="pl-lv">Nv 100</span></div></div>
    <div><span>P2</span><span>IV <b>162</b></span><span>Q 1,600</span><span>N 3,714</span></div>
    <div><span hidden>P5</span></div>
  </div>
  <div>
    <div class="pl-nome">Magneton <span class="pl-colecao-marca">★</span></div>
    <span>P3</span><span>IV 193</span><span>Q 1.75</span><span>N 3.519</span><span>N 3.2</span>
  </div>
</div>`;
const html='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><style>body{background:#251a23;margin:24px}.dir{width:368px;margin-left:auto}</style><main id="app"><span id="tr-nick">Teste</span>'+team+'<div id="centro-depot-modal"><div id="depot-guardados"><div class="pl-nome">Onix</div></div></div><div id="bolsa-corpo"><div class="bolsa-card"><div class="mk-nome">Leaf Stone</div><div class="bolsa-qtd"><b>4</b></div></div></div><div id="auto-ball-opts"><button class="auto-chip" title="Ultra Ball"><span class="q">950</span></button><button class="auto-chip" title="Beast Ball"><span class="q">8</span></button></div><aside class="col dir"></aside></main><script>window.gameSocket=new WebSocket("wss://pokeidle.io/mock")</script></html>';
(async()=>{
 const metrics=require('../extension/src/pvp/metrics');
 const testMonth=metrics.monthOf(Date.now());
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
      requests.push(url.searchParams.get('nick'));return route.fulfill({json:{nick:'Teste',partidas:[{at:Date.now()-1000,win:true,delta:15}]}});
    }
    if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
    unexpected.push(url.origin+url.pathname);return route.abort();
  });
  await ctx.routeWebSocket(/.*/,ws=>{
    if(ws.url()!=='wss://pokeidle.io/mock'){unexpected.push(ws.url());return ws.close();}
    game=ws;
    ws.onMessage(raw=>{
      const msg=JSON.parse(raw);
      frames.push(msg);
      if(msg.t==='topcatch.pedir')return ws.send(JSON.stringify({t:'topCatch',s:week,n:1,e:[['1',300]]}));
      if(msg.t==='ranking.pedir')return ws.send(JSON.stringify({t:'ranking',aba:'capturas',semana:week,
        linhas:Array.from({length:100},(_,i)=>({valor:102-i}))}));
      if(msg.t==='pvp.mensal'){
        const month = testMonth;
        const ok=msg.pagina===20;
        ws.send(JSON.stringify({t:'pvpMensal',mes:month,eu:{pontos:3456,validas:40},partidasMin:10,
          tabela:{pagina:msg.pagina,porPagina:100,total:3500,
            linhas:ok?[[2015,2000,'Other',14500]]:[[2000,1985,'Other',14600]]}}));
        return;
      }
      const query=msg.pedidos?.[0];
      if(query?.t==='market.listar'){
        ws.send(JSON.stringify({t:'market',aba:'vitrine',pagina:query.pagina,moeda:query.moeda,total:1,
          linhas:[{id:731,tipo:'pokemon',preco:1250000,moeda:query.moeda,ficha:{nome:'Magneton',nota:4.1,shiny:true,potencia:5,iv:150}}]}));
      }
    });
  });
  const popup=await ctx.newPage();
  await popup.goto(base+'popup.html');
  await popup.waitForSelector('fieldset:enabled');
  assert.equal(await popup.locator('#coffee').isVisible(),!!process.env.ROTOM_SUPPORT);
  assert.equal(await popup.locator('input[type=checkbox]:checked').count(),4);
  await popup.locator('#beast-alert').fill('12');
  await popup.locator('#beast-alert').dispatchEvent('change');
  await popup.waitForFunction(async()=> (await chrome.storage.local.get('cfg')).cfg?.alertaBeast===12);
  await popup.evaluate(async()=>{
    const now=Date.now(),stock={Ultra:950,Beast:8};
    await chrome.storage.local.set({'shiny-swap-meter:v2:teste':{startedAt:now-3600000,lastAt:now,lastStock:stock,
      initial:{Ultra:1150,Beast:8},consumed:{Ultra:200,Beast:0},replenished:{Ultra:0,Beast:0},
      unattributedNet:{Ultra:0,Beast:0},activeMs:3600000,paused:false,visible:true,gaps:0}});
  });
  const monthStart=metrics.monthOf(Date.now()-86400000)===testMonth;
  if(monthStart)await popup.evaluate(async season=>{
    const now=Date.now();
    const series=(n,gain)=>Array.from({length:24},(_,i)=>({at:now-(24-i)*3600000,value:n-(24-i)*gain}));
    await chrome.storage.local.set({['pvp-top2000:teste:'+season]:{player:series(3456,100),cutoff:series(14500,20)}});
  },metrics.seasonEnd(Date.now()));
  await popup.locator('#guia').uncheck();
  await popup.waitForFunction(async()=> (await chrome.storage.local.get('rotomDesk:views'))['rotomDesk:views']?.guia===false);
  console.log('Popup and local preferences OK');
  await popup.evaluate(async()=>{
    const now=Date.now(), ids=Array.from({length:5},(_,i)=>'stone'+i);
    const records=Object.fromEntries(ids.map((id,i)=>['feira-lab:history:v1:sale:'+id,
      {kind:'item',currency:'Coins',itemName:'10× Water Stone',gross:1000000,quantity:1,quantityInferred:true,
        at:now-(i+1)*60000,observedAt:now-10000}]));
    await chrome.storage.local.set({...records,'feira-lab:history:v1:index':{ids,bytes:1000,itemCount:5,pokemonCount:0},
      'feiraLab:auto-sim:v1':{version:1,wallet:90000000,ledger:[{
        type:'item-reservation',itemName:'Water Stone',listingId:'fixture',at:now-2000,unitPrice:124000
      }]}});
  });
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
  const call=(key,selector,prop='click()')=>run('tool("'+key+'",'+JSON.stringify(selector)+').'+prop);
  const guide=(selector,prop)=>call('guia',selector,prop);
  const fill=(id,v)=>guide('#'+id,'value='+JSON.stringify(v));
  assert.equal(await page.locator('[data-rotom-tool=guia]').isVisible(),false);
  await popup.locator('#guia').check();
  await page.locator('[data-rotom-tool=guia]').waitFor({state:'visible',timeout:3000});
  await guide('#toggle');
  await until(()=>run('!!tool("guia","#go-team")'));
  assert.match(await guide('#info-team','textContent'),/Importar equipe/);
  for(const width of [320,375,1280]){
    await page.setViewportSize({width,height:740});
    await pause(120);
    assert.ok(await run('tool("guia",".inside").scrollWidth<=tool("guia",".inside").clientWidth+1'));
  }
  await guide('#go-team');
  await until(()=>run('!!tool("guia","#example")'));
  await guide('#import-team');
  assert.match(await guide('#chips','textContent'),/Venusaur.*Magneton/);
  await guide('#mine');
  assert.equal(await run('tool("guia",".rd-scroll").children.length'),3);
  await guide('#mine');
  const search=async text=>{
    await fill('lookup',text);
    await guide('#lookup','dispatchEvent(new Event("input"))');
  };
  await search('Gyarad');
  await guide('.rd-entry');
  assert.match(await guide('#chips','textContent'),/Gyarados/);
  await guide('#chips button');
  assert.doesNotMatch(await guide('#chips','textContent'),/Venusaur/);
  await guide('#rivals');await search('chariz');
  await guide('#lookup','dispatchEvent(new KeyboardEvent("keydown",{key:"Enter"}))');
  await guide('#apply');
  await until(async()=> (await popup.evaluate(async()=> (await chrome.storage.local.get('rotom:plan'))['rotom:plan']?.pool.length))===2);
  assert.deepEqual(await popup.evaluate(async()=> (await chrome.storage.local.get('rotom:plan'))['rotom:plan']?.rivals),['Charizard']);
  console.log('Visible team, depot, multi-select, removal, keyboard and saving OK');
  await guide('#roster summary');
  await guide('#example');await guide('#apply');
  assert.equal(await guide('#team','getAttribute("aria-pressed")'),'true');
  assert.equal(await run('!!tool("guia","#hunt") || !!tool("guia","#level")'),false);
  await guide('#team');assert.match(await guide('#body','textContent'),/200 duelos/);
  await guide('#radar');await fill('name','magn');
  await guide('#name','dispatchEvent(new Event("input"))');
  await run(`Array.from(tool('guia','.rd-scroll').children).find(el=>el.querySelector('.rd-title').firstChild.textContent==='Magneton').click()`);
  assert.equal(await guide('#name','value'),'Magneton');
  await fill('limit',2000000);await guide('#watch');
  await until(async()=> (await guide('#rules','textContent')).includes('Magneton'));
  if(!await guide('#rule-editor','open'))await guide('#rule-heading');
  await guide('#any-mon');await fill('limit',1500000);await fill('gems-limit',12);
  await guide('#watch');
  assert.match(await guide('#message','textContent'),/pelo menos um filtro/);
  await guide('#p5');await guide('#shiny');await fill('note',4);await guide('#watch');
  await until(async()=> (await guide('#rules','textContent')).includes('P5'));
  const lastRule='#rules .box:last-child ';
  await guide(lastRule+'[data-edit]');
  assert.equal(await guide('#gems-limit','value'),'12');
  await fill('gems-limit',11);await guide('#watch');
  await until(async()=> (await guide('#rules','textContent')).includes('11 Gemas'));
  await guide(lastRule+'[data-pause]');
  await until(async()=> (await guide('#rule-count','textContent')).includes('1 ativa'));
  await guide(lastRule+'[data-pause]');
  await until(async()=> (await guide('#rule-count','textContent')).includes('2 ativas'));
  await guide('#show-events');
  assert.match(await guide('#audit','textContent'),/12 Gemas → 1.500.000 Coins · 11 Gemas/);
  await guide('#show-stock');
  await until(()=>run('!!tool("guia","#supply-run")'));
  assert.equal(await guide('#stock-0','value'),'950');
  await fill('balance',10000);await fill('reserve',8000);await fill('stock-0',100);
  await guide('#supply-run');
  assert.match(await guide('#supply-result','textContent'),/1\.950 Coins · saldo final 8\.050/);
  const hasBuyer=await run('!!tool("guia","#buy")');
  if(hasBuyer){
    await guide('#supply-result .prepare');
    await until(()=>run('!!tool("guia","#buy-min-0")'));
    assert.equal(await guide('#buy-min-0','value'),'200');
    assert.equal(await guide('#buy-goal-0','value'),'1.000');
    assert.equal(await guide('#buy-use-0','checked'),true);
    assert.equal(await run('!!tool("guia","#buy-reserve") || !!tool("guia","#buy-budget")'),false);
    await guide('#radar');
    await guide('#rules [data-buy]');
    assert.equal(await guide('#buy-price','value'),'2.000.000');
    await guide('#radar');
  }
  await guide('#show-alerts');
  console.log('Team, global and per-species rules, changes, pause and stock reserve OK');
  for(const width of [375,1280,320,430,768,1280]){
    await page.setViewportSize({width,height:740});
    await page.locator('.dir').evaluate((node,w)=>node.style.width=w<500?'290px':'368px',width);
    await pause(90);
    const box=await guide('#guide','getBoundingClientRect().toJSON()');
    assert.ok(box.x>=0 && box.right<=width && box.bottom<=740,JSON.stringify(box));
  }
  await call('bolas','#toggle');
  assert.match(await call('bolas','#alert-line','textContent'),/Beast/);
  assert.equal(await call('bolas','#ultra','textContent'),'950');
  assert.match(await call('bolas','#facts','textContent'),/Repor para 8 h\+\d+/);
  await call('bolas','#hours','value="4"');
  await call('bolas','#hours','dispatchEvent(new Event("change"))');
  assert.match(await call('bolas','#facts','textContent'),/Repor para 4 hOK/);
  await call('bolas','#pause');
  await page.locator('#auto-ball-opts .q').first().evaluate(el=>el.textContent='925');
  await until(async()=> (await call('bolas','#ultra','textContent'))==='925');
  assert.match(await call('bolas','#totals','textContent'),/Fora da medição-25/);
  await call('bolas','#pause');
  await call('bolas','#window','value="15"');
  await call('bolas','#window','dispatchEvent(new Event("change"))');
  assert.match(await call('bolas','#basis','textContent'),/3 min/);
  console.log('Ball alerts, legacy stock, supply planner, pause and recent rates OK');
  await call('pvp','#toggle');
  assert.equal(await guide('#toggle','getAttribute("aria-expanded")'),'false');
  await pause(300);assert.equal(requests.length,0);
  await until(async()=> (await call('pvp','[data-value=player]','textContent'))==='3.456');
  assert.equal(await call('pvp','[data-value=cutoff]','textContent'),monthStart?'14.480':'—');
  await call('pvp','[data-pane="tracker"]');
  assert.equal(requests.length,0);
  await call('pvp','.top2000-tracker summary');
  await until(()=>requests.length===1);
  assert.deepEqual(requests,['Teste']);
  await until(async()=> (await call('pvp','#score','textContent'))==='+15 PR');
  await until(async()=> (await call('pvp','[data-value=cutoff]','textContent'))==='14.500',13000);
  assert.deepEqual(frames,[{t:'pvp.mensal',pagina:19},{t:'pvp.mensal',pagina:20}]);
  await call('pvp','[data-pane="race"]');
  assert.equal(await call('pvp','.top2000-tracker','open'),false);
  assert.equal(await call('pvp','#gap','textContent'),'11.045 PR');
  if(monthStart){
    assert.equal(await call('pvp','#race-detail','hidden'),false);
    assert.match(await call('pvp','#pace-title','textContent'),/ritmo|prazo/);
    assert.match(await call('pvp','#pace-time','textContent'),/5 d/);
    await call('pvp','#pace-window','value="3"');
    await call('pvp','#pace-window','dispatchEvent(new Event("change"))');
    assert.match(await call('pvp','#pace-result','textContent'),/Ao fechar/);
  }
  assert.equal(await call('pvp','#auto','checked'),false);
  assert.match(await call('pvp','#standing','textContent'),/40 partidas/);
  await call('pvp','#auto');
  await until(()=>popup.evaluate(async()=> (await chrome.storage.local.get('rotom:pvp:auto:teste'))['rotom:pvp:auto:teste']===true));
  await call('pvp','#close');
  const shift=async ms=>{
    await page.evaluate(n=>{window.actualNow ||= Date.now;Date.now=()=>window.actualNow()+n;},ms);
    await run('globalThis.actualNow ||= Date.now;Date.now=()=>actualNow()+'+ms+';document.dispatchEvent(new Event("visibilitychange"));true');
  };
  await shift(305000);
  await until(()=>frames.length===3 && requests.length===2);
  assert.equal(frames.at(-1).pagina,20);
  await call('pvp','#toggle');
  await call('pvp','#auto');
  await call('pvp','#close');
  await shift(1080000);
  await until(async()=> (await call('pvp','#pi-mini','textContent'))==='Atualizar');
  assert.equal(frames.length,3);
  assert.equal(requests.length,2);
  assert.equal(await call('pvp','#gap','textContent'),'—');
  await shift(0);
  console.log('Background opt-in, reuse of last page, suspended projections and opt-out OK');
  console.log('Monthly prize slot, pagination, PR gap, Tracker results and preferences OK');
  frames.length=0;
  await call('feira','#toggle');
  await call('feira','[data-tab=trial]');
  await until(async()=> (await call('feira','#trial-rank','children.length'))===4);
  assert.match(await call('feira','#trial-note','textContent'),/Ative anúncios/);
  assert.match(await call('feira','#trial-stats','textContent'),/90.000.000/);
  await call('feira','#trial-select','value="3"');
  await call('feira','#trial-select','dispatchEvent(new Event("change"))');
  const trialKeys=await popup.evaluate(async()=>Object.keys(await chrome.storage.local.get(null)).filter(k=>k.startsWith('rotom:trial:v1:')));
  assert.equal(trialKeys.length,4);
  console.log('Independent trial wallets, dynamic strategy and collection controls OK');
  await call('feira','[data-tab=auto]');
  await call('feira','[data-page="auto"] [data-pane="history"]');
  await call('feira','#stone-run');
  await until(async()=> (await call('feira','#stone-results','textContent')).includes('5 vendas'));
  assert.match(await call('feira','#stone-results','textContent'),/teto 73.913/);
  assert.equal(await popup.evaluate(async()=> (await chrome.storage.local.get('feiraLab:auto-sim:v1'))['feiraLab:auto-sim:v1'].wallet),90000000);
  console.log('Stone replay, bulk pricing and unchanged virtual balance OK');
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
  assert.match(await guide('#hits','textContent'),/Magneton.*Shiny · P5/s);
  assert.equal(await guide('#pane-events','hidden'),false);
  await guide('#show-catalog');
  await until(async()=> (await guide('#catalog-list','textContent')).includes('Magneton'));
  await guide('#catalog-list summary');
  await until(async()=> (await guide('#catalog-list .offers','textContent')).includes('1.250.000'));
  if(hasBuyer){
    await guide('#catalog-list .offers .prepare');
    assert.equal(await guide('#buy-price','value'),'1.250.000');
    assert.equal(await guide('#buy-confirm','hidden'),true);
    await guide('#radar');await guide('#show-catalog');
    await until(async()=> (await guide('#catalog-list','textContent')).includes('Magneton'));
    await guide('#catalog-list summary');
  }
  await guide('#catalog-list .buttons button');
  assert.equal(await guide('#limit','value'),'1250000');
  assert.equal(await guide('#name','value'),'Magneton');
  await guide('#price');
  assert.match(await guide('#sv-owned','textContent'),/Venusaur.*Magneton.*Onix.*Leaf Stone/);
  const change=async(id,value,type='input')=>{
    await fill('sv-'+id,value);await guide('#sv-'+id,'dispatchEvent(new Event("'+type+'",{bubbles:true}))');
  };
  await change('owned','0','change');
  assert.equal(await guide('#sv-name','value'),'Venusaur');
  assert.equal(await guide('#sv-level','value'),'100');
  assert.equal(await guide('#sv-aoeTm','value'),'1');
  const imported=()=>Promise.all(['power','ivTotal','quality','note','shiny'].map(id=>guide('#sv-'+id,'value')));
  assert.deepEqual(await imported(),['2','162','1.6','3.714','1']);
  await change('owned','1','change');
  // Ignore conflicting grades, impossible totals and the collection star.
  assert.deepEqual(await imported(),['3','','1.75','','']);
  await change('owned','2','change');
  assert.deepEqual(await imported(),['','','','','']);
  await change('owned','0','change');
  await guide('#sv-run');
  await until(async()=> (await guide('#sv-results','textContent')).includes('Amostra insuficiente'));
  assert.match(await guide('#sv-status','textContent'),/Sem sugestão de preço/);
  await change('ask','1000000');
  assert.match(await guide('#sv-receipt','textContent'),/750\.000 Coins/);
  await popup.evaluate(async()=>{
    const prefix='feira-lab:history:v1:',ids=[],values={};
    for(const currency of ['Coins','Gemas'])for(let i=0;i<7;i++){
      const id=currency+i,unitPrice=currency==='Coins'?60000+i*1000:10+i;
      ids.push(id);values[prefix+'sale:'+id]={itemName:'Leaf Stone',currency,quantity:4,kind:'item',
        at:Date.now()-60000*(1+i),gross:4*unitPrice,unitPrice};
    }
    ids.push('nearby');
    values[prefix+'sale:nearby']={kind:'pokemon',currency:'Coins',quantity:1,at:Date.now()-60000,
      gross:1000000,unitPrice:1000000,pokemon:{species:'Teste Local',level:140,power:3}};
    const ads='feira-lab:global:v1:',index=(await chrome.storage.local.get(ads+'index'))[ads+'index'];
    for(const [listingId,currency,lastPrice] of [['855','Coins',56000],['856','Gemas',12]]){
      index.ids.push(listingId);
      values[ads+'listing:'+listingId]={listingId,kind:'item',itemName:'Leaf Stone',currency,lastSeenAt:Date.now(),lastPrice,quantity:4};
    }
    values[ads+'index']=index;
    values[prefix+'index']={ids};await chrome.storage.local.set(values);
  });
  // Standalone reads storage directly. Keep the live collector's index untouched until reload.
  const preview=await ctx.newPage();await preview.goto(base+'guide.html');
  const action=async(selector,prop='click')=>preview.evaluate(([selector,prop])=>{
    const root=chrome.dom.openOrClosedShadowRoot(document.querySelector('#standalone'));
    const el=root?.querySelector(selector);if(!el)return null;
    if(prop==='click'){el.click();return true;}
    if(prop.startsWith('set:')){el.value=prop.slice(4);el.dispatchEvent(new Event('input',{bubbles:true}));return true;}
    return el[prop];
  },[selector,prop]);
  await until(async()=>!!await action('#example','textContent')||!!await action('#body','textContent'));
  await action('#radar');await action('#show-stock');
  await until(async()=>await action('#reserve','value')==='8000');
  await action('#show-catalog');await action('#catalog-name','set:leaf');
  await until(async()=> (await action('#catalog-list','textContent')).includes('56.000 Coins · 12 Gemas'));
  await action('#catalog-list summary');
  await until(async()=> (await action('#catalog-list .offers','textContent')).includes('224.000'));
  await action('#catalog-list .offers .tabs button:last-child');
  await action('#catalog-list .line button');
  await until(async()=> (await action('#catalog-list .offers','textContent')).includes('Desmarcar'));
  assert.match(await action('#catalog-list .offers','textContent'),/total 48/);
  await action('#catalog-list .buttons button');
  assert.equal(await action('#gems-limit','value'),'12');
  assert.equal(await action('#limit','value'),'56000');
  await action('#watch');
  await until(async()=> (await action('#rules','textContent')).includes('Leaf Stone'));
  await action('#rules .box:last-child [data-test]');
  await until(async()=> (await action('#rules .box:last-child .replay','textContent')).includes('48 Gemas'));
  assert.match(await action('#rules .box:last-child .replay','textContent'),/224\.000 Coins/);
  await action('#rules .box:last-child [data-remove]');
  await until(async()=> !(await action('#rules','textContent')).includes('Leaf Stone'));
  console.log('Catalog, lots, bookmarks, dual prices, saved goals and deletion OK');
  await action('#price');await action('#sv-name','set:Teste Local');await action('#sv-level','set:100');
  await action('#sv-power','set:3');await action('#sv-run');
  await until(async()=> (await action('#sv-results','textContent')).includes('Fichas próximas'));
  assert.equal(await action('#sv-ask','value'),'');
  await action('#sv-results .nearby button');
  assert.equal(await action('#sv-ask','value'),'1000000');
  assert.match(await action('#sv-receipt','textContent'),/750\.000 Coins/);
  await action('#sv-item');await action('#sv-name','set:Leaf Stone');
  await action('#sv-quantity','set:4');await action('#sv-run');
  await until(async()=> (await action('#sv-results','textContent'))?.includes('63.000'));
  assert.match(await action('#sv-results','textContent'),/Gemas/);
  assert.match(await action('#sv-status','textContent'),/Preços por unidade/);
  await action('#sv-scenarios button:nth-child(2)');
  assert.equal(await action('#sv-ask','value'),'63000');
  await action('#sv-ask','set:10000');assert.match(await action('#sv-receipt','textContent'),/abaixo/);
  await action('#sv-cost','set:4000');await action('[data-currency=Gemas]');
  assert.equal(await action('#sv-cost','value'),'');
  assert.equal(await action('#sv-ask','value'),'11');
  await preview.close();
  await change('owned','3','change');
  assert.equal(await guide('#sv-name','value'),'Leaf Stone');
  assert.equal(await guide('#sv-item','getAttribute("aria-pressed")'),'true');
  await guide('#sv-run');
  await until(async()=> (await guide('#sv-results','textContent')).includes('Amostra insuficiente'));
  assert.match(await guide('#sv-status','textContent'),/Sem sugestão de preço/);
  await guide('#history-tab');
  console.log('Seller: team, depot, bag, both currencies, no evidence, lots, fees and warning OK');
  await fill('name','Magneton');await guide('#check');
  await until(async()=> (await guide('#prices','textContent')).includes('1.250.000'));
  await guide('#extra-filters summary');
  await fill('note','3.5');await guide('#shiny');
  await guide('#to-alert');
  assert.equal(await guide('#note','value'),'3.5');
  assert.equal(await guide('#shiny','checked'),true);
  assert.equal(await guide('#name','value'),'Magneton');
  assert.equal(await guide('#radar','getAttribute("aria-pressed")'),'true');
  const before=frames.length;
  const weekly=(selector,prop)=>call('bolas',selector,prop);
  game.send(JSON.stringify({t:'welcome',catalogoBolas:[{nome:'Ultra Ball',catchRate:5}],
    estado:{level:60,huntSlug:'bulba',centroLivreEm:0,noCentro:false},
    hunts:[{slug:'squirtle',nome:'Squirtle',nivel:20,especies:[{pokeId:7}]},
      {slug:'char',nome:'Charmander',nivel:20,especies:[{pokeId:4}]}]}));
  if(await weekly('#card','hidden'))await weekly('#toggle');
  await weekly('#weekly-tab');
  await until(async()=>!await weekly('#tc-target','disabled'));
  assert.equal(await weekly('#tc-target','value'),'10');
  await weekly('#tc-practice');
  await weekly('#tc-start');
  await until(async()=>await weekly('#tc-goal','textContent')==='10');
  assert.match(await weekly('#tc-budget','textContent'),/Treino/);
  if(await run('!!tool("bolas","#pilot-start")'))assert.equal(await weekly('#pilot-start','disabled'),true);
  await weekly('#tc-practice');
  await weekly('#tc-target','value=""');await weekly('#tc-target','dispatchEvent(new Event("change"))');
  await until(async()=>await weekly('#tc-cut','textContent')==='3');
  assert.equal(await weekly('#tc-goal','textContent'),'6');
  assert.match(await weekly('#tc-route','textContent'),/Charmander/);
  await weekly('#tc-options summary');await weekly('#tc-limit','value="60"');await weekly('#tc-save');
  assert.match(await weekly('#tc-budget','textContent'),/60 Ultra/);
  game.send(JSON.stringify({t:'batalha',ev:[{k:'topCatchNova',s:week,chave:'4',n:2,pontua:true}]}));
  await until(async()=>await weekly('#tc-me','textContent')==='2');
  assert.doesNotMatch(await weekly('#tc-route','textContent'),/Charmander/);
  assert.match(await weekly('#tc-route','textContent'),/Squirtle/);
  await weekly('#tc-start');
  await weekly('#tc-start');
  assert.match(await weekly('#tc-time','textContent'),/Próxima consulta/);
  await weekly('#tc-start');
  assert.deepEqual(frames.slice(before),[{t:'topcatch.pedir'},{t:'ranking.pedir',aba:'capturas'}]);
  console.log('Top Catch opt-in, live cut, point deduplication, budget and read-only routing OK');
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
