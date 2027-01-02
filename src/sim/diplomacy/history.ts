import { WAR_COUNTRIES } from '../content/military';
import type { RivalId } from '../content/ids';
import type { GameState, WorldEvent } from '../state/types';

export function remember(state: GameState, kind: WorldEvent['kind'], from: string, to: string): GameState {
  const event = { kind, from, to, tick: state.clock.tick };
  return { ...state, diplomacy: { ...state.diplomacy, timeline: [...state.diplomacy.timeline, event].slice(-180) } };
}

export function ruler(state: GameState, id: RivalId) {
  const r = state.military.rivals[id];
  return r.annexed ? (r.dominion?.owner ?? state.diplomacy.player) : id;
}

// Rewind control changes from the live map. No snapshots or reconstruction from a new seed.
export function controlAt(state: GameState, position = state.diplomacy.timeline.length) {
  const owners: Record<string, string> = {};
  for (const id of WAR_COUNTRIES) owners[id] = ruler(state, id);
  const events = state.diplomacy.timeline;
  for (let i = events.length - 1; i >= Math.max(0, position); i--) {
    const event = events[i]!;
    switch (event.kind) {
      case 'annex':
      case 'puppet':
      case 'protectorate':
        owners[event.to] = event.to;
        break;
      case 'independence':
        owners[event.to] = event.from;
        break;
    }
  }
  return owners;
}
