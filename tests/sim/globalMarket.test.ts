import { performAction } from '../../src/sim/diplomacy/ai';
import { Rng, seedRng } from '../../src/sim/engine/rng';
import { deliverContracts } from '../../src/sim/market/trade';
import { expect, it } from 'vitest';
import {
  advanceDays,
  dispatch,
  parseSave,
  serializeSave,
  partnerPrice,
  exchangeRate,
  RESCUE_AMOUNT,
  loanRate,
  INTL_LENDER,
  deposit,
  reserves,
  PLAYABLE_COUNTRIES,
  RESOURCES,
  computeFlows,
  type GameState,
  type Command,
} from '../../src/sim';
import { settleWorldMarket } from '../../src/sim/market/world';
import { advanceWorld } from '../../src/sim/diplomacy/autonomy';
import { completeProduction } from '../../src/sim/military/forces';
import { newGame, deepFreeze } from '../helpers';

function act(s: GameState, c: Command) {
  const result = dispatch(deepFreeze(s), c);
  if (!result.ok) throw Error(result.error);
  return result.state;
}
it('extracts finite lots into stocks once per month, recording bullion in Finance', () => {
  const s = newGame();
  const extracted = act(s, { type: 'EXTRACT', resource: 'rareEarths' });
  expect(extracted.industry.stocks.electronics).toBeGreaterThan(s.industry.stocks.electronics);
  expect(deposit(extracted, 'rareEarths').left).toBe(deposit(s, 'rareEarths').left - 1);
  expect(dispatch(extracted, { type: 'EXTRACT', resource: 'coal' }).ok).toBe(false);
  expect(dispatch(s, { type: 'EXTRACT', resource: 'gold' }).ok).toBe(false);
  expect(act(advanceDays(extracted, 31), { type: 'EXTRACT', resource: 'coal' }).market.world.extracted.coal).toBe(1);
  const gold = act(newGame({ country: 'AUS' }), { type: 'EXTRACT', resource: 'gold' });
  expect(gold.economy.receipts.tradeSales).toBe(1500);
  for (const { id } of PLAYABLE_COUNTRIES) for (const r of RESOURCES) expect(reserves(id, r)).toBeGreaterThanOrEqual(0);
});
it('validates price concessions, applies union preferences and removes trade under sanctions', () => {
  const s = newGame();
  const union = act(s, { type: 'UNION', country: 'JPN', join: true });
  expect(partnerPrice(union, 'JPN', 'steel', 'buy')).toBeLessThan(partnerPrice(s, 'JPN', 'steel', 'buy'));
  const deal = {
    type: 'SIGN_SUPPLY_CONTRACT',
    good: 'steel',
    partner: 'JPN',
    side: 'buy',
    years: 2,
    quantity: 1,
    concession: 2,
  } as const;
  expect(dispatch(union, { ...deal, concession: 6 }).ok).toBe(false);
  const signed = act(union, deal);
  const price = signed.diplomacy.treaties.find((t) => t.terms.good === 'steel')!.terms.price!;
  expect(price).toBeLessThanOrEqual(partnerPrice(union, 'JPN', 'steel', 'buy'));
  expect(price).toBeGreaterThanOrEqual(s.market.prices.steel);
  const sanctioned = act(signed, { type: 'IMPOSE_SANCTIONS', country: 'JPN' });
  expect(sanctioned.diplomacy.treaties.some((t) => t.terms.good === 'steel')).toBe(false);
  expect(settleWorldMarket(sanctioned).market.world.union).toEqual([]);
  expect(settleWorldMarket(sanctioned).market.world.supply.steel).toBeLessThan(
    settleWorldMarket(signed).market.world.supply.steel,
  );
});
it('charges for an active coastal blockade and disrupts exports for one settlement', () => {
  const s = newGame();
  const action = { type: 'BLOCKADE', country: 'CHN' } as const;
  expect(dispatch(s, action).ok).toBe(false);
  const war = act(s, { type: 'DECLARE_WAR', rival: 'CHN' });
  const blocked = act(war, action);
  expect(blocked.military.readiness).toBe(war.military.readiness - 4);
  expect(dispatch(blocked, action).ok).toBe(false);
  expect(settleWorldMarket(blocked).market.world.supply.electronics).toBeLessThan(
    settleWorldMarket(war).market.world.supply.electronics,
  );
  expect(advanceWorld(blocked).diplomacy.globe.nations.CHN!.economy).toBeLessThan(
    advanceWorld(war).diplomacy.globe.nations.CHN!.economy,
  );
  expect(advanceDays(blocked, 31).market.world.blockade).toBeNull();
});
it('records the rescue loan, repayment obligation and binding tariff cap across saves', () => {
  const s = newGame();
  expect(dispatch(s, { type: 'RESCUE' }).ok).toBe(false);
  s.nation.treasury = 10000;
  const rescued = act(s, { type: 'RESCUE' });
  const loaded = parseSave(serializeSave(rescued, '2026-01-01T00:00:00Z'));
  if (!loaded.ok) throw Error(loaded.error);
  const after = loaded.save.state;
  expect(after.nation.treasury).toBe(10000 + RESCUE_AMOUNT);
  expect(after.economy.loans[0]).toMatchObject({
    principal: RESCUE_AMOUNT,
    dueTick: 730,
    rate: loanRate(s, INTL_LENDER, 2).total * 0.5,
  });
  expect(dispatch(after, { type: 'RESCUE' }).ok).toBe(false);
  expect(
    dispatch(after, { type: 'SET_TRADE_CONTROL', good: 'coal', control: { quota: null, ban: null, tariff: 0.2 } }).ok,
  ).toBe(false);
});
it.each([
  [42, 'oil'],
  [43, 'recession'],
  [44, 'bank'],
] as const)('transmits and clears the shock for seed %i', (seed, kind) => {
  const s = newGame({ seed });
  s.market.world.round = 12;
  const shock = settleWorldMarket(deepFreeze(s));
  expect(shock.market.world.crisis).toBe(kind);
  if (kind === 'oil') {
    expect(computeFlows(shock).imports.crudeOil).toBeLessThan(computeFlows(s).imports.crudeOil);
  } else if (kind === 'recession') expect(shock.market.world.demand.steel).toBeLessThan(1);
  else expect(exchangeRate(shock).rate).toBeGreaterThan(exchangeRate(s).rate);
  expect(settleWorldMarket(settleWorldMarket(settleWorldMarket(shock))).market.world.crisis).toBeNull();
});
it('delays military assembly when critical inputs run short', () => {
  const s = act(newGame(), { type: 'ORDER_UNITS', unit: 'infantry', quantity: 1 });
  const short = {
    ...s,
    industry: { ...s.industry, last: { ...s.industry.last, shortage: { ...s.industry.last.shortage, steel: 1 } } },
  };
  expect(completeProduction(short).military.queue[0]!.endsTick).toBe(s.military.queue[0]!.endsTick + 7);
});

it('cancels a negotiated contract and union membership when the supplier imposes sanctions', () => {
  const union = act(newGame(), { type: 'UNION', country: 'JPN', join: true });
  const signed = act(union, {
    type: 'SIGN_SUPPLY_CONTRACT',
    good: 'steel',
    partner: 'JPN',
    side: 'buy',
    years: 2,
    quantity: 1,
    concession: 2,
  });
  const embargo = performAction(signed, 'JPN', 'sanction', new Rng(seedRng(1)));
  expect(embargo.market.world.union).toEqual([]);
  expect(embargo.diplomacy.treaties.some((t) => t.terms.good === 'steel')).toBe(false);
  const after = deliverContracts(embargo);
  expect(after.industry.stocks.steel).toBe(signed.industry.stocks.steel);
  expect(after.nation.treasury).toBe(signed.nation.treasury);
});
it('does not pay a profit for buying and immediately reselling fuel to a union member', () => {
  const embassy = act(newGame(), { type: 'OPEN_EMBASSY', country: 'LKA' });
  const aid = act(embassy, { type: 'SEND_AID', country: 'LKA', size: 'large' });
  const ally = act(aid, { type: 'SET_ALIGNMENT', country: 'LKA', kind: 'alliance' });
  const union = act(ally, { type: 'UNION', country: 'LKA', join: true });
  const order = { good: 'fuel', quantity: 11.375, partner: 'LKA' } as const;
  const bought = act(union, { type: 'BUY_GOODS', ...order });
  const sold = act(bought, { type: 'SELL_GOODS', ...order });
  expect(sold.nation.treasury).toBeLessThanOrEqual(union.nation.treasury);
  expect(sold.industry.stocks.fuel).toBeCloseTo(union.industry.stocks.fuel);
});
