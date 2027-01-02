import { RIVALS, SECTORS, type RivalId } from '../content/ids';
import { RIVAL_CONTENT, WAR_COUNTRIES } from '../content/military';
import { scenarioFor } from '../content/scenarios';
import { adjustRelation, hasTreaty } from '../diplomacy/relations';
import { receive } from '../finance/receipts';
import { appendLog } from '../state/log';
import type { GameState } from '../state/types';
import { independence } from '../diplomacy/empires';
import { ruler, remember } from '../diplomacy/history';
import { defenceBlocs } from '../diplomacy/blocs';
import { openingRival } from './opening';
import { patchRival } from './rivals';
import { militaryStrength } from './strength';

export function campaignShares(state: GameState, id: RivalId) {
  const home = scenarioFor(state.diplomacy.player),
    target = scenarioFor(id);
  if ((RIVALS as readonly string[]).includes(id)) return RIVAL_CONTENT[id];
  return {
    gdpShare: Math.min(0.45, target.gdpUsd / home.gdpUsd),
    populationShare: Math.min(0.35, target.population / home.population),
  };
}

// Use public estimates for foreign forces. Actual readiness and recon stay behind the fog of war.
export function defenceEstimate(state: GameState, id: RivalId) {
  return id === state.diplomacy.player
    ? militaryStrength(state.military)
    : RIVAL_CONTENT[id].strength * (state.diplomacy.globe.nations[id]?.defence ?? 1);
}
// Outside combat, generated opponents store unscaled forces. Both recon and mobilisation
// apply the current defence index exactly once. During combat and recovery losses are absolute.
export function campaignForce(state: GameState, id: RivalId) {
  const current = state.military.rivals[id];
  if (
    (RIVALS as readonly string[]).includes(id) ||
    current.annexed ||
    state.military.wars.some((w) => w.rival === id) ||
    (current.recoverUntilTick ?? 0) > state.clock.tick
  )
    return { base: current, ready: current };
  const base = current.recoverUntilTick === null ? current : { ...openingRival(id), sighting: current.sighting };
  return { base, ready: { ...base, strength: base.strength * (state.diplomacy.globe.nations[id]?.defence ?? 1) } };
}

export function militaryRanking(state: GameState) {
  return WAR_COUNTRIES.filter((id) => !state.military.rivals[id].annexed)
    .map((id) => ({ id, strength: defenceEstimate(state, id) }))
    .sort((a, b) => b.strength - a.strength);
}

export function coalition(state: GameState, target: RivalId) {
  const { player, treaties, globe } = state.diplomacy;
  const ours = treaties
    .filter((t) => t.type === 'alliance')
    .map((t) => t.parties.find((id) => id !== player) as RivalId);
  const theirs = globe.links
    .filter((l) => l.kind === 'alliance' && (l.from === target || l.to === target))
    .map((l) => (l.from === target ? l.to : l.from) as RivalId);
  for (const group of defenceBlocs(state, target)) {
    if (group.includes(player))
      for (const member of group) if (!ours.includes(member as RivalId)) ours.push(member as RivalId);
    if (group.includes(target))
      for (const member of group) if (!theirs.includes(member as RivalId)) theirs.push(member as RivalId);
  }
  const available = (id: RivalId) =>
    id !== target &&
    id !== player &&
    !state.military.rivals[id].annexed &&
    !state.military.wars.some((w) => w.rival === id) &&
    !globe.links.some((l) => l.kind === 'war' && (l.from === id || l.to === id));
  const side = (members: RivalId[], leader: string) => {
    const allies = members.filter(available);
    for (const id of WAR_COUNTRIES) {
      const r = state.military.rivals[id];
      if (r.dominion?.owner === leader && r.dominion.rule === 'protectorate' && (r.resistance ?? 0) < 75)
        allies.push(id);
    }
    return {
      allies,
      bonus: Math.min(
        0.4,
        allies.reduce((sum, id) => sum + Math.min(0.15, defenceEstimate(state, id) / 500), 0),
      ),
    };
  };
  return {
    home: side(
      ours.filter((id) => !theirs.includes(id)),
      player,
    ),
    away: side(
      theirs.filter((id) => !ours.includes(id) && !hasTreaty(state, id, 'nonAggression')),
      target,
    ),
  };
}

export const RELIEF_COST = 2500;
export const resistanceOf = (state: GameState, id: RivalId) => state.military.rivals[id].resistance ?? 35;
export const occupiedCountries = (state: GameState) =>
  WAR_COUNTRIES.filter((id) => state.military.rivals[id].annexed && ruler(state, id) === state.diplomacy.player);

export function administer(state: GameState, id: RivalId, action: 'relief' | 'release' | 'revolt') {
  const name = RIVAL_CONTENT[id].name;
  if (action === 'relief') {
    const next = patchRival(state, id, { resistance: Math.max(0, resistanceOf(state, id) - 25) });
    return { ...next, nation: { ...next.nation, treasury: next.nation.treasury - RELIEF_COST } };
  }
  // Reverse the original proportional gains, preserving subsequent growth and other annexations.
  const rule = state.military.rivals[id].dominion?.rule ?? 'annex';
  const shares = rule === 'annex' ? campaignShares(state, id) : { gdpShare: 0, populationShare: 0 };
  const sectors = { ...state.economy.sectors };
  for (const s of SECTORS) sectors[s] = { ...sectors[s], output: sectors[s].output / (1 + shares.gdpShare) };
  let next = independence(state, id);
  next = {
    ...next,
    economy: { ...next.economy, sectors },
    nation: { ...next.nation, population: next.nation.population / (1 + shares.populationShare) },
  };
  next = adjustRelation(next, id, action === 'release' ? 35 : -35);
  return appendLog(next, {
    severity: action === 'release' ? 'info' : 'warning',
    category: 'military',
    title: `${name} regained independence`,
    body:
      action === 'release'
        ? 'The occupation has ended by agreement. Population and output have returned to the independent state.'
        : 'Resistance reached 100%. Local authorities have restored independence.',
  });
}

export const TRIBUTE = 600;
export function settleOccupations(state: GameState) {
  let next = state;
  for (const id of WAR_COUNTRIES) {
    const r = state.military.rivals[id];
    if (!r.annexed) continue;
    const owner = ruler(state, id),
      mine = owner === state.diplomacy.player;
    const rule = r.dominion?.rule ?? 'annex';
    const fighting = mine
      ? state.military.wars.length > 0
      : state.military.wars.some((w) => w.rival === owner) ||
        state.diplomacy.globe.links.some((l) => l.kind === 'war' && (l.from === owner || l.to === owner));
    const old = resistanceOf(state, id);
    const rise = rule === 'protectorate' ? 2 : rule === 'puppet' ? 4 : 3;
    const resistance = Math.min(100, old + rise * (fighting ? 2 : 1));
    const name = RIVAL_CONTENT[id].name;
    if (resistance >= 100) {
      next = mine ? administer(next, id, 'revolt') : independence(next, id);
      continue;
    }
    next = patchRival(next, id, { resistance });
    if (resistance >= 75 && old < 75) {
      next = remember(next, 'civilWar', owner, id);
      if (mine)
        next = appendLog(next, {
          severity: 'warning',
          category: 'military',
          title: `Separatist uprising in ${name}`,
          body: 'Your forces lose readiness each month. Fund relief to lower resistance below 75% or restore independence.',
        });
    }
    if (!mine) continue;
    if (resistance >= 75)
      next = { ...next, military: { ...next.military, readiness: Math.max(0, next.military.readiness - 2) } };
    else if (rule === 'puppet') next = receive(next, 'reparations', TRIBUTE);
  }
  return next;
}
