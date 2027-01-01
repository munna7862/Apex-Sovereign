import { it, expect } from 'vitest';
import {
  raiseEvent,
  pendingView,
  PLAYABLE_COUNTRIES,
  advanceDays,
  dispatch,
  parseSave,
  serializeSave,
  hasTreaty,
  relationOf,
  deterrenceTarget,
  partnerProblem,
  type Command,
  type GameState,
} from '../../src/sim';
import { newGame, deepFreeze } from '../helpers';

function act(game: GameState, command: Command) {
  const result = dispatch(game, command);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

it('can govern every country without duplicating it in foreign affairs', () => {
  for (const { id, name } of PLAYABLE_COUNTRIES) {
    const game = advanceDays(newGame({ country: id }), 32);
    expect(game.nation.name).toBe(name);
    expect(game.diplomacy.player).toBe(id);
    expect(Object.keys(game.diplomacy.countries)).toHaveLength(PLAYABLE_COUNTRIES.length - 1);
    expect(game.diplomacy.countries[id]).toBeUndefined();
    expect(game.diplomacy.ai[id]).toBeUndefined();
    expect(dispatch(game, { type: 'SET_ALIGNMENT', country: id, kind: 'enemy' }).ok).toBe(false);
    expect(dispatch(game, { type: 'OPEN_EMBASSY', country: id }).ok).toBe(false);
    expect(partnerProblem(game, id)).not.toBeNull();
  }
  expect(() => newGame({ country: '???' })).toThrow();
}, 20000);

it('keeps alliances, rivalry and treaty ownership through a save', () => {
  const japan = deepFreeze(newGame({ country: 'JPN' }));
  const ally = act(japan, { type: 'SET_ALIGNMENT', country: 'IND', kind: 'alliance' });
  expect(deterrenceTarget(ally)).toBeCloseTo(deterrenceTarget(japan) + 5);
  expect(dispatch(ally, { type: 'IMPOSE_SANCTIONS', country: 'IND' }).ok).toBe(false);
  expect(dispatch(ally, { type: 'SET_ALIGNMENT', country: 'IND', kind: 'enemy' }).ok).toBe(false);
  const rival = act(ally, { type: 'SET_ALIGNMENT', country: 'CHN', kind: 'enemy' });
  expect(relationOf(rival, 'CHN')).toBeLessThanOrEqual(-60);
  expect(partnerProblem(rival, 'CHN')).toMatch(/rivalry/);
  expect(dispatch(rival, { type: 'PROPOSE_PACT', country: 'CHN' }).ok).toBe(false);
  const result = parseSave(serializeSave(advanceDays(rival, 65), '2026-10-18T00:00:00.000Z'));
  if (!result.ok) throw new Error(result.error);
  const loaded = result.save.state;
  expect(loaded.diplomacy.player).toBe('JPN');
  expect(loaded.diplomacy.treaties[0]?.parties).toEqual(['JPN', 'IND']);
  expect(hasTreaty(loaded, 'CHN', 'enemy')).toBe(true);
  const ended = act(loaded, { type: 'BREAK_TREATY', treatyId: loaded.diplomacy.treaties[0]!.id });
  expect(hasTreaty(ended, 'IND', 'alliance')).toBe(false);
  expect(ended.diplomacy.reputation).toBeLessThan(loaded.diplomacy.reputation);
});

it('blocks war with the player and allies, and ends friendly deals on declaring an enemy', () => {
  const friendly = act(newGame(), { type: 'SEND_AID', country: 'LKA', size: 'large' });
  const allied = act(friendly, { type: 'SET_ALIGNMENT', country: 'LKA', kind: 'alliance' });
  expect(dispatch(allied, { type: 'DECLARE_WAR', rival: 'LKA' }).ok).toBe(false);
  const china = newGame({ country: 'CHN' });
  expect(dispatch(china, { type: 'DECLARE_WAR', rival: 'CHN' }).ok).toBe(false);
  expect(dispatch(china, { type: 'SET_ALIGNMENT', country: 'IND', kind: 'alliance' }).ok).toBe(false);
  const embassy = act(newGame(), { type: 'OPEN_EMBASSY', country: 'JPN' });
  const enemy = act(embassy, { type: 'SET_ALIGNMENT', country: 'JPN', kind: 'enemy' });
  expect(hasTreaty(enemy, 'JPN', 'embassy')).toBe(false);
  const neutral = act(enemy, { type: 'BREAK_TREATY', treatyId: enemy.diplomacy.treaties[0]!.id });
  expect(hasTreaty(neutral, 'JPN', 'enemy')).toBe(false);
});

it('shows and applies the same foreign relation when playing as the original target', () => {
  const state = raiseEvent(newGame({ country: 'MMR' }), 'maritime-incident-south');
  const pending = state.events.pending[0]!;
  const choice = pendingView(state, pending)!.choices.find((c) => c.choice.id === 'negotiate')!;
  expect(choice.lines.some((line) => line.text.includes('India'))).toBe(true);
  const next = act(state, { type: 'RESOLVE_EVENT', pendingId: pending.id, choiceId: 'negotiate' });
  expect(relationOf(next, 'IND')).toBe(relationOf(state, 'IND') + 3);
});

it('rechecks a summit invitation after declaring its host an enemy', () => {
  const state = raiseEvent(newGame(), 'summit-invitation', null, 'JPN');
  const enemy = act(state, { type: 'SET_ALIGNMENT', country: 'JPN', kind: 'enemy' });
  const pending = enemy.events.pending[0]!;
  expect(pendingView(enemy, pending)!.choices.find((c) => c.choice.id === 'attend')?.problem).toMatch(/rivalry/);
  const result = dispatch(enemy, { type: 'RESOLVE_EVENT', pendingId: pending.id, choiceId: 'attend' });
  expect(result.ok).toBe(false);
  expect(result.state).toBe(enemy);
  expect(act(enemy, { type: 'RESOLVE_EVENT', pendingId: pending.id, choiceId: 'decline' }).events.pending).toHaveLength(
    0,
  );
});

it('keeps a declared rivalry when war starts', () => {
  const enemy = act(newGame(), { type: 'SET_ALIGNMENT', country: 'LKA', kind: 'enemy' });
  const war = act(enemy, { type: 'DECLARE_WAR', rival: 'LKA' });
  expect(hasTreaty(war, 'LKA', 'enemy')).toBe(true);
});
