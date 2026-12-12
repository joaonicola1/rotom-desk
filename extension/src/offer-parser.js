'use strict';

globalThis.__FeiraLabOfferParser = (() => {
  function textOf(element) { return String(element?.textContent ?? '').trim(); }
  function attr(element, key) {
    return element?.getAttribute?.(key) ?? element?.[key] ?? null;
  }
  function numericToken(value, label) {
    const text = String(value ?? '').trim();
    const match = text.match(new RegExp('(?:^|\\b)' + label + '\\s*([0-9][0-9.,]*)', 'i'));
    if (!match) return null;
    const token = match[1];
    const normalized = token.includes(',') ? token.replace(/\./g, '').replace(',', '.') : token;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function exactInteger(value) {
    const text = String(value ?? '').trim();
    if (/^\d{1,3}(?:\.\d{3})+$/.test(text)) return Number(text.replace(/\./g, ''));
    if (/^\d+$/.test(text)) return Number(text);
    return null;
  }

  function parsePrice(element) {
    if (!element) return null;
    const title = String(attr(element, 'title') ?? '').trim();
    const exact = exactInteger(title);
    if (exact !== null) return exact;
    const text = textOf(element).replace(/\s/g, '').replace(',', '.');
    const match = text.match(/([0-9]+(?:\.[0-9]+)?)\s*([KMB])/i);
    if (match) {
      const scale = { K: 1e3, M: 1e6, B: 1e9 }[match[2].toUpperCase()];
      const price = Number(match[1]) * scale;
      return Number.isSafeInteger(Math.round(price)) ? Math.round(price) : null;
    }
    const digits = textOf(element).match(/\d[\d.\s]*/)?.[0] ?? '';
    return exactInteger(digits.replace(/[\s]/g, ''));
  }

  function currencyOf(element) {
    if (!element) return 'Unknown';
    if (element.classList?.contains('orb')) return 'Gemas';
    const evidence = [textOf(element), String(attr(element, 'title') ?? '')];
    if (element.querySelector) {
      if (element.querySelector('.mk-moeda')) return 'Coins';
      for (const image of element.querySelectorAll?.('img') ?? []) {
        evidence.push(String(attr(image, 'alt') ?? ''), String(attr(image, 'src') ?? ''));
      }
    }
    const text = evidence.join(' ').toLocaleLowerCase();
    if (/\b(gemas?|orbs?)\b|(?:^|\/)orb(?:s)?\./i.test(text)) return 'Gemas';
    if (/\b(coins?|ouro|gold|moedas?)\b|(?:^|\/)ouro\./i.test(text)) return 'Coins';
    return 'Unknown';
  }

  function parseCard(card, observedAt = Date.now()) {
    if (!card?.classList?.contains('cm-card') || !card.classList.contains('poke')
      || card.classList.contains('cm-card-especie') || card.classList.contains('cm-card-selecao')
      || card.classList.contains('leilao') || card.classList.contains('cm-fechado')) return null;
    const idNode = card.querySelector('.cm-fav[data-fav]');
    const listingId = String(attr(idNode, 'data-fav') ?? idNode?.dataset?.fav ?? '').trim();
    // The current game exposes the advertisement ID on its passive favorite button.
    // Cards without it are not stored under a guessed fingerprint.
    if (!/^\d{1,20}$/.test(listingId)) return null;
    const name = textOf(card.querySelector('.cm-nome-txt'));
    const level = numericToken(textOf(card.querySelector('.cm-sub')), '(?:nível|nivel|nv)');
    const power = numericToken(textOf(card.querySelector('.cm-pot')), 'p');
    const iv = numericToken(textOf(card.querySelector('.pk-selo-iv')), 'iv');
    const note = numericToken(textOf(card.querySelector('.pk-selo-n')), 'n');
    const quality = numericToken(textOf(card.querySelector('.pk-selo-q')), 'q');
    const noteGlitch = card.querySelector('.pk-selo-glitch') !== null;
    const priceNode = card.querySelector('.cm-rodape .cm-preco');
    const currency = currencyOf(priceNode);
    const price = parsePrice(priceNode);
    const shiny = card.classList.contains('shiny') || card.querySelector('.cm-selo-shiny') !== null;
    const tmNode = card.querySelector('.cm-tm');
    const tmText = (textOf(tmNode) + ' ' + String(attr(tmNode, 'title') ?? '')).toLocaleLowerCase();
    const nameText = textOf(card.querySelector('.cm-nome'));
    const zSeal = tmNode?.querySelector?.('.tm-selo.tm-selo-cat') || tmNode?.querySelector?.('.tm-selo-cat')
      || tmNode?.querySelector?.('.tm-selo-zm') || tmNode?.classList?.contains('tm-selo-cat');
    const aoeSeal = tmNode?.querySelector?.('.tm-selo.aoe') || tmNode?.classList?.contains('aoe');
    const zMove = Boolean(zSeal) || /z[ -]?move|zpower|z-move/i.test(tmText + ' ' + nameText);
    const aoeTm = Boolean(aoeSeal) || /\baoe\b|aoe\s*tm|tm\s*aoe/i.test(tmText + ' ' + nameText);
    const refineNode = card.querySelector('.selo-refino');
    const refinement = refineNode ? numericToken(textOf(refineNode), '\+') : 0;
    const retentionNode = card.querySelector('.cm-retencao[data-retido-ate]');
    const retainedUntil = Number(attr(retentionNode, 'data-retido-ate')) || null;
    const schemaReady = Boolean(card.querySelector('.cm-info') && card.querySelector('.pk-selos')
      && card.querySelector('.cm-nome-txt') && card.querySelector('.cm-sub'));
    const complete = Boolean(name && Number.isFinite(level) && Number.isFinite(power)
      && Number.isFinite(iv) && Number.isFinite(note) && Number.isFinite(quality)
      && Number.isFinite(price) && price > 0 && !noteGlitch);
    return {
      listingId, species: name,
      form: /^(mega|ancient|furious|brave|enraged|alolan|galarian|hisuian|paldean)\b/i.test(name) ? name : null,
      level, power, iv, note, quality, price, currency, shiny,
      zMove, aoeTm, refinement, extraKnown: schemaReady,
      individualIVs: null, retentionKnown: retentionNode !== null,
      retainedUntil, observedAt, source: 'vitrine atual visível',
      complete, compatibleSchema: schemaReady,
    };
  }

  return { parsePrice, numericToken, currencyOf, parseCard };
})();

if (typeof module !== 'undefined') module.exports = globalThis.__FeiraLabOfferParser;
