'use strict';
// Run inside test_sniper's isolated profile, before creating any order.
const assert=require('node:assert/strict');
module.exports=async({page,run,until,click,open,shot,calls,row})=>{
  const setup=async()=>{
    await run('__FeiraLabGlobalCollector.status=()=>({enabled:true,history:{enabled:true}});ui("home").click();ui("go-resale").click()');
    await until(()=>run('!!ui("hv-toggle")&&!ui("hv-toggle").disabled'));
  };
  await setup();
  await run('ui("hv-toggle").click()');
  assert.equal(await run('RotomRadar.priority()'),false);
  await click('#hv-toggle');
  await until(()=>run('RotomRadar.priority()&&!RotomRadar.armed()'));
  await page.reload();await open();await setup();
  await until(()=>run('RotomRadar.priority()&&!RotomRadar.armed()'));
  const observe=(n,manual=false)=>run(`(()=>{
    const a={...${JSON.stringify(row)},lastSeenAt:Date.now(),observedState:'retido',retainedUntil:Date.now()+45000};
    a.pokemon={...a.pokemon,extrasKnown:true,attributesComplete:true};
    __FeiraLabGlobalCollector.recentRows=async()=>[a];
    __FeiraLabGlobalCollector.exportHistoryRows=async()=>Array.from({length:${n}},(_,i)=>({...a,saleId:String(i+1),
      unitPrice:40000000,at:Date.now()-(i+1)*120000}));
    window.dispatchEvent(new CustomEvent('feira-lab:bridge-status',{detail:JSON.stringify({state:'waiting'})}));
    RotomRadar.observe([a],{currency:'Coins',manual:${manual},page:0});
  })()`);
  await observe(9,true);
  assert.doesNotMatch(await run('ui("hv-now").textContent'),/Dragonite/);
  await observe(3);
  await until(()=>run('ui("hv-study").textContent.includes("Dragonite")'));
  assert.doesNotMatch(await run('ui("hv-history").textContent'),/Dragonite/);
  await observe(9);
  await until(()=>run('ui("hv-history").textContent.includes("Dragonite")&&ui("pi-mini").textContent.includes("Revenda")'));
  assert.match(await run('ui("hv-now").textContent'),/15\.900\.000 Coins estimados.*Retido até/s);
  await observe(9);
  await page.setViewportSize({width:320,height:760});
  await page.waitForTimeout(120);
  assert.equal(await run('ui("hv-history").childElementCount'),1);
  assert.ok(await run('ui("high-value").scrollWidth<=ui("high-value").clientWidth+1'));
  await shot('high-value-compact');
  await page.setViewportSize({width:1240,height:890});
  await click('#hv-toggle');
  await until(()=>run('!RotomRadar.priority()&&!ui("hv-now").textContent'));
  assert.deepEqual(await calls(),[]);
  await page.reload();await open();
  console.log('Revenda OK: isolated toggle, reload, retention, study, net profit, no game actions.');
};
