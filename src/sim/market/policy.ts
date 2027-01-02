import { reserves } from '../content/deposits';
import { GOOD_CONTENT } from '../content/goods';
import { GOODS, RESOURCES, type Resource } from '../content/ids';
import { scenarioFor } from '../content/scenarios';
import { COUNTRY_CONTENT } from '../content/world';
import { relationOf, hasTreaty } from '../diplomacy/relations';
import { INTL_LENDER, takeLoan, validateLoan } from '../finance/loans';
import { receive } from '../finance/receipts';
import { appendLog } from '../state/log';
import type { GameState } from '../state/types';
import { partnerProblem } from './pricing';

export type MarketPolicy =
  | { type: 'EXTRACT'; resource: Resource }
  | { type: 'UNION'; country: string; join: boolean }
  | { type: 'BLOCKADE'; country: string }
  | { type: 'RESCUE' };
export const RESCUE_AMOUNT = 50000;
export const BLOCKADE_COST = 3000;
export const EXTRACTION_COST = 600;
export function deposit(state: GameState, r: Resource) {
  const left = reserves(state.diplomacy.player, r) - state.market.world.extracted[r];
  const good: import('../content/ids').GoodId | null = r === 'rareEarths' ? 'electronics' : r === 'gold' ? null : r;
  const quantity = good ? 1500 / GOOD_CONTENT[good].price : 1500;
  return { left, good, quantity } as const;
}
export function unionEligible(state: GameState, id: string) {
  return !partnerProblem(state, id) && (relationOf(state, id) >= 25 || hasTreaty(state, id, 'alliance'));
}
export function policyProblem(s: GameState, c: MarketPolicy): string | null {
  const w = s.market.world;
  switch (c.type) {
    case 'EXTRACT':
      if (!RESOURCES.includes(c.resource) || deposit(s, c.resource).left <= 0) return 'No deposit remains.';
      if (w.mined) return 'Extraction crews are busy until next month.';
      return s.nation.treasury < EXTRACTION_COST ? 'Insufficient treasury.' : null;
    case 'UNION':
      if (!c.join) return w.union.includes(c.country) ? null : 'This country is outside your union.';
      if (w.union.includes(c.country) || w.union.length >= 8) return 'Already a member or the union is full.';
      return unionEligible(s, c.country) ? null : 'Requires open trade and an alliance or +25 relations.';
    case 'BLOCKADE':
      if (w.blockade) return 'The fleet is committed this month.';
      if (!s.military.wars.some((war) => war.rival === c.country && war.status === 'active'))
        return 'Requires an active war.';
      if (scenarioFor(s.diplomacy.player).landlocked || scenarioFor(c.country).landlocked)
        return 'Both countries need coastal access.';
      if (
        s.military.forces.frigate <=
          s.military.wars.filter((war) => war.status === 'active' && war.battle && war.battle.fleet !== 'port')
            .length ||
        s.military.readiness < 40
      )
        return 'Requires an available frigate and 40 readiness.';
      return s.nation.treasury < BLOCKADE_COST ? 'Insufficient treasury.' : null;
    case 'RESCUE':
      if (w.rescueUntil > s.clock.tick) return 'The stabilisation agreement is still in force.';
      if (!w.crisis && s.nation.treasury >= RESCUE_AMOUNT)
        return 'Available during a global crisis or below ₹50,000 crore.';
      if (GOODS.some((g) => s.market.controls[g].tariff > 0.15))
        return 'Reduce all goods tariffs to 15% or less first.';
      return validateLoan(s, INTL_LENDER, RESCUE_AMOUNT, 2);
  }
}
export function enactPolicy(s: GameState, c: MarketPolicy) {
  const world = { ...s.market.world };
  let next = { ...s, market: { ...s.market, world } };
  let body: string;
  switch (c.type) {
    case 'EXTRACT': {
      const { good, quantity } = deposit(s, c.resource);
      world.extracted = { ...world.extracted, [c.resource]: world.extracted[c.resource] + 1 };
      world.mined = true;
      next.nation = { ...s.nation, treasury: s.nation.treasury - EXTRACTION_COST };
      if (good)
        next.industry = { ...s.industry, stocks: { ...s.industry.stocks, [good]: s.industry.stocks[good] + quantity } };
      else next = receive(next, 'tradeSales', quantity);
      body = good
        ? 'Domestic extraction added ' + GOOD_CONTENT[good].name.toLowerCase() + ' to national stocks.'
        : 'Gold sales earned ₹1,500 crore.';
      break;
    }
    case 'UNION':
      world.union = c.join ? [...world.union, c.country] : world.union.filter((id) => id !== c.country);
      body = COUNTRY_CONTENT[c.country]!.name + (c.join ? ' joined' : ' left') + ' the economic union.';
      break;
    case 'BLOCKADE':
      world.blockade = c.country;
      next.nation = { ...s.nation, treasury: s.nation.treasury - BLOCKADE_COST };
      next.military = { ...s.military, readiness: s.military.readiness - 4 };
      body =
        'The fleet will disrupt shipping to ' +
        COUNTRY_CONTENT[c.country]!.name +
        ' at the next settlement if the war continues.';
      break;
    case 'RESCUE': {
      world.rescueUntil = s.clock.tick + 730;
      next = takeLoan(next, INTL_LENDER, RESCUE_AMOUNT, 2);
      const loans = next.economy.loans.map((l) => (l.lender === INTL_LENDER ? { ...l, rate: l.rate * 0.5 } : l));
      next = { ...next, economy: { ...next.economy, loans } };
      body =
        'The International Stabilisation Fund lent ₹50,000 crore for two years at half the usual rate. Goods tariffs are capped at 15% for the full term.';
      break;
    }
  }
  return appendLog(next, { category: 'economy', severity: 'info', title: 'International markets', body });
}
