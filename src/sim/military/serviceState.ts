import type { RivalId } from '../content/ids';
import { atWarWithCountry, relationOf, relationTarget } from '../diplomacy/relations';
import { z } from 'zod';
import { WAR_COUNTRIES } from '../content/military';
import type { GameState } from '../state/types';

export const DUTIES = ['brief', 'observe', 'influence', 'watch'] as const;
export type Duty = (typeof DUTIES)[number];
export const STAFF_LIMIT = 8;
export const PACT_LIMIT = 3;
const id = z.enum(WAR_COUNTRIES);
const count = z.number().int().nonnegative();
const post = z.object({ target: id, duty: z.enum(DUTIES), depth: count.max(3) });
const officer = z
  .object({ grade: count.min(1).max(3), course: count, post: post.nullable(), held: id.nullable() })
  .refine((o) => Number(!!o.course) + Number(!!o.post) + Number(!!o.held) <= 1);
const reportSchema = z.object({
  tick: count,
  target: id,
  source: z.enum([...DUTIES, 'liaison', 'double', 'exposed', 'caught', 'clear', 'missed']),
  goal: z.enum(['security', 'recovery', 'influence', 'commerce']).nullable(),
  outlook: z.number().min(-100).max(100).nullable(),
  stance: z.number().min(-100).max(100),
  pressure: z.enum(['war', 'guarded', 'friendly', 'neutral']),
  origin: id.nullable(),
});
export const serviceSchema = z
  .object({
    officers: z.array(officer).max(STAFF_LIMIT),
    priority: z.enum(['field', 'security']),
    prisoners: z.array(id).max(205),
    doubles: z.array(z.object({ target: id, until: count })).max(205),
    pacts: z.array(z.object({ ally: id, target: id })).max(PACT_LIMIT),
    reports: z.array(reportSchema).max(48),
    scandals: count,
  })
  .refine(
    (a) =>
      new Set(a.prisoners).size === a.prisoners.length &&
      new Set(a.doubles.map((d) => d.target)).size === a.doubles.length &&
      new Set(a.pacts.map((p) => p.ally)).size === a.pacts.length,
  );
export type Service = z.infer<typeof serviceSchema>;
export type Officer = Service['officers'][number];
export type Briefing = Service['reports'][number];
export const openingService = (): Service => ({
  officers: [],
  priority: 'field',
  prisoners: [],
  doubles: [],
  pacts: [],
  reports: [],
  scandals: 0,
});
export function servicePatch(s: GameState, change: Partial<Service>): GameState {
  return { ...s, military: { ...s.military, service: { ...s.military.service, ...change } } };
}
export function closeStation(s: GameState, id: string) {
  const a = s.military.service;
  if (!a.officers.length && !a.pacts.length) return s;
  return servicePatch(s, {
    officers: a.officers.map((o) => (o.held === id || o.post?.target === id ? { ...o, held: null, post: null } : o)),
    pacts: a.pacts.filter((p) => p.target !== id && p.ally !== id),
    prisoners: a.prisoners.filter((x) => x !== id),
    doubles: a.doubles.filter((x) => x.target !== id),
  });
}
export function stationBonus(s: GameState, id: string, preview?: Officer) {
  const a = s.military.service;
  const field = preview ?? a.officers.find((o) => o.post?.target === id && o.post.duty !== 'watch');
  return (
    (field?.post ? 0.025 * (field.grade + field.post.depth) : 0) +
    (a.doubles.some((d) => d.target === id && d.until > s.clock.tick) ? 0.1 : 0) +
    (a.pacts.some((p) => p.target === id) ? 0.05 : 0)
  );
}

export function report(s: GameState, target: RivalId, source: Briefing['source'], origin: RivalId | null = null) {
  const stance = relationOf(s, target);
  const informed = ['brief', 'liaison', 'double'].includes(source);
  const entry: Briefing = {
    tick: s.clock.tick,
    target,
    source,
    origin,
    stance,
    outlook: informed ? relationTarget(s, target) : null,
    goal: informed ? (s.diplomacy.globe.nations[target]?.goal ?? null) : null,
    pressure: atWarWithCountry(s, target) ? 'war' : stance < -30 ? 'guarded' : stance >= 25 ? 'friendly' : 'neutral',
  };
  return servicePatch(s, { reports: [entry, ...s.military.service.reports].slice(0, 48) });
}
