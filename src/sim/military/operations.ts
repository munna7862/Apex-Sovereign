import { RIVAL_CONTENT } from '../content/military';
import { scenarioFor } from '../content/scenarios';
import { hasTreaty } from '../diplomacy/relations';
import { clamp } from '../security/unrest';
import { appendLog } from '../state/log';
import type { GameState, War } from '../state/types';
import { coalition } from './campaign';

export const GENERALS = ['marshal', 'quartermaster', 'warden'] as const;
export type General = (typeof GENERALS)[number];
export const FLEETS = ['port', 'escort', 'carrier'] as const;
export type Fleet = (typeof FLEETS)[number];
export const CALL_UPS = ['regular', 'reserve', 'draft'] as const;
type CallUp = (typeof CALL_UPS)[number];
export interface Battle {
  general: General;
  groups: { sector: number; eta: number }[];
  supplies: number;
  convoy: number;
  air: boolean;
  fleet: Fleet;
  shield: boolean;
  base: string | null;
  callUp: CallUp;
  landed: boolean;
  intercepted: number;
  hits: number;
}
export type Order =
  | { kind: 'command'; general: General }
  | { kind: 'move'; group: number; sector: number }
  | { kind: 'convoy' }
  | { kind: 'air' | 'shield'; enable: boolean }
  | { kind: 'fleet'; fleet: Fleet }
  | { kind: 'base'; country: string | null }
  | { kind: 'mobilise'; level: Exclude<CallUp, 'regular'> }
  | { kind: 'landing'; sector: number };

// Twelve route segments allow exactly 1, 2, 3 or 4 travel days. Progress depends
// on the support actually assigned each day, even if a host or escort is lost.
export const ROUTE_LENGTH = 12;
export const ORDER_COST = { convoy: 900, base: 4000, reserve: 3000, draft: 5500, landing: 2400 };
export const groupsFor = (level: CallUp) => (level === 'draft' ? 8 : level === 'reserve' ? 6 : 4);
const freshGroup = () => ({ sector: -1, eta: 0 });
function start(general: General): Battle {
  return {
    general,
    groups: Array.from({ length: 4 }, freshGroup),
    supplies: 20,
    convoy: 0,
    air: false,
    fleet: 'port',
    shield: false,
    base: null,
    callUp: 'regular',
    landed: false,
    intercepted: 0,
    hits: 0,
  };
}
export function hosts(s: GameState, w: War) {
  return coalition(s, w.rival).home.allies.filter((id) => hasTreaty(s, id, 'alliance'));
}

function assetReady(s: GameState, w: War, key: 'air' | 'fleet' | 'shield' | 'carrier') {
  const f = s.military.forces;
  const capacity = { air: f.fighter, fleet: f.frigate, shield: f.airDefence, carrier: f.carrier }[key];
  const others = s.military.wars.filter((other) => {
    const b = other.battle;
    if (other.id === w.id || other.status !== 'active' || !b) return false;
    return key === 'fleet' ? b.fleet !== 'port' : key === 'carrier' ? b.fleet === 'carrier' : b[key];
  });
  const blockading =
    key === 'fleet' &&
    s.market.world.blockade &&
    s.military.wars.some((war) => war.rival === s.market.world.blockade && war.status === 'active');
  return capacity > others.length + Number(!!blockading);
}
export function mission(s: GameState, w: War) {
  const b = w.battle;
  const fleet: Fleet =
    b && b.fleet !== 'port' && assetReady(s, w, 'fleet') && (b.fleet !== 'carrier' || assetReady(s, w, 'carrier'))
      ? b.fleet
      : 'port';
  const base = b?.base && hosts(s, w).some((id) => id === b.base) ? b.base : null;
  const air = !!b?.air && assetReady(s, w, 'air');
  const shield = !!b?.shield && assetReady(s, w, 'shield');
  const consumption =
    (1 + Number(air) + Number(fleet === 'carrier') + Number(b?.callUp === 'draft')) *
    (b?.general === 'quartermaster' ? 0.75 : 1);
  const supplied = !!b && b.supplies >= consumption;
  const superiority =
    supplied && air
      ? clamp(
          ((s.military.forces.fighter + s.military.forces.strike * 0.5 + Number(fleet === 'carrier') * 10) *
            s.military.readiness) /
            50,
          0,
          100,
        )
      : 0;
  const transit = Math.max(
    1,
    4 - Number(!!base) * 2 - Number(fleet === 'escort') - Number(b?.general === 'quartermaster'),
  );
  const daily =
    (b?.callUp === 'draft' ? 100 : b?.callUp === 'reserve' ? 50 : 0) +
    Number(!!base) * 30 +
    Number(shield) * 25 +
    Number(air) * 45 +
    (fleet === 'carrier' ? 80 : fleet === 'escort' ? 30 : 0);
  const speed = ROUTE_LENGTH / transit;
  const eta = Math.ceil((b?.convoy ?? 0) / speed);
  return { fleet, base, air, shield, supplied, superiority, transit, consumption, daily, speed, eta };
}
export function sectorFactor(w: War, index: number, m: ReturnType<typeof mission>) {
  const b = w.battle;
  if (!b) return 1;
  const front = RIVAL_CONTENT[w.rival].fronts[index]!;
  const assigned = b.groups.filter((g) => g.sector === index && g.eta === 0).length;
  const naval = front.terrain === 'coast' ? (m.fleet === 'carrier' ? 0.18 : m.fleet === 'escort' ? 0.06 : 0) : 0;
  const air = (m.superiority / 100) * (0.05 + front.weights.air * 0.2);
  return m.supplied
    ? 0.97 +
        Math.min(assigned, 4) * 0.055 +
        Math.max(0, assigned - 4) * 0.02 +
        naval +
        air +
        Number(b.general === 'marshal') * 0.06
    : 0.73;
}
export function orderCost(o: Order) {
  switch (o.kind) {
    case 'base':
      return o.country ? ORDER_COST.base : 0;
    case 'mobilise':
      return ORDER_COST[o.level];
    case 'landing':
    case 'convoy':
      return ORDER_COST[o.kind];
    default:
      return 0;
  }
}
export function orderProblem(s: GameState, w: War, o: Order): string | null {
  if (w.status !== 'active' || s.status.kind === 'over') return 'This campaign has ended.';
  const b = w.battle;
  if (o.kind === 'command') {
    if (!GENERALS.includes(o.general) || b) return 'Select a commander before taking control.';
    return s.military.wars.some((other) => other.status === 'active' && other.battle?.general === o.general)
      ? 'This general is serving elsewhere.'
      : null;
  }
  if (!b) return 'Appoint a general first.';
  const cost = orderCost(o);
  if (cost > 0 && s.nation.treasury < cost) return 'Insufficient treasury.';
  const m = mission(s, w);
  switch (o.kind) {
    case 'move': {
      const g = b.groups[o.group];
      if (
        !Number.isInteger(o.group) ||
        !g ||
        g.eta ||
        g.sector === o.sector ||
        !Number.isInteger(o.sector) ||
        o.sector < -1 ||
        o.sector >= w.fronts.length
      )
        return 'Select an available group and another sector.';
      return null;
    }
    case 'convoy':
      if (b.convoy > 0) return 'A convoy is on its way.';
      if (b.supplies > 36) return 'The depot has no space for a shipment.';
      return s.industry.stocks.fuel < 1 ? 'A convoy requires 1 Mt of fuel.' : null;
    case 'air':
    case 'shield':
      return o.enable && !assetReady(s, w, o.kind) ? 'No available squadron or battery.' : null;
    case 'fleet':
      if (!FLEETS.includes(o.fleet)) return 'Unknown fleet.';
      if (o.fleet === 'port') return null;
      if (scenarioFor(s.diplomacy.player).landlocked || scenarioFor(w.rival).landlocked || !assetReady(s, w, 'fleet'))
        return 'Requires coastal access and an available frigate.';
      return o.fleet === 'carrier' && !assetReady(s, w, 'carrier') ? 'No carrier available.' : null;
    case 'base':
      if (o.country === b.base) return 'This basing arrangement is already in effect.';
      return o.country !== null && !hosts(s, w).some((id) => id === o.country)
        ? 'Requires a supporting treaty ally.'
        : null;
    case 'mobilise':
      if (!['reserve', 'draft'].includes(o.level) || b.callUp !== 'regular')
        return 'Choose one mobilisation policy per campaign.';
      return s.nation.population < 10000 ? 'Population is too small for a call-up.' : null;
    case 'landing':
      if (!Number.isInteger(o.sector) || RIVAL_CONTENT[w.rival].fronts[o.sector]?.terrain !== 'coast')
        return 'Select a coastal sector.';
      if (b.landed) return 'A landing has already taken place.';
      if (
        !m.supplied ||
        b.supplies < 8 ||
        m.fleet === 'port' ||
        !m.air ||
        s.military.forces.infantry < 1 ||
        !b.groups.some((g) => !g.eta && g.sector === o.sector)
      )
        return 'Requires 8 supplies, a deployed group, infantry, air cover and a fleet.';
      return w.fronts[o.sector]!.progress >= 100 ? 'This sector is secured.' : null;
  }
}

export function issueOrder(s: GameState, w: War, o: Order): GameState {
  const b = o.kind === 'command' ? start(o.general) : { ...w.battle! };
  let fronts = w.fronts;
  let industry = s.industry;
  const nation = { ...s.nation, treasury: s.nation.treasury - orderCost(o) };
  switch (o.kind) {
    case 'move':
      b.groups = b.groups.map((g, i) =>
        i === o.group ? { sector: o.sector, eta: b.general === 'marshal' ? 1 : 2 } : g,
      );
      break;
    case 'convoy':
      industry = { ...industry, stocks: { ...industry.stocks, fuel: industry.stocks.fuel - 1 } };
      b.convoy = ROUTE_LENGTH;
      break;
    case 'air':
    case 'shield':
      b[o.kind] = o.enable;
      break;
    case 'fleet':
      b.fleet = o.fleet;
      break;
    case 'base':
      b.base = o.country;
      break;
    case 'mobilise':
      b.callUp = o.level;
      b.groups = [...b.groups, ...Array.from({ length: groupsFor(o.level) - b.groups.length }, freshGroup)];
      nation.approval = Math.max(0, nation.approval - (o.level === 'draft' ? 5 : 1));
      break;
    case 'landing':
      b.landed = true;
      b.supplies -= 8;
      fronts = w.fronts.map((f) => (f.index === o.sector ? { ...f, progress: Math.min(100, f.progress + 12) } : f));
      break;
  }
  return {
    ...s,
    nation,
    industry,
    military: {
      ...s.military,
      wars: s.military.wars.map((other) => (other.id === w.id ? { ...w, fronts, battle: b } : other)),
    },
  };
}

// Commands resolve after combat. A moving formation contributes again on the next day after arrival.
export function finishOperations(s: GameState, w: War, m: ReturnType<typeof mission>): GameState {
  const b = w.battle;
  if (!b) return s;
  const strike = (s.clock.tick - w.startedTick) % 7 === 0;
  const stopped = m.shield && m.supplied;
  const hit = strike && !stopped;
  const supplies = clamp(b.supplies - m.consumption - (hit ? 4 : 0) + (m.eta === 1 ? 24 : 0), 0, 60);
  const battle: Battle = {
    ...b,
    base: m.base,
    shield: m.shield,
    air: m.air,
    fleet: m.fleet,
    supplies,
    convoy: Math.max(0, b.convoy - m.speed),
    groups: b.groups.map((g) => (g.eta ? { ...g, eta: g.eta - 1 } : g)),
    intercepted: b.intercepted + Number(strike && stopped),
    hits: b.hits + Number(hit),
  };
  const updated = { ...w, battle };
  const next = {
    ...s,
    nation: { ...s.nation, treasury: s.nation.treasury - m.daily },
    military: {
      ...s.military,
      readiness: Math.max(0, s.military.readiness - (hit ? 2 : 0)),
      wars: s.military.wars.map((other) => (other.id === w.id ? updated : other)),
    },
  };
  if (!strike) return next;
  return appendLog(next, {
    category: 'military',
    severity: hit ? 'warning' : 'info',
    title: hit ? 'Supply depot hit' : 'Missile intercepted',
    body:
      RIVAL_CONTENT[w.rival].name +
      (hit
        ? ' disrupted the supply line. Readiness fell by two points.'
        : ' launched a missile. The defence battery protected the depot.'),
  });
}
