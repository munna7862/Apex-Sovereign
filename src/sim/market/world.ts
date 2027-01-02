import { GOODS } from '../content/ids';
import { GOOD_CONTENT } from '../content/goods';
import { scenarioFor } from '../content/scenarios';
import { PLAYABLE_COUNTRIES } from '../content/world';
import { debtToGdp } from '../economy/model';
import { clamp } from '../security/unrest';
import { appendLog } from '../state/log';
import type { GameState } from '../state/types';
import { marketIndex } from './opening';
import { unionEligible } from './policy';

// Weight exporters by scenario capacity. A country with domestic deposits can supply more.
const economies = PLAYABLE_COUNTRIES.map((c) => ({
  id: c.id,
  size: Math.sqrt(c.gdp),
  resources: scenarioFor(c.id).resources,
  strengths: c.strengths,
}));
const total = economies.reduce((n, c) => n + c.size, 0);
const exporters = GOODS.map((g) => {
  const weights = economies.map(
    (c) => c.size * (c.resources.includes(g) ? 12 : c.strengths.includes(GOOD_CONTENT[g].sector) ? 2 : 1),
  );
  const sum = weights.reduce((a, b) => a + b, 0);
  return { g, weights: weights.map((v) => v / sum) };
});
export function exchangeRate(s: GameState) {
  const { currency, rate } = scenarioFor(s.diplomacy.player);
  return { currency, rate: currency === 'USD' ? 1 : rate * s.market.world.fx };
}
export function settleWorldMarket(s: GameState): GameState {
  const { player, globe, treaties } = s.diplomacy;
  const old = s.market.world;
  const round = old.round + 1;
  const start = round >= 13 && (round - 13) % 18 === 0;
  const months = start ? 3 : Math.max(0, old.months - 1);
  const crisis = start
    ? (['oil', 'recession', 'bank'] as const)[(Math.abs(s.meta.seed) + Math.floor(round / 18)) % 3]!
    : months
      ? old.crisis
      : null;
  const blockade =
    s.military.forces.frigate > 0 && s.military.wars.some((w) => w.rival === old.blockade && w.status === 'active')
      ? old.blockade
      : null;
  const union = old.union.filter((id) => unionEligible(s, id));
  const fighting = new Set(s.military.wars.map((w) => String(w.rival)));
  if (fighting.size) fighting.add(player);
  const embargo = new Set<string>();
  for (const l of globe.links) {
    if (l.kind === 'war') {
      fighting.add(l.from);
      fighting.add(l.to);
    }
    if (l.kind === 'sanctions') embargo.add(l.to);
  }
  for (const t of treaties) if (t.type === 'sanctions') embargo.add(t.parties[1]);
  const fx =
    scenarioFor(player).currency === 'USD'
      ? 1
      : clamp(
          0.75 * old.fx +
            0.25 *
              (1 +
                (s.economy.inflation - 0.05) * 1.5 +
                0.18 * (debtToGdp(s.economy) - 0.6) +
                0.55 * (0.06 - s.economy.realGrowth) +
                (crisis === 'bank' ? 0.15 : 0)),
          0.7,
          1.6,
        );
  let spending = 0;
  const output = economies.map(({ id, size }) => {
    const economy = clamp(globe.nations[id]?.economy ?? 1, 0.5, 1.5);
    spending += (size * economy) / total;
    return (
      (1 + (economy - 1) * 0.45) *
      (fighting.has(id) ? 0.65 : 1) *
      (embargo.has(id) ? 0.75 : 1) *
      (blockade === id ? 0.2 : 1)
    );
  });
  const supply = marketIndex(),
    demand = marketIndex();
  for (const { g, weights } of exporters) {
    const oil = g === 'crudeOil' || g === 'fuel';
    supply[g] = weights.reduce((n, v, i) => n + v * output[i]!, 0) * (oil && crisis === 'oil' ? 0.65 : 1);
    demand[g] =
      spending *
      (crisis === 'recession' ? 0.78 : crisis === 'bank' ? 0.9 : 1) *
      (oil || g === 'steel' ? 1 + Math.min(0.2, fighting.size * 0.01) : 1);
  }
  const world = { ...old, round, months, crisis, blockade, union, fx, supply, demand, mined: false };
  let next: GameState = { ...s, market: { ...s.market, world } };
  if (start && crisis)
    next = appendLog(next, {
      category: 'economy',
      severity: 'warning',
      title: { oil: 'Global oil shock', bank: 'Banking crisis', recession: 'Global recession' }[crisis],
      body: 'International markets face three months of disruption. Review prices, reserves and emergency financing in Trade Market.',
    });
  if (union.length < old.union.length)
    next = appendLog(next, {
      category: 'economy',
      severity: 'warning',
      title: 'Economic union membership changed',
      body: 'Partners that no longer meet diplomatic and trade conditions have left.',
    });
  return next;
}
