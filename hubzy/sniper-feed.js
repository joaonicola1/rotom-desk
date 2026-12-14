'use strict';

// Passive tap on public, individual offers returned by the game's own search.
// No extra requests, cursor updates, aggregate prices or seller information.
globalThis.RotomSniperFeed = msg => {
  if (msg.t !== 'market' || msg.aba !== 'vitrine' || msg.erro || msg.leilao ||
      !Array.isArray(msg.linhas) || msg.linhas.length > 500 ||
      !document.querySelector('#modal:not(.hidden) .modal-caixa[data-modal="community"]')) return [];
  const rows = [], protocol = globalThis.__FeiraLabMarketProtocol;
  for (const r of msg.linhas) {
    if (!r?.ficha || r.leilao || r.ficha.leilao || r.meu || r.proprio ||
        (r.tipo && r.tipo !== 'pokemon')) continue;
    const currency = protocol.currencyLabel(r.moeda ?? r.moedaId ?? msg.moeda ?? msg.moedaId);
    if (currency !== 'Coins' && currency !== 'Gemas') continue;
    const line = protocol.sanitizeLine(r, currency, 'pokemon');
    if (line?.pokemon?.attributesComplete && /^[1-9]\d{0,19}$/.test(line.listingId)) rows.push(line);
  }
  return rows;
};
