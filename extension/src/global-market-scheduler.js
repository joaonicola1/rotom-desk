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
  // One rate-limited queue. In dual mode scan both feeds, revisit an
  // authorized currency once, then resume the original task without nesting.
  function sniperRotation() {
    let turns = 0, next = 0, lastMode;
    const front = t => t?.kind === 'pokemon-page' && t.page === 0;
    return (previous, task, radar) => {
      if (!radar?.priority?.() || !task) { turns = next = 0; lastMode = null; return task; }
      const armed = radar.armed?.(), dual = radar.gems?.();
      const first = armed && dual && radar.orderCurrency?.() === 'Gemas' ? 'orb' : 'gold';
      const other = first === 'gold' ? 'orb' : 'gold';
      const rotation = !dual ? [first] : armed ? [first, other, first] : [first, other];
      const mode = rotation.join();
      if (mode !== lastMode) { lastMode = mode; turns = next = 0; }
      // A history interleave has already selected its continuation.
      if (previous?.kind === 'history-page') return task;
      if (front(previous) && previous.currency === rotation[next]) {
        next = (next + 1) % rotation.length;
        turns = 0;
      } else turns++;
      if (front(task) || task.kind === 'history-page') return task;
      if (previous?.probe) {
        if (!dual || !next || previous.resumeTask !== task) return task;
      } else if (previous && turns < (armed || dual ? 1 : 2)) return task;
      return { kind: 'pokemon-page', currency: rotation[next], page: 0, probe: true, resumeTask: task };
    };
  }
  return { sniperRotation, firstPokemonPage, afterPokemonPages, continuePokemonPages, afterItems };
})();

if (typeof module !== 'undefined') module.exports = globalThis.__FeiraLabMarketScheduler;
