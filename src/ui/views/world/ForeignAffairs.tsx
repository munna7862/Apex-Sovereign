import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { COUNTRY_CONTENT, type GameState, type ForeignLink } from '../../../sim';
import { gameStore } from '../../../store';
import styles from '../../map/world.module.css';
import views from '../views.module.css';

function Report({ link, now }: { link: ForeignLink; now: number }) {
  const { t } = useTranslation();
  const country = (id: string) => (
    <button type="button" className={styles.link} onClick={() => gameStore.getState().openCountry(id)}>
      {COUNTRY_CONTENT[id]?.name}
    </button>
  );
  return (
    <li>
      <span>
        {country(link.from)} {t(`world.actions.${link.kind}`)} {country(link.to)}
      </span>
      <small className={views.muted}>{t('world.elapsed', { count: now - link.since })}</small>
    </li>
  );
}

export function ForeignAffairs({ game, id }: { game: GameState; id?: string }) {
  const { t } = useTranslation();
  const [warsOnly, setWarsOnly] = useState(false);
  const { nations, links, news } = game.diplomacy.globe;
  const nation = id ? nations[id] : undefined;
  const wars = links.filter((l) => l.kind === 'war');
  const rows = id ? links.filter((l) => l.from === id || l.to === id) : warsOnly ? wars : news;
  if (id && !nation) return null;
  return (
    <section className={styles.bulletin} data-testid={id ? 'foreign-profile' : 'world-news'}>
      {nation ? (
        <>
          <strong>{t('world.priority', { goal: t(`world.goals.${nation.goal}`) })}</strong>
          <p className={views.muted}>
            {t('world.indices', {
              economy: (nation.economy * 100).toFixed(1),
              defence: (nation.defence * 100).toFixed(1),
            })}
          </p>
        </>
      ) : (
        <>
          <div className={styles.toolbar}>
            <strong>{t('world.bulletin')}</strong>
            <div className={views.segmented}>
              <button type="button" aria-pressed={!warsOnly} onClick={() => setWarsOnly(false)}>
                {t('world.latest')}
              </button>
              <button type="button" aria-pressed={warsOnly} onClick={() => setWarsOnly(true)}>
                {t('world.wars', { count: wars.length })}
              </button>
            </div>
          </div>
          <p className={views.muted}>{t('world.brief')}</p>
        </>
      )}
      {rows.length === 0 ? (
        <p className={views.muted}>{t('world.quiet')}</p>
      ) : (
        <ul className={styles.list}>
          {rows.map((l) => (
            <Report key={l.from + l.to + l.since + l.kind} link={l} now={game.clock.tick} />
          ))}
        </ul>
      )}
    </section>
  );
}
