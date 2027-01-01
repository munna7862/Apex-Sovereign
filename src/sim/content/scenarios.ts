import { z } from 'zod';
import raw from '../../../content/scenarios.json';
import { GOODS } from './ids';

const row = z.strictObject({
  population: z.number().int().positive(),
  gdpUsd: z.number().positive(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  rate: z.number().positive(),
  government: z.enum(['monarchy', 'parliamentary', 'presidential', 'mixed', 'other']),
  resources: z.array(z.enum(GOODS)),
  landlocked: z.boolean(),
  hdi: z.number().min(0).max(1).nullable(),
  debtPct: z.number().nonnegative().nullable(),
  reservesUsd: z.number().nonnegative().nullable(),
  defenceUsd: z.number().nonnegative().nullable(),
  borders: z.array(z.string()),
});
export type Scenario = z.infer<typeof row>;
const profiles = z.record(z.string().regex(/^[A-Z]{3}$/), row).parse(raw);
export function scenarioFor(id: string): Scenario {
  const profile = profiles[id];
  if (!Object.hasOwn(profiles, id) || !profile) throw new Error(`Unknown scenario ${id}`);
  return profile;
}
for (const [id, s] of Object.entries(profiles)) {
  for (const other of s.borders)
    if (id === other || !scenarioFor(other).borders.includes(id)) throw new Error(`Invalid border ${id}-${other}`);
}
