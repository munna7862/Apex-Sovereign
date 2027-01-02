import type { System } from '../engine/system';
import { settleService } from '../military/service';
import { settleDiplomacy } from '../diplomacy/monthly';

/**
 * Monthly diplomacy: treaties and offers, reputation and world tension, relation drift, the focus nations’
 * decisions (including a rival’s declaration of war) and incidents among the other countries.
 */
export const diplomacyMonthlySystem: System = {
  id: 'diplomacy-monthly',
  cadence: 'monthly',
  run(state, { rng }) {
    if (state.status.kind === 'over') return state;
    const next = settleService(settleDiplomacy(state, rng));
    if (!next.market.world.blockade) return next;
    return { ...next, market: { ...next.market, world: { ...next.market.world, blockade: null } } };
  },
};
