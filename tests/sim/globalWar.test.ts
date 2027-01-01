import { expect, it } from 'vitest';
import {
  advanceDays,
  dispatch,
  frontOdds,
  militaryRanking,
  nominalGdp,
  parseSave,
  serializeSave,
  WAR_COUNTRIES,
  coalition,
  RELIEF_COST,
  type GameState,
  type Command,
} from '../../src/sim';
import { settleOccupations } from '../../src/sim/military/campaign';
import { deepFreeze, newGame } from '../helpers';

function run(state: GameState, command: Command) {
  const result = dispatch(state, command);
  if (!result.ok) throw Error(result.error);
  return result.state;
}
function reload(state: GameState) {
  const save = parseSave(serializeSave(state, '2026-05-01T00:00:00.000Z'));
  if (!save.ok) throw Error(save.error);
  return save.save.state;
}
it('opens fronts against every foreign opponent, including India', () => {
  const game = deepFreeze(newGame({ country: 'CHN' }));
  for (const rival of WAR_COUNTRIES) {
    const result = dispatch(game, { type: 'DECLARE_WAR', rival });
    expect(result.ok).toBe(rival !== 'CHN');
    if (result.ok) expect(frontOdds(result.state, result.state.military.wars[0]!).length).toBeGreaterThan(0);
  }
  expect(dispatch(newGame({ options: { noWars: true } }), { type: 'DECLARE_WAR', rival: 'USA' }).ok).toBe(false);
});

it('keeps a foreign war and occupation through saves and reverses territorial gains on independence', () => {
  const game = newGame({ country: 'USA' });
  const war = reload(run(game, { type: 'DECLARE_WAR', rival: 'ISL' }));
  expect(frontOdds(war, war.military.wars[0]!).map((f) => f.name)).toContain('Naval campaign');
  const before = advanceDays(war, 35);
  const occupied = reload(run(before, { type: 'SETTLE_WAR', warId: before.military.wars[0]!.id, terms: 'annex' }));
  expect(militaryRanking(occupied)).toHaveLength(205);
  expect(dispatch(occupied, { type: 'DECLARE_WAR', rival: 'ISL' }).ok).toBe(false);
  const relief = run(occupied, { type: 'ADMINISTER', rival: 'ISL', action: 'relief' });
  expect(relief.nation.treasury).toBe(occupied.nation.treasury - RELIEF_COST);
  expect(relief.military.rivals.ISL.resistance).toBe(10);
  const released = run(relief, { type: 'ADMINISTER', rival: 'ISL', action: 'release' });
  expect(released.nation.population).toBeCloseTo(before.nation.population);
  expect(nominalGdp(released.economy)).toBeCloseTo(nominalGdp(before.economy));
  expect(militaryRanking(released)).toHaveLength(206);
  let unrest = occupied;
  for (let i = 0; i < 22; i++) unrest = settleOccupations(unrest);
  expect(unrest.military.rivals.ISL.annexed).toBe(false);
});

it('allies intervene on both sides and shared allies stay neutral', () => {
  const game = newGame();
  const ally = run(game, { type: 'SET_ALIGNMENT', country: 'JPN', kind: 'alliance' });
  const war = run(ally, { type: 'DECLARE_WAR', rival: 'CHE' });
  const current = war.military.wars[0]!;
  const odds = frontOdds(war, current);
  expect(odds.map((f) => f.name)).not.toContain('Naval campaign');
  expect(coalition(war, 'CHE').home.bonus).toBeGreaterThan(0);
  war.diplomacy.globe.links = ['JPN', 'DEU'].map((to) => ({ kind: 'alliance', from: 'CHE', to, since: 0, until: 730 }));
  expect(coalition(war, 'CHE').home.allies).toEqual([]);
  expect(coalition(war, 'CHE').away.allies).toEqual(['DEU']);
  expect(frontOdds(war, current)[0]!.mine).toBeLessThan(odds[0]!.mine);
  expect(frontOdds(war, current)[0]!.enemy).toBeGreaterThan(odds[0]!.enemy);
});

it('recalls unfinished operations after annexation', () => {
  const game = newGame({ country: 'USA', seed: 3 });
  const intel = run(game, { type: 'LAUNCH_INTEL_OP', kind: 'sabotage', target: 'ISL' });
  const before = advanceDays(run(intel, { type: 'DECLARE_WAR', rival: 'ISL' }), 35);
  expect(before.military.intelOps).toHaveLength(1);
  const occupied = run(before, { type: 'SETTLE_WAR', warId: before.military.wars[0]!.id, terms: 'annex' });
  expect(occupied.military.intelOps).toHaveLength(0);
  expect(advanceDays(occupied, 26).military.rivals.ISL.readiness).toBe(0);
});

it('uses the same developed force in a recon report and a declaration on the same day', () => {
  const game = advanceDays(newGame({ seed: 3 }), 455);
  const intel = run(game, { type: 'LAUNCH_INTEL_OP', kind: 'recon', target: 'KGZ' });
  const observed = advanceDays(intel, 30);
  const war = run(observed, { type: 'DECLARE_WAR', rival: 'KGZ' });
  expect(observed.military.rivals.KGZ.sighting?.strength).toBe(war.military.wars[0]!.enemyStartStrength);
});

it('suspends diplomacy during occupation and applies the declaration penalty globally', () => {
  const game = newGame({ country: 'USA', seed: 2 });
  const fighting = run(game, { type: 'DECLARE_WAR', rival: 'IRL' });
  expect(fighting.diplomacy.countries.CAN!.relation).toBe(game.diplomacy.countries.CAN!.relation - 8);
  const before = advanceDays(fighting, 42);
  const occupied = run(before, { type: 'SETTLE_WAR', warId: before.military.wars[0]!.id, terms: 'annex' });
  const after = advanceDays(occupied, 360);
  expect(after.diplomacy.countries.IRL).toEqual(occupied.diplomacy.countries.IRL);
  expect(after.diplomacy.globe.nations.IRL).toBeUndefined();
});
