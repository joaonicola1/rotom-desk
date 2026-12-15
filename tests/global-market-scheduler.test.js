'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Scheduler = require('../extension/src/global-market-scheduler.js');

test('full market cycle visits Coins, Gemas, item catalog/items, then starts Coins again', () => {
  const goldEnd = Scheduler.afterPokemonPages('gold');
  assert.deepEqual(goldEnd, { kind: 'pokemon-page', currency: 'orb', page: 0 });
  const gemsEnd = Scheduler.afterPokemonPages('orb');
  assert.deepEqual(gemsEnd, { kind: 'items-catalog' });
  const itemQueueExhausted = Scheduler.afterItems();
  assert.deepEqual(itemQueueExhausted, { kind: 'pokemon-page', currency: 'gold', page: 0 });
});

test('recent page probes keep the scan moving and revisit Coins during long Gemas sweeps', () => {
  assert.deepEqual(Scheduler.continuePokemonPages('gold', 10), {
    kind: 'pokemon-page', currency: 'gold', page: 0, resumePage: 10, refreshPage: true,
  });
  assert.deepEqual(Scheduler.continuePokemonPages('orb', 10), {
    kind: 'pokemon-page', currency: 'gold', page: 0, resumePage: 10, resumeGems: true,
  });
});

test('dual sniper rotates fresh pages, preserves queued work and weights only the authorized currency',()=>{
  const radar={priority:()=>true,gems:()=>true,armed:()=>false};
  const run=currency=>{
    const rotate=Scheduler.sniperRotation(),probes=[];
    const state={...radar,armed:()=>!!currency,orderCurrency:()=>currency};
    let previous={kind:'items-catalog'};
    for(let page=1;page<=6;page++){
      const task={kind:'pokemon-page',page,currency:'gold'};
      let probe=rotate(previous,task,state);
      for(let n=0;n<(currency?3:2);n++){
        assert.equal(probe.page,0);
        assert.equal(probe.resumeTask,task);
        probes.push(probe.currency);
        probe=rotate(probe,probe.resumeTask,state);
      }
      assert.equal(probe,task);
      probes.push('scan');
      previous=task;
    }
    return probes;
  };
  const cycle=steps=>Array(6).fill(steps).flat();
  assert.deepEqual(run(null),cycle(['gold','orb','scan']));
  assert.deepEqual(run('Gemas'),cycle(['orb','gold','orb','scan']));
  assert.deepEqual(run('Coins'),cycle(['gold','orb','gold','scan']));
  const task={kind:'item-page',currency:'orb',itemId:4},rotate=Scheduler.sniperRotation();
  assert.equal(rotate(null,task,null),task);
  const first=Scheduler.firstPokemonPage();
  assert.equal(rotate(task,first,radar),first);
  assert.equal(rotate(first,task,radar),task);
  assert.equal(rotate(task,task,radar).currency,'orb');
  assert.equal(rotate(null,task,{...radar,orderCurrency:()=> 'Gemas',armed:()=>true}).currency,'orb');
  const legacy={...radar,gems:()=>false};
  assert.equal(rotate(task,task,legacy),task);
  assert.equal(rotate(task,task,legacy).currency,'gold');
});

test('history, loss of priority and a changed order never nest or drop pending work',()=>{
  const rotate=Scheduler.sniperRotation(),task={kind:'item-page',itemId:4};
  const radar={priority:()=>true,gems:()=>true,armed:()=>true,orderCurrency:()=> 'Gemas'};
  const a=rotate(null,task,radar),b=rotate(a,task,radar);
  assert.equal(rotate({kind:'history-page',resumeTask:b},b,radar),b);
  assert.equal(rotate(b,task,{...radar,armed:()=>false}).resumeTask,task);
  assert.equal(rotate(b,task,null),task);
  assert.equal(rotate(a,task,{...radar,gems:()=>false}),task);
});

test('480 simulated slots keep history and the catalog moving during dual monitoring',()=>{
  for(const armed of [true,false]){
    const rotate=Scheduler.sniperRotation();
    const state={priority:()=>true,gems:()=>true,armed:()=>armed,orderCurrency:()=> 'Gemas'};
    const pages={orb:[],gold:[],catalog:[],history:[]};
    let next={kind:'item-page',itemId:1},turn=0,id=1;
    for(let i=0;i<480;i++){
      const done=next;
      pages[done.probe?done.currency:done.kind==='history-page'?'history':'catalog'].push(i);
      if(done.kind==='item-page')assert.equal(done.itemId,id++);
      next=rotate(done,done.resumeTask||{kind:'item-page',itemId:id},state);
      if(done.kind!=='history-page'&&++turn===7){
        turn=0;
        next={kind:'history-page',resumeTask:next};
      }
    }
    const maxGap=k=>Math.max(...pages[k].slice(1).map((n,i)=>n-pages[k][i]));
    assert.equal(pages.history.length,60);
    assert.equal(pages.catalog.length,armed?105:140);
    assert.equal(pages.orb.length,armed?210:140);
    assert.equal(pages.gold.length,armed?105:140);
    assert.equal(maxGap('orb'),armed?3:4);
    assert.equal(maxGap('gold'),armed?5:4);
    assert.ok(maxGap('catalog')<=5);
  }
});
