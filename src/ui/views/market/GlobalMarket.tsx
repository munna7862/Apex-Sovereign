import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  exchangeRate,
  policyProblem,
  deposit,
  RESOURCES,
  GOOD_CONTENT,
  TRADE_PARTNERS,
  COUNTRY_CONTENT,
  INTL_LENDER,
  loanRate,
  relationOf,
  validateLift,
  validateSanctions,
  EXTRACTION_COST,
  RESCUE_AMOUNT,
  BLOCKADE_COST,
  type GameState,
  type MarketPolicy,
} from '../../../sim';
import { gameStore } from '../../../store';
import { Button, Panel } from '../../design/primitives';
import { formatCrore, pct } from '../../format';
import game from '../../screens/game.module.css';
import styles from '../views.module.css';
import { qty } from './quantity';

const name = (id: string) => COUNTRY_CONTENT[id]!.name;
export function GlobalMarket({ state: s }: { state: GameState }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'resources' | 'union' | 'fund'>('resources');
  const [id, choose] = useState('');
  const [confirm, setConfirm] = useState('');
  const w = s.market.world;
  const fx = exchangeRate(s);
  const countries = TRADE_PARTNERS.filter((c) => c !== s.diplomacy.player);
  const country = countries.includes(id)
    ? id
    : (s.military.wars[0]?.rival ?? countries.find((c) => relationOf(s, c) >= 25) ?? countries[0]!);
  const member = w.union.includes(country);
  const sanctioned = s.diplomacy.countries[country]!.sanctioned;
  const sanctionIssue = sanctioned ? validateLift(s, country) : validateSanctions(s, country);
  const { dispatch } = gameStore.getState();
  function action(command: MarketPolicy, label: string) {
    const issue = policyProblem(s, command);
    return (
      <div>
        <Button disabled={!!issue} title={issue ?? undefined} onClick={() => dispatch(command)}>
          {label}
        </Button>
        {issue && command.type !== 'EXTRACT' && <p className={styles.muted}>{issue}</p>}
      </div>
    );
  }
  return (
    <Panel title={t('global.title')} className={game.span12}>
      <div className={styles.stack} data-testid="global-market">
        <div className={styles.facilityStats}>
          <strong>
            {t('global.fx', {
              currency: fx.currency,
              rate: fx.rate.toLocaleString('en-US', { maximumSignificantDigits: 6 }),
            })}
          </strong>
          <strong>
            {w.crisis ? t('global.warning', { kind: t(`global.${w.crisis}`), count: w.months }) : t('global.stable')}
          </strong>
        </div>
        <p className={styles.note}>{t(w.crisis ? `global.${w.crisis}Note` : 'global.outlook')}</p>
        <div className={styles.segmented}>
          {(['resources', 'union', 'fund'] as const).map((k) => (
            <button
              type="button"
              key={k}
              aria-pressed={tab === k}
              onClick={() => {
                setTab(k);
                setConfirm('');
              }}
            >
              {t(`global.${k}`)}
            </button>
          ))}
        </div>
        {tab === 'resources' && (
          <>
            <p className={styles.note}>{t('global.extractNote', { cost: formatCrore(EXTRACTION_COST) })}</p>
            {w.mined && <strong>{t('global.busy')}</strong>}
            <div className={styles.cardActions}>
              {RESOURCES.map((resource) => {
                const { left, good, quantity } = deposit(s, resource);
                const label =
                  resource === 'gold' || resource === 'rareEarths'
                    ? t(`global.${resource}`)
                    : GOOD_CONTENT[resource].name;
                return (
                  <div key={resource}>
                    {action({ type: 'EXTRACT', resource }, t('global.lots', { label, left }))}
                    {left > 0 && (
                      <small className={styles.muted}>
                        {good
                          ? t('global.yield', {
                              amount: qty(quantity),
                              unit: GOOD_CONTENT[good].unit,
                              name: GOOD_CONTENT[good].name,
                            })
                          : formatCrore(quantity)}
                      </small>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
        {tab === 'union' && (
          <>
            <p className={styles.note}>
              {t('global.members', { names: w.union.map(name).join(', ') || t('common.none') })}
            </p>
            <p className={styles.note}>{t('global.unionNote')}</p>
            <div className={styles.cardActions}>
              <select
                aria-label={t('global.country')}
                className={styles.select}
                value={country}
                onChange={(e) => {
                  choose(e.target.value);
                  setConfirm('');
                }}
              >
                {countries.map((c) => (
                  <option key={c} value={c}>
                    {name(c)} ({Math.round(relationOf(s, c))})
                  </option>
                ))}
              </select>
              {action({ type: 'UNION', country, join: !member }, t(member ? 'global.remove' : 'global.invite'))}
            </div>
            <p className={styles.note}>{t('global.sanctionsNote')}</p>
            <div className={styles.cardActions}>
              <Button
                disabled={!!sanctionIssue}
                title={sanctionIssue ?? undefined}
                onClick={() => {
                  if (!sanctioned && confirm !== country) {
                    setConfirm(country);
                    return;
                  }
                  dispatch({ type: sanctioned ? 'LIFT_SANCTIONS' : 'IMPOSE_SANCTIONS', country });
                  setConfirm('');
                }}
              >
                {t(sanctioned ? 'global.lift' : confirm === country ? 'common.confirm' : 'global.impose')}
              </Button>
              {confirm === country && <Button onClick={() => setConfirm('')}>{t('common.cancel')}</Button>}
            </div>
            <p className={styles.note}>{t('global.blockNote', { cost: formatCrore(BLOCKADE_COST) })}</p>
            {w.blockade && <strong>{t('global.active', { name: name(w.blockade) })}</strong>}
            {action({ type: 'BLOCKADE', country }, t('global.block', { name: name(country) }))}
          </>
        )}
        {tab === 'fund' && (
          <>
            <strong>{t('global.lender')}</strong>
            <p className={styles.note}>
              {t('global.terms', {
                amount: formatCrore(RESCUE_AMOUNT),
                rate: pct(loanRate(s, INTL_LENDER, 2).total * 0.5, 2),
              })}
            </p>
            {action({ type: 'RESCUE' }, t('global.borrow'))}
          </>
        )}
      </div>
    </Panel>
  );
}
