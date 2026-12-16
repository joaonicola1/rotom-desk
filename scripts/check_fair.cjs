'use strict';
// Reuse the offline arena and restock in test_sniper. Only the fixture has
// an RMT button here. No Hubzy profile, live requests or game account.
const assert=require('node:assert/strict');
module.exports=async({page,run,until,click,open,shot,calls,row})=>{
  const key='rotom:fair:coins:v1:Teste';
  const read=()=>run('chrome.storage.local.get("'+key+'").then(d=>d["'+key+'"])');
  async function draw(id){
    await page.evaluate(id=>{
      document.getElementById('smk')?.remove();
      document.body.insertAdjacentHTML('beforeend','<div class="smk" id="smk"><section class="smk-janela pedindo" data-id="'+id+'">'+
        '<b class="smk-merc-nome">Metal Stone</b><span class="smk-merc-preco"><span class="cm-preco"><span class="mk-moeda">23.999</span></span></span>'+
        '<span class="smk-merc-pedido">Seu pedido: 2 de 2</span><span class="smk-quem-n"><b>3</b> jogadores na disputa</span>'+
        '<div class="smk-nicks"><span class="smk-nick eu" data-nick="teste"><span class="smk-nick-txt">Teste</span>'+
        '<span class="smk-nick-qtd"></span></span></div><div class="smk-res" role="status"></div></section></div>');
    },id);
  }
  async function result(won){
    await page.evaluate(won=>{
      const el=document.querySelector('#smk section'),box=el.querySelector('.smk-res');
      el.className='smk-janela acabou';
      box.className='smk-res '+(won?'ganhou':'perdeu');
      if(won){
        el.querySelector('.eu').classList.add('levou');
        el.querySelector('.smk-nick-qtd').textContent='×2';
        box.innerHTML='<span><b>Você levou!</b> Já está com você: Metal Stone ×2</span>';
      }else box.innerHTML='<span>Não foi desta vez: outro jogador levou no sorteio. <small>Você não pagou nada.</small></span>';
    },won);
  }
  const mon={...row,price:1000000,pokemon:{...row.pokemon,speciesId:149,extrasKnown:true,attributesComplete:true}};
  const item={kind:'item',currency:'Coins',itemName:'Leaf Stone',itemId:49,listingId:'200',price:10000,
    observedState:'aberto',quantityKnown:true,quantity:7};
  async function setup(){
    await until(()=>run('!!RotomBuyer.snapshot().session?.locked'));
    await run('__FeiraLabGlobalCollector.status=()=>({enabled:true,history:{enabled:true}});ui("home").click();ui("go-fair").click()');
    await page.evaluate(()=>{
      const market=document.querySelector('[data-modal=community]'),old=market.onclick;
      market.onclick=()=>{
        old();
        const $=s=>document.querySelector(s);
        const input=$('#cm-busca'),before=input.oninput;
        input.oninput=()=>{
          before();
          const price=$('.cm-preco');
          if(price)price.title='1.000.000';
          $('.dlg-custo-num').textContent='1.000.000';
          $('.fim b').textContent='67.000.000';
        };
        const poke=$('[data-tipo=pokemon]'),list=$('#cm-lista');
        const items=document.createElement('button');
        items.className='cm-filtro';items.dataset.tipo='item';items.textContent='Items';poke.after(items);
        poke.onclick=()=>{items.classList.remove('on');poke.classList.add('on');};
        items.onclick=()=>setTimeout(()=>{
          poke.classList.remove('on');items.classList.add('on');
          list.className='cm-lista-itens';
          list.innerHTML='<button class="cmi-linha" data-item="49"><span class="cmi-nome"><b>Leaf Stone</b></span></button>';
          $('.cmi-linha').onclick=()=>{
            $('.cmi-linha').classList.add('on');
            list.insertAdjacentHTML('beforeend','<aside class="cmi-painel aberto"><div class="cmp-tit"><b>Leaf Stone</b></div>'+
              '<div class="cmp-switch" data-moeda="gold"><button class="on" data-swmoeda="gold">Coins</button></div>'+
              '<div class="cmv-linha"><span class="cmv-quem">Outro<i>7 d</i></span><span class="cmv-qtd">7× unidades</span>'+
              '<span class="cmv-preco"><span class="cm-preco"><span class="mk-moeda">10.000</span></span></span>'+
              '<button class="cmv-comprar" data-anuncio="200">Comprar</button></div></aside>');
            const metal=window.lotMode;
            if(metal){
              for(const el of list.querySelectorAll('.cmp-tit b,.cmi-nome b'))el.textContent='Metal Stone';
              $('.cmv-qtd').textContent='2× unidades';
              $('.cm-preco .mk-moeda').textContent='23.999';
              $('.cmv-comprar').dataset.anuncio=metal.id;
            }
            $('.cmv-comprar').onclick=()=>{
              window.calls.push('lot');
              const sheet=document.createElement('div');
              sheet.className='cm-folha';
              sheet.innerHTML='<div class="cm-folha-corpo"><span class="dlg-ator-nome">Leaf Stone</span>'+
                '<div class="dlg-vendedor"><b>Outro</b></div><div id="cm-qtd-host">'+
                '<input id="qtd-barra" type="range" min="1" max="7" value="1"><input id="qtd-num" type="number" min="1" max="7" value="1"></div>'+
                '<div class="dlg-custo"><img class="dlg-custo-moeda ouro"><span class="dlg-custo-num">70.000</span>'+
                '<div class="saldo"><span>68.000.000</span></div><div class="fim"><b>67.930.000</b></div></div>'+
                '<button id="cm-confirmar">Comprar</button></div>';
              $('#modal').append(sheet);
              $('#qtd-num').oninput=e=>{$('#qtd-barra').value=e.target.value;};
              $('#cm-confirmar').onclick=()=>{window.calls.push('item:'+$('#qtd-num').value);sheet.remove();};
              if(metal){
                sheet.querySelector('.dlg-ator-nome').textContent='Metal Stone';
                $('#qtd-num').max=$('#qtd-barra').max='2';
                const update=e=>{
                  $('#qtd-barra').value=e.target.value;
                  const cost=Number(e.target.value)*23999+(metal.drift?1:0);
                  sheet.querySelector('.dlg-custo-num').textContent=cost.toLocaleString('pt-BR');
                  sheet.querySelector('.fim b').textContent=(68000000-cost).toLocaleString('pt-BR');
                };
                update({target:$('#qtd-num')});
                $('#qtd-num').oninput=metal.changeOnly?null:update;
                $('#qtd-num').onchange=update;
                if(!metal.noClose){
                  const close=document.createElement('button');
                  close.className='cm-fechar';close.textContent='×';
                  close.onclick=()=>{window.calls.push('dismiss');sheet.remove();};
                  sheet.prepend(close);
                }
              }
            };
          };
          if(window.lotMode)$('.cmi-nome b').textContent='Metal Stone';
        },window.itemDelay||0);
      };
    });
  }
  const observe=(r,manual=false)=>run(`(async()=>{
    const a={...${JSON.stringify(r)},lastSeenAt:Date.now()};
    await chrome.storage.local.set({['feira-lab:global:v1:listing:'+a.listingId]:a});
    __FeiraLabGlobalCollector.recentRows=async()=>[a];
    __FeiraLabGlobalCollector.exportHistoryRows=async()=>Array.from({length:9},(_,i)=>({...a,saleId:String(i+1),
      unitPrice:a.price*2,at:Date.now()-(i+1)*120000}));
    RotomRadar.observe([a],{currency:a.currency,manual:${manual},page:0});
  })()`);
  await setup();
  await until(()=>run('!!ui("fr-ack")'));
  await observe(mon);assert.equal(await read(),undefined);
  await run('ui("fr-plan").value="2";ui("fr-kind").value="all";ui("fr-kind").dispatchEvent(new Event("change"));ui("fr-ack").click();ui("fr-arm").click()');
  assert.equal(await read(),undefined);
  await run('ui("fr-ack").checked=false');
  await click('#fr-ack');
  await shot('fair-approval');
  await click('#fr-arm');
  await until(()=>run('!!ui("fr-stop")'));
  assert.equal((await read()).budget,5000000);
  assert.equal((await read()).kind,'all');
  await page.setViewportSize({width:320,height:760});
  assert.ok(await run('ui("fair-real").scrollWidth<=ui("fair-real").clientWidth+1'));
  await shot('fair-320');
  await run('ui("fr-stats").parentElement.open=true');
  assert.match(await run('ui("fr-stats").textContent'),/Resumos .*menor preço/);
  assert.ok(await run('ui("fair-real").scrollWidth<=ui("fair-real").clientWidth+1'));
  await shot('fair-stats-320');
  await page.setViewportSize({width:1240,height:890});
  await run('ui("close").click()');
  await observe({...mon,currency:'Gemas'});await observe({...mon,price:1000001});await observe(mon,true);
  assert.deepEqual(await calls(),[]);
  // Restock is busy just once. No second market page should be necessary.
  await run(`const exclusive=RotomBuyer.exclusive;
    RotomBuyer.exclusive=async()=>{RotomBuyer.exclusive=exclusive;};`);
  await observe(mon);
  await until(async()=>(await read())?.orders[0]?.status==='sent');
  assert.deepEqual(await calls(),['market','ficha','review','confirmed']);
  await run('ui("toggle").click()');
  await until(()=>run('ui("fr-stats")?.textContent.includes("Retomados para conferência 1")'));
  assert.match(await run('ui("fr-stats").textContent'),/outra compra 1/);
  await page.reload();await open();await setup();
  await until(()=>run('ui("fair-real").textContent.includes("4.000.000 Coins")'));
  await observe(mon);assert.deepEqual(await calls(),[]);
  await page.evaluate(()=>{window.itemDelay=250;});
  const release=Date.now()+3900;
  await observe({...item,retainedUntil:release});
  await until(()=>run('ui("fr-live").textContent.includes("1 com margem na fila")'));
  assert.equal((await read()).orders.length,1);
  assert.deepEqual(await calls(),[]);
  await until(async()=>(await calls()).includes('market'));
  assert.deepEqual(await calls(),['market']);
  assert.equal((await read()).orders.length,1);
  await until(async()=>(await read())?.orders[1]?.status==='sent');
  const heldOrder=(await read()).orders[1];
  assert.ok(heldOrder.openedAt<release&&heldOrder.at>=release&&heldOrder.sentAt>=heldOrder.at);
  assert.deepEqual(await calls(),['market','lot','item:7']);
  await page.evaluate(()=>document.body.insertAdjacentHTML('beforeend',
    '<aside id="cm-sorteio" data-anuncio="200">Sorteio · Você entrou · 4 participantes · Vencedor: Teste</aside>'));
  await until(()=>run('ui("fr-proof").textContent.includes("Vitória")'));
  assert.match(await run('ui("fr-proof").textContent'),/4 participantes · Entrega pendente/);
  await page.evaluate(()=>document.querySelector('#cm-sorteio').textContent='Entrega confirmada');
  await until(()=>run('ui("fr-proof").textContent.includes("Entrega confirmada")'));
  await until(()=>run('ui("fair-real").textContent.includes("3.930.000 Coins")'));
  await shot('fair-live');
  const metal={...item,itemName:'Metal Stone',price:23999,quantity:2,listingId:'301'};
  await page.evaluate(()=>{window.lotMode={id:'301',drift:true};});
  await observe(metal);
  await until(async()=>['skipped','blocked'].includes((await read())?.orders[2]?.status));
  const declined=await read();
  assert.equal(declined.orders[2].status,'skipped');
  assert.equal(declined.orders[2].reason,'Total divergente');
  assert.equal(declined.enabled,true);
  await until(()=>run('document.querySelector("#modal").classList.contains("hidden")'));
  assert.deepEqual(await calls(),['market','lot','item:7','market','lot','dismiss']);
  assert.ok(await run('ui("fair-real").textContent.includes("3.930.000 Coins")'));
  await page.reload();await open();await setup();
  await until(()=>run('!!ui("fr-stop")'));
  await observe(metal);
  await page.evaluate(()=>{window.lotMode={id:'302',changeOnly:true};});
  await observe({...metal,listingId:'302'});
  await until(async()=>(await read())?.orders[3]?.status==='sent');
  assert.deepEqual(await calls(),['market','lot','item:2']);
  await until(()=>run('ui("fair-real").textContent.includes("3.882.002 Coins")'));
  await shot('fair-continued');
  await draw('303');await result(false);
  await page.evaluate(()=>document.body.insertAdjacentHTML('beforeend',
    '<aside class="toast" data-anuncio="302">Sorteio · Vencedor: Alguem</aside>'));
  await page.waitForTimeout(330);
  assert.equal((await read()).orders[3].outcome,undefined);
  await draw('302');
  await until(()=>run('ui("fr-proof").textContent.includes("3 participantes")'));
  await page.evaluate(()=>document.querySelector('#smk .mk-moeda').textContent='24.000');
  await result(false);
  await page.waitForTimeout(330);
  assert.equal((await read()).orders[3].outcome,undefined);
  await page.evaluate(()=>document.querySelector('#smk .mk-moeda').textContent='23.999');
  await until(async()=>(await read()).orders[3].outcome==='lost');
  await until(()=>run('ui("fair-real").textContent.includes("Restam 3.930.000 Coins")'));
  await observe({...metal,listingId:'302'});
  assert.deepEqual(await calls(),['market','lot','item:2']);
  await page.reload();await open();await setup();
  await until(()=>run('ui("fair-real").textContent.includes("Restam 3.930.000 Coins")'));
  await observe({...metal,listingId:'302'});
  assert.deepEqual(await calls(),[]);
  await page.evaluate(()=>{window.lotMode={id:'304',changeOnly:true};});
  await observe({...metal,listingId:'304'});
  await until(async()=>(await read())?.orders[4]?.status==='sent');
  await draw('304');await result(true);
  await until(async()=>(await read()).orders[4].outcome==='delivered');
  await until(()=>run('ui("fair-real").textContent.includes("Entregas confirmadas · 47.998 Coins")'));
  assert.ok(await run('ui("fair-real").textContent.includes("Restam 3.882.002 Coins")'));
  await shot('fair-results');
  // A pre-update order remains reserved across reloads. A script cannot
  // declare a loss. Only the review controls can settle the old order.
  const review='.fr-review[data-order="101"]';
  await until(()=>run(`!!ui("fair-real").querySelector('${review}')`),14500);
  await click(review+' summary');
  await run(`{
    const el=ui('fair-real').querySelector('${review}'),input=el.querySelector('[value=lost]');
    input.checked=true;input.dispatchEvent(new Event('change',{bubbles:true}));el.querySelector('button').click();
    input.checked=false;
  }`);
  assert.equal((await read()).orders[0].outcome,undefined);
  await click(review+' input[value=lost]');
  await until(()=>run('ui("fair-real").textContent.includes("Libera 1.000.000 Coins")'));
  await shot('fair-review');
  await click(review+' button');
  await until(async()=>(await read()).orders[0].source==='review');
  assert.equal((await read()).orders[0].outcome,'lost');
  await until(()=>run('ui("fair-real").textContent.includes("Restam 4.882.002 Coins")'));
  assert.deepEqual(await calls(),['market','lot','item:2']);
  await click('#fr-stop');
  await until(async()=>(await read())?.enabled===false);
  await page.reload();await open();await setup();
  await until(()=>run('!!ui("fr-arm")'));
  await observe({...item,listingId:'201'});
  assert.deepEqual(await calls(),[]);
  assert.equal((await read()).orders.length,5);
  assert.equal((await read()).orders[3].outcome,'lost');
  assert.equal((await read()).orders[4].outcome,'delivered');
  // A changed total stops the new isolated test and leaves a diagnostic.
  await run('ui("fr-kind").value="item";ui("fr-kind").dispatchEvent(new Event("change"))');
  await click('#fr-ack');await click('#fr-arm');
  await until(()=>run('!!ui("fr-stop")'));
  await page.evaluate(()=>{
    document.addEventListener('click',e=>{
      if(e.target.closest('.cmv-comprar'))document.querySelector('.cm-folha .dlg-custo-num').textContent='75.000';
    });
  });
  await observe(item);
  await until(async()=>(await read())?.orders[0]?.status==='blocked');
  assert.equal((await read()).orders[0].reason,'Total divergente');
  assert.equal((await read()).enabled,false);
  assert.equal((await read()).previous.length,5);
  assert.deepEqual(await calls(),['market','lot']);
  // A missing cancel button is not evidence that the dialog was dismissed.
  async function freshWallet(){
    await page.reload();await open();await setup();
    await until(()=>run('!!ui("fr-arm")'));
    await run('ui("fr-plan").value="2";ui("fr-kind").value="all";ui("fr-kind").dispatchEvent(new Event("change"))');
    await click('#fr-ack');await click('#fr-arm');
    await until(()=>run('!!ui("fr-stop")'));
  }
  await freshWallet();
  await page.evaluate(()=>{window.lotMode={id:'303',drift:true,noClose:true};});
  await observe({...metal,listingId:'303'});
  await until(async()=>(await read())?.orders[0]?.status==='blocked');
  assert.equal((await read()).enabled,false);
  assert.deepEqual(await calls(),['market','lot']);
  // Lose the result just after a final click. Never classify it as unsent.
  await freshWallet();
  await page.evaluate(()=>{window.lotMode={id:'304'};});
  await run(`const checkout=RotomBuyDOM.checkout;
    RotomBuyDOM.checkout=(...args)=>{
      const confirm=checkout(...args);
      const click=confirm.click.bind(confirm);
      confirm.click=()=>{click();throw Error('lost response');};
      return confirm;
    }`);
  await observe({...metal,listingId:'304'});
  await until(async()=>(await calls()).includes('item:2'));
  await until(()=>run('ui("fair-real").textContent.includes("Ordem interrompida")'));
  assert.equal((await read()).pending,true);
  assert.equal((await read()).enabled,false);
  await page.reload();await open();await setup();
  await until(()=>run('ui("fair-real").textContent.includes("Ordem interrompida")'));
  assert.equal(await run('!!ui("fr-arm")||!!ui("fr-stop")'),false);
  await observe({...metal,listingId:'305'});
  assert.deepEqual(await calls(),[]);
  await page.reload();await open();
  console.log('Fair OK: scope, lots, Pokémon, safe skips, reload, no replay, ambiguous results stay closed.');
};
