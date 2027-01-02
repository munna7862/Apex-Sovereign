import { closeStation } from '../military/serviceState';
import { WAR_COUNTRIES } from '../content/military';
import type { RivalId } from '../content/ids';
import { COUNTRY_CONTENT } from '../content/world';
import { patchMilitary } from '../military/forces';
import { patchRival } from '../military/rivals';
import { openingRival } from '../military/opening';
import { appendLog } from '../state/log';
import type { GameState, Rule } from '../state/types';
import { foreignPower, removeForeignNation } from './autonomy';
import { defenceBlocs } from './blocs';
import { remember, ruler } from './history';
import { dissolveTies, adjustReputation } from './treaties';
import { atWarWithCountry, isAnnexed } from './relations';

export const CONFERENCE_COST = 4000;
export function mediate(state: GameState, from: string, to: string): GameState | null {
  const { globe } = state.diplomacy;
  const war = globe.links.find((l) => l.kind === 'war' && l.from === from && l.to === to);
  if (!war || state.nation.treasury < CONFERENCE_COST || atWarWithCountry(state, from) || atWarWithCountry(state, to))
    return null;
  const peace = { ...war, kind: 'peace' as const, since: state.clock.tick, until: state.clock.tick + 365 };
  const next = {
    ...state,
    nation: { ...state.nation, treasury: state.nation.treasury - CONFERENCE_COST },
    diplomacy: {
      ...state.diplomacy,
      worldTension: Math.max(0, state.diplomacy.worldTension - 4),
      globe: {
        ...globe,
        links: globe.links.map((l) => (l === war ? peace : l)),
        news: [peace, ...globe.news].slice(0, 40),
      },
    },
  };
  return remember(adjustReputation(next, 3), 'conference', from, to);
}

export function independence(state: GameState, id: RivalId) {
  const owner = ruler(state, id);
  const next = patchMilitary(state, {
    rivals: { ...state.military.rivals, [id]: { ...openingRival(id), recoverUntilTick: state.clock.tick + 730 } },
  });
  return remember(next, 'independence', owner, id);
}

export function takeControl(state: GameState, owner: string, id: RivalId, rule: Rule) {
  let next = state;
  // A defeated government cannot keep subjects. Each secession is separately replayable.
  for (const subject of WAR_COUNTRIES)
    if (next.military.rivals[subject].dominion?.owner === id) next = independence(next, subject);
  next = closeStation(removeForeignNation(next, id), id);
  next = dissolveTies(next, id, false);
  next = { ...next, military: { ...next.military, intelOps: next.military.intelOps.filter((op) => op.target !== id) } };
  next = patchRival(next, id, {
    annexed: true,
    dominion: { owner, rule },
    resistance: rule === 'protectorate' ? 15 : 35,
    readiness: 0,
    strength: 0,
    sighting: null,
  });
  return remember(next, rule, owner, id);
}

// Resolve decisive foreign wars before expiring the old Phase 12 links. A stalemate still ends in peace.
export function settleEmpires(state: GameState) {
  if (state.meta.options.noWars) return state;
  let next = state;
  const wars = state.diplomacy.globe.links.filter((l) => l.kind === 'war' && state.clock.tick - l.since >= 90);
  if (!wars.length) return state;
  const blocs = defenceBlocs(state);
  const power = (id: string) =>
    Math.max(1, foreignPower(state.diplomacy, COUNTRY_CONTENT[id]!)) *
    (1 + Math.min(0.4, ((blocs.find((g) => g.includes(id))?.length ?? 1) - 1) * 0.1));
  for (const war of wars) {
    const { from, to } = war;
    if ([from, to].some((id) => atWarWithCountry(next, id) || isAnnexed(next, id))) continue;
    const a = power(from),
      b = power(to);
    const winner = a >= b ? from : to;
    const loser = (a >= b ? to : from) as RivalId;
    const edge = Math.max(a, b) / Math.min(a, b);
    if (edge < (state.clock.tick >= war.until ? 1.35 : 2.1)) continue;
    const rule: Rule =
      COUNTRY_CONTENT[winner]!.aggression >= 50 || edge >= 4 ? 'annex' : edge >= 2 ? 'puppet' : 'protectorate';
    next = takeControl(next, winner, loser, rule);
    const victor = COUNTRY_CONTENT[winner]!.name,
      defeated = COUNTRY_CONTENT[loser]!.name;
    next = appendLog(next, {
      category: 'diplomacy',
      severity: 'warning',
      title: `${victor} takes control of ${defeated}`,
      body: 'The war has ended. Review the new borders and balance of power on the World screen.',
    });
  }
  return next;
}
