import { RIVAL_CONTENT, WAR_COUNTRIES } from '../content/military';
import type { RivalId } from '../content/ids';
import { intelligenceSkill } from '../departments/quality';
import {
  adjustRelation,
  addIncident,
  atWarWithCountry,
  hasTreaty,
  relationOf,
  relationTarget,
  sanctionsIndia,
} from '../diplomacy/relations';
import { adjustReputation } from '../diplomacy/treaties';
import { Rng, seedRng } from '../engine/rng';
import { appendLog } from '../state/log';
import type { GameState } from '../state/types';
import { campaignForce } from './campaign';
import { patchRival } from './rivals';
import {
  DUTIES,
  PACT_LIMIT,
  STAFF_LIMIT,
  servicePatch,
  stationBonus,
  type Briefing,
  type Duty,
  type Officer,
} from './serviceState';

export type AgencyOrder =
  | { action: 'recruit' }
  | { action: 'priority'; value: 'security' | 'field' }
  | { action: 'train' | 'recall' | 'exchange' | 'recover'; index: number }
  | { action: 'assign'; index: number; target: RivalId; duty: Duty }
  | { action: 'turn'; target: RivalId }
  | { action: 'share'; ally: RivalId; target: RivalId }
  | { action: 'end'; ally: RivalId };
export const FEES = {
  recruit: 1800,
  train: 1200,
  assign: 500,
  recover: 3500,
  turn: 2000,
  share: 900,
  recall: 0,
  exchange: 0,
  end: 0,
  priority: 0,
};
const free = (o: Officer) => !o.held && !o.course && !o.post;
const name = (id: RivalId) => RIVAL_CONTENT[id].name;
const independent = (s: GameState, id: RivalId) =>
  id !== s.diplomacy.player && WAR_COUNTRIES.includes(id) && !s.military.rivals[id].annexed;
export const sharingPartners = (s: GameState) =>
  WAR_COUNTRIES.filter(
    (id) =>
      independent(s, id) &&
      hasTreaty(s, id, 'alliance') &&
      !atWarWithCountry(s, id) &&
      !s.diplomacy.countries[id]!.sanctioned &&
      !sanctionsIndia(s, id),
  );
export function agencyProblem(s: GameState, c: AgencyOrder): string | null {
  const a = s.military.service;
  if (s.status.kind === 'over') return 'The game is over.';
  if (FEES[c.action] > 0 && s.nation.treasury < FEES[c.action]) return 'Insufficient treasury.';
  if ('target' in c && !independent(s, c.target)) return 'Choose an independent foreign government.';
  const o = 'index' in c && Number.isInteger(c.index) ? a.officers[c.index] : undefined;
  if ('index' in c && !o) return 'Select an officer.';
  switch (c.action) {
    case 'recruit':
      return a.officers.length >= STAFF_LIMIT ? 'Officer roster full.' : null;
    case 'priority':
      return ['security', 'field'].includes(c.value) ? null : 'Unknown priority.';
    case 'train':
      return o && free(o) && o.grade < 3 ? null : 'Training requires an available officer below grade 3.';
    case 'assign':
      if (!o || !free(o) || !DUTIES.includes(c.duty)) return 'Choose an available officer and assignment.';
      if (a.officers.some((x) => x.post?.target === c.target && (x.post.duty === 'watch') === (c.duty === 'watch')))
        return 'Only one field posting and one domestic watch per country.';
      if (c.duty === 'influence' && atWarWithCountry(s, c.target)) return 'Influence is unavailable during war.';
      return null;
    case 'recall':
      return o?.post ? null : 'Officer is not posted.';
    case 'exchange':
      return o?.held && a.prisoners.includes(o.held) ? null : 'A swap requires a detainee from the same country.';
    case 'recover':
      return o?.held ? null : 'Officer is not detained.';
    case 'turn':
      return a.prisoners.includes(c.target) && !a.doubles.some((d) => d.target === c.target && d.until > s.clock.tick)
        ? null
        : 'Requires a detainee and no active double agent there.';
    case 'share':
      if (!sharingPartners(s).includes(c.ally) || c.ally === c.target)
        return 'Choose a treaty ally and a different subject.';
      return a.pacts.length >= PACT_LIMIT || a.pacts.some((p) => p.ally === c.ally)
        ? 'One agreement per ally, three total.'
        : null;
    case 'end':
      return a.pacts.some((p) => p.ally === c.ally) ? null : 'No such agreement.';
  }
}
export function agencyAction(s: GameState, c: AgencyOrder): GameState {
  const a = s.military.service;
  const officers = a.officers.slice();
  const next = servicePatch(
    { ...s, nation: { ...s.nation, treasury: s.nation.treasury - FEES[c.action] } },
    { officers },
  );
  const o = 'index' in c ? officers[c.index]! : null;
  switch (c.action) {
    case 'priority':
      return servicePatch(next, { priority: c.value });
    case 'recruit':
      officers.push({ grade: 1, post: null, course: 0, held: null });
      break;
    case 'train':
      officers[c.index] = { ...o!, course: s.clock.tick + 30 };
      break;
    case 'assign':
      officers[c.index] = { ...o!, post: { target: c.target, duty: c.duty, depth: 0 } };
      break;
    case 'recall':
      officers[c.index] = { ...o!, post: null };
      break;
    case 'recover':
    case 'exchange': {
      const holder = o!.held!;
      officers[c.index] = { ...o!, held: null };
      return c.action === 'exchange'
        ? adjustRelation(servicePatch(next, { prisoners: a.prisoners.filter((x) => x !== holder) }), holder, 3)
        : next;
    }
    case 'turn':
      return servicePatch(next, {
        prisoners: a.prisoners.filter((id) => id !== c.target),
        doubles: [...a.doubles.filter((d) => d.until > s.clock.tick), { target: c.target, until: s.clock.tick + 180 }],
      });
    case 'share':
      return servicePatch(next, { pacts: [...a.pacts, { ally: c.ally, target: c.target }] });
    case 'end':
      return servicePatch(next, { pacts: a.pacts.filter((p) => p.ally !== c.ally) });
  }
  return next;
}

export function serviceDaily(s: GameState) {
  const a = s.military.service;
  if (!a.officers.some((o) => o.course && o.course <= s.clock.tick) && !a.doubles.some((d) => d.until <= s.clock.tick))
    return s;
  return servicePatch(s, {
    doubles: a.doubles.filter((d) => d.until > s.clock.tick),
    officers: a.officers.map((o) =>
      o.course && o.course <= s.clock.tick ? { ...o, course: 0, grade: o.grade + 1 } : o,
    ),
  });
}

// Monthly probabilities also drive the forecast shown on each posting.
export function fieldOdds(s: GameState, o: Officer) {
  const a = s.military.service;
  const post = o.post!;
  const watch = post.duty === 'watch';
  const priority = (a.priority === 'security') === watch;
  const edge = 0.05 * o.grade + 0.02 * post.depth + intelligenceSkill(s) / 500 + (priority ? 0.1 : 0);
  const resistance = RIVAL_CONTENT[post.target].counterIntel / 500;
  const sweep = s.military.intelOps.some((op) => op.kind === 'counterIntel');
  const risk = watch
    ? 0
    : Math.max(
        0.01,
        (post.duty === 'influence' ? 0.21 : post.duty === 'observe' ? 0.12 : 0.06) +
          resistance * 0.4 -
          edge * 0.22 -
          stationBonus(s, post.target, o) * 0.12,
      );
  const success = watch
    ? Math.min(0.9, edge + s.military.counterIntel / 300 + (sweep ? 0.2 : 0))
    : Math.min(1 - risk, 0.52 + edge - resistance);
  return { risk, success };
}
function report(s: GameState, target: RivalId, source: Briefing['source'], origin: RivalId | null = null) {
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
function observe(s: GameState, target: RivalId) {
  const { base, ready } = campaignForce(s, target);
  return patchRival(s, target, {
    ...base,
    sighting: { tick: s.clock.tick, strength: ready.strength, readiness: ready.readiness },
  });
}
export function settleService(s: GameState) {
  const a = s.military.service;
  if (!a.officers.length && !a.pacts.length) return s;
  const partners = a.pacts.length ? sharingPartners(s) : [];
  let next = servicePatch(s, { pacts: a.pacts.filter((p) => partners.includes(p.ally) && independent(s, p.target)) });
  for (const p of next.military.service.pacts) next = report(observe(next, p.target), p.target, 'liaison', p.ally);
  for (const d of a.doubles) if (d.until > s.clock.tick) next = report(observe(next, d.target), d.target, 'double');
  for (const [i, o] of a.officers.entries()) {
    const post = o.post;
    if (!post) continue;
    const { duty, target } = post;
    const officers = next.military.service.officers.slice();
    if (!independent(next, target) || (duty === 'influence' && atWarWithCountry(next, target))) {
      officers[i] = { ...o, post: null };
      next = servicePatch(next, { officers });
      continue;
    }
    const { risk, success } = fieldOdds(next, o);
    // Isolate the rolls by slot and month to preserve the domestic random stream.
    const roll = new Rng(
      seedRng(s.meta.seed ^ Math.imul(s.clock.tick, 0x61c88647) ^ Math.imul(i + 1, 0x1234567)),
    ).next();
    if (roll < risk) {
      officers[i] = { ...o, post: null, held: target };
      next = servicePatch(next, { officers, scandals: next.military.service.scandals + 1 });
      next = adjustReputation(addIncident(adjustRelation(next, target, -15), target, 10), -5);
      next = appendLog(next, {
        severity: 'critical',
        category: 'diplomacy',
        title: 'Espionage scandal in ' + name(target),
        body: 'An officer was detained. Relations fell by 15 and reputation by 5. Arrange an exchange or negotiate a return in Military → Agency.',
      });
      next = report(next, target, 'exposed');
      continue;
    }
    if (roll >= risk + success) {
      next = report(next, target, duty === 'watch' ? 'clear' : 'missed');
      continue;
    }
    officers[i] = { ...o, post: { ...post, depth: Math.min(3, post.depth + 1) } };
    next = servicePatch(next, { officers });
    if (duty === 'watch') {
      const prisoners = next.military.service.prisoners;
      if (!prisoners.includes(target)) {
        next = servicePatch(next, { prisoners: [...prisoners, target] });
        next = report(next, target, 'caught');
      } else next = report(next, target, 'clear');
      continue;
    }
    if (duty === 'observe') next = observe(next, target);
    if (duty === 'influence') next = adjustRelation(next, target, 3 + o.grade);
    next = report(next, target, duty);
  }
  return next;
}
