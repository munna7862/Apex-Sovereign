import { openingService } from './serviceState';
import { RIVAL_CONTENT, UNIT_CONTENT, WAR_COUNTRIES } from '../content/military';
import { DOMAINS, UNITS, type DomainId, type RivalId, type UnitId } from '../content/ids';
import type { MilitaryState, RivalState } from '../state/types';
import { START_COUNTER_INTEL, START_DETERRENCE, START_MORALE, START_READINESS } from './constants';

export const RIVAL_START_READINESS = 70;

export function openingRival(id: RivalId): RivalState {
  const content = RIVAL_CONTENT[id];
  return {
    strength: content.strength,
    readiness: RIVAL_START_READINESS,
    recoverUntilTick: null,
    sighting: null,
    annexed: false,
  };
}

/** National armed forces at the start of a term. Deterministic: it draws nothing from the RNG. */
export function openingMilitary(scale = 1, landlocked = false, population = Infinity): MilitaryState {
  // Keep whole formations within the available pool of personnel, even for microstates.
  const fullCrew = UNITS.reduce((sum, u) => sum + UNIT_CONTENT[u].start * UNIT_CONTENT[u].crew, 0);
  const limit = (population * 0.05) / fullCrew;
  return {
    forces: Object.fromEntries(
      UNITS.map((u) => {
        const unit = UNIT_CONTENT[u];
        const count =
          landlocked && unit.domain === 'sea'
            ? 0
            : Math.min(Math.round(unit.start * scale), Math.floor(unit.start * limit));
        return [u, count];
      }),
    ) as Record<UnitId, number>,
    readiness: START_READINESS,
    morale: START_MORALE,
    tech: Object.fromEntries(DOMAINS.map((d) => [d, 1])) as Record<DomainId, 1 | 2 | 3>,
    research: null,
    queue: [],
    drills: [],
    drillReports: [],
    deterrence: START_DETERRENCE,
    counterIntel: START_COUNTER_INTEL,
    intelOps: [],
    service: openingService(),
    fundingRatio: 1.02,
    rivals: Object.fromEntries(WAR_COUNTRIES.map((r) => [r, openingRival(r)])) as Record<RivalId, RivalState>,
    wars: [],
    warHistory: [],
    nuclear: {
      active: false,
      research: 0,
      enrichment: 0,
      warheads: 0,
      doctrine: 'noFirstUse',
      monthsSinceWarhead: 0,
    },
  };
}
