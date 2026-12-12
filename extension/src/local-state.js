'use strict';

globalThis.__FeiraLabLocalState = (() => {
  function latestUndoableManual(state) {
    const event = [...(state.events || [])].reverse().find(item =>
      item.type === 'virtual-buy-simulation' && !item.listingId);
    if (!event) return null;
    const position = (state.positions || []).find(item => item.id === event.id);
    return position && position.status === 'simulated-open' && !position.listingId
      ? { event, position } : null;
  }

  function undoLatestManualScenario(state, positionId) {
    const latest = latestUndoableManual(state);
    if (!latest || latest.position.id !== positionId) return false;
    state.virtualCoins += latest.position.purchasePrice + latest.position.pensionPaid;
    state.positions = state.positions.filter(item => item.id !== positionId);
    state.events = state.events.filter(item => item.id !== positionId);
    return true;
  }

  function observationRows(state, formatTime) {
    const rows = [['tipo', 'horario_brt', 'id_anuncio', 'especie_forma', 'preco_coins', 'detalhe',
      'primeira_observacao_brt', 'ultima_observacao_brt', 'leituras', 'refresh_confirmados',
      'ultima_leitura', 'nivel', 'potencia', 'iv_total', 'nota', 'qualidade', 'precos_alterados']];
    for (const seen of Object.values(state.sightings || {})) {
      rows.push(['observacao', formatTime(seen.lastSeenAt), seen.listingId, seen.species, seen.price,
        seen.retainedUntil ? `retido_ate:${seen.retainedUntil}` : '', formatTime(seen.firstSeenAt),
        formatTime(seen.lastSeenAt), seen.seenCount, seen.refreshConfirmedCount || 0,
        seen.lastReadType || 'leitura passiva', seen.level, seen.power, seen.iv, seen.note,
        seen.quality, JSON.stringify(seen.priceChanges || [])]);
    }
    for (const item of state.events || []) {
      rows.push([item.type, formatTime(item.at), item.listingId || '', item.species || '',
        item.purchasePrice ?? item.salePrice ?? item.price ?? '', item.status || '', '', '', '', '', '',
        '', '', '', '', '', '']);
    }
    return rows;
  }

  function priceChangeHistory(record) {
    if (Array.isArray(record?.priceChanges) && record.priceChanges.length) return record.priceChanges;
    const first = Number(record?.firstPrice);
    const last = Number(record?.lastPrice ?? record?.price);
    if (!Number.isFinite(first) || !Number.isFinite(last) || first === last) return [];
    return [{ from: first, to: last,
      observedBetween: [record?.firstSeenAt || null, record?.lastSeenAt || null],
      source: 'diferença confirmada entre primeira e última observação; horário exato da mudança desconhecido' }];
  }

  return { latestUndoableManual, undoLatestManualScenario, observationRows, priceChangeHistory };
})();

if (typeof module !== 'undefined') module.exports = globalThis.__FeiraLabLocalState;
