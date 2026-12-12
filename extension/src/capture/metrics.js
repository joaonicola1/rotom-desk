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
    if (!session.paused && session.visible) next.activeMs += elapsed;
    for (const name of BALLS) {
      const difference = current[name] - session.lastStock[name];
      if (difference < 0) next.consumed[name] += -difference;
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

  function isSession(value) {
    return Boolean(value && Number.isFinite(value.startedAt) && Number.isFinite(value.lastAt)
      && stockSnapshot(value.lastStock) && stockSnapshot(value.initial)
      && BALLS.every(name => Number.isFinite(value.consumed?.[name])
        && Number.isFinite(value.replenished?.[name])
        && Number.isFinite(value.unattributedNet?.[name])));
  }

  return { BALLS, MAX_CONTIGUOUS_GAP_MS, parseCount, stockSnapshot, start, observe,
    setPaused, activeMs, ratePerHour, runwayMinutes, isSession };
})();

if (typeof module !== 'undefined') module.exports = ShinyMetrics;
