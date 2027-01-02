import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FLEETS,
  GENERALS,
  ORDER_COST,
  RIVAL_CONTENT,
  hosts,
  mission,
  orderProblem,
  sectorFactor,
  type GameState,
  type War,
  type Order,
} from '../../../sim';
import { gameStore } from '../../../store';
import { Button } from '../../design/primitives';
import { formatCrore } from '../../format';
import styles from '../views.module.css';
import map from './battlefield.module.css';

export function Battlefield({ game, war }: { game: GameState; war: War }) {
  const { t } = useTranslation();
  const [sector, select] = useState(0);
  const [tab, show] = useState<'groups' | 'logistics' | 'support'>('groups');
  const b = war.battle;
  const m = mission(game, war);
  const fronts = RIVAL_CONTENT[war.rival].fronts;
  const selected = fronts[sector]!;
  const title = (i: number) => (i === -1 ? t('battlefield.depot') : fronts[i]!.name);
  const send = (order: Order) => gameStore.getState().dispatch({ type: 'BATTLE_ORDER', warId: war.id, order });
  function action(o: Order, label: string, checked?: boolean) {
    const issue = orderProblem(game, war, o);
    return (
      <Button
        key={label}
        aria-pressed={checked}
        variant={checked ? 'primary' : 'secondary'}
        disabled={!!issue || (!!checked && o.kind === 'fleet')}
        title={issue ?? undefined}
        onClick={() => send(o)}
      >
        {label}
      </Button>
    );
  }
  const landing = { kind: 'landing', sector } as const;
  const allies = hosts(game, war);
  return (
    <section className={map.board} data-testid="battlefield">
      <div className={map.top}>
        <strong>{t('battlefield.title')}</strong>
        <span>{b ? t(`battlefield.generals.${b.general}`) : t('battlefield.auto')}</span>
      </div>
      <div className={map.axis}>
        <span>{t('battlefield.home')}</span>
        <span>{t('battlefield.contact')}</span>
        <span>{t('battlefield.away')}</span>
      </div>
      {war.fronts.map((f, i) => {
        const x = 50 + f.progress * 0.45;
        const count = b?.groups.filter((g) => !g.eta && g.sector === i).length ?? 0;
        return (
          <button
            key={i}
            type="button"
            className={map.lane}
            data-terrain={fronts[i]!.terrain}
            aria-pressed={i === sector}
            aria-label={t('battlefield.choose', { front: title(i) })}
            onClick={() => {
              select(i);
              show('groups');
            }}
          >
            <svg aria-hidden="true" viewBox="0 0 100 24" preserveAspectRatio="none">
              <rect width={x} height="24" fill="var(--chakra)" opacity=".2" />
              <rect x={x} width={100 - x} height="24" fill="var(--danger)" opacity=".16" />
              {[0, 1, 2, 3, 4].map((n) => (
                <path
                  key={n}
                  d={`M0 ${n * 6} q12 -5 25 0 t25 0 t25 0 t25 0`}
                  stroke="currentColor"
                  strokeWidth=".25"
                  opacity=".18"
                  fill="none"
                />
              ))}
              <path d={`M${x} 0 l-1 5 2 4 -2 6 1 9`} fill="none" stroke="var(--saffron)" strokeWidth=".55" />
              <path d={`M2 18 H${x - 2}`} stroke="var(--chakra)" strokeDasharray="1 1" strokeWidth=".5" />
              {Array.from({ length: count }, (_, j) => (
                <rect
                  key={j}
                  x={Math.max(1, x - 4 - j * 3)}
                  y={16 - (j % 2) * 3}
                  width="2"
                  height="3"
                  fill="var(--text)"
                />
              ))}
            </svg>
            <span>{title(i)}</span>
            <span>{t('battlefield.line', { count, progress: Math.round(f.progress) })}</span>
          </button>
        );
      })}
      <div className={map.detail}>
        <strong>
          {selected.name} · {t(`war.terrain.${selected.terrain}`)} ·{' '}
          {t('battlefield.factor', { value: Math.round(sectorFactor(war, sector, m) * 100) })}
        </strong>
        {!b ? (
          <>
            <p>{t('battlefield.manual')}</p>
            <div className={map.cards}>
              {GENERALS.map((g) => (
                <div key={g}>
                  {action({ kind: 'command', general: g }, t(`battlefield.generals.${g}`))}
                  <p>{t(`battlefield.perks.${g}`)}</p>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className={map.status} data-low={!m.supplied}>
              <span>{t('battlefield.days', { value: b.supplies, rate: m.consumption })}</span>
              <span>{t('battlefield.airLevel', { value: Math.round(m.superiority) })}</span>
              <span>{t('battlefield.cost', { cost: formatCrore(m.daily) })}</span>
            </div>
            {!m.supplied && <strong>{t('battlefield.empty')}</strong>}
            <div className={styles.segmented}>
              {(['groups', 'logistics', 'support'] as const).map((k) => (
                <button key={k} type="button" aria-pressed={tab === k} onClick={() => show(k)}>
                  {t(`battlefield.${k}`)}
                </button>
              ))}
            </div>
            {tab === 'groups' && (
              <>
                <p>{t('battlefield.moveNote', { front: selected.name })}</p>
                <div className={map.groups}>
                  {b.groups.map((g, i) => {
                    const dest = g.sector === sector ? -1 : sector;
                    const label = t('battlefield.group', { number: i + 1, front: title(g.sector) });
                    return (
                      <Button
                        key={i}
                        disabled={g.eta > 0}
                        onClick={() => send({ kind: 'move', group: i, sector: dest })}
                      >
                        <span>{label}</span> ·{' '}
                        {g.eta
                          ? t('battlefield.travel', { count: g.eta })
                          : dest === -1
                            ? t('battlefield.recall')
                            : t('battlefield.deploy')}
                      </Button>
                    );
                  })}
                </div>
                {b.callUp === 'regular' ? (
                  <div className={styles.cardActions}>
                    {(['reserve', 'draft'] as const).map((level) =>
                      action(
                        { kind: 'mobilise', level },
                        t(`battlefield.${level}`, { cost: formatCrore(ORDER_COST[level]) }),
                      ),
                    )}
                  </div>
                ) : (
                  <strong>{t('battlefield.called', { count: b.groups.length })}</strong>
                )}
                {selected.terrain === 'coast' && (
                  <>
                    {action(landing, t('battlefield.landing', { cost: formatCrore(ORDER_COST.landing) }))}
                    <p>{orderProblem(game, war, landing) ?? t('battlefield.landNote')}</p>
                  </>
                )}
              </>
            )}
            {tab === 'logistics' && (
              <>
                <p>{t('battlefield.convoyNote', { fuel: game.industry.stocks.fuel.toFixed(1), days: m.transit })}</p>
                {action(
                  { kind: 'convoy' },
                  b.convoy
                    ? t('battlefield.travel', { count: b.convoy })
                    : t('battlefield.convoy', { cost: formatCrore(ORDER_COST.convoy) }),
                )}
                <p>{orderProblem(game, war, { kind: 'convoy' })}</p>
                <p>{t('battlefield.baseNote', { cost: formatCrore(ORDER_COST.base) })}</p>
                <div className={styles.cardActions}>
                  {m.base
                    ? action(
                        { kind: 'base', country: null },
                        t('battlefield.close', { name: RIVAL_CONTENT[m.base as War['rival']].name }),
                      )
                    : allies.length
                      ? allies.map((id) =>
                          action(
                            { kind: 'base', country: id },
                            t('battlefield.open', { name: RIVAL_CONTENT[id].name }),
                          ),
                        )
                      : t('battlefield.noHost')}
                </div>
              </>
            )}
            {tab === 'support' && (
              <>
                <div className={styles.cardActions}>
                  {action({ kind: 'air', enable: !b.air }, t('battlefield.air'), b.air)}
                  {action({ kind: 'shield', enable: !b.shield }, t('battlefield.shield'), b.shield)}
                </div>
                <p>
                  {t('battlefield.airNote', {
                    fighters: game.military.forces.fighter,
                    batteries: game.military.forces.airDefence,
                  })}
                </p>
                <strong>{t('battlefield.strikes', { intercepted: b.intercepted, hits: b.hits })}</strong>
                <div className={styles.cardActions}>
                  {FLEETS.map((fleet) =>
                    action({ kind: 'fleet', fleet }, t(`battlefield.fleets.${fleet}`), b.fleet === fleet),
                  )}
                </div>
                <p>
                  {t('battlefield.fleetNote', {
                    frigates: game.military.forces.frigate,
                    carriers: game.military.forces.carrier,
                  })}
                </p>
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
