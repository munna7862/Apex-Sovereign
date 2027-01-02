import { COUNTRY_CONTENT } from '../content/world';
import { WAR_COUNTRIES } from '../content/military';
import { militaryStrength } from '../military/strength';
import { nominalGdp } from '../economy/model';
import { START_GDP } from '../economy/constants';
import { scenarioFor } from '../content/scenarios';
import type { GameState } from '../state/types';
import { ruler } from './history';

// A joint defence bloc needs a sponsor and at least two compatible allies.
// Membership follows current agreements. The player has priority, followed by the largest groups.
export function defenceBlocs(state: GameState, proposedOpponent?: string) {
  const { player, treaties, globe } = state.diplomacy;
  const ties = new Map<string, string[]>();
  const blocked = new Set<string>();
  const key = (a: string, b: string) => (a < b ? a + b : b + a);
  function add(a: string, b: string, kind: string) {
    if (kind === 'alliance') {
      for (const [x, y] of [
        [a, b],
        [b, a],
      ] as const) {
        const list = ties.get(x) ?? [];
        if (!list.includes(y)) list.push(y);
        ties.set(x, list);
      }
    } else if (['war', 'enemy', 'sanctions'].includes(kind)) blocked.add(key(a, b));
  }
  for (const l of globe.links) add(l.from, l.to, l.kind);
  for (const t of treaties) add(t.parties[0], t.parties[1], t.type);
  if (proposedOpponent) add(player, proposedOpponent, 'war');
  for (const w of state.military.wars) add(player, w.rival, 'war');
  const used = new Set<string>();
  const groups: string[][] = [];
  for (const [leader, allies] of [...ties].sort(
    (a, b) => Number(b[0] === player) - Number(a[0] === player) || b[1].length - a[1].length,
  )) {
    if (used.has(leader) || allies.length < 2) continue;
    const members = [leader];
    for (const ally of allies)
      if (!used.has(ally) && members.every((m) => !blocked.has(key(m, ally)))) members.push(ally);
    if (members.length >= 3) {
      groups.push(members);
      for (const member of members) used.add(member);
    }
  }
  return groups;
}

export function superpowers(state: GameState) {
  const { player, globe } = state.diplomacy;
  const blocs = defenceBlocs(state);
  const subjects = new Map<string, number>();
  for (const id of WAR_COUNTRIES)
    if (state.military.rivals[id].annexed) {
      const owner = ruler(state, id);
      subjects.set(owner, (subjects.get(owner) ?? 0) + 1);
    }
  return WAR_COUNTRIES.filter((id) => !state.military.rivals[id].annexed)
    .map((id) => {
      const mine = id === player;
      const output =
        scenarioFor(id).gdpUsd * (mine ? nominalGdp(state.economy) / START_GDP : (globe.nations[id]?.economy ?? 1));
      const economy = Math.min(40, 40 * Math.sqrt(output / 30e12));
      const military = Math.min(
        40,
        (mine ? militaryStrength(state.military) : COUNTRY_CONTENT[id]!.power * (globe.nations[id]?.defence ?? 1)) *
          0.4,
      );
      const territories = subjects.get(id) ?? 0;
      const partners = (blocs.find((g) => g.includes(id))?.length ?? 1) - 1;
      const influence = Math.min(20, territories * 4 + partners * 2);
      return { id, territories, partners, score: economy + military + influence };
    })
    .sort((a, b) => b.score - a.score);
}
