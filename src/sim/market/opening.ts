import { GOODS, RESOURCES, type GoodId, type Resource } from '../content/ids';
import type { MarketState } from '../state/types';

export const marketIndex = () => Object.fromEntries(GOODS.map((g) => [g, 1])) as Record<GoodId, number>;
export function openingWorldMarket(): MarketState['world'] {
  return {
    mined: false,
    round: 0,
    fx: 1,
    crisis: null,
    months: 0,
    union: [],
    blockade: null,
    rescueUntil: 0,
    extracted: Object.fromEntries(RESOURCES.map((r) => [r, 0])) as Record<Resource, number>,
    supply: marketIndex(),
    demand: marketIndex(),
  };
}
