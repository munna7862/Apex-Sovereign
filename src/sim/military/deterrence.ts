import { RIVALS } from '../content/ids';
import { clamp } from '../security/unrest';
import type { GameState } from '../state/types';
import { nuclearDeterrence } from './nuclear';
import { militaryStrength, rivalEffective } from './strength';

/** Where deterrence is heading: how India’s army compares with the strongest rival, plus any declared arsenal. */
export function deterrenceTarget(state: Pick<GameState, 'military' | 'diplomacy'>): number {
  const mine = militaryStrength(state.military);
  const strongest = Math.max(
    1,
    ...RIVALS.filter((id) => id !== state.diplomacy.player).map((r) => rivalEffective(state.military.rivals[r])),
  );
  const support = Math.min(15, 5 * state.diplomacy.treaties.filter((t) => t.type === 'alliance').length);
  return clamp(support + 40 * (mine / strongest) + nuclearDeterrence(state.military.nuclear), 0, 100);
}
