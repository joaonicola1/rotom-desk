'use strict';

const ShinyMetrics = (() => {
  const BALLS = ['Ultra', 'Beast'];
  const MAX_CONTIGUOUS_GAP_MS = 15000;

  function parseCount(value) {
    const text = String(value ?? '').trim();
    if (!/^\d+(?:[.,\s]\d{3})*$/.test(text)) return null;
    const count = Number(text.replace(/\D/g, ''));
    return Number.isSafeInteger(count) ? count : null;
  }

  function stockSnapshot(stock) {
    if (!stock || !BALLS.every(name => Number.isSafeInteger(stock[name]) && stock[name] >= 0)) return null;
    return Object.fromEntries(BALLS.map(name => [name, stock[name]]));
  }

  function start(now, stock, visible = true) {
    const initial = stockSnapshot(stock);
    if (!initial || !Number.isFinite(now)) return null;
    return {
      startedAt: now,
      lastAt: now,
      lastStock: initial,
      initial,
      consumed: Object.fromEntries(BALLS.map(name => [name, 0])),
      replenished: Object.fromEntries(BALLS.map(name => [name, 0])),
      unattributedNet: Object.fromEntries(BALLS.map(name => [name, 0])),
      activeMs: 0,
      buckets: [],
      paused: false,
      visible: Boolean(visible),
      gaps: 0,
      lastGapMs: 0
    };
  }

  function observe(session, stock, now, visible = true) {
    const current = stockSnapshot(stock);
    if (!session || !current || !Number.isFinite(now) || now < session.lastAt) return session;
    const next = {
      ...session,
      lastStock: current,
      consumed: { ...session.consumed },
      replenished: { ...session.replenished },
      unattributedNet: { ...session.unattributedNet },
      lastAt: now,
      visible: Boolean(visible)
    };
    const elapsed = now - session.lastAt;
    if (elapsed > MAX_CONTIGUOUS_GAP_MS) {
      next.gaps += 1;
      next.lastGapMs = elapsed;
      for (const name of BALLS) next.unattributedNet[name] += current[name] - session.lastStock[name];
      return next;
    }
    // A stock delta has to use the same period as the time denominator.
    if (session.paused || !session.visible) {
      for (const name of BALLS) next.unattributedNet[name] += current[name] - session.lastStock[name];
      return next;
    }
    next.activeMs += elapsed;
    const minute = Math.floor(now / 60000);
    const buckets = (session.buckets || []).filter(b => b.minute > minute-60 && b.minute<=minute);
    let bin = buckets.at(-1);
    if (bin?.minute===minute) bin = {...buckets.pop()};
    else bin = {minute, ms:0, Ultra:0, Beast:0};
    bin.ms += elapsed;
    next.buckets = [...buckets,bin];
    for (const name of BALLS) {
      const difference = current[name] - session.lastStock[name];
      if (difference < 0) {
        next.consumed[name] -= difference;
        bin[name] -= difference;
      }
      if (difference > 0) next.replenished[name] += difference;
    }
    return next;
  }

  function setPaused(session, paused, now) {
    if (!session) return null;
    const next = { ...session, paused: Boolean(paused), lastAt: now };
    return next;
  }

  function activeMs(session, now) {
    if (!session) return 0;
    const trailing = !session.paused && session.visible
      && now >= session.lastAt && now - session.lastAt <= MAX_CONTIGUOUS_GAP_MS
      ? now - session.lastAt : 0;
    return session.activeMs + trailing;
  }

  function ratePerHour(session, ball, now) {
    const hours = activeMs(session, now) / 3600000;
    return session && hours > 0 ? session.consumed[ball] / hours : null;
  }

  function runwayMinutes(stock, hourlyRate) {
    if (!Number.isFinite(stock) || !Number.isFinite(hourlyRate) || hourlyRate <= 0) return null;
    return stock / hourlyRate * 60;
  }

  function forecast(session, name, stock, now, period, hours) {
    if (!session || !BALLS.includes(name) || !Number.isSafeInteger(stock) || stock<0 ||
      ![0,15,60].includes(period) || ![1,2,4,8,10,12,24].includes(hours)) return null;
    const minute = Math.floor(now / 60000);
    let ms = session.activeMs, used = session.consumed[name];
    if (period) {
      ms = used = 0;
      for (const b of session.buckets || []) {
        if (b.minute <= minute-period || b.minute>minute) continue;
        ms += b.ms;
        used += b[name];
      }
    }
    const ready = ms>=180000 && used>0 && !session.paused && session.visible &&
      now>=session.lastAt && now-session.lastAt<=MAX_CONTIGUOUS_GAP_MS;
    const rate = ready ? used*3600000/ms : null;
    const minutes = runwayMinutes(stock,rate);
    return {ms,used,rate,minutes,needed:ready ? Math.max(0,Math.ceil(rate*hours)-stock) : null,
      until:ready ? now+Math.round(minutes*60000) : null};
  }

  function isSession(value) {
    return Boolean(value && Number.isFinite(value.startedAt) && Number.isFinite(value.lastAt)
      && Number.isFinite(value.activeMs) && value.activeMs>=0
      && (!value.buckets || (Array.isArray(value.buckets) && value.buckets.every(b =>
        Number.isInteger(b?.minute) && Number.isFinite(b.ms) && b.ms>=0 && stockSnapshot(b))))
      && stockSnapshot(value.lastStock) && stockSnapshot(value.initial)
      && BALLS.every(name => Number.isFinite(value.consumed?.[name])
        && Number.isFinite(value.replenished?.[name])
        && Number.isFinite(value.unattributedNet?.[name])));
  }

  return { BALLS, MAX_CONTIGUOUS_GAP_MS, parseCount, stockSnapshot, start, observe,
    setPaused, activeMs, ratePerHour, runwayMinutes, forecast, isSession };
})();

if (typeof module !== 'undefined') module.exports = ShinyMetrics;
