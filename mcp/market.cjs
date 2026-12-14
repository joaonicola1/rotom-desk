'use strict';

const G = require('../extension/src/guide/engine');
const U = require('../extension/src/guide/upgrades');
const V = require('../extension/src/guide/valuation');
const Gems = require('../hubzy/gems');
const { estimate, find, matrix, stats, validIVs } = require('./combat.cjs');
const { SourceError } = require('./source.cjs');

const minute = 60_000;
const iso = n => Number.isSafeInteger(n) && n > 0 && n < 8.64e15 ? new Date(n).toISOString() : null;
const price = r => r.lastPrice ?? r.price;
const safeName = v => typeof v === 'string' && v.length <= 100 ? v.trim() : '';
const positive = n => Number.isFinite(n) && n > 0;
const validTime = (n, now, width) => !!iso(n) && n <= now && now - n < width;
const countBy = (rows, kind, currency) => rows.filter(r => r.kind === kind && r.currency === currency).length;

function status(s) {
  const summarize = (rows, field) => {
    const counts = {};
    for (const currency of ['Coins', 'Gemas']) {
      counts[currency] = {};
      for (const kind of ['pokemon', 'item']) {
        const latest = rows.reduce((max, r) => r.kind === kind && r.currency === currency && r[field] <= s.readAt
          ? Math.max(max, r[field]) : max, 0);
        counts[currency][kind] = { quantidade: countBy(rows, kind, currency), maisRecente: iso(latest) };
      }
    }
    return counts;
  };
  return {
    lidoEm: iso(s.readAt), coletaHabilitada: s.enabled === true, historicoHabilitado: s.historyEnabled === true,
    atualizacao: iso(s.collectedAt), atualizacaoVendas: iso(s.historyAt),
    coletaRecente: s.enabled && validTime(s.collectedAt, s.readAt, 2 * minute),
    falhasHistorico: s.gaps ?? null, registrosAusentes: s.missing ?? null,
    ofertas: summarize(s.offers, 'lastSeenAt'), vendas: summarize(s.sales, 'at'),
    aviso: 'Cache local parcial. A coleta habilitada não garante que o jogo esteja conectado. Horários em UTC.'
  };
}

function matches(r, args, unit) {
  const p = r.pokemon;
  if (r.currency !== args.moeda || r.kind !== args.tipo || !positive(unit) || (args.teto != null && unit > args.teto)) return false;
  const name = G.normalize(safeName(G.label(r)));
  if (!name || (args.nome && name !== G.normalize(args.nome))) return false;
  if (args.tipo === 'item') return true;
  return (!args.nivelMin || p.level >= args.nivelMin)
    && (!args.nivelMax || (positive(p.level) && p.level <= args.nivelMax))
    && (!args.ivMin || p.ivTotal >= args.ivMin) && (!args.notaMin || p.note >= args.notaMin)
    && (!args.potencia || p.power === args.potencia)
    && (args.shiny == null || p.shiny === args.shiny);
}

function candidates(s, args) {
  const sales = U.indexSales(s.sales, s.readAt, args.minutos * minute);
  const list = [];
  for (const r of s.offers) {
    // A newer item page, even an empty one, supersedes the old listing.
    // Keep explicit ID lookups available for auditing the observation.
    if (!args.anuncio && Gems.isItem(r) && s.gemReads?.[r.itemId] > r.lastSeenAt) continue;
    if (!matches(r, args, price(r)) || !Number.isSafeInteger(price(r))
        || !/^\d{1,24}$/.test(r.listingId) || (args.anuncio && args.anuncio !== String(r.listingId))
        || !validTime(r.lastSeenAt, s.readAt, args.minutos * minute) || r.own || r.auction
        || r.retainedUntil > s.readAt
        || !['aberto','desconhecido'].includes(G.normalize(r.observedState || 'aberto'))) continue;
    const later = U.laterSale(r, sales);
    if (!later || args.incluirVendasCompativeis) list.push({ row: r, later });
  }
  return list;
}

function traits(r) {
  if (r.kind === 'item') return { nome: safeName(r.itemName), quantidade: r.quantityKnown === false ? null : r.quantity ?? null };
  const p = r.pokemon;
  return {
    nome: safeName(p.species), nivel: p.level ?? null, potencia: p.power ?? null, nota: p.note ?? null,
    qualidade: p.quality ?? null, iv: p.ivTotal ?? null, shiny: p.shiny ?? null, refino: p.refinement ?? null,
    zMove: p.zMove ?? null, area: p.aoeTm ?? p.tmAoe ?? null,
    ivs: validIVs(p) ? Object.fromEntries(stats.map(k => [k, p.individualIVs[k]])) : null,
    poderEstimado: estimate(p)
  };
}

function card(row, later) {
  return {
    anuncio: String(row.listingId), ...traits(row), precoUnitario: price(row),
    observadoEm: iso(row.lastSeenAt), vendaCompativelPosterior: iso(later)
  };
}

function page(items, args) {
  const end = args.inicio + args.limite;
  return { total: items.length, proximoInicio: end < items.length ? end : null, resultados: items.slice(args.inicio, end) };
}

function context(s, args) {
  return {
    moeda: args.moeda, lidoEm: iso(s.readAt), ultimaColeta: iso(s.collectedAt),
    coletaRecente: s.enabled && validTime(s.collectedAt, s.readAt, 2 * minute),
    ultimaColetaVendas: iso(s.historyAt), janelaMinutos: args.minutos,
    aviso: 'Observações locais, disponibilidade não confirmada. Uma venda compatível é indício. Poder estimado sem passivas nem penalidades, nulo quando faltam dados.'
  };
}

function offers(s, args) {
  const results = candidates(s, args).map(({ row, later }) => card(row, later));
  const sort = {
    preco: (a,b) => a.precoUnitario - b.precoUnitario,
    recente: (a,b) => b.observadoEm.localeCompare(a.observadoEm),
    pvp: (a,b) => (b.poderEstimado?.pvp || 0) - (a.poderEstimado?.pvp || 0),
    nivel: (a,b) => b.nivel - a.nivel
  };
  results.sort((a,b) => sort[args.ordem](a,b) || sort.preco(a,b) || a.anuncio.localeCompare(b.anuncio));
  return { ...context(s, args), ...page(results, args) };
}

function sales(s, args) {
  const rows = s.sales.filter(r => validTime(r.at, s.readAt, args.dias * 24 * U.TTL)
    && matches(r, args, r.unitPrice) && positive(r.gross) && positive(r.quantity)).sort((a,b) => b.at - a.at);
  const units = rows.reduce((n,r) => n + r.quantity, 0);
  const gross = rows.reduce((n,r) => n + r.gross, 0);
  const result = page(rows, args);
  return {
    ...result, moeda: args.moeda, dias: args.dias, quantidade: units,
    mediaPorUnidade: units ? gross / units : null, ultimaColetaVendas: iso(s.historyAt),
    desde: iso(rows.at(-1)?.at), ate: iso(rows[0]?.at),
    aviso: 'Amostra local de vendas, possivelmente incompleta. A média pondera a quantidade.',
    resultados: result.resultados.map(r => ({
      ...traits(r), quantidade: r.quantity, precoUnitario: r.unitPrice, total: r.gross, vendidoEm: iso(r.at)
    }))
  };
}

function gemResale(s, args) {
  const pages = Gems.snapshot(s.offers, s.gemReads);
  const { market } = Gems.scan(pages, s.sales, null, {
    now: s.readAt, balance: args.saldo, min: args.retornoMin
  });
  const rows = market.filter(x => /^\d{1,24}$/.test(x.id) && safeName(x.name)
    && (!args.nome || G.normalize(x.name) === G.normalize(args.nome)));
  const selected = page(rows.filter(x => args.incluirDescartes || !x.why), args);
  return {
    ...selected, moeda: 'Gemas', lidoEm: iso(s.readAt), retornoMin: args.retornoMin,
    itensObservados: rows.length, itensRecentes: rows.filter(x => validTime(x.at, s.readAt, 15 * minute)).length,
    coletaHabilitada: !!s.enabled, historicoHabilitado: !!s.historyEnabled,
    aviso: 'Simulação local. Saldo informado e histórico parcial. Confira titularidade, quantidade e preço no RMT. O cálculo só exclui anúncios próprios identificados na coleta pública.',
    resultados: selected.resultados.map(({ id, name, at, unit, q, cost, breakEven, why, h }) => ({
      anuncio: String(id), nome: safeName(name), observadoEm: iso(at), motivoDescarte: why || null,
      unidades: q, precoUnitario: unit, custoLote: cost, equilibrioUnitario: breakEven,
      estimativa: h ? {
        saidaUnitaria: h.exit, tetoUnitario: h.ceiling, comissao: h.fee, liquido: h.liquid,
        lucro: h.profit, retornoPct: Math.round(h.roi * 10000) / 100, confianca: h.confidence,
        giro: h.liquidity, vendas24h: h.daily, unidades24h: h.volume, vendas14d: h.count, mediana: h.mid
      } : null
    }))
  };
}

function upgrades(s, options) {
  const args = { ...options, tipo: 'pokemon', moeda: 'Coins' };
  const team = U.lineup(args.equipe.map(t => ({ name: t.nome, level: t.nivel })), find);
  const slots = args.vagas?.map(G.normalize) ?? null;
  if (slots?.some(n => !team.some(x => G.normalize(x.name) === n))) throw new SourceError('Vaga fora da equipe.');
  const rows = candidates(s, args).map(x => x.row);
  const report = U.scan({
    rows, team, find, matrix, level: args.nivelTreinador, balance: args.saldo, now: s.readAt,
    windowMs: args.minutos * minute, perListing: true,
    settings: { ...U.defaults, slots, limit: args.teto, minLevel: args.nivelMin, minIV: args.ivMin, note: args.notaMin }
  });
  if (report.warning) throw new SourceError(report.warning);
  const results = page(report.results, args);
  return {
    ...results, ...context(s, args), especies: new Set(report.results.map(x => x.name)).size,
    atual: { ataque: report.current.attack.length, defesa: report.current.safe.length },
    resultados: results.resultados.map(x => {
      const q = { ...x.p, name: x.name, kind: 'pokemon' };
      const ref = V.evaluate(q, s.sales, [], s.readAt).Coins;
      return {
        ...card({ listingId: x.listingId, kind: 'pokemon', pokemon: x.p, price: x.price, lastSeenAt: x.at }, null),
        sai: x.out.name, alcance: x.reach, saldoDepois: x.left, ataque: x.after.attack.length,
        defesa: x.after.safe.length, ganhaAtaque: x.plus, ganhaDefesa: x.safe, perdeAtaque: x.minus,
        perdeDefesa: x.unsafe, vendasComparaveis: ref.count, precoReferencia: ref.prices?.[1] ?? null
      };
    })
  };
}

module.exports = { offers, sales, upgrades, status, gemResale };
