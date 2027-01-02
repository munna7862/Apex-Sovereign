import { performAction } from '../../src/sim/diplomacy/ai';
import { Rng } from '../../src/sim/engine/rng';
import { expect, it } from 'vitest';
import { advanceDays, countriesInConflict, dispatch, parseSave, serializeSave, type ForeignLink } from '../../src/sim';
import { advanceWorld } from '../../src/sim/diplomacy/autonomy';
import { deepFreeze, newGame } from '../helpers';

it('runs all foreign countries and preserves their decisions after reload', () => {
  const game = advanceDays(newGame({ country: 'JPN' }), 365);
  const { nations, links } = game.diplomacy.globe;
  const subjects = Object.entries(game.military.rivals)
    .filter(([, r]) => r.annexed)
    .map(([id]) => id);
  expect(new Set([...Object.keys(nations), ...subjects])).toEqual(new Set(Object.keys(game.diplomacy.countries)));
  for (const id of subjects) expect(nations[id]).toBeUndefined();
  expect(nations.JPN).toBeUndefined();
  expect(nations.IND?.economy).not.toBe(1);
  expect(links.length).toBeGreaterThan(0);
  expect(links.every((l) => l.from !== 'JPN' && l.to !== 'JPN')).toBe(true);
  const loaded = parseSave(serializeSave(game, '2026-12-31T00:00:00.000Z'));
  if (!loaded.ok) throw Error(loaded.error);
  expect(advanceDays(loaded.save.state, 65)).toEqual(advanceDays(game, 65));
});

it.each([false, true])('observes war restrictions and settles conflicts, noWars=%s', (noWars) => {
  let state = newGame({ options: { noWars } });
  const seen = new Set<string>();
  for (let i = 1; i <= 120; i++) {
    state = advanceWorld({ ...state, clock: { ...state.clock, tick: i * 30 } });
    const { links, news } = state.diplomacy.globe;
    expect(news.length).toBeLessThanOrEqual(40);
    expect(new Set(links.map((l) => [l.from, l.to].sort().join())).size).toEqual(links.length);
    const fighters = links.filter((l) => l.kind === 'war').flatMap((l) => [l.from, l.to]);
    expect(new Set(fighters).size).toBe(fighters.length);
    for (const id of fighters) expect(countriesInConflict(state).has(id)).toBe(true);
    for (const link of links) seen.add(link.kind);
  }
  expect([...seen].sort()).toEqual(
    (noWars
      ? ['trade', 'enemy', 'alliance', 'sanctions']
      : ['trade', 'enemy', 'alliance', 'sanctions', 'war', 'peace']
    ).sort(),
  );
});

it('applies economic consequences and war losses without mutating player treaties', () => {
  const game = newGame();
  const link = (kind: ForeignLink['kind']): ForeignLink => ({ from: 'USA', to: 'CAN', kind, since: 0, until: 180 });
  const run = (kind: ForeignLink['kind']) =>
    advanceWorld(
      deepFreeze({ ...game, diplomacy: { ...game.diplomacy, globe: { nations: {}, links: [link(kind)], news: [] } } }),
    ).diplomacy;
  expect(run('trade').globe.nations.CAN!.economy).toBeGreaterThan(run('sanctions').globe.nations.CAN!.economy);
  expect(run('war').globe.nations.USA!.defence).toBeLessThan(1);
  expect(run('alliance').treaties).toEqual([]);
});

it('responds to a powerful player declaring a country an enemy', () => {
  const game = newGame({ country: 'USA' });
  const result = dispatch(game, { type: 'SET_ALIGNMENT', country: 'CAN', kind: 'enemy' });
  if (!result.ok) throw Error(result.error);
  expect(advanceWorld(result.state).diplomacy.globe.nations.CAN!.goal).toBe('security');
  expect(advanceWorld(game).diplomacy.globe.nations.CAN!.goal).toBe('commerce');
});

it('checks an outstanding offer against the partner economy after war losses', () => {
  const game = newGame({ country: 'SGP' });
  const offered = performAction(game, 'MMR', 'offerDeal', new Rng(game.rng));
  const command = { type: 'ACCEPT_OFFER', offerId: offered.diplomacy.offers[0]!.id } as const;
  expect(dispatch(offered, command).ok).toBe(true);
  offered.diplomacy.globe.links.push({ from: 'CHN', to: 'MMR', kind: 'war', since: 0, until: 180 });
  expect(dispatch(advanceWorld(offered), command).ok).toBe(false);
});

it('isolates escalation rolls from unrelated rivalries', () => {
  const game = newGame();
  const enemy = (from: string, to: string): ForeignLink => ({ from, to, kind: 'enemy', since: 0, until: 270 });
  const result = (seed: number, links: ForeignLink[]) =>
    advanceWorld({
      ...game,
      meta: { ...game.meta, seed },
      clock: { ...game.clock, tick: 90 },
      diplomacy: { ...game.diplomacy, globe: { nations: {}, links, news: [] } },
    }).diplomacy.globe.links.find((l) => l.from === 'CHN' && l.to === 'MMR')!.kind;
  const pair = enemy('CHN', 'MMR');
  const outcomes = new Set<string>();
  for (let seed = 1; seed <= 80; seed++) {
    const single = result(seed, [pair]);
    outcomes.add(single);
    expect(result(seed, [enemy('BRA', 'ARG'), pair])).toBe(single);
  }
  expect(outcomes).toEqual(new Set(['enemy', 'war']));
});
