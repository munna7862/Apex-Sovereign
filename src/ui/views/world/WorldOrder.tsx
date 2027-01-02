import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  addDays,
  formatDate,
  CONFERENCE_COST,
  COUNTRY_CONTENT,
  defenceBlocs,
  superpowers,
  type GameState,
} from '../../../sim';
import { gameStore } from '../../../store';
import { Button } from '../../design/primitives';
import { formatCrore } from '../../format';
import map from '../../map/world.module.css';
import views from '../views.module.css';

const name = (id: string) => COUNTRY_CONTENT[id]!.name;
export function Timeline({
  game,
  index,
  seek,
}: {
  game: GameState;
  index: number | null;
  seek: (value: number | null) => void;
}) {
  const { t } = useTranslation();
  const events = game.diplomacy.timeline;
  const [playing, play] = useState(false);
  const position = Math.min(index ?? events.length, events.length);
  const current = events[position - 1];
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (position >= events.length) {
        play(false);
        seek(null);
      } else seek(position + 1);
    }, 1350);
    return () => clearTimeout(timer);
  }, [playing, position, events.length, seek]);
  useEffect(
    () =>
      gameStore.subscribe(({ speed }) => {
        if (speed && index !== null) {
          play(false);
          seek(null);
        }
      }),
    [index, seek],
  );
  const jump = (value: number | null) => {
    play(false);
    if (value !== null) gameStore.getState().setSpeed(0);
    seek(value);
  };
  return (
    <section className={map.bulletin} data-testid="timeline">
      <div className={map.toolbar}>
        <strong>{t('order.history')}</strong>
        <Button
          disabled={!events.length}
          onClick={() => {
            if (playing) play(false);
            else {
              jump(position === events.length ? 0 : position);
              play(true);
            }
          }}
        >
          {t(playing ? 'order.pause' : 'order.play')}
        </Button>
        <Button disabled={index === null} onClick={() => jump(null)}>
          {t('order.live')}
        </Button>
      </div>
      {events.length ? (
        <>
          <input
            aria-label={t('order.history')}
            type="range"
            min={0}
            max={events.length}
            value={position}
            onChange={(e) => jump(Number(e.target.value))}
          />
          <span>
            {current
              ? t('order.entry', {
                  date: formatDate(addDays(game.meta.startDate, current.tick)),
                  from: name(current.from),
                  action: t(`order.events.${current.kind}`),
                  to: name(current.to),
                })
              : t('order.before')}
          </span>
        </>
      ) : (
        <p className={views.muted}>{t('order.empty')}</p>
      )}
    </section>
  );
}

export function WorldOrder({ game }: { game: GameState }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'powers' | 'blocs' | 'peace'>('powers');
  const [confirm, setConfirm] = useState('');
  const wars = game.diplomacy.globe.links.filter((l) => l.kind === 'war');
  const groups = defenceBlocs(game);
  const ranks = superpowers(game);
  const country = (id: string) => (
    <button className={map.link} key={id} type="button" onClick={() => gameStore.getState().openCountry(id)}>
      {name(id)}
    </button>
  );
  return (
    <section className={map.bulletin} data-testid="world-order">
      <div className={views.segmented}>
        {(['powers', 'blocs', 'peace'] as const).map((id) => (
          <button
            type="button"
            key={id}
            aria-pressed={tab === id}
            onClick={() => {
              setTab(id);
              setConfirm('');
            }}
          >
            {t(`order.${id}`)}
          </button>
        ))}
      </div>
      {tab === 'powers' && (
        <>
          <p className={views.muted}>
            {t('order.formula', {
              rank: ranks.findIndex((r) => r.id === game.diplomacy.player) + 1,
              count: ranks.length,
            })}
          </p>
          <div className={views.tableWrap} style={{ maxHeight: 265 }}>
            <table className={views.table}>
              <thead>
                <tr>
                  {(['position', 'country', 'territories', 'partners', 'score'] as const).map((col) => (
                    <th key={col}>{t(`order.${col}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ranks.map((r, i) => (
                  <tr key={r.id} className={r.id === game.diplomacy.player ? views.selectedRow : undefined}>
                    <td>{i + 1}</td>
                    <td>{r.id === game.diplomacy.player ? name(r.id) : country(r.id)}</td>
                    <td>{r.territories}</td>
                    <td>{r.partners}</td>
                    <td>{r.score.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {tab === 'blocs' && (
        <>
          <p className={views.muted}>{t('order.groupNote')}</p>
          <ul className={map.list}>
            {groups.map((group) => (
              <li key={group[0]}>
                <span>{group.map(name).join(' · ')}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {tab === 'peace' && (
        <>
          <p className={views.muted}>{t('order.conferenceNote', { cost: formatCrore(CONFERENCE_COST) })}</p>
          {!wars.length && <p>{t('order.noWars')}</p>}
          <ul className={map.list}>
            {wars.map((w) => {
              const key = w.from + w.to + w.since;
              const blocked = game.military.wars.some((p) => [w.from, w.to].includes(p.rival));
              return (
                <li key={key}>
                  <span>
                    {country(w.from)} · {country(w.to)}
                  </span>
                  <Button
                    disabled={blocked || game.nation.treasury < CONFERENCE_COST}
                    onClick={() => {
                      if (confirm !== key) setConfirm(key);
                      else {
                        gameStore.getState().dispatch({ type: 'CONFERENCE', from: w.from, to: w.to });
                        setConfirm('');
                      }
                    }}
                  >
                    {t(confirm === key ? 'common.confirm' : 'order.mediate')}
                  </Button>
                  {confirm === key && <Button onClick={() => setConfirm('')}>{t('common.cancel')}</Button>}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
