import { defenceBlocs } from './blocs';
import { WAR_COUNTRIES } from '../content/military';
import { scenarioFor } from '../content/scenarios';
import { COUNTRY_CONTENT, PLAYABLE_COUNTRIES, type CountryContent } from '../content/world';
import { Rng, seedRng } from '../engine/rng';
import { clamp } from '../security/unrest';
import type { DiplomacyState, ForeignLink, ForeignNation, GameState } from '../state/types';
import { indiaPower, isAnnexed } from './relations';

// Fixed pools keep monthly work proportional to the number of states and active agreements.
const pools = new Map(
  PLAYABLE_COUNTRIES.map((c) => {
    const borders = scenarioFor(c.id).borders;
    const local = PLAYABLE_COUNTRIES.filter(
      (other) => other.id !== c.id && (borders.includes(other.id) || c.subregion === other.subregion),
    );
    return [c.id, local] as const;
  }),
);

export function foreignPower(d: DiplomacyState, c: CountryContent) {
  const n = d.globe.nations[c.id];
  return n ? clamp(c.power * (0.55 * n.economy + 0.45 * n.defence), 0, 100) : c.power;
}

export function removeForeignNation(state: GameState, id: string): GameState {
  const globe = state.diplomacy.globe;
  const nations = { ...globe.nations };
  delete nations[id];
  const links = globe.links.filter((l) => l.from !== id && l.to !== id);
  const conflicts = state.diplomacy.conflicts
    .map((c) => ({ ...c, countries: c.countries.filter((other) => other !== id) }))
    .filter((c) => c.countries.length > 1);
  return { ...state, diplomacy: { ...state.diplomacy, conflicts, globe: { ...globe, nations, links } } };
}

type Impact = { trade: number; sanctions: number; allies: number; danger: number; war: boolean };
function develop(c: CountryContent, old: ForeignNation | undefined, e: Impact, pressure: number): ForeignNation {
  const goal =
    e.war || e.danger > e.allies || pressure > 0.6
      ? 'security'
      : e.sanctions || (old?.economy ?? 1) < 1
        ? 'recovery'
        : c.aggression >= 55
          ? 'influence'
          : 'commerce';
  const arms = goal === 'security' || goal === 'influence';
  const growth = (arms ? 0.001 : 0.0025) + 0.0008 * e.trade - 0.003 * e.sanctions - (e.war ? 0.012 : 0);
  const economy = clamp((old?.economy ?? 1) * (1 + growth), 0.3, 4);
  const defence = clamp(
    (old?.defence ?? 1) * (1 + (arms ? 0.005 : 0.001) * Math.min(economy, 1.5) - (e.war ? 0.018 : 0)),
    0.2,
    4,
  );
  return { goal, economy, defence };
}

// Seed each directed pair separately so adding a rivalry cannot shift another pair's roll.
function warRoll(seed: number, from: string, to: string) {
  let pair = 0;
  for (const letter of from + to) pair = pair * 26 + letter.charCodeAt(0) - 65;
  return new Rng(seedRng(seed ^ Math.imul(pair + 1, 0x85ebca6b))).next();
}

// A separate monthly stream and fixed draws keep foreign choices independent of the player's event rolls.
export function advanceWorld(state: GameState): GameState {
  const d = state.diplomacy;
  const tick = state.clock.tick;
  const seed = state.meta.seed ^ Math.imul(tick, 0x9e3779b9);
  const rng = new Rng(seedRng(seed));
  const active = (id: string) => id !== d.player && !isAnnexed(state, id);
  const stance = new Map<string, number>();
  const impact = new Map<string, Impact>();
  const effects = (id: string) => {
    let e = impact.get(id);
    if (!e) {
      e = { trade: 0, sanctions: 0, allies: 0, danger: 0, war: false };
      impact.set(id, e);
    }
    return e;
  };
  for (const t of d.treaties) {
    const id = t.parties[0] === d.player ? t.parties[1] : t.parties[0];
    if (t.type === 'alliance' || t.type === 'enemy') stance.set(id, t.type === 'alliance' ? 1 : -1);
    if (t.type === 'trade') effects(id).trade++;
    if (t.type === 'sanctions' && t.parties[0] === d.player) effects(id).sanctions++;
  }
  const { crisis, blockade, union } = state.market.world;
  for (const id of union) effects(id).trade += union.length;
  for (const group of defenceBlocs(state)) for (const id of group) effects(id).allies += group.length - 2;
  for (const id of WAR_COUNTRIES) {
    const r = state.military.rivals[id];
    const subject = r.dominion;
    if (!subject || subject.owner === d.player) continue;
    const owner = effects(subject.owner);
    if ((r.resistance ?? 0) >= 75) {
      owner.sanctions++;
      owner.danger++;
    } else if (subject.rule === 'protectorate') owner.allies++;
    else owner.trade += subject.rule === 'annex' ? 2 : 1;
  }
  const influence = clamp((indiaPower(state) + d.reputation + stance.size * 3) / 180, 0, 1);
  const nations: Record<string, ForeignNation> = {};
  const links: ForeignLink[] = [];
  const news = [...d.globe.news];
  const occupied = new Set<string>();
  const key = (a: string, b: string) => (a < b ? a + b : b + a);
  function record(link: ForeignLink) {
    links.push(link);
    occupied.add(key(link.from, link.to));
    const a = effects(link.from),
      b = effects(link.to);
    switch (link.kind) {
      case 'trade':
        a.trade++;
        b.trade++;
        break;
      case 'alliance':
        a.allies++;
        b.allies++;
        break;
      case 'sanctions':
        b.sanctions++;
        break;
      case 'enemy':
        a.danger++;
        b.danger++;
        break;
      case 'war':
        a.war = b.war = true;
        break;
    }
  }
  function announce(from: string, to: string, kind: ForeignLink['kind'], days: number) {
    const link = { from, to, kind, since: tick, until: tick + days };
    record(link);
    news.unshift(link);
  }
  for (const l of d.globe.links) {
    if (!active(l.from) || !active(l.to)) continue;
    if (l.kind === 'war') {
      const a = foreignPower(d, COUNTRY_CONTENT[l.from]!);
      const b = foreignPower(d, COUNTRY_CONTENT[l.to]!);
      // Mutual exhaustion or a decisive imbalance brings both sides to the table.
      if (
        state.meta.options.noWars ||
        tick >= l.until ||
        (tick - l.since >= 90 && Math.max(a, b) > 2 * Math.max(1, Math.min(a, b)))
      ) {
        announce(l.from, l.to, 'peace', 365);
        continue;
      }
    }
    if (l.until > tick) record(l);
  }
  for (const c of PLAYABLE_COUNTRIES) {
    if (!active(c.id)) continue;
    const e = effects(c.id);
    if (c.id === blockade) e.trade = 0;
    const n = develop(c, d.globe.nations[c.id], e, -(stance.get(c.id) ?? 0) * influence);
    const shock = crisis === 'bank' ? 0.01 + Math.min(0.03, e.trade * 0.005) : crisis === 'recession' ? 0.012 : 0;
    nations[c.id] = { ...n, economy: Math.max(0.3, n.economy * (1 - shock - (c.id === blockade ? 0.05 : 0))) };
  }
  for (const c of PLAYABLE_COUNTRIES) {
    const act = rng.next(),
      local = rng.next(),
      choice = rng.next(),
      mood = rng.next(),
      reply = rng.next();
    const id = c.id;
    if (!active(id)) continue;
    const goal = nations[id]!.goal;
    const e = effects(id);

    if (act >= 0.055 || e.war) continue;
    const region = pools.get(id)!;
    const pool = local < 0.78 && region.length ? region : PLAYABLE_COUNTRIES;
    const other = pool[Math.floor(choice * pool.length)]!;
    const to = other.id;
    if (id === to || !active(to) || occupied.has(key(id, to)) || effects(to).war) continue;
    const affinity =
      (c.outlook === other.outlook ? 0.16 : 0) + influence * (stance.get(id) ?? 0) * (stance.get(to) ?? 0) * 0.45;
    const hostility = c.aggression / 100 + d.worldTension / 300 + mood - affinity;
    const stronger = foreignPower(d, c) >= foreignPower(d, other) * 0.85;
    if (hostility > (goal === 'influence' ? 1.04 : goal === 'recovery' ? 1.35 : 1.12))
      announce(id, to, stronger && c.power >= 15 ? 'sanctions' : 'enemy', 270);
    else if (reply + affinity > (goal === 'security' ? 0.55 : 0.82) && other.aggression < 75)
      announce(id, to, 'alliance', 730);
    else if (reply + affinity > (goal === 'commerce' ? 0.1 : 0.18)) announce(id, to, 'trade', 365);
  }
  // Existing hostile pairs may escalate. Allies deter attacks and each side can fight only one foreign war.
  if (!state.meta.options.noWars) {
    for (const [index, l] of links.entries()) {
      if ((l.kind !== 'enemy' && l.kind !== 'sanctions') || tick - l.since < 60) continue;
      const a = effects(l.from),
        b = effects(l.to);
      const c = COUNTRY_CONTENT[l.from]!;
      const escalation = warRoll(seed, l.from, l.to);
      const strength = foreignPower(d, c) * (1 + 0.1 * a.allies);
      const resistance = foreignPower(d, COUNTRY_CONTENT[l.to]!) * (1 + 0.2 * b.allies);
      if (a.war || b.war || strength < resistance * 0.8 || escalation >= (c.aggression + d.worldTension) / 1500)
        continue;
      const war: ForeignLink = { ...l, kind: 'war', since: tick, until: tick + 180 };
      links[index] = war;
      a.war = b.war = true;
      // Mobilisation is immediate. The first full month of combat losses settles next month.
      for (const id of [l.from, l.to]) nations[id] = { ...nations[id]!, goal: 'security' };
      news.unshift(war);
    }
  }
  return { ...state, diplomacy: { ...d, globe: { nations, links, news: news.slice(0, 40) } } };
}
