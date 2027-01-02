import { z } from 'zod';
import raw from '../../../content/deposits.json';
import { scenarioFor } from './scenarios';
import type { Resource } from './ids';

const ids = z.array(z.string().refine((id) => !!scenarioFor(id)));
const extra = z.strictObject({ gold: ids, rareEarths: ids }).parse(raw);
// Scenario deposits are abstract production lots, not geological measurements.
export function reserves(id: string, r: Resource) {
  const profile = scenarioFor(id);
  const major = r === 'gold' || r === 'rareEarths' ? extra[r].includes(id) : profile.resources.includes(r);
  return major ? 6 + Math.min(18, Math.floor(Math.sqrt(profile.population / 1e6))) : 0;
}
