import { startWar } from '../../src/sim/military/war';
import { expect, it } from 'vitest';
import {
  advanceDays,
  dispatch,
  fieldOdds,
  hashState,
  opSuccessChance,
  parseSave,
  relationOf,
  serializeSave,
  STAFF_LIMIT,
  type AgencyOrder,
  type Command,
  type GameState,
  type Duty,
} from '../../src/sim';
import { takeControl } from '../../src/sim/diplomacy/empires';
import { settleService } from '../../src/sim/military/service';
import { newGame, deepFreeze } from '../helpers';

function act(s: GameState, c: Command) {
  const r = dispatch(deepFreeze(s), c);
  if (!r.ok) throw Error(r.error);
  return r.state;
}
const run = (s: GameState, order: AgencyOrder) => act(s, { type: 'AGENCY', order });
const blocked = (s: GameState, order: AgencyOrder) =>
  expect(dispatch(deepFreeze(s), { type: 'AGENCY', order }).ok).toBe(false);
const recruit = (s = newGame()) => run(s, { action: 'recruit' });
const post = (duty: Duty) => run(recruit(), { action: 'assign', index: 0, target: 'CHN', duty });
function outcome(s: GameState, source: string) {
  for (let seed = 1; seed <= 500; seed++) {
    const next = settleService(deepFreeze({ ...s, meta: { ...s.meta, seed } }));
    if (next.military.service.reports[0]?.source === source) return next;
  }
  throw Error(source);
}

it('charges for training, limits staffing and keeps the grade after recall', () => {
  let s = recruit();
  expect(s.nation.treasury).toBe(newGame().nation.treasury - 1800);
  blocked(s, { action: 'assign', index: 0, target: 'IND', duty: 'watch' });
  const training = run(s, { action: 'train', index: 0 });
  blocked(training, { action: 'assign', index: 0, target: 'CHN', duty: 'watch' });
  expect(advanceDays(training, 29).military.service.officers[0]!.grade).toBe(1);
  const ready = advanceDays(training, 30);
  const deployed = run(ready, { action: 'assign', index: 0, target: 'CHN', duty: 'brief' });
  const recalled = run(deployed, { action: 'recall', index: 0 });
  expect(recalled.military.service.officers[0]).toMatchObject({ grade: 2, post: null });
  for (let i = 1; i < STAFF_LIMIT; i++) s = recruit(s);
  blocked(s, { action: 'recruit' });
});
it('increases field effectiveness and distinguishes intelligence from influence', () => {
  const s = post('brief');
  const o = s.military.service.officers[0]!;
  const home = run(s, { action: 'priority', value: 'security' });
  expect(fieldOdds(s, o).success).toBeGreaterThan(fieldOdds(home, o).success);
  const brief = outcome(s, 'brief');
  expect(brief.military.service.reports[0]!.outlook).not.toBeNull();
  expect(brief.military.service.officers[0]!.post!.depth).toBe(1);
  expect(opSuccessChance(brief, 'recon', 'CHN')).toBeGreaterThan(opSuccessChance(newGame(), 'recon', 'CHN'));
  const sighted = outcome(post('observe'), 'observe');
  expect(sighted.military.rivals.CHN.sighting).not.toBeNull();
  expect(relationOf(outcome(post('influence'), 'influence'), 'CHN')).toBe(relationOf(s, 'CHN') + 4);
});
it('a scandal costs standing and an officer, with exchange and paid recovery alternatives', () => {
  const posted = post('influence');
  const caught = outcome(posted, 'exposed');
  expect(caught.military.service.scandals).toBe(1);
  expect(caught.diplomacy.reputation).toBe(posted.diplomacy.reputation - 5);
  expect(relationOf(caught, 'CHN')).toBe(relationOf(posted, 'CHN') - 15);
  expect(caught.military.service.officers[0]!.held).toBe('CHN');
  blocked(caught, { action: 'exchange', index: 0 });
  const recovered = run(caught, { action: 'recover', index: 0 });
  expect(recovered.nation.treasury).toBe(caught.nation.treasury - 3500);
  const watch = run(recruit(caught), { action: 'assign', index: 1, target: 'CHN', duty: 'watch' });
  const prisoner = outcome(watch, 'caught');
  const swapped = run(prisoner, { action: 'exchange', index: 0 });
  expect(swapped.military.service.officers[0]!.held).toBeNull();
  expect(swapped.military.service.prisoners).toEqual([]);
  blocked(swapped, { action: 'exchange', index: 0 });
});
it('turns a captured agent into a temporary source, then expires the source', () => {
  const caught = outcome(post('watch'), 'caught');
  const turned = run(run(caught, { action: 'turn', target: 'CHN' }), { action: 'recall', index: 0 });
  blocked(turned, { action: 'turn', target: 'CHN' });
  expect(advanceDays(turned, 31).military.service.reports[0]?.source).toBe('double');
  expect(advanceDays(turned, 180).military.service.doubles).toEqual([]);
});
it('uses an allied source only while eligible and clears stations on conquest', () => {
  const request = { action: 'share', ally: 'JPN', target: 'CHN' } as const;
  const s = post('brief');
  blocked(s, request);
  const joined = act(s, { type: 'SET_ALIGNMENT', country: 'JPN', kind: 'alliance' });
  const shared = run(joined, request);
  blocked(shared, request);
  const reported = settleService(shared);
  expect(reported.military.service.reports.some((r) => r.source === 'liaison' && r.origin === 'JPN')).toBe(true);
  expect(reported.military.rivals.CHN.sighting).not.toBeNull();
  const ended = act(shared, { type: 'BREAK_TREATY', treatyId: joined.diplomacy.treaties[0]!.id });
  expect(ended.military.service.pacts).toEqual([]);
  const conquered = takeControl(shared, 'USA', 'CHN', 'annex');
  expect(conquered.military.service.pacts).toEqual([]);
  expect(conquered.military.service.officers[0]!.post).toBeNull();
});
it('resumes the same reports, training and captures after reloading a mid-month save', () => {
  const s = advanceDays(run(recruit(post('observe')), { action: 'train', index: 1 }), 15);
  const loaded = parseSave(serializeSave(s, '2026-01-16T00:00:00.000Z'));
  if (!loaded.ok) throw Error(loaded.error);
  expect(hashState(advanceDays(loaded.save.state, 150))).toBe(hashState(advanceDays(s, 150)));
});

it('recalls influence immediately when either country declares war, keeping domestic watch', () => {
  const s = run(recruit(post('influence')), { action: 'assign', index: 1, target: 'CHN', duty: 'watch' });
  for (const war of [act(s, { type: 'DECLARE_WAR', rival: 'CHN' }), startWar(s, 'CHN', 'rival')]) {
    expect(war.military.service.officers[0]!.post).toBeNull();
    expect(war.military.service.officers[1]!.post?.duty).toBe('watch');
    blocked(war, { action: 'assign', index: 0, target: 'CHN', duty: 'influence' });
  }
});
it('reports exactly one capture when military counterintelligence intercepts a spy', () => {
  const s = run(recruit(newGame({ seed: 4 })), { action: 'assign', index: 0, target: 'MMR', duty: 'watch' });
  const a = advanceDays(s, 31).military.service;
  expect(a.prisoners).toEqual(['MMR']);
  expect(a.reports.map((r) => r.source)).toEqual(['caught']);
  expect(a.officers[0]!.post!.depth).toBe(1);
});
