import { expect, it } from 'vitest';
import {
  advanceDays,
  coalition,
  CONFERENCE_COST,
  controlAt,
  defenceBlocs,
  dispatch,
  parseSave,
  ruler,
  serializeSave,
  superpowers,
  TRIBUTE,
  type GameState,
  type Command,
} from '../../src/sim';
import { settleEmpires, takeControl } from '../../src/sim/diplomacy/empires';
import { globalChallenges } from '../../src/sim/diplomacy/ai';
import { settleOccupations } from '../../src/sim/military/campaign';
import { deepFreeze, newGame } from '../helpers';

function run(state: GameState, command: Command) {
  const result = dispatch(deepFreeze(state), command);
  if (!result.ok) throw Error(result.error);
  return result.state;
}
function war() {
  const game = newGame();
  game.clock.tick = 120;
  game.diplomacy.globe.links = [{ from: 'USA', to: 'ISL', kind: 'war', since: 0, until: 180 }];
  return game;
}
it('simulates conquest and imperial collapse, retaining historical borders after reload', () => {
  const conquered = settleEmpires(deepFreeze(war()));
  expect(ruler(conquered, 'ISL')).toBe('USA');
  expect(dispatch(conquered, { type: 'ADMINISTER', action: 'release', rival: 'ISL' }).ok).toBe(false);
  expect(superpowers(conquered).find((p) => p.id === 'USA')?.territories).toBe(1);
  const collapsed = takeControl(conquered, 'CAN', 'USA', 'puppet');
  expect(ruler(collapsed, 'ISL')).toBe('ISL');
  const saved = parseSave(serializeSave(collapsed, '2026-05-01T00:00:00.000Z'));
  if (!saved.ok) throw Error(saved.error);
  expect(controlAt(saved.save.state, 0).ISL).toBe('ISL');
  expect(controlAt(saved.save.state, 1).ISL).toBe('USA');
  expect(controlAt(saved.save.state).USA).toBe('CAN');
});
it('mediates once, protects the border and does not allow invalid conferences', () => {
  const game = war();
  const action = { type: 'CONFERENCE', from: 'USA', to: 'ISL' } as const;
  const peace = run(game, action);
  expect(peace.nation.treasury).toBe(game.nation.treasury - CONFERENCE_COST);
  expect(peace.diplomacy.globe.links[0]!.kind).toBe('peace');
  expect(dispatch(peace, action).ok).toBe(false);
  expect(ruler(settleEmpires(peace), 'ISL')).toBe('ISL');
});
it.each(['puppet', 'protectorate'] as const)('sets up a %s with distinct support and separatism', (terms) => {
  const start = newGame({ country: 'USA' });
  const before = advanceDays(run(start, { type: 'DECLARE_WAR', rival: 'ISL' }), 35);
  const subject = run(before, { type: 'SETTLE_WAR', warId: before.military.wars[0]!.id, terms });
  expect(subject.nation.population).toBe(before.nation.population);
  expect(coalition(subject, 'CAN').home.allies.includes('ISL')).toBe(terms === 'protectorate');
  let after = settleOccupations(subject);
  expect(after.nation.treasury - subject.nation.treasury).toBe(terms === 'puppet' ? TRIBUTE : 0);
  expect(after.economy.receipts.reparations - subject.economy.receipts.reparations).toBe(
    terms === 'puppet' ? TRIBUTE : 0,
  );
  for (let i = 0; i < 44; i++) after = settleOccupations(after);
  expect(after.diplomacy.timeline.map((e) => e.kind)).toEqual(['war', terms, 'civilWar', 'independence']);
  expect(after.nation.population).toBe(before.nation.population);
});
it('forms a shared defence bloc with two allies', () => {
  const game = run(run(newGame(), { type: 'SET_ALIGNMENT', country: 'JPN', kind: 'alliance' }), {
    type: 'SET_ALIGNMENT',
    country: 'ARE',
    kind: 'alliance',
  });
  expect(defenceBlocs(game)[0]).toEqual(expect.arrayContaining(['IND', 'ARE', 'JPN']));
});
it('allows hostile countries beyond the original roster to initiate war after grace', () => {
  const game = newGame();
  game.clock.tick = 500;
  game.diplomacy.countries.USA!.relation = -100;
  const attacked = Array.from({ length: 400 }, (_, seed) =>
    globalChallenges({ ...game, meta: { ...game.meta, seed } }),
  ).find((s) => s.military.wars.length > 0);
  expect(attacked?.military.wars[0]!.rival).toBe('USA');
  expect(
    globalChallenges({ ...game, meta: { ...game.meta, options: { ...game.meta.options, noWars: true } } }).military
      .wars,
  ).toHaveLength(0);
});
it('previews the same bloc support that applies when a war starts', () => {
  const game = newGame();
  game.diplomacy.globe.links = ['CAN', 'USA'].map((to) => ({
    from: 'JPN',
    to,
    kind: 'alliance',
    since: 0,
    until: 365,
  }));
  const allied = run(game, { type: 'SET_ALIGNMENT', country: 'JPN', kind: 'alliance' });
  const preview = coalition(allied, 'USA');
  const started = run(allied, { type: 'DECLARE_WAR', rival: 'USA' });
  expect(preview).toEqual(coalition(started, 'USA'));
  expect(preview.away.allies).toContain('CAN');
});
it('doubles resistance while a foreign ruler fights the player', () => {
  const empire = takeControl(newGame(), 'USA', 'CAN', 'protectorate');
  const started = run(empire, { type: 'DECLARE_WAR', rival: 'USA' });
  expect(settleOccupations(started).military.rivals.CAN.resistance).toBe(19);
});
