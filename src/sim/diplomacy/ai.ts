import type { CountryId, SectorId } from '../content/ids';
import { RIVALS, type RivalId } from '../content/ids';
import { WAR_COUNTRIES } from '../content/military';
import { COUNTRY_CONTENT, focusCountries, nearby, type CountryContent } from '../content/world';
import { groupIndian } from '../engine/numberFormat';
import { Rng, seedRng } from '../engine/rng';
import { declarationChance } from '../military/rivals';
import { MAX_WARS, startWar } from '../military/war';
import { clamp } from '../security/unrest';
import { appendLog } from '../state/log';
import { AI_ACTIONS, type AiAction, type AiDecision, type GameState, type Offer } from '../state/types';
import { AI, ideologyMatch, MAX_OFFERS, MAX_TRADE_TREATIES, OFFER_DAYS, PACT_YEARS } from './constants';
import {
  addIncident,
  adjustRelation,
  atWarWithCountry as atWarWith,
  countryState,
  hasTreaty,
  indiaPower,
  isAnnexed,
  sanctionsIndia,
} from './relations';
import { foreignPower } from './autonomy';
import { activeTrade, partnerOf, signTreaty, tradeSizesFor, tradeValue } from './treaties';

export type Utilities = Record<AiAction, number>;
/** Marks an action the nation cannot take right now. Finite, so it survives a save. */
export const UNAVAILABLE = -9;

export interface AiScoring {
  utilities: Utilities;
  inputs: AiDecision['inputs'];
}

/**
 * Utility of each action for a focus nation: a weighted sum of its relation with India, the power ratio,
 * ideology match and India’s deterrence, plus noise. The same inputs feed the debug overlay, so what it
 * shows is exactly what the AI weighed.
 */
export function scoreActions(state: GameState, id: CountryId, noise: number): AiScoring {
  const content = COUNTRY_CONTENT[id] as CountryContent;
  const cs = countryState(state, id);
  const relation = cs.relation / 100;
  const hostility = -relation;
  const powerRatio =
    clamp(Math.log2(Math.max(foreignPower(state.diplomacy, content), 1) / indiaPower(state)), -2, 2) / 2;
  const ideology = ideologyMatch(content.outlook, state.politics.ideology);
  const deterrence = state.military.deterrence / 100;
  const aggression = content.aggression / 100;
  const tension = state.diplomacy.worldTension / 100;
  const hasPact = hasTreaty(state, id, 'alliance') || hasTreaty(state, id, 'nonAggression');
  const offersFrom = state.diplomacy.offers.filter((o) => o.from === id).length;

  const w = AI;
  const u = {} as Utilities;
  const canOffer =
    !sanctionsIndia(state, id) &&
    cs.relation > 5 &&
    !hasTreaty(state, id, 'enemy') &&
    !cs.sanctioned &&
    offersFrom === 0 &&
    state.diplomacy.offers.length < MAX_OFFERS &&
    activeTrade(state).length < MAX_TRADE_TREATIES &&
    tradeSizesFor(state, id).length > 0 &&
    !atWarWith(state, id);
  u.offerDeal = canOffer
    ? w.offer.base +
      w.offer.relation * relation +
      w.offer.ideology * ideology +
      w.offer.balance * (1 - Math.abs(powerRatio)) +
      noise
    : UNAVAILABLE;
  const canPact =
    cs.relation > 15 &&
    !hasPact &&
    !hasTreaty(state, id, 'enemy') &&
    !cs.sanctioned &&
    offersFrom === 0 &&
    state.diplomacy.offers.length < MAX_OFFERS &&
    !atWarWith(state, id);
  u.seekPact = canPact
    ? w.pact.base +
      w.pact.relation * relation +
      w.pact.ideology * ideology -
      w.pact.weakness * powerRatio +
      w.pact.deterrence * deterrence +
      noise
    : UNAVAILABLE;
  const canThreaten = cs.relation < w.threatenBelow && !hasPact && !atWarWith(state, id);
  u.threaten = canThreaten
    ? w.threaten.base +
      w.threaten.hostility * hostility +
      w.threaten.aggression * aggression +
      w.threaten.power * powerRatio +
      w.threaten.deterrence * deterrence +
      0.3 * tension +
      noise
    : UNAVAILABLE;
  const canSanction =
    foreignPower(state.diplomacy, content) >= w.sanctionPowerMin &&
    cs.relation < -25 &&
    !hasPact &&
    !sanctionsIndia(state, id) &&
    !atWarWith(state, id);
  u.sanction = canSanction
    ? w.sanction.base +
      w.sanction.hostility * hostility +
      w.sanction.aggression * aggression +
      w.sanction.power * powerRatio +
      w.sanction.deterrence * deterrence +
      noise
    : UNAVAILABLE;
  const canWar =
    (RIVALS as readonly string[]).includes(id) &&
    !hasPact &&
    !atWarWith(state, id) &&
    state.military.wars.length < MAX_WARS &&
    !state.military.rivals[id as keyof typeof state.military.rivals]?.annexed;
  u.declareWar = canWar
    ? w.war.base +
      w.war.hostility * hostility +
      w.war.aggression * aggression +
      w.war.power * powerRatio +
      w.war.deterrence * deterrence +
      w.war.ideology * ideology +
      noise
    : UNAVAILABLE;
  u.idle = w.idle;
  return { utilities: u, inputs: { relation, powerRatio, ideology, deterrence, noise } };
}

/** The action a nation prefers: the highest utility (ties go to idle, then the order of AI_ACTIONS). */
export function bestAction(utilities: Utilities): AiAction {
  let best: AiAction = 'idle';
  for (const a of AI_ACTIONS) if (utilities[a] > utilities[best]) best = a;
  return best;
}

const name = (id: CountryId) => COUNTRY_CONTENT[id]?.name ?? id;

/** Executes an AI action through the same functions the player’s commands use. */
export function performAction(state: GameState, id: CountryId, action: AiAction, rng: Rng): GameState {
  const content = COUNTRY_CONTENT[id] as CountryContent;
  switch (action) {
    case 'offerDeal': {
      const sizes = tradeSizesFor(state, id);
      const pick = sizes[Math.min(sizes.length - 1, 1)];
      if (!pick) return state;
      const sector = content.strengths[Math.floor(rng.next() * content.strengths.length)] as SectorId;
      // No offer India could not accept: it already holds a contract with this country in that sector.
      if (activeTrade(state).some((t) => partnerOf(t, state.diplomacy.player) === id && t.terms.sector === sector))
        return state;
      return raiseOffer(state, id, 'trade', 3, { sector, value: tradeValue(state, pick.size) });
    }
    case 'seekPact':
      return raiseOffer(state, id, 'nonAggression', PACT_YEARS, {});
    case 'threaten': {
      let next = adjustRelation(state, id, AI.threatRelation);
      next = addIncident(next, id, 8);
      if (nearby(state.diplomacy.player, content)) {
        next = {
          ...next,
          security: { ...next.security, borderTension: clamp(next.security.borderTension + 3, 0, 100) },
        };
      }
      return appendLog(next, {
        severity: 'warning',
        category: 'diplomacy',
        title: `${name(id)} issues a warning to ${state.nation.name}`,
        body: `${name(id)}’s government has made pointed statements about ${state.nation.name}’s conduct. A strong, visible military makes such talk less likely.`,
      });
    }
    case 'sanction': {
      let next = signTreaty(state, { type: 'sanctions', parties: [id, state.diplomacy.player], years: 1 });
      next = addIncident(next, id, 6);
      return appendLog(next, {
        severity: 'critical',
        category: 'diplomacy',
        title: `${name(id)} imposes sanctions on ${state.nation.name}`,
        body: `${name(id)} has restricted trade with ${state.nation.name} for a year. Growth will suffer until relations improve and the measures lapse.`,
      });
    }
    case 'declareWar':
      return startWar(state, id as Parameters<typeof startWar>[1], 'rival');
    case 'idle':
      return state;
  }
}

function raiseOffer(
  state: GameState,
  id: CountryId,
  type: Offer['type'],
  years: number,
  terms: Offer['terms'],
): GameState {
  const offer: Offer = {
    id: `ofr-${state.nextId}`,
    from: id,
    type,
    years,
    terms,
    raisedTick: state.clock.tick,
    expiresTick: state.clock.tick + OFFER_DAYS,
  };
  const next: GameState = {
    ...state,
    diplomacy: { ...state.diplomacy, offers: [...state.diplomacy.offers, offer] },
    nextId: state.nextId + 1,
  };
  return appendLog(next, {
    severity: 'good',
    category: 'diplomacy',
    title: type === 'trade' ? `${name(id)} proposes a trade contract` : `${name(id)} proposes a non-aggression pact`,
    body:
      type === 'trade'
        ? `${name(id)} offers a ${years}-year ${terms.sector} contract worth ₹${groupIndian(terms.value ?? 0)} crore a year. Answer on the Diplomacy screen within ${OFFER_DAYS} days.`
        : `${name(id)} proposes that neither country attacks the other for ${years} years. Answer on the Diplomacy screen within ${OFFER_DAYS} days.`,
  });
}

/**
 * Monthly: every focus nation scores its options and records why (for the debug overlay). It acts in some
 * months only. A rival’s war needs its own roll, the Phase 4 declaration chance, on top of preferring war.
 * Always draws the same number of random values per nation, so one nation’s choice never shifts another’s.
 */
export function runFocusAi(state: GameState, rng: Rng): GameState {
  let next = state;
  const ai: Record<CountryId, AiDecision> = { ...state.diplomacy.ai };
  for (const id of focusCountries(state)) {
    const noise = rng.range(-AI.noise, AI.noise);
    const acts = rng.chance(AI.actionRate);
    const warRoll = rng.chance(declarationChance(next, id));
    const { utilities, inputs } = scoreActions(next, id, noise);
    // An annexed state still draws its values (so no other nation's rolls shift) but no longer acts.
    if (isAnnexed(next, id)) {
      ai[id] = { tick: next.clock.tick, action: 'idle', acted: false, utilities, inputs };
      continue;
    }
    let action = bestAction({ ...utilities, declareWar: UNAVAILABLE });
    const wantsWar = warRoll && utilities.declareWar > UNAVAILABLE && utilities.declareWar >= utilities.idle;
    if (wantsWar) action = 'declareWar';
    const acted = action !== 'idle' && (wantsWar || acts);
    ai[id] = { tick: next.clock.tick, action, acted, utilities, inputs };
    if (acted) next = performAction(next, id, action, rng);
  }
  return { ...next, diplomacy: { ...next.diplomacy, ai } };
}

/** Outside the authored invasion roster, active enemies and exceptionally hostile governments
 * may attack after the same grace period. Dedicated rolls leave the domestic stream untouched. */
export function globalChallenges(state: GameState) {
  if (state.meta.options.noWars || state.military.wars.length >= MAX_WARS) return state;
  const rng = new Rng(seedRng(state.meta.seed ^ Math.imul(state.clock.tick, 0x51ed270b)));
  let challenger: RivalId | undefined;
  let best = 0;
  for (const id of WAR_COUNTRIES) {
    const roll = rng.next();
    if (id === state.diplomacy.player || (RIVALS as readonly string[]).includes(id) || isAnnexed(state, id)) continue;
    const relation = countryState(state, id).relation;
    if (relation > -55 && !hasTreaty(state, id, 'enemy')) continue;
    if (state.diplomacy.globe.links.some((l) => l.kind === 'war' && (l.from === id || l.to === id))) continue;
    const chance = Math.min(0.18, 4 * declarationChance(state, id));
    if (chance - roll > best) {
      best = chance - roll;
      challenger = id;
    }
  }
  return challenger ? startWar(state, challenger, 'rival') : state;
}
