import { baseRelation, foreignCountries } from '../content/world';
import type { CountryState, DiplomacyState } from '../state/types';
import { START_REPUTATION } from './constants';

/** Every country starts at its content relation with no treaties, offers or incidents. Draws nothing from the RNG. */
export function openingDiplomacy(player = 'IND'): DiplomacyState {
  const countries: Record<string, CountryState> = {};
  for (const c of foreignCountries({ diplomacy: { player } })) {
    countries[c.id] = {
      relation: baseRelation(player, c),
      incidents: 0,
      embassy: false,
      sanctioned: false,
      proposalReadyTick: 0,
      aidReadyTick: 0,
    };
  }
  return {
    player,
    timeline: [],
    globe: { nations: {}, links: [], news: [] },
    countries,
    treaties: [],
    offers: [],
    conflicts: [],
    reputation: START_REPUTATION,
    worldTension: 20,
    ai: {},
  };
}
