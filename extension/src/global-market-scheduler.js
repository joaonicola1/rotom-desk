'use strict';

globalThis.__FeiraLabMarketScheduler = (() => {
  function firstPokemonPage() { return { kind: 'pokemon-page', currency: 'gold', page: 0 }; }
  function afterPokemonPages(currency) {
    if (currency === 'gold') return { kind: 'pokemon-page', currency: 'orb', page: 0 };
    if (currency === 'orb') return { kind: 'items-catalog' };
    return firstPokemonPage();
  }
  function continuePokemonPages(currency, resumePage) {
    if (resumePage > 0 && resumePage % 10 === 0) {
      if (currency === 'gold') return { kind: 'pokemon-page', currency: 'gold', page: 0, resumePage, refreshPage: true };
      return { kind: 'pokemon-page', currency: 'gold', page: 0, resumePage, resumeGems: true };
    }
    return { kind: 'pokemon-page', currency, page: resumePage };
  }
  function afterItems() { return firstPokemonPage(); }
  return { firstPokemonPage, afterPokemonPages, continuePokemonPages, afterItems };
})();

if (typeof module !== 'undefined') module.exports = globalThis.__FeiraLabMarketScheduler;
