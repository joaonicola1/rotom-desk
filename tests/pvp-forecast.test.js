'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {forecast,DAY,seasonEnd}=require('../extension/src/pvp/metrics');
const now=Date.parse('2026-12-12T03:00:00-03:00'),end=now+10*DAY;
const samples=(value,gain)=>Array.from({length:25},(_,i)=>({value:value-(24-i)*gain/24,at:now-DAY+i*DAY/24}));
const model=(value=999,gain=240,rise=120)=>({player:samples(value,gain),cutoff:samples(1598,rise)});
test('paired rates project a moving target and a date instead of dividing by raw PR gains',()=>{
  const f=forecast(model(),now,end);
  assert.equal(f.state,'onTime');assert.equal(f.eta,5*DAY);
  assert.equal(f.at,now+5*DAY);assert.equal(f.target,180);
  assert.equal(f.projectedPlayer,3399);assert.equal(f.projectedCut,2798);
  assert.equal(f.weak,false);
});
test('late, stationary, negative and tied trajectories do not imply a prize',()=>{
  const late=forecast(model(999,144),now,end);
  assert.equal(late.state,'late');assert.equal(late.shortfall,36);
  assert.equal(late.at,null);assert.equal(late.eta,25*DAY);
  for(const rate of [120,96,-120]){
    const f=forecast(model(1598,rate),now,end);
    assert.equal(f.state,'stall');assert.equal(f.eta,null);
  }
});
test('advantage can be lost before closing, while a falling cut is held flat',()=>{
  const risk=forecast(model(1719,96),now,end);
  assert.equal(risk.state,'risk');assert.equal(risk.riskAt,now+5*DAY);
  const f=forecast(model(1719,120,-144),now,end);
  assert.equal(f.state,'ahead');assert.equal(f.rise,0);
  assert.equal(f.cutoffRate,-144);assert.equal(f.target,0);
});
test('pauses stale or short estimates and marks sparse projections',()=>{
  const h=model();
  assert.equal(forecast(h,now+20*60000,end).state,'stale');
  assert.equal(forecast(h,now,end,.2).state,'short');
  const thin=s=>s.filter((_,i)=>[0,1,24].includes(i));
  const f=forecast({player:thin(h.player),cutoff:thin(h.cutoff)},now,end);
  assert.equal(f.weak,true);assert.equal(f.gapMs,23*3600000);
  assert.equal(f.playerRate,240);assert.equal(f.cutoffRate,120);
  h.player=h.player.slice(-2);assert.equal(forecast(h,now,end).state,'short');
});
test('does not pair across season boundaries or mismatched recent observations',()=>{
  const h=model();
  h.cutoff.pop();assert.equal(forecast(h,now,end).state,'stale');
  const next=seasonEnd(now)+1;
  const data=[{at:next-DAY,value:555},{at:next-600000,value:555},{at:next,value:10}];
  assert.equal(forecast({player:data,cutoff:data},next).state,'short');
});