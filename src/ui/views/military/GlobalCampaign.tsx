import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  RIVAL_CONTENT,
  TRIBUTE,
  ruler,
  coalition,
  occupiedCountries,
  RELIEF_COST,
  resistanceOf,
  militaryRanking,
  type GameState,
  type RivalId,
} from '../../../sim';
import { gameStore } from '../../../store';
import { Button, Panel } from '../../design/primitives';
import { formatCrore } from '../../format';
import gameStyles from '../../screens/game.module.css';
import styles from '../views.module.css';
import { Bar } from './parts';

export function Coalition({ game, id }: { game: GameState; id: RivalId }) {
  const { t } = useTranslation();
  const sides = coalition(game, id);
  return (
    <div className={styles.stack}>
      {(['home', 'away'] as const).map((key) => (
        <div key={key} className={styles.note}>
          {t(`campaign.${key}`, {
            countries: sides[key].allies.map((a) => RIVAL_CONTENT[a].name).join(', ') || t('common.none'),
            bonus: (sides[key].bonus * 100).toFixed(1),
          })}
        </div>
      ))}
    </div>
  );
}

export function Territory({ game, id }: { game: GameState; id: RivalId }) {
  const { t } = useTranslation();
  const [confirm, setConfirm] = useState(false);
  const { dispatch } = gameStore.getState();
  const resistance = resistanceOf(game, id);
  const name = RIVAL_CONTENT[id].name;
  const rule = game.military.rivals[id].dominion?.rule ?? 'annex';
  const owner = ruler(game, id);
  const mine = owner === game.diplomacy.player;
  return (
    <div className={styles.stack} data-testid={`occupation-${id}`}>
      <strong>{t('campaign.resistance', { name, value: resistance })}</strong>
      <Bar
        tone={resistance >= 75 ? 'danger' : resistance >= 40 ? 'warning' : 'good'}
        value={resistance}
        label={t('campaign.occupation')}
      />
      <p className={styles.note}>
        {t(!mine && rule === 'puppet' ? 'order.foreignPuppet' : `order.rule.${rule}`, {
          owner: RIVAL_CONTENT[owner as RivalId].name,
          tribute: formatCrore(TRIBUTE),
        })}
      </p>
      {resistance >= 75 && <strong>{t(mine ? 'order.uprising' : 'order.foreignUprising')}</strong>}
      {mine && (
        <>
          <p className={styles.note}>{t('campaign.cost')}</p>
          <div className={styles.cardActions}>
            <Button
              disabled={resistance === 0 || game.nation.treasury < RELIEF_COST}
              onClick={() => dispatch({ type: 'ADMINISTER', rival: id, action: 'relief' })}
            >
              {t('campaign.relief', { cost: formatCrore(RELIEF_COST) })}
            </Button>
            <Button onClick={() => setConfirm(!confirm)}>
              {confirm ? t('common.cancel') : t('campaign.release', { name })}
            </Button>
          </div>
          {confirm && (
            <>
              <p className={styles.note}>{t(rule === 'annex' ? 'campaign.return' : 'order.return')}</p>
              <Button onClick={() => dispatch({ type: 'ADMINISTER', rival: id, action: 'release' })}>
                {t('common.confirm')}
              </Button>
            </>
          )}
        </>
      )}
    </div>
  );
}

export function GlobalCampaign({ game }: { game: GameState }) {
  const { t } = useTranslation();
  const occupied = occupiedCountries(game);
  const ranks = militaryRanking(game);
  return (
    <>
      {occupied.length > 0 && (
        <Panel className={gameStyles.span12} title={t('campaign.occupation')}>
          {occupied.map((id) => (
            <Territory key={id} id={id} game={game} />
          ))}
        </Panel>
      )}
      <Panel className={gameStyles.span12} title={t('campaign.rankings')}>
        <p className={styles.note}>
          {t('campaign.rank', {
            rank: ranks.findIndex((r) => r.id === game.diplomacy.player) + 1,
            count: ranks.length,
          })}
        </p>
        <div className={styles.tableWrap} style={{ maxHeight: 280 }}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>{t('campaign.position')}</th>
                <th>{t('diplomacy.columns.country')}</th>
                <th className={styles.num}>{t('campaign.estimate')}</th>
              </tr>
            </thead>
            <tbody>
              {ranks.map(({ id, strength }, index) => (
                <tr key={id} className={id === game.diplomacy.player ? styles.selectedRow : undefined}>
                  <td>{index + 1}</td>
                  <td>{RIVAL_CONTENT[id].name}</td>
                  <td className={styles.num}>{strength.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
