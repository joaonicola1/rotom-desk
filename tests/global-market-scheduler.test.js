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
      const probe=rotate(previous,task,state);
      assert.equal(probe.page,0);
      assert.equal(probe.resumeTask,task);
      assert.equal(rotate(probe,task,state),task);
      probes.push(probe.currency);
      previous=task;
    }
    return probes;
  };
  assert.deepEqual(run(null),['gold','orb','gold','orb','gold','orb']);
  assert.deepEqual(run('Gemas'),['orb','orb','gold','orb','orb','gold']);
  assert.deepEqual(run('Coins'),['gold','gold','orb','gold','gold','orb']);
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
