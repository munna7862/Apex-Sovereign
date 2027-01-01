import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { WAR_COUNTRIES, RIVAL_CONTENT, RIVALS, type GameState, type RivalId } from '../../../sim';
import styles from '../views.module.css';

const sorted = [...WAR_COUNTRIES].sort((a, b) => RIVAL_CONTENT[a].name.localeCompare(RIVAL_CONTENT[b].name));
export function useOpponents(game: GameState) {
  const { t } = useTranslation();
  const [choice, setChoice] = useState<RivalId | ''>('');
  const selector = (
    <label className={styles.note}>
      {t('campaign.choose')}{' '}
      <select className={styles.select} value={choice} onChange={(e) => setChoice(e.target.value as RivalId | '')}>
        <option value="">{t('campaign.original')}</option>
        {sorted
          .filter((id) => id !== game.diplomacy.player)
          .map((id) => (
            <option key={id} value={id}>
              {RIVAL_CONTENT[id].name}
            </option>
          ))}
      </select>
    </label>
  );
  return { selector, opponents: choice ? [choice] : RIVALS.filter((id) => id !== game.diplomacy.player) };
}
