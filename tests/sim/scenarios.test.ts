import { expect, it } from 'vitest';
import {
  REGIONS,
  officersForRatio,
  splitOfficers,
  policeRatio,
  headcountRatio,
  coverageEffect,
  demand,
  personnel,
  PLAYABLE_COUNTRIES,
  scenarioFor,
  countryStart,
  nominalGdp,
  domesticAmount,
  debtToGdp,
  facilityUpkeep,
  policeUpkeep,
  tradeCap,
  advanceDays,
  serializeSave,
  parseSave,
  nearby,
  COUNTRY_CONTENT,
} from '../../src/sim';
import { newGame } from '../helpers';

it('funds the actual opening network and keeps GDP conversion consistent across every start', () => {
  const initialDemand = demand(newGame()).public;
  for (const { id } of PLAYABLE_COUNTRIES) {
    const game = newGame({ country: id });
    const s = scenarioFor(id);
    expect(demand(game).public).toBeCloseTo(initialDemand);
    expect(personnel(game.military.forces)).toBeLessThanOrEqual(s.population * 0.05);
    for (const effect of ['growth', 'services', 'unrest', 'hdi'] as const)
      expect(coverageEffect(game, effect)).toBeCloseTo(0);
    for (const region of REGIONS) {
      expect(officersForRatio(game, region)).toBe(0);
      expect(policeRatio(game, region)).toBeCloseTo(1);
      expect(headcountRatio(game, region)).toBeCloseTo(1);
    }
    expect(game.nation.population).toBe(s.population);
    expect(game.nation.treasury).toBe(countryStart(id, 'normal').treasury);
    expect(Object.values(facilityUpkeep(game)).every((n) => n === 0)).toBe(true);
    expect(Object.values(policeUpkeep(game)).every((n) => n === 0)).toBe(true);
    expect(debtToGdp(game.economy)).toBeCloseTo(countryStart(id, 'normal').debt);
    if (id !== 'IND')
      expect(domesticAmount(game.nation, nominalGdp(game.economy)) / s.rate / s.gdpUsd).toBeCloseTo(1, 9);
  }
});

it('distinguishes geographic neighbours, equipment, resource stocks and contract limits', () => {
  const swiss = newGame({ country: 'CHE' });
  const us = newGame({ country: 'USA' });
  expect(swiss.military.forces.frigate).toBe(0);
  expect(us.military.forces.frigate).toBeGreaterThan(0);
  expect(us.industry.stocks.crudeOil).toBeGreaterThan(swiss.industry.stocks.crudeOil);
  expect(nearby('USA', COUNTRY_CONTENT.MEX!)).toBe(true);
  expect(nearby('USA', COUNTRY_CONTENT.CUB!)).toBe(false);
  expect(tradeCap('JPN', us.nation)).toBeLessThan(tradeCap('JPN', swiss.nation));
});

it.each(['VAT', 'JPN', 'SGP', 'NGA', 'CHN'])('keeps the %s baseline after monthly settlement and reload', (country) => {
  const game = newGame({ country });
  const after = advanceDays(game, 65);
  const parsed = parseSave(serializeSave(after, '2026-10-18T00:00:00.000Z'));
  if (!parsed.ok) throw new Error(parsed.error);
  expect(parsed.save.state.nation.baseline).toEqual(game.nation.baseline);
  expect(parsed.save.state.nation.population).toBeGreaterThan(game.nation.population);
  expect(advanceDays(parsed.save.state, 1)).toEqual(advanceDays(after, 1));
});

it('allocates national police recruits against the local opening force', () => {
  expect(splitOfficers(newGame({ country: 'VAT' }), REGIONS.length)).toEqual(
    REGIONS.map((region) => ({ region, quantity: 1 })),
  );
});
