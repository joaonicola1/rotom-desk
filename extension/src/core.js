'use strict';

globalThis.__FeiraLabCore = (() => {
  const DAY = 86400000;
  const COMMISSION = 0.15;
  const PAID_DAYS_DEFAULT = 3;
  const DAILY_PENSION = 100000;
  const ROI_TARGET = 0.15;
  const HOLD_MS = 120000;
  const DRAW_MS = 3000;
  const MIN_SPECIES_SALES = 30;
  const MIN_NEIGHBORS = 10;
  const MAX_NEIGHBORS = 20;
  const MAX_DATA_AGE = 7 * DAY;

  function quantile(values, q) {
    if (!values.length) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const index = (sorted.length - 1) * q;
    const lower = Math.floor(index);
    const upper = Math.ceil(index);
    return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower);
  }

  function buildIndex(sales) {
    const bySpecies = new Map();
    for (const row of sales || []) {
      if (!row || row.currency && row.currency !== 'Coins') continue;
      if (!bySpecies.has(row.species)) bySpecies.set(row.species, []);
      bySpecies.get(row.species).push(row);
    }
    for (const records of bySpecies.values()) records.sort((a, b) => a.at - b.at);
    return bySpecies;
  }

  function featureVector(model, query) {
    const speciesIndex = model.species.indexOf(query.species);
    if (speciesIndex < 0) return null;
    const vector = new Array(model.species.length + 5).fill(0);
    vector[speciesIndex] = 1;
    vector.splice(model.species.length, 5, Math.log1p(query.level), query.note,
      query.iv, query.power, query.quality);
    return vector;
  }

  function predictQuantile(model, query) {
    const x = featureVector(model, query);
    if (!x) return null;
    let value = model.baseline;
    for (const tree of model.trees) {
      let index = 0;
      while (!tree[index].leaf) {
        const node = tree[index];
        index = x[node.f] <= node.t ? node.l : node.r;
      }
      value += tree[index].v;
    }
    const predicted = Math.expm1(value);
    return Number.isFinite(predicted) && predicted >= 0 ? predicted : null;
  }

  function validQuery(query) {
    return Boolean(query && typeof query.species === 'string' && query.species.trim()
      && Number.isFinite(query.level) && query.level >= 1
      && Number.isFinite(query.note) && query.note >= 0
      && Number.isFinite(query.iv) && query.iv >= 6 && query.iv <= 192
      && Number.isFinite(query.power) && query.power >= 1 && query.power <= 5
      && Number.isFinite(query.quality) && query.quality > 0);
  }

  function similarRows(rows, query) {
    const levelTolerance = Math.max(10, query.level * 0.25);
    const found = rows.filter(row => !row.shiny && row.power === query.power
      && Math.abs(row.level - query.level) <= levelTolerance
      && Math.abs(row.note - query.note) <= 0.100000001
      && Math.abs(row.quality - query.quality) <= 0.100000001
      && Math.abs(row.iv - query.iv) <= 20);
    const distance = row => Math.abs(row.level - query.level) / levelTolerance
      + Math.abs(row.note - query.note) / .1
      + Math.abs(row.quality - query.quality) / .1
      + Math.abs(row.iv - query.iv) / 20;
    return found.sort((a, b) => distance(a) - distance(b) || b.at - a.at).slice(0, MAX_NEIGHBORS);
  }

  function similarVisibleOffers(offers, query) {
    return (offers || []).filter(offer => offer.listingId !== query.listingId
      && offer.currency === 'Coins' && offer.species === query.species
      && offer.power === query.power && offer.extraKnown === true
      && offer.zMove !== true && offer.aoeTm !== true && !(offer.refinement > 0)
      && !offer.shiny && validQuery(offer)
      && Math.abs(offer.level - query.level) <= Math.max(10, query.level * .25)
      && Math.abs(offer.note - query.note) <= .100000001
      && Math.abs(offer.quality - query.quality) <= .100000001
      && Math.abs(offer.iv - query.iv) <= 20);
  }

  function confidenceFor({ count, spreadRatio, concentrationWarning, ageMs }) {
    let level = count >= 20 && spreadRatio <= 1.75 ? 2
      : count >= 15 && spreadRatio <= 2.5 ? 1 : 0;
    if (spreadRatio > 3 || concentrationWarning || ageMs > DAY) level = Math.max(0, level - 1);
    // The export has no Z-Move/TM AoE columns; its unknown extra mix always caps certainty.
    level = Math.min(level, 1);
    return ['baixa', 'moderada', 'boa'][level];
  }

  function evaluate(query, context) {
    const { index, model, offers = [], now = Date.now() } = context;
    const reasons = [];
    if (!query || query.currency !== 'Coins') reasons.push('A simulação aceita somente Coins.');
    if (query?.shiny) reasons.push('Shiny é negociado em Gemas e não existe amostra de Coins compatível.');
    if (query?.zMove || query?.aoeTm || Number(query?.refinement) > 0) {
      reasons.push('Z-Move, TM AoE e refino extra não estão separados no histórico; sem sinal.');
    }
    if (query?.extraKnown !== true) reasons.push('Confirme/observe que Z-Move, TM AoE e refino estão ausentes.');
    if (!validQuery(query)) reasons.push('Faltam atributos válidos (espécie/forma, nível, potência, IV total, nota ou qualidade).');
    if (!Number.isFinite(query?.purchasePrice) || query.purchasePrice <= 0) reasons.push('Informe um custo de compra em Coins maior que zero.');
    if (!Number.isInteger(query?.days) || query.days < 1 || query.days > 30) reasons.push('A pensão simulada exige de 1 a 30 dias pagos.');
    const speciesRows = validQuery(query) ? (index.get(query.species) || []) : [];
    if (speciesRows.length < MIN_SPECIES_SALES) reasons.push(`Só ${speciesRows.length} vendas da forma nesta base; mínimo ${MIN_SPECIES_SALES}.`);
    const dataAge = now - model.trainingMaxAt;
    if (dataAge < -60000 || dataAge > MAX_DATA_AGE) reasons.push('A base passou do prazo de 7 dias ou tem data inválida; treine com nova exportação.');
    const neighbors = validQuery(query) ? similarRows(speciesRows, query) : [];
    if (neighbors.length < MIN_NEIGHBORS) reasons.push(`Há ${neighbors.length} comparáveis próximos; mínimo ${MIN_NEIGHBORS}.`);

    const counts = model.speciesCounts || {};
    const speciesMarket = model.marketStats?.[query?.species] || null;
    const modelP25Weighted = validQuery(query) ? predictQuantile(model.quantiles.p25BuyerBalanced, query) : null;
    const modelP25Raw = validQuery(query) ? predictQuantile(model.quantiles.p25Raw, query) : null;
    const modelP50Weighted = validQuery(query) ? predictQuantile(model.quantiles.p50BuyerBalanced, query) : null;
    const compPrices = neighbors.map(row => row.price);
    const compP25 = quantile(compPrices, .25);
    const median = quantile(compPrices, .5);
    const p75 = quantile(compPrices, .75);
    const spreadRatio = compP25 > 0 ? p75 / compP25 : Infinity;
    const visible = similarVisibleOffers(offers, query);
    const cheapestVisibleAsk = visible.length ? Math.min(...visible.map(offer => offer.price)) : null;
    const modelFloor = [modelP25Weighted, modelP25Raw].filter(Number.isFinite).length
      ? Math.min(modelP25Weighted, modelP25Raw) : null;
    let conservative = Number.isFinite(compP25) && Number.isFinite(modelFloor)
      ? Math.min(compP25, modelFloor) : null;
    let askCapApplied = false;
    if (Number.isFinite(conservative) && Number.isFinite(cheapestVisibleAsk)
      && cheapestVisibleAsk < conservative) {
      conservative = cheapestVisibleAsk;
      askCapApplied = true;
    }
    const days = Math.min(30, Math.max(1, Number(query?.days) || PAID_DAYS_DEFAULT));
    const pension = days * DAILY_PENSION;
    const roiTarget = [0.05, 0.10, 0.15, 0.20].includes(Number(query?.roiTarget))
      ? Number(query.roiTarget) : ROI_TARGET;
    const maxBuy = Number.isFinite(conservative)
      ? Math.floor((1 - COMMISSION) * conservative / (1 + roiTarget) - pension) : null;
    const purchasePrice = Number.isFinite(query?.purchasePrice) ? query.purchasePrice : null;
    const net = Number.isFinite(conservative) && purchasePrice !== null
      ? (1 - COMMISSION) * conservative - purchasePrice - pension : null;
    const concentrationWarning = Boolean(speciesMarket?.concentrationWarning);
    const confidence = neighbors.length >= MIN_NEIGHBORS && Number.isFinite(spreadRatio)
      ? confidenceFor({ count: neighbors.length, spreadRatio, concentrationWarning, ageMs: dataAge }) : 'sem sinal';
    const valid = reasons.length === 0 && Number.isFinite(conservative);
    return {
      valid, reasons, sampleSales: speciesRows.length, n: neighbors.length,
      neighbors: neighbors.map(row => ({ at: row.at, price: row.price, level: row.level,
        iv: row.iv, power: row.power, note: row.note, quality: row.quality })),
      compP25, median, p75, spreadRatio,
      modelP25Weighted, modelP25Raw, modelFloor, modelP50Weighted,
      conservativePrice: conservative, maxBuy, purchasePrice, projectedNet: net,
      purchaseTargetNet: Number.isFinite(maxBuy) && Number.isFinite(conservative)
        ? (1 - COMMISSION) * conservative - maxBuy - pension : null,
      visibleComparableCount: visible.length, cheapestVisibleAsk, askCapApplied,
      concentration: speciesMarket, concentrationWarning, confidence, roiTarget,
      latestSaleAt: neighbors.length ? Math.max(...neighbors.map(row => row.at)) : null,
      dataAgeMs: dataAge, hiddenExtrasInHistory: true,
    };
  }

  function maxBuyFormula(resale, days = PAID_DAYS_DEFAULT, roiTarget = ROI_TARGET) {
    const roi = [0.05, 0.10, 0.15, 0.20].includes(Number(roiTarget)) ? Number(roiTarget) : ROI_TARGET;
    return Math.floor(.85 * resale / (1 + roi) - DAILY_PENSION * days);
  }

  function netFormula(resale, buy, days = PAID_DAYS_DEFAULT) {
    return .85 * resale - buy - days * DAILY_PENSION;
  }

  return { DAY, COMMISSION, PAID_DAYS_DEFAULT, DAILY_PENSION, ROI_TARGET,
    HOLD_MS, DRAW_MS, MIN_SPECIES_SALES, MIN_NEIGHBORS, MAX_NEIGHBORS, MAX_DATA_AGE,
    quantile, buildIndex, featureVector, predictQuantile, validQuery, similarRows,
    similarVisibleOffers, confidenceFor, evaluate, maxBuyFormula, netFormula };
})();

if (typeof module !== 'undefined') module.exports = globalThis.__FeiraLabCore;
