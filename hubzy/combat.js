'use strict';

// Shared by the local MCP server and the Hubzy package. No page or network access.
globalThis.RotomCombat = (() => {
  const {ivStats: stats, validIVs} = globalThis.RotomGuide ?? require('../extension/src/guide/engine');
  // National Dex numbers with the 4x multiplier in the 1.542.6 battle rules.
  const legendary = new Set([
    144,145,146,150,151,243,244,245,249,250,251,377,378,379,380,381,382,383,384,385,386,
    480,481,482,483,484,485,486,487,488,489,490,491,492,493,494,638,639,640,641,642,643,
    644,645,646,647,648,649,716,717,718,719,720,721,772,773,785,786,787,788,789,790,791,
    792,793,794,795,796,797,798,799,800,801,802,803,804,805,806,807,808,809,888,889,890,
    891,892,893,894,895,896,897,898,905,1001,1002,1003,1004,1007,1008,1009,1010,1014,
    1015,1016,1017,1020,1021,1022,1023,1024,1025
  ]);

  // Estimates only. Market data can omit debuffs and the distribution of refines.
  // Passives, position and opposing types do not enter the game's power indicator.
  function calculate(p, find, moves) {
    const mon = find(p?.species);
    if (!mon || !Object.hasOwn(moves, mon.name) || !validIVs(p)
        || typeof p.shiny !== 'boolean' || p.refinement !== 0 || p.zMove !== false || p.tmElemental
        || !Number.isInteger(p.level) || p.level < 1 || !Number.isInteger(p.power) || p.power < 1 || p.power > 5
        || !Number.isFinite(p.quality) || p.quality <= 0) return null;
    const [id, attacks] = moves[mon.name];
    if (id >= 3000 || !attacks.length) return null;
    const bonus = [0, 1, 1.05, 1.1, 1.25, 2][p.power] * (p.shiny ? 3 : 1) * (legendary.has(id) ? 4 : 1);
    const base = mon.stats.map((v, i) => (v + 2 * p.individualIVs[stats[i]]) * bonus
      * p.quality ** (i === 0 || i === 5 ? 0.95 : 0.8));
    function rating(level) {
      const [hp, atk, def, spa, spd] = base.map(x => Math.round(x * level / 100));
      const factor = (0.4 * level + 2) / 50;
      let best = -1, rate = 30 / 2;
      for (const [unlock, special, stab, damage, ms] of attacks) {
        if (unlock > level) continue;
        const ratio = special ? spa / Math.max(1, spd) : atk / Math.max(1, def);
        const score = (2 + damage * ratio * factor) * (stab ? 1.5 : 1);
        if (score > best) {
          best = score;
          rate = damage * 1000 / Math.max(400, ms ?? 2000);
        }
      }
      const endurance = Math.max(24, hp * 12) * (def + spd) / 2;
      return Math.max(1, Math.round(factor * Math.max(atk, spa) * rate * endurance / 1e7));
    }
    const arena = p.level <= 150 ? p.level : Math.round(150 * (p.level / 150) ** 0.45);
    return { nivelPvP: arena, pvp: rating(arena), pve: rating(p.level) };
  }

  // Use the same verified species table for tournament exclusions.
  function tournamentPower(p,mode,find,moves) {
    if (!['pvp','amador','showdown','mundial'].includes(mode) || !p?.attributesComplete ||
        !p.extrasKnown || !Number.isSafeInteger(p.level) || p.level<=0) return null;
    const id = moves[find(p.species)?.name]?.[0];
    if (!id || p.speciesId !== id) return null;
    if ((mode==='amador'||mode==='showdown') && (p.shiny!==false || p.power===5 || legendary.has(id))) return null;
    if (mode==='showdown' && (id>=2000 || p.outland || p.aoeTm!==false || p.zMove!==false || p.tmElemental)) return null;
    const level = mode==='showdown' ? Math.min(150,p.level) : p.level;
    return calculate({...p,level},find,moves)?.pvp??null;
  }
  return {stats, validIVs, calculate, tournamentPower,isLegendary:id=>legendary.has(id)};
})();
if (typeof module !== 'undefined') module.exports = globalThis.RotomCombat;
