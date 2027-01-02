import { expect, it } from 'vitest';
import {
  advanceDays,
  dispatch,
  serializeSave,
  parseSave,
  frontOdds,
  mission,
  hashState,
  ORDER_COST,
  type Order,
  type Command,
  type GameState,
} from '../../src/sim';
import { newGame, deepFreeze } from '../helpers';

function act(s: GameState, c: Command) {
  const r = dispatch(deepFreeze(s), c);
  if (!r.ok) throw Error(r.error);
  return r.state;
}
const war = (s: GameState) => s.military.wars[0]!;
const plan = (s: GameState) => war(s).battle!;
const command = (s: GameState, order: Order): Command => ({ type: 'BATTLE_ORDER', warId: war(s).id, order });
const order = (s: GameState, o: Order) => act(s, command(s, o));
const blocked = (s: GameState, o: Order) => expect(dispatch(deepFreeze(s), command(s, o)).ok).toBe(false);
function campaign() {
  const ally = act(newGame(), { type: 'SET_ALIGNMENT', country: 'JPN', kind: 'alliance' });
  return act(ally, { type: 'DECLARE_WAR', rival: 'USA' });
}
const start = () => order(campaign(), { kind: 'command', general: 'marshal' });

it('allocates groups to sectors after transit and resumes pending moves identically', () => {
  const s = start();
  const move = { kind: 'move', group: 0, sector: 1 } as const;
  const moved = order(s, move);
  expect(plan(moved).groups[0]?.eta).toBe(1);
  blocked(moved, move);
  blocked(moved, { ...move, group: 99 });
  blocked(moved, { ...move, sector: 8, group: 1 });
  const loaded = parseSave(serializeSave(moved, '2026-01-01T00:00:00Z'));
  if (!loaded.ok) throw Error(loaded.error);
  const arrived = advanceDays(moved, 1);
  expect(hashState(advanceDays(loaded.save.state, 1))).toBe(hashState(arrived));
  expect(plan(arrived).groups[0]?.eta).toBe(0);
  const baseline = advanceDays(s, 1);
  expect(frontOdds(arrived, war(arrived))[1]!.mine).toBeGreaterThan(frontOdds(baseline, war(baseline))[1]!.mine);
  expect(war(advanceDays(arrived, 1)).fronts[1]!.progress).toBeGreaterThan(
    war(advanceDays(baseline, 1)).fronts[1]!.progress,
  );
  expect(plan(order(arrived, { ...move, sector: -1 })).groups[0]?.sector).toBe(-1);
});
it('bases and escorts accelerate fuel shipments and losing an ally closes the base', () => {
  const s = order(campaign(), { kind: 'command', general: 'quartermaster' });
  expect(mission(s, war(s)).transit).toBe(3);
  blocked(s, { kind: 'base', country: 'USA' });
  const based = order(s, { kind: 'base', country: 'JPN' });
  const convoy = order(based, { kind: 'convoy' });
  expect(convoy.industry.stocks.fuel).toBe(s.industry.stocks.fuel - 1);
  blocked(convoy, { kind: 'convoy' });
  expect(plan(advanceDays(convoy, 1)).supplies).toBe(43.25);
  const broken = act(based, {
    type: 'BREAK_TREATY',
    treatyId: based.diplomacy.treaties.find((t) => t.type === 'alliance')!.id,
  });
  expect(mission(broken, war(broken)).base).toBeNull();
  expect(plan(advanceDays(broken, 1)).base).toBeNull();
  expect(mission(s, war(order(s, { kind: 'fleet', fleet: 'escort' }))).transit).toBe(2);
});
it('distinguishes intercepted strikes, depot damage and exhausted stores', () => {
  const s = start();
  const defended = advanceDays(order(s, { kind: 'shield', enable: true }), 7);
  const unguarded = advanceDays(s, 7);
  expect(plan(defended).intercepted).toBe(1);
  expect(plan(unguarded).hits).toBe(1);
  expect(plan(defended).supplies - plan(unguarded).supplies).toBe(4);
  const dry = advanceDays(defended, 14);
  expect(plan(dry).hits).toBe(1);
  expect(mission(dry, war(dry)).supplied).toBe(false);
});
it('requires troops, air and sea support for a single landing', () => {
  let s = start();
  const land = { kind: 'landing', sector: 2 } as const;
  blocked(s, land);
  s = order(s, { kind: 'air', enable: true });
  const air = mission(s, war(s)).superiority;
  s = order(s, { kind: 'fleet', fleet: 'carrier' });
  expect(mission(s, war(s)).superiority).toBeGreaterThanOrEqual(air);
  blocked(s, land);
  s = advanceDays(order(s, { kind: 'move', group: 0, sector: 2 }), 1);
  blocked(s, { ...land, sector: 0 });
  const landed = order(s, land);
  expect(war(landed).fronts[2]!.progress).toBeCloseTo(war(s).fronts[2]!.progress + 12);
  expect(plan(landed).supplies).toBe(plan(s).supplies - 8);
  blocked(landed, land);
});
it.each(['reserve', 'draft'] as const)('charges once for %s and makes the extra groups available', (level) => {
  const s = start();
  const called = order(s, { kind: 'mobilise', level });
  expect(called.nation.treasury).toBe(s.nation.treasury - ORDER_COST[level]);
  expect(called.nation.approval).toBeLessThan(s.nation.approval);
  expect(plan(called).groups.length).toBe(level === 'draft' ? 8 : 6);
  blocked(called, { kind: 'mobilise', level: 'draft' });
});
it('reduces combat losses under the defence chief and refuses orders after capitulation', () => {
  const auto = campaign();
  const chief = order(auto, { kind: 'command', general: 'warden' });
  expect(war(advanceDays(chief, 1)).report!.indiaLoss).toBeLessThan(war(advanceDays(auto, 1)).report!.indiaLoss);
  const won = advanceDays(act(newGame({ country: 'USA' }), { type: 'DECLARE_WAR', rival: 'ISL' }), 35);
  blocked(won, { kind: 'command', general: 'warden' });
});

it('allows recall and redeployment even with a negative treasury', () => {
  const patrol = order(start(), { kind: 'air', enable: true });
  const broke = { ...patrol, nation: { ...patrol.nation, treasury: -1 } };
  const stopped = order(broke, { kind: 'air', enable: false });
  expect(mission(stopped, war(stopped)).daily).toBe(0);
  expect(plan(order(stopped, { kind: 'move', group: 1, sector: 0 })).groups[1]!.eta).toBe(1);
  blocked(stopped, { kind: 'convoy' });
});
it('only credits convoy escort for days actually served', () => {
  const escort = order(start(), { kind: 'fleet', fleet: 'escort' });
  const sailing = order(escort, { kind: 'convoy' });
  const port = order(sailing, { kind: 'fleet', fleet: 'port' });
  expect(mission(port, war(port)).eta).toBe(4);
  expect(mission(sailing, war(sailing)).eta).toBe(3);
  expect(plan(advanceDays(port, 3)).convoy).toBeGreaterThan(0);
  expect(plan(advanceDays(sailing, 3)).convoy).toBe(0);
  expect(plan(advanceDays(port, 4)).convoy).toBe(0);
});
it('cannot commit the same frigate to a blockade and a fleet', () => {
  const s = start();
  const limited = { ...s, military: { ...s.military, forces: { ...s.military.forces, frigate: 1 } } };
  const blockade = { type: 'BLOCKADE', country: 'USA' } as const;
  const escort = { kind: 'fleet', fleet: 'escort' } as const;
  const active = order(limited, escort);
  expect(dispatch(active, blockade).ok).toBe(false);
  blocked(act(limited, blockade), escort);
});
