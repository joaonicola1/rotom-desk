'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../extension/src/pvp/metrics.js');

test('monthly deadline is the last Saturday at 23:59 BRT', () => {
  const decemberEnd = Date.UTC(2026, 11, 27, 2, 59, 59, 999);
  assert.equal(M.seasonEnd(Date.UTC(2026, 11, 11, 12)), decemberEnd);
  assert.equal(M.seasonEnd(decemberEnd + 1), Date.UTC(2027, 0, 31, 2, 59, 59, 999));
});

test('weekly Tracker archive starts on Sunday at 00:00 BRT', () => {
  const sundayStart = Date.UTC(2026, 11, 6, 3);
  assert.equal(M.weekStart(Date.UTC(2026, 11, 11, 12)), sundayStart);
  assert.equal(M.weekStart(sundayStart - 1), Date.UTC(2026, 10, 29, 3));
});

test('parses rankings and computes net PR against the monthly cutoff', () => {
  assert.equal(M.parseInteger('17.560º'), 17560);
  assert.equal(M.parseInteger('1.561 PR'), 1561);
  const now = Date.UTC(2026, 11, 11, 12);
  const history = {
    player: [{ value: 1200, at: now - M.DAY }, { value: 1360, at: now }],
    cutoff: [{ value: 1550, at: now - M.DAY }, { value: 1600, at: now }]
  };
  const data = M.calculate(history, now, now + 10 * M.DAY);
  assert.equal(data.player24h, 160);
  assert.equal(data.cutoff24h, 50);
  assert.equal(data.gap, 241);
  assert.equal(data.basePerDay, 25);
  assert.equal(data.projectedPerDay, 75);
  assert.equal(data.fresh, true);
});

test('samples persist and coalesce rapid changes without inflating windows', () => {
  const t0 = Date.UTC(2026, 11, 11, 12);
  let samples = M.record([], 100, t0);
  samples = M.record(samples, 110, t0 + 60000);
  assert.equal(samples.length, 1);
  assert.equal(samples[0].value, 110);
  assert.equal(samples[0].firstAt, t0);
  samples = M.record(samples, 120, t0 + M.SAMPLE_INTERVAL + 60000 + 1);
  assert.equal(samples.length, 2);
});

test('merges Tracker rows by timestamp and marks limited history partial', () => {
  const now = Date.UTC(2026, 11, 11, 12);
  const matches = Array.from({ length: 20 }, (_, i) => ({
    em: new Date(now - i * 60000).toISOString(), venci: i % 2 === 0, delta: i % 2 ? -9 : 9
  }));
  const saved = M.mergeMatches(null, matches, now);
  const merged = M.mergeMatches(saved, matches, now + 1000);
  assert.equal(saved.matches.length, 20);
  assert.equal(merged.matches.length, 20);
  assert.equal(M.summarizeMatches(merged.matches).count, 20);
  const window = M.summarizeWindow(merged, now, M.DAY);
  assert.equal(window.count, 20);
  assert.equal(window.partial, true);
  assert.equal(window.coveredMs, 0);
});

test('flags missing intervals between successive Tracker snapshots', () => {
  const now = Date.UTC(2026, 11, 11, 12);
  const prior = M.mergeMatches(null, [
    { em: new Date(now - 12 * 60000).toISOString(), venci: true, delta: 9 }
  ], now - 120000);
  const next = M.mergeMatches(prior, [
    { em: new Date(now).toISOString(), venci: true, delta: 9 }
  ], now + 10 * 60000);
  assert.equal(next.gaps.length, 1);
  assert.equal(M.summarizeWindow(next, now, M.DAY).partial, true);
});

test('the game month changes at the season boundary, including New Year',()=>{
  const end=Date.UTC(2026,11,27,3);
  assert.equal(M.monthOf(end-1),'2026-12');
  assert.equal(M.monthOf(end),'2027-01');
});
test('coalesced valid responses renew age, stale readings suspend projections',()=>{
  const t=Date.now(), player=M.record(M.record([],80,t-30000),80,t);
  assert.equal(player.length,1);
  assert.equal(player[0].at,t);
  const old=M.calculate({player,cutoff:[{at:t-M.STALE-1,value:90}]},t,t+M.DAY);
  assert.equal(old.gap,null);
  assert.equal(old.projectedPerDay,null);
  assert.equal(old.basePerDay,null);
});
test('cutoff search skips ineligible players and corrects a stale page hint',()=>{
  const q={low:0,high:500,seen:new Set()};
  function step(page,highest,total=5000) {
    q.seen.add(page);
    return M.nextPage(q,{page,size:100,total,highest});
  }
  assert.equal(step(19,1820),21);
  assert.equal(step(23,0),21);
  assert.equal(step(21,1990),22);
  assert.equal(step(22,0),null);
  assert.equal(step(0,100,123),null);
});
test('a full Tracker response without overlap and a stale tail both signal partial windows',()=>{
  const t=Date.now(), history={coverageFrom:t-2*M.DAY,fetchedAt:t-60000,matches:[]};
  const rows=Array.from({length:20},(_,i)=>({at:t-i*1000,delta:5,win:true}));
  const fresh=M.mergeMatches(history,rows,t);
  assert.equal(M.summarizeWindow(fresh,t,M.DAY).partial,true);
  assert.equal(M.summarizeWindow(history,t+M.STALE,M.DAY).partial,true);
  assert.equal(M.summarizeWindow(fresh,t,M.DAY).coveredMs,M.DAY-60000);
});
