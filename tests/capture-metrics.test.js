'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../extension/src/capture/metrics.js');

test('parses grouped stock and rejects ambiguous values', () => {
  assert.equal(M.parseCount('2.850'), 2850);
  assert.equal(M.parseCount('6 462'), 6462);
  assert.equal(M.parseCount('0'), 0);
  assert.equal(M.parseCount('—'), null);
  assert.equal(M.parseCount('2.8'), null);
});

test('records observed drops and increases as separate counters', () => {
  let session = M.start(1000, { Ultra: 100, Beast: 10 }, true);
  session = M.observe(session, { Ultra: 99, Beast: 9 }, 6000, true);
  session = M.observe(session, { Ultra: 80, Beast: 15 }, 11000, true);
  assert.equal(session.consumed.Ultra, 20);
  assert.equal(session.consumed.Beast, 1);
  assert.equal(session.replenished.Ultra, 0);
  assert.equal(session.replenished.Beast, 6);
  assert.equal(M.activeMs(session, 11000), 10000);
});

test('excludes hidden and manual-pause time from the rate basis', () => {
  let session = M.start(0, { Ultra: 40, Beast: 2 }, true);
  session = M.observe(session, { Ultra: 39, Beast: 2 }, 5000, true);
  session = M.setPaused(session, true, 5000);
  session = M.observe(session, { Ultra: 39, Beast: 2 }, 10000, true);
  session = M.setPaused(session, false, 10000);
  session = M.observe(session, { Ultra: 38, Beast: 2 }, 15000, true);
  assert.equal(M.activeMs(session, 15000), 10000);
  assert.equal(session.consumed.Ultra, 2);
});

test('does not assign stock movements across a long reload gap', () => {
  let session = M.start(0, { Ultra: 100, Beast: 20 }, true);
  session = M.observe(session, { Ultra: 70, Beast: 30 }, 20000, true);
  assert.equal(session.gaps, 1);
  assert.equal(session.consumed.Ultra, 0);
  assert.equal(session.replenished.Beast, 0);
  assert.equal(session.unattributedNet.Ultra, -30);
  assert.equal(session.unattributedNet.Beast, 10);
});

test('estimates stock runway from the observed visible-time rate', () => {
  assert.equal(Math.round(M.runwayMinutes(288, 560)), 31);
  assert.equal(M.runwayMinutes(288, 0), null);
  assert.equal(M.isSession(M.start(0, { Ultra: 1, Beast: 0 }, true)), true);
});

test('paused and hidden movement changes stock without inflating the measured rate',()=>{
  let s=M.start(0,{Ultra:500,Beast:6});
  s=M.observe(s,{Ultra:498,Beast:6},5000,false);
  s=M.observe(s,{Ultra:400,Beast:4},10000,true);
  s=M.setPaused(s,true,10000);
  s=M.observe(s,{Ultra:300,Beast:14},15000,true);
  assert.deepEqual(s.consumed,{Ultra:2,Beast:0});
  assert.deepEqual(s.replenished,{Ultra:0,Beast:0});
  assert.deepEqual(s.unattributedNet,{Ultra:-198,Beast:8});
  assert.equal(s.activeMs,5000);
});
test('current stock and recent consumption determine replenishment, not lifetime totals',()=>{
  let s=M.start(0,{Ultra:2000,Beast:10});
  for(let i=1;i<=720;i++){
    const delta=i<=360?2:1;
    s=M.observe(s,{Ultra:s.lastStock.Ultra-delta,Beast:10},i*5000);
  }
  const now=s.lastAt;
  assert.ok(s.buckets.length<=60);
  assert.equal(M.forecast(s,'Ultra',920,now,15,2).rate,720);
  assert.equal(M.forecast(s,'Ultra',920,now,15,2).needed,520);
  assert.equal(M.forecast(s,'Ultra',920,now,0,2).rate,1080);
  assert.equal(M.forecast(s,'Beast',10,now,60,8).needed,null);
  assert.equal(M.forecast(s,'Ultra',920,now+20000,0,2).rate,null);
  assert.equal(M.forecast(s,'Ultra',0,now,0,1).minutes,0);
  assert.equal(M.forecast(s,'Ultra',920,now,15,1).needed,0);
});
test('legacy session resumes without inventing recent history',()=>{
  const s=M.start(0,{Ultra:100,Beast:20});
  delete s.buckets;
  s.activeMs=3600000;
  s.consumed.Ultra=100;
  assert.ok(M.isSession(s));
  assert.equal(M.forecast(s,'Ultra',100,0,0,4).needed,300);
  assert.equal(M.forecast(s,'Ultra',100,0,15,4).rate,null);
  assert.equal(M.forecast({...s,paused:true},'Ultra',100,0,0,4).rate,null);
  assert.equal(M.forecast(s,'Ultra',100,0,0,0),null);
  assert.equal(M.forecast(s,'Ultra',100,0,0,4).until,3600000);
});
