'use strict';

const PvpMetrics = (() => {
  const DAY = 86400000;
  const SAMPLE_INTERVAL = 5 * 60000;
  const WINDOW_TOLERANCE = 20 * 60000;
  const STALE = 10 * 60000;
  const SAO_PAULO_OFFSET = 3 * 3600000;
  const HISTORY_RETENTION = 7 * DAY;

  function parseInteger(value) {
    const text = String(value ?? '').trim().replace(/\s*PR$/i, '').trim();
    if (!/^-?\d+(?:[.,\s]\d{3})*º?$/.test(text)) return null;
    const parsed = Number(text.replace(/[^\d-]/g, ''));
    return Number.isSafeInteger(parsed) ? parsed : null;
  }

  function monthEndFor(year, month) {
    const last = new Date(Date.UTC(year, month + 1, 0));
    const daysBackToSaturday = (last.getUTCDay() + 1) % 7;
    const saturday = last.getUTCDate() - daysBackToSaturday;
    return Date.UTC(year, month, saturday, 23, 59, 59, 999) + SAO_PAULO_OFFSET;
  }

  // PvP monthly points close at 23:59 BRT on the last Saturday.
  function seasonEnd(now) {
    const local = new Date(now - SAO_PAULO_OFFSET);
    const year = local.getUTCFullYear();
    const month = local.getUTCMonth();
    const end = monthEndFor(year, month);
    return now <= end ? end : monthEndFor(year, month + 1);
  }

  function weekStart(now) {
    const local = new Date(now - SAO_PAULO_OFFSET);
    return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(),
      local.getUTCDate() - local.getUTCDay()) + SAO_PAULO_OFFSET;
  }

  function monthOf(now) {
    return new Date(seasonEnd(now)-SAO_PAULO_OFFSET).toISOString().slice(0,7);
  }

  // Start at the last successful page. A page with no paid slots can be past the cutoff.
  function nextPage(search, {page, size, total, highest}) {
    if (total < 2000 || size <= 0 || search.seen.size >= 8) return null;
    const first = Math.floor(1999 / size);
    search.high = Math.min(search.high, Math.ceil(total / size)-1);
    search.low = Math.max(first,search.low);
    if (highest > 0 && highest < 2000) {
      search.low = Math.max(search.low,page+Math.ceil((2000-highest)/size));
    } else if (page > first) {
      search.high = Math.min(search.high,page-1);
    }
    if (search.low > search.high) return null;
    const target = search.backtrack || !highest
      ? Math.floor((search.low+search.high)/2) : search.low;
    if (!highest) search.backtrack = true;
    for (let i=0; i<=search.high-search.low; i++) {
      for (const n of [target-i,target+i]) {
        if (n>=search.low && n<=search.high && !search.seen.has(n)) return n;
      }
    }
    return null;
  }

  function cleanSamples(series, now) {
    if (!Array.isArray(series)) return [];
    return series.filter(sample => Number.isSafeInteger(sample?.value)
      && Number.isFinite(sample?.at) && sample.at <= now && sample.at >= now - 7 * DAY)
      .sort((a, b) => a.at - b.at);
  }

  function record(series, value, now) {
    if (!Number.isSafeInteger(value) || !Number.isFinite(now)) return cleanSamples(series, now);
    const samples = cleanSamples(series, now);
    const latest = samples.at(-1);
    if (!latest || now - (latest.firstAt ?? latest.at) >= SAMPLE_INTERVAL) return [...samples, { value, at: now }];

    const firstAt = latest.firstAt ?? latest.at;
    return [...samples.slice(0, -1), { value, at: now, firstAt }];
  }

  function nearest(series, target) {
    return series.reduce((best, sample) => (
      !best || Math.abs(sample.at - target) < Math.abs(best.at - target) ? sample : best
    ), null);
  }

  function deltaAtWindow(series, now, windowMs) {
    const latest = series.at(-1);
    const target = now - windowMs;
    const old = nearest(series, target);
    if (!latest || now - latest.at > WINDOW_TOLERANCE || !old
      || Math.abs(old.at - target) > WINDOW_TOLERANCE) return null;
    return { value: latest.value - old.value, fromAt: old.at, toAt: latest.at };
  }

  function calculate(history, now, end) {
    const playerSeries = cleanSamples(history.player, now);
    const cutoffSeries = cleanSamples(history.cutoff, now);
    const player = playerSeries.at(-1) ?? null;
    const cutoff = cutoffSeries.at(-1) ?? null;
    const daysLeft = Math.max(0, (end - now) / DAY);
    const playerDelta = deltaAtWindow(playerSeries, now, DAY);
    const cutoffDelta = deltaAtWindow(cutoffSeries, now, DAY);
    const initial = playerSeries[0];
    const firstCutoff = cutoffSeries[0];
    const sessionGain = player && initial && player.at > initial.at
      ? player.value - initial.value : null;
    const cutoffGain = cutoff && firstCutoff && cutoff.at > firstCutoff.at
      ? cutoff.value - firstCutoff.value : null;
    const fresh = Boolean(player && cutoff
      && now - player.at <= STALE && now - cutoff.at <= STALE);
    const gap = fresh ? Math.max(0, cutoff.value + 1 - player.value) : null;
    const basePerDay = gap !== null && daysLeft > 0 ? Math.ceil(gap / daysLeft) : null;
    const cutoffRisePerDay = cutoffDelta ? Math.max(0, cutoffDelta.value) : null;
    const projectedPerDay = gap !== null && daysLeft > 0 && cutoffRisePerDay !== null
      ? Math.max(0, Math.ceil((cutoff.value + 1 - player.value) / daysLeft + cutoffRisePerDay)) : null;
    return { player, cutoff, player24h: playerDelta?.value ?? null,
      cutoff24h: cutoffDelta?.value ?? null, playerWindow: playerDelta,
      cutoffWindow: cutoffDelta, sessionGain, cutoffGain, basePerDay,
      projectedPerDay, cutoffRisePerDay, gap, daysLeft, fresh };
  }

  // Pair the two scores before calculating rates. Both use the same elapsed
  // calendar time, including time offline. Never bridge two monthly seasons.
  function forecast(history, now, end=seasonEnd(now), windowDays=7) {
    const current=monthOf(now);
    const series=key=>cleanSamples(history[key],now)
      .filter(x=>x.at>=now-windowDays*DAY && monthOf(x.at)===current);
    const player=series('player'), cutoff=series('cutoff');
    const pairs=[];
    // Match backwards so the most recent sample wins if two are close together.
    let i=player.length-1, j=cutoff.length-1;
    while(i>=0&&j>=0){
      const a=player[i],b=cutoff[j];
      if(a.at-b.at>SAMPLE_INTERVAL){i--;continue;}
      if(b.at-a.at>SAMPLE_INTERVAL){j--;continue;}
      pairs.push({at:Math.max(a.at,b.at),earliest:Math.min(a.at,b.at),you:a.value,cut:b.value});
      i--;j--;
    }
    const last=pairs[0],first=pairs.at(-1);
    if(!last||now-last.earliest>STALE||last.you!==player.at(-1)?.value||
        last.cut!==cutoff.at(-1)?.value||last.cut<=0||end<=now)return {state:'stale'};
    const span=last.at-first.at;
    if(pairs.length<3||span<DAY/4)return {state:'short',span,count:pairs.length};
    const gapMs=pairs.slice(1).reduce((max,p,k)=>Math.max(max,pairs[k].at-p.at),0);
    const playerRate=(last.you-first.you)*DAY/span;
    const cutoffRate=(last.cut-first.cut)*DAY/span;
    const rise=Math.max(0,cutoffRate);
    const relative=playerRate-rise;
    const gap=last.cut+1-last.you;
    const days=(end-now)/DAY;
    const target=Math.max(0,Math.ceil(rise+gap/days));
    const eta=gap<=0?0:relative>0?gap*DAY/relative:null;
    const margin=relative*days-gap;
    const state=gap<=0?(margin>=0?'ahead':'risk'):
      relative<=0?'stall':eta<=end-now?'onTime':'late';
    return {state,span,count:pairs.length,gapMs,weak:span<DAY||gapMs>6*3600000||pairs.length<12,
      playerRate,cutoffRate,rise,relative,target,eta,days,margin,
      shortfall:Math.max(0,Math.ceil(target-playerRate)),
      at:state==='onTime'?now+eta:null,
      riskAt:state==='risk'?now+gap*DAY/relative:null,
      projectedPlayer:Math.floor(last.you+days*playerRate),
      projectedCut:Math.ceil(last.cut+days*rise)};
  }


  function normalizeMatches(matches) {
    if (!Array.isArray(matches)) return [];
    return matches.map(match => ({
      at: Number.isFinite(match?.at) ? match.at
        : Number.isFinite(match?.em) ? match.em : Date.parse(match?.em),
      win: match?.venci ?? match?.win,
      delta: Number.isSafeInteger(match?.delta) ? match.delta : parseInteger(match?.delta)
    })).filter(match => Number.isFinite(match.at) && typeof match.win === 'boolean'
      && Number.isSafeInteger(match.delta))
      .sort((a, b) => a.at - b.at);
  }

  function summarizeMatches(matches) {
    if (!matches.length) return null;
    const times = matches.map(match => match.at);
    const firstMatch = Math.min(...times);
    const lastMatch = Math.max(...times);
    const wins = matches.filter(match => match.win).length;
    const pr = matches.reduce((total, match) => total + match.delta, 0);
    return {
      count: matches.length, wins, losses: matches.length - wins, pr, firstMatch, lastMatch,
      minutes: matches.length > 1 ? Math.round((lastMatch - firstMatch) / 60000) : null
    };
  }

  function normalizeGap(gap) {
    if (Number.isFinite(gap)) return { from: gap, to: gap };
    if (Number.isFinite(gap?.from) && Number.isFinite(gap?.to)) return { from: gap.from, to: gap.to };
    return null;
  }

  function mergeMatches(history, incoming, now) {
    const threshold = now - HISTORY_RETENTION;
    const previous = normalizeMatches(history?.matches).filter(match => match.at >= threshold);
    const recent = normalizeMatches(incoming).filter(match => match.at >= threshold && match.at <= now);
    const known = new Map(previous.map(match => [match.at, match]));
    const oldFetchedAt = Number.isFinite(history?.fetchedAt) ? history.fetchedAt : null;
    const gaps = (Array.isArray(history?.gaps) ? history.gaps : [])
      .map(normalizeGap).filter(Boolean).filter(gap => gap.to >= threshold);

    // Gaps describe missed polling coverage, not inactivity between matches.
    if (oldFetchedAt !== null && (now - oldFetchedAt > 10 * 60000
      || (recent.length >= 20 && recent[0].at > oldFetchedAt))) {
      gaps.push({ from: oldFetchedAt, to: now });
    }
    for (const match of recent) known.set(match.at, match);
    const matches = [...known.values()].sort((a, b) => a.at - b.at);
    const coverageFrom = Number.isFinite(history?.coverageFrom)
      ? history.coverageFrom : now;
    return {
      matches,
      gaps,
      coverageFrom,
      fetchedAt: now
    };
  }

  function summarizeWindow(history, now, windowMs) {
    const from = now - windowMs;
    const all = normalizeMatches(history?.matches);
    const matches = all.filter(match => match.at >= from && match.at <= now);
    const coverageFrom = Number.isFinite(history?.coverageFrom)
      ? history.coverageFrom : all[0]?.at ?? null;
    const gapList = (Array.isArray(history?.gaps) ? history.gaps : [])
      .map(normalizeGap).filter(Boolean);
    const uncovered = !history?.fetchedAt || now-history.fetchedAt > 10*60000 || coverageFrom === null || coverageFrom > from
      || gapList.some(gap => gap.to > from && gap.from < now);
    const coveredFrom = coverageFrom === null ? now : Math.max(from, coverageFrom);
    const end = Math.min(now,history?.fetchedAt ?? coveredFrom);
    const missing = gapList.reduce((sum,g) => sum + Math.max(0, Math.min(end,g.to)-Math.max(coveredFrom,g.from)),0);
    const coveredMs = Math.max(0, end - coveredFrom - missing);
    const wins = matches.filter(match => match.win).length;
    return {
      from, to: now, count: matches.length, wins, losses: matches.length - wins,
      pr: matches.reduce((total, match) => total + match.delta, 0),
      partial: uncovered, coveredMs, matches
    };
  }

  return { DAY, SAMPLE_INTERVAL, WINDOW_TOLERANCE, STALE, SAO_PAULO_OFFSET,
    HISTORY_RETENTION, monthOf, nextPage, parseInteger, monthEndFor, seasonEnd, weekStart, record, nearest,
    calculate, forecast, normalizeMatches, summarizeMatches, mergeMatches, summarizeWindow };
})();

if (typeof module !== 'undefined') module.exports = PvpMetrics;
