import { scenarioFor } from '../content/scenarios';
import { COUNTRY_CONTENT } from '../content/world';
import { START_DEBT_TO_GDP, START_GDP, START_HDI } from '../economy/constants';
import { DIFFICULTY_RULES } from './difficulty';
import type { Difficulty, NationState } from './types';

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

// The ledger stays in common game units. Convert the same share of opening GDP
// into national currency for the player, including after growth and inflation.
export function domesticAmount(nation: NationState, amount: number) {
  const base = nation.baseline;
  return base ? (amount / START_GDP) * base.gdpUsd * base.rate : amount * 1e7;
}

export function countryStart(id: string, difficulty: Difficulty) {
  const s = scenarioFor(id);
  const hdi = s.hdi ?? clamp(0.46 + 0.085 * Math.log(s.gdpUsd / s.population / 500), 0.4, 0.93);
  const debt = clamp((s.debtPct ?? 56) / 100, 0.08, 0.85) + START_DEBT_TO_GDP[difficulty] - START_DEBT_TO_GDP.normal;
  const reserveShare = (s.reservesUsd ?? s.gdpUsd * 0.15) / s.gdpUsd;
  const treasury = Math.round(
    DIFFICULTY_RULES[difficulty].treasury * (id === 'IND' ? 1 : clamp(0.85 + reserveShare, 0.85, 1.25)),
  );
  const relativeSpending = s.defenceUsd === null ? (COUNTRY_CONTENT[id]!.power / 75) ** 3 : s.defenceUsd / 85e9;
  const forces = id === 'IND' ? 1 : clamp(Math.cbrt(relativeSpending), 0.01, 1.6);
  const baseline = { population: s.population, hdi, gdpUsd: s.gdpUsd, rate: s.rate, currency: s.currency };
  return { baseline, debt: id === 'IND' ? START_DEBT_TO_GDP[difficulty] : debt, treasury, forces };
}

export const serviceScale = (hdi: number) => clamp(1 + (hdi - START_HDI) * 0.75, 0.78, 1.2);
