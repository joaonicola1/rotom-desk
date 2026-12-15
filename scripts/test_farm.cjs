'use strict';
// Isolated profile, local fixtures only. No live game, wallet or network.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),path=require('node:path');
const extension=path.resolve(process.env.ROTOM_EXTENSION||'extension');
const names=['Venusaur','Tyranitar','Charizard','Garchomp','Gyarados'];
const fixture=`<!doctype html><meta charset="utf-8">
<style>.dir{width:360px;margin-left:auto}</style><main id="app">
<div><b id="tr-nick">Teste</b><span id="tr-level">Nv 1.419</span></div>
<div title="Faltam 100.000.000 xp para o nível 1.420 (465.400 / 100.465.400 xp)">XP</div>
<div title="clique para ver a ficha completa">Venusaur Nv 1423 GRASS POISON poder 5.787 P3 IV 130 Q 1,800</div>
<button title="Bônus de XP valendo agora: +129,1% em cada abate">XP +129,1%</button>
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
    await run('ui("rd-perf").open=true');
    await until('ui("rd-memory").textContent.includes("JavaScript")');
    assert.match(await run('ui("rd-cache").textContent'),/Últimas 2 h/);
    const sizes=await run(`(async()=>{
      const c=__FeiraLabGlobalCollector;
      await Promise.all([c.recentRows(),c.exportHistoryRows(),c.exportHistoryRows()]);
      return [c.metrics().reads,c.metrics().loads];
    })()`);
    assert.ok(sizes[0]>0);
    assert.equal(sizes[1],1);
    for(const width of [320,1280]){
      await page.setViewportSize({width,height:800});
      assert.ok(await run('ui("rd-perf").scrollWidth<=ui("rd-perf").clientWidth+1'));
    }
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
  await until('!!document.querySelector("[data-rotom-tool=feira]")');
  await run(`globalThis.paper=id=>chrome.dom.openOrClosedShadowRoot(document.querySelector('[data-rotom-tool=feira]')).getElementById(id)`);
  assert.equal(await run('paper("trial-rank").children.length'),0);
  await run(`paper("toggle").click();paper("panel").querySelector("[data-tab=trial]").click()`);
  await until('paper("trial-rank").children.length===4');
  await run('paper("close").click()');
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
  const dialog=async html=>page.evaluate(html=>{
    document.querySelector('#modal')?.remove();
    if(html)document.body.insertAdjacentHTML('beforeend','<div id="modal" class="modal">'+html+'</div>');
  },html);
  await dialog('<h2>Venusaur</h2><h3>Habilidades do inicial</h3>91.699 abates como pokemon ativo faltam 58.301 para Ao2');
  await until('ui("pg-initial").textContent.includes("91.699")');
  await dialog('<h2>Bônus de XP</h2>Agora cada abate paga +129,1% de XP. Bônus na Kick +15% acaba em 50m');
  await until('ui("pg-warning").textContent.includes("Kick")');
  assert.match(await run('ui("toggle").title'),/Kick/);
  await dialog('');
  await run('ui("fm-pause").click()');
  await page.reload();await open();
  await until('ui("fm-pause").textContent==="Retomar"');
  assert.match(await run('ui("fm-money").textContent'),/170 de consumo/);
  assert.match(await run('ui("pg-initial").textContent'),/91.699/);
  await run('ui("fm-pause").click()');
  // Seed two complete synthetic intervals to check rates and ranking.
  await run(`(()=>{
    // Backfill a separate hour so crossing a wall-clock hour cannot overwrite
    // the live fixture's first abate when the test clock moves backwards.
    let at=Math.floor(Date.now()/3600000)*3600000-770000;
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
  assert.match(await run('ui("pg-level").textContent'),/Próximo nível/);
  assert.match(await run('ui("pg-timers").textContent'),/Kick/);
  await run('ui("pg-target").value=1500;ui("pg-target").dispatchEvent(new Event("input"))');
  assert.equal(await run('ui("pg-target").value'),'1500');
  assert.match(await run('ui("pg-days").textContent'),/XP\/h/);
  for(const width of [320,1280]){
    await page.setViewportSize({width,height:950});
    assert.ok(await run('ui("rd-farm").scrollWidth<=ui("rd-farm").clientWidth+1'));
    await shot('progress-'+width);
  }
  const hunt=await run('ui("fm-hunt").value');
  for(const [key,id] of [['compare','pick'],['loot','loot'],['now','stats']]){
    await run('ui("fm-data").querySelector("[data-pane='+key+']").click()');
    assert.ok(await run('ui("fm-'+id+'").getClientRects().length'));
    assert.equal(await run('ui("fm-hunt").value'),hunt);
  }
  for(const width of [320,1280]){
    await page.setViewportSize({width,height:820});
    assert.ok(await run('ui("rd-farm").scrollWidth<=ui("rd-farm").clientWidth+1'));
    await shot('farm-'+width);
  }
  await run('ui("home").click();ui("go-strategy").click()');
  await until('!!ui("st-period")');
  await run('ui("st-period").value="8";ui("st-period").dispatchEvent(new Event("change"))');
  await until('ui("st-result").textContent.includes("Barboach")&&!ui("st-message").textContent.includes("Lendo")');
  assert.match(await run('ui("st-result").textContent'),/161 abates/);
  for(const width of [320,1280]){
    await page.setViewportSize({width,height:860});
    assert.ok(await run('ui("strategy").scrollWidth<=ui("strategy").clientWidth+1'));
    await shot('strategy-'+width);
  }
  await run('ui("st-period").value="custom";ui("st-period").dispatchEvent(new Event("change"));ui("st-from").value=ui("st-to").value;ui("st-refresh").click()');
  await until('ui("st-message").textContent.includes("Verifique")&&!ui("st-result").textContent');
  await run('ui("st-period").value="8";ui("st-period").dispatchEvent(new Event("change"))');
  await until('!ui("st-sim").hidden');
  await run('ui("st-sim").open=true;ui("st-budget").value=100000000;ui("st-run").click()');
  await until('ui("st-options").textContent.includes("Releia")||ui("st-options").textContent.includes("Atualize o saldo")');
  await page.evaluate(()=>document.querySelector('#tr-nick').textContent='Outra');
  await until('ui("strategy").textContent.includes("Treinador mudou")&&!ui("st-result")');
  await run('ui("home").click();ui("go-farm").click()');
  await until('ui("fm-data").hidden');
  assert.doesNotMatch(await run('ui("toggle").title'),/Kick/);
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
  // Only the game fixture writes game markup. The extension never clicks it.
  await page.evaluate(()=>{
    document.querySelector('#tr-nick').textContent='Teste';
    const season=new Date(Date.now()+7*86400000).toLocaleDateString('pt-BR');
    const members=['Garchomp','Lucario','Venusaur','Charizard','Tyranitar'];
    const labels=members.map((name,i)=>'<span title="'+name+' · Nv 1.300 → luta como 150 · ⚔ '+(500+i*20)+'">'+name+'</span>');
    document.body.insertAdjacentHTML('beforeend','<div id="modal"><div id="modal-corpo"><h3>Showdown #6</h3>'+
      'Inscrições abertas '+season+' 456 INSCRITOS Elim. dupla ✔ INSCRITO Sua seed #43 '+
      'SUA EQUIPE DO SHOWDOWN ⚔ 2.700 5/5 no tabuleiro '+labels.join(' ')+
      ' Usando a sua equipe do PvP ranqueado. <button>Cancelar inscrição</button> PRIVATE</div></div>');
    document.querySelector('#modal').onclick=()=>{window.changedGame=true;};
  });
  const key='rotom:teams:v1:Teste';
  const stored=()=>popup.evaluate(async k=>(await chrome.storage.local.get(k))[k],key);
  await until('chrome.storage.local.get("'+key+'").then(v=>v["'+key+'"]?.showdown?.team.length===5)');
  assert.doesNotMatch(JSON.stringify(await stored()),/PRIVATE|Cancelar/);
  await page.evaluate(()=>{
    document.querySelector('#modal').className='hidden';
    document.querySelector('#modal').style.display='none';
    document.body.insertAdjacentHTML('beforeend','<section id="board"><h2>EQUIPE DO SHOWDOWN</h2><div aria-label="Arena do tabuleiro"></div>'+
      '<div draggable="true">🗡️ Gyarados Nv 407 → 150 · equipe ⚔ 699 P3 IV 130</div>'+
      '<div draggable="true">🗡️ Ancient Pupitar Nv 450 → 150 · Coleção ⚔ 500 P4 IV 122 🚫 Outland</div><button>Salvar equipe</button></section>');
    document.querySelector('#board').onclick=()=>{window.changedGame=true;};
  });
  await until('chrome.storage.local.get("'+key+'").then(v=>v["'+key+'"]?.showdown?.bench?.length===1)');
  // The ranked board has a different title and uses unscaled ratings.
  await page.evaluate(()=>{
    const board=document.querySelector('#board');
    board.innerHTML='<h2>SUA EQUIPE DE PVP</h2><div aria-label="Arena do tabuleiro"><button aria-label="Casa 11: Lucario"></button></div>'+
      '<div draggable="true">2🏹 Lucario Nv 1.005 · Coleção ⚔ 14.283 FIGHTING STEEL P1 IV 140</div>'+
      '<div draggable="true">🗡️ Gyarados Nv 407 · equipe ⚔ 4.784 P3 IV 130</div><button>Salvar equipe</button>';
  });
  await until('chrome.storage.local.get("'+key+'").then(v=>v["'+key+'"]?.pvp?.bench?.length===2)');
  const boards=await stored();
  assert.deepEqual(boards.pvp.cells,[{name:'Lucario',cell:11}]);
  assert.equal(boards.pvp.bench[0].power,14283);
  assert.equal(boards.showdown.bench[0].power,699);
  await page.evaluate(()=>document.querySelector('#board').remove());
  await run('ui("team").click()');
  await until('!!ui("cp-showdown")');
  await run('ui("cp-showdown").click()');
  await until('!!ui("cp-rate")&&!!ui("cp-save")');
  assert.match(await run('ui("cp-detail").textContent'),/2\.700/);
  assert.equal(await run('ui("cp-rate").value'),'50');
  const prior=await run('ui("cp-forecast").textContent');
  await run('ui("cp-rate").value=70;ui("cp-rate").dispatchEvent(new Event("input"))');
  assert.notEqual(prior,await run('ui("cp-forecast").textContent'));
  for(const width of [320,1280]){
    await page.setViewportSize({width,height:820});
    assert.ok(await run('ui("competition").scrollWidth<=ui("competition").clientWidth+1'));
    await shot('teams-'+width);
  }
  await run('ui("cp-market").querySelector("details").open=true;ui("cp-limit").value=60;ui("cp-search").click()');
  await until('ui("cp-results").textContent.includes("Sem reforços")');
  assert.equal(await run('RotomRadar.armed()'),false);
  await run('ui("cp-save").click()');
  await until('!!ui("cp-clear")');
  assert.equal((await stored()).showdown.power,2700);
  await run('ui("cp-amador").click()');
  await until('ui("cp-detail").textContent.includes("Sem inscrição lida")');
  await run('ui("cp-showdown").click()');
  await until('!!ui("cp-clear")');
  await run('ui("cp-clear").click()');
  await until('!ui("cp-clear")');
  await run('ui("cp-free").click()');
  assert.equal(await run('ui("roster").hidden'),false);
  await run('ui("cp-showdown").click()');
  await until('!!ui("cp-save")');
  await page.evaluate(()=>document.querySelector('#tr-nick').textContent='Outro');
  await until('!ui("cp-save")&&!ui("cp-detail").textContent.includes("2.700")');
  // Separate boxes and real, trusted clicks on disposable fixture controls.
  await page.evaluate(()=>{
    document.querySelector('#tr-nick').textContent='Caixa';
    document.body.insertAdjacentHTML('beforeend','<section id="centro-depot-modal"><h2>Depot</h2>'+
      '<button role="tab" aria-selected="true">Depot 0</button><button role="tab">Coleção 2</button>'+
      '<p>Estes entram na venda do Market NPC. Nada guardado</p><div id="depot-guardados"></div></section>');
    window.picks=0;
  });
  const bookKey='rotom:collection:v1:Caixa';
  await until('chrome.storage.local.get("'+bookKey+'").then(v=>v["'+bookKey+'"]?.depot?.count===0)');
  await page.evaluate(()=>{
    const d=document.querySelector('#centro-depot-modal');
    d.querySelector('h2').textContent='Coleção';
    d.querySelector('p').textContent='Fora da venda ao NPC.';
    d.querySelectorAll('[role=tab]').forEach((el,i)=>el.setAttribute('aria-selected',String(i===1)));
    d.querySelector('#depot-guardados').innerHTML=[1,4].map((power,i)=>
      '<div><div class="pl-nome">Barboach <span class="pl-lv">Nv '+(110+10*i)+'</span></div>'+
      '<span>P'+power+'</span><span>IV '+(110+10*i)+'</span><span>Q 1,'+(i?800:400)+'</span><span>N 3,'+(i?700:510)+'</span>'+
      '<button class="move" title="Devolver ao Depot — volta para a venda ao NPC">Mover</button></div>').join('');
    d.onclick=()=>window.picks++;
  });
  await until('chrome.storage.local.get("'+bookKey+'").then(v=>v["'+bookKey+'"]?.collection?.rows.length===2)');
  await run('ui("home").click();ui("go-central").click()');
  await until('ui("cc-cards").querySelectorAll("article").length===7');
  assert.match(await run('ui("cc-cards").textContent'),/Whiscash/);
  for(const width of [320,1280]){
    await page.setViewportSize({width,height:860});
    assert.ok(await run('ui("central").scrollWidth<=ui("central").clientWidth+1'));
    await shot('central-'+width);
  }
  await run('ui("cc-cards").querySelector("[data-open=economy]").click()');
  await until('!!ui("ec-switch")');
  assert.match(await run('ui("ec-body").textContent'),/60 Gemas/);
  await run('ui("ec-switch").click()');
  await until('ui("ec-switch")?.textContent==="Retomar"');
  for(const width of [320,1280]){
    await page.setViewportSize({width,height:860});
    assert.ok(await run('ui("economy").scrollWidth<=ui("economy").clientWidth+1'));
    await shot('economy-'+width);
  }
  await run('ui("economy").querySelector("[data-mode=Coins]").click()');
  assert.match(await run('ui("ec-body").textContent'),/5\.000\.000 Coins/);
  await run('ui("economy").querySelector("[data-mode=assets]").click()');
  assert.match(await run('ui("ec-body").textContent'),/Barboach/);
  await run('ui("economy").querySelector("[data-mode=sales]").click()');
  assert.match(await run('ui("ec-body").textContent'),/Lucro apurado/);
  await run('ui("home").click();ui("go-arena").click()');
  await until('!!ui("ar-result")');
  assert.equal(await run('ui("ar-target").value'),'Whiscash');
  await run('ui("ar-cost").value=90000;ui("ar-add0").value=2;ui("ar-add0").dispatchEvent(new Event("input",{bubbles:true}))');
  assert.match(await run('ui("ar-result").textContent'),/94\.000 Coins/);
  for(const width of [320,1280]){
    await page.setViewportSize({width,height:860});
    assert.ok(await run('ui("arena").scrollWidth<=ui("arena").clientWidth+1'));
    await shot('arena-'+width);
  }
  await run('ui("arena").querySelector("[data-tab=matches]").click()');
  assert.match(await run('ui("ar-body").textContent'),/Adversários nas derrotas/);
  await run('ui("arena").querySelector("[data-tab=events]").click()');
  assert.ok(await run('!!ui("ar-team")'));
  await run('ui("home").click();ui("go-collection").click()');
  await until('ui("cl-list").textContent.includes("Barboach")');
  assert.match(await run('ui("cl-status").textContent'),/PvP/);
  await run('ui("cl-refresh").click()');
  await until('ui("cl-list").querySelectorAll("article").length===7');
  await run('ui("cl-stats").querySelector("[data-source=collection]").click()');
  assert.equal(await run('ui("cl-source").value'),'collection');
  assert.equal(await run('ui("cl-list").querySelectorAll("article").length'),2);
  await run('ui("cl-clear").click()');
  assert.equal(await run('ui("cl-source").value'),'');
  assert.equal(await run('ui("cl-list").querySelectorAll("article").length'),7);
  await run('ui("cl-source").value="collection";ui("cl-source").dispatchEvent(new Event("change"))');
  assert.equal(await run('ui("cl-list").querySelectorAll("article").length'),2);
  for(const width of [320,1280]){
    await page.setViewportSize({width,height:860});
    assert.ok(await run('ui("collection").scrollWidth<=ui("collection").clientWidth+1'));
    await shot('collection-'+width);
  }
  await run('(()=>{const el=ui("cl-list").querySelector("select");el.value="reserve";el.dispatchEvent(new Event("change"));})()');
  await until('ui("cl-list").textContent.includes("Plano escolhido por você")');
  await run('ui("close").click()');
  const warnings=[];
  let allowPick=false;
  page.on('dialog',async d=>{
    warnings.push(d.message());
    if(allowPick&&/Continuar a seleção/.test(d.message()))await d.accept();
    else await d.dismiss();
  });
  await page.locator('.move').first().click({timeout:3000});
  assert.equal(await page.evaluate(()=>window.picks),0);
  assert.match(warnings[0],/Reserva[\s\S]*Depot/);
  await page.evaluate(()=>{
    document.querySelector('#depot-guardados').lastElementChild.remove();
    document.body.insertAdjacentHTML('beforeend','<div class="cm-folha">Qual pokemon?'+
      '<button id="pick">Barboach Nv 110 · Coleção P1 IV 110</button><button id="inspect" title="Ver ficha">i</button></div>');
    document.querySelector('#pick').onclick=()=>window.picks++;
    document.querySelector('#inspect').onclick=()=>window.inspected=true;
  });
  // Only a trusted click on a receipt with the matching identity can
  // import its cost. The trainer has since levelled this individual.
  await page.evaluate(()=>{
    document.body.insertAdjacentHTML('beforeend','<div class="cm-folha" id="history">Histórico de compras'+
      '<button id="receipt">Barboach Nv 80 · P1 IV 110 · 10/12/2025, 12:15 <span class="mk-moeda">30.000.000</span> TestSeller</button></div>'+
      '<div id="ficha" hidden><span class="fi-nome">Barboach</span><span class="fi-nivel-chip">Nv. 80</span> IDENTIDADE #777</div>');
    document.getElementById('receipt').onclick=()=>document.getElementById('ficha').hidden=false;
  });
  await page.locator('#receipt').click({timeout:3000});
  await until('chrome.storage.local.get(RotomProof.key("Caixa")).then(v=>v[RotomProof.key("Caixa")]?.receipts[0]?.code==="777")');
  assert.doesNotMatch(await run('chrome.storage.local.get(RotomProof.key("Caixa")).then(JSON.stringify)'),/TestSeller/);
  await page.evaluate(()=>{document.getElementById('ficha').remove();document.getElementById('history').remove();});
  await run('chrome.storage.local.set({[RotomJournal.key("Caixa","log")]:[{code:"99",type:"Compra",level:110,name:"Barboach",currency:"Coins",gross:20000000}]})');
  await page.locator('#pick').click({timeout:3000});
  await page.locator('#inspect').click({timeout:3000});
  assert.equal(warnings.length,2);assert.match(warnings[1],/RMT/);
  assert.ok(await page.evaluate(()=>window.inspected&&window.picks===0));
  allowPick=true;
  await page.locator('#pick').click({timeout:3000});
  assert.equal(await page.evaluate(()=>window.picks),1);
  await page.evaluate(()=>{
    document.querySelector('.cm-folha').innerHTML='Novo anúncio · Barboach Nv 110 · Preço por unidade mínimo 2 Coins/un.'+
      '<input type="number" value="15000000"><button id="publish">Publicar anúncio</button>';
    document.querySelector('#publish').onclick=()=>window.picks++;
  });
  await page.waitForTimeout(350);
  await page.locator('#publish').click({timeout:3000});
  assert.match(warnings.at(-1),/Risco de venda barata[\s\S]*Equilíbrio 23.647.059 Coins/);
  await page.evaluate(()=>{
    document.querySelector('.cm-folha').prepend('IDENTIDADE #777 · ');
    document.querySelector('.cm-folha input').value='26900000';
  });
  await page.locator('#publish').click({timeout:3000});
  assert.match(warnings.at(-1),/Recibo #777[\s\S]*Equilíbrio 35.411.765 Coins[\s\S]*Perda estimada de 7.235.000 Coins/);
  assert.equal(await page.evaluate(()=>window.picks),1);
  await until('chrome.storage.local.get("'+bookKey+'").then(v=>v["'+bookKey+'"]?.collection?.partial===true)');
  assert.equal(await run('chrome.storage.local.get("'+bookKey+'").then(v=>v["'+bookKey+'"].collection.rows.length)'),2);
  await page.evaluate(()=>{document.querySelector('#tr-nick').textContent='Nova';});
  await run('ui("toggle").click()');
  await until('ui("cl-stats").textContent.includes("Coleção")&&!ui("cl-list").textContent.includes("Barboach")');
  await until('chrome.storage.local.get("rotom:collection:v1:Nova").then(v=>!!v["rotom:collection:v1:Nova"]?.farm)');
  assert.equal(await run('chrome.storage.local.get("rotom:collection:v1:Nova").then(v=>v["rotom:collection:v1:Nova"].collection)'),undefined);
  assert.ok(!await page.evaluate(()=>window.changedGame));
  assert.deepEqual(errors,[]);assert.deepEqual(messages,[]);
  console.log('OK: farm, Gemas, boards, collection, plans, switch, RMT/Depot protection, 320/1280 px, no traffic');
 }finally{await ctx.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
