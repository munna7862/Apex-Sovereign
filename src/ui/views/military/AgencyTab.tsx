import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  addDays,
  agencyProblem,
  allEfficiencies,
  DUTIES,
  FEES,
  fieldOdds,
  formatDate,
  PACT_LIMIT,
  RIVAL_CONTENT,
  sharingPartners,
  STAFF_LIMIT,
  strengthView,
  WAR_COUNTRIES,
  type AgencyOrder,
  type Duty,
  type GameState,
  type RivalId,
} from '../../../sim';
import { gameStore } from '../../../store';
import { Button, Panel } from '../../design/primitives';
import { formatCrore, pct } from '../../format';
import game from '../../screens/game.module.css';
import styles from '../views.module.css';
import css from './agency.module.css';

const name = (id: RivalId) => RIVAL_CONTENT[id].name;
const countries = [...WAR_COUNTRIES].sort((a, b) => name(a).localeCompare(name(b)));
export function AgencyTab({ state: s }: { state: GameState }) {
  const { t } = useTranslation();
  const a = s.military.service;
  const [selected, pick] = useState<RivalId>('USA');
  const [partner, choose] = useState<RivalId | null>(null);
  const [duty, setDuty] = useState<Duty>('brief');
  const [local, filter] = useState(false);
  const ids = countries.filter((id) => id !== s.diplomacy.player && !s.military.rivals[id].annexed);
  const target = ids.includes(selected) ? selected : ids[0];
  if (!target) return <p>{t('desk.noTargets')}</p>;
  const allies = sharingPartners(s).filter((id) => id !== target && !a.pacts.some((p) => p.ally === id));
  const ally = partner && allies.includes(partner) ? partner : allies[0];
  const issue = (order: AgencyOrder) => gameStore.getState().dispatch({ type: 'AGENCY', order });
  function button(order: AgencyOrder, text: string, primary = false) {
    const reason = agencyProblem(s, order);
    return (
      <Button
        title={reason ?? undefined}
        disabled={!!reason}
        variant={primary ? 'primary' : 'secondary'}
        onClick={() => issue(order)}
      >
        {text}
      </Button>
    );
  }
  const price = (key: keyof typeof FEES) => formatCrore(FEES[key]);
  const reports = local ? a.reports.filter((r) => r.target === target) : a.reports;
  const view = strengthView(s, target, allEfficiencies(s).intelligence);
  const ready = a.officers.filter((o) => !o.post && !o.held && !o.course).length;
  return (
    <div className={game.grid} data-testid="agency">
      <Panel title={t('desk.service')} className={game.span12}>
        <div className={css.summary}>
          <div>
            <strong>{t('desk.capacity', { count: a.officers.length, max: STAFF_LIMIT, ready })}</strong>
            <p>
              {t('desk.activity', {
                stations: a.officers.filter((o) => o.post).length,
                held: a.officers.filter((o) => o.held).length,
                scandals: a.scandals,
              })}
            </p>
          </div>
          <div className={styles.segmented}>
            {(['field', 'security'] as const).map((value) => (
              <button
                type="button"
                key={value}
                aria-pressed={a.priority === value}
                onClick={() => issue({ action: 'priority', value })}
              >
                {t(`desk.${value}`)}
              </button>
            ))}
          </div>
          {button({ action: 'recruit' }, t('desk.recruit', { cost: price('recruit') }), true)}
        </div>
        <p className={styles.note}>{t('desk.priority')}</p>
      </Panel>
      <Panel title={t('desk.roster')} className={game.span6}>
        <div className={styles.stack}>
          <div className={css.selectors}>
            <label>
              {t('desk.subject')}
              <select className={styles.select} value={target} onChange={(e) => pick(e.target.value as RivalId)}>
                {ids.map((id) => (
                  <option key={id} value={id}>
                    {name(id)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('desk.assignment')}
              <select className={styles.select} value={duty} onChange={(e) => setDuty(e.target.value as Duty)}>
                {DUTIES.map((d) => (
                  <option key={d} value={d}>
                    {t(`desk.tasks.${d}`)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className={styles.note}>{t(`desk.notes.${duty}`)}</p>
          <p className={styles.note}>{t('desk.limits')}</p>
          {!a.officers.length && <p className={css.empty}>{t('desk.empty')}</p>}
          {a.officers.map((o, index) => {
            const post = o.post;
            const odds = post ? fieldOdds(s, o) : null;
            const assign = { action: 'assign', index, target, duty } as const;
            const preview = fieldOdds(s, { ...o, post: { target, duty, depth: 0 } });
            const chance = odds ?? preview;
            return (
              <section key={index} className={css.card} data-testid={`officer-${index}`}>
                <strong>{t('desk.officer', { number: index + 1, grade: o.grade })}</strong>
                {o.held ? (
                  <>
                    <p>{t('desk.detained', { country: name(o.held) })}</p>
                    <div className={styles.cardActions}>
                      {button({ action: 'exchange', index }, t('desk.swap'))}
                      {button({ action: 'recover', index }, t('desk.recover', { cost: price('recover') }))}
                    </div>
                    <p>{t('desk.exchangeNote')}</p>
                  </>
                ) : o.course ? (
                  <p>{t('desk.training', { count: o.course - s.clock.tick })}</p>
                ) : (
                  <>
                    {post && (
                      <p>
                        {t('desk.post', {
                          duty: t(`desk.tasks.${post.duty}`),
                          country: name(post.target),
                          level: post.depth,
                        })}
                      </p>
                    )}
                    <p>{t('desk.odds', { success: pct(chance.success, 0), risk: pct(chance.risk, 0) })}</p>
                    {post ? (
                      <div className={styles.cardActions}>
                        <Button
                          onClick={() => {
                            pick(post.target);
                            filter(true);
                          }}
                        >
                          {t('desk.inspect')}
                        </Button>
                        {button({ action: 'recall', index }, t('desk.recall'))}
                      </div>
                    ) : (
                      <>
                        <div className={styles.cardActions}>
                          {button(assign, t('desk.assign', { country: name(target), cost: price('assign') }), true)}
                          {o.grade < 3 && button({ action: 'train', index }, t('desk.train', { cost: price('train') }))}
                        </div>
                        {agencyProblem(s, assign) && <p>{agencyProblem(s, assign)}</p>}
                      </>
                    )}
                  </>
                )}
              </section>
            );
          })}
        </div>
      </Panel>
      <div className={`${game.span6} ${styles.stack}`}>
        <Panel
          title={t('desk.reports')}
          actions={<Button onClick={() => filter(!local)}>{local ? t('desk.all') : name(target)}</Button>}
        >
          <p className={styles.note}>
            {t('desk.estimate', {
              country: name(target),
              estimate:
                view.kind === 'unknown'
                  ? t('ops.strength.unknown')
                  : view.kind === 'sighted'
                    ? t('country.strength.sighted', { low: view.low, high: view.high, count: view.ageDays })
                    : t('ops.strength.estimate', { low: view.low, high: view.high }),
            })}
          </p>
          <div className={css.archive} data-testid="agency-reports">
            {!reports.length && <p className={css.empty}>{t('desk.await')}</p>}
            {reports.map((r, i) => (
              <div className={css.card} key={i} data-exposed={r.source === 'exposed'}>
                <div className={css.summary}>
                  <strong>
                    {name(r.target)} · {t(`desk.results.${r.source}`)}
                  </strong>
                  <small>{formatDate(addDays(s.meta.startDate, r.tick))}</small>
                </div>
                {r.origin && <p>{t('desk.via', { name: name(r.origin) })}</p>}
                {r.outlook !== null && (
                  <p>
                    {t('desk.forecast', {
                      current: Math.round(r.stance),
                      outlook: Math.round(r.outlook),
                      goal: t(`desk.goals.${r.goal ?? 'unknown'}`),
                    })}
                  </p>
                )}
                {r.source === 'exposed' && <p>{t('desk.scandal')}</p>}
              </div>
            ))}
          </div>
        </Panel>
        <Panel title={t('desk.exchange')}>
          <p className={styles.note}>{t('desk.swapNote')}</p>
          {!a.prisoners.length && !a.doubles.length && <p className={styles.muted}>{t('desk.noPrisoners')}</p>}
          {a.prisoners.map((id) => (
            <div className={css.card} key={id}>
              {button({ action: 'turn', target: id }, t('desk.turn', { country: name(id), cost: price('turn') }))}
            </div>
          ))}
          {a.doubles.map((d) => (
            <p key={d.target}>{t('desk.agent', { country: name(d.target), count: d.until - s.clock.tick })}</p>
          ))}
        </Panel>
        <Panel title={t('desk.sharing')}>
          <p className={styles.note}>{t('desk.pactNote', { limit: PACT_LIMIT })}</p>
          {ally && a.pacts.length < PACT_LIMIT ? (
            <div className={styles.cardActions}>
              <select
                className={styles.select}
                aria-label={t('desk.partner')}
                value={ally}
                onChange={(e) => choose(e.target.value as RivalId)}
              >
                {allies.map((id) => (
                  <option key={id} value={id}>
                    {name(id)}
                  </option>
                ))}
              </select>
              {button(
                { action: 'share', target, ally },
                t('desk.sign', { target: name(target), cost: price('share') }),
              )}
            </div>
          ) : (
            <p className={styles.muted}>{t('desk.noAlly')}</p>
          )}
          {a.pacts.map((p) => (
            <div className={css.card} key={p.ally}>
              {button({ action: 'end', ally: p.ally }, t('desk.stop', { ally: name(p.ally), target: name(p.target) }))}
            </div>
          ))}
        </Panel>
      </div>
    </div>
  );
}
