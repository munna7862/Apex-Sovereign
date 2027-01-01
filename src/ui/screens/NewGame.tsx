import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  START_GDP,
  scenarioFor,
  countryStart,
  militaryStrength,
  openingMilitary,
  GOOD_CONTENT,
  PLAYABLE_COUNTRIES,
  COUNTRY_CONTENT,
  DEFAULT_IDEOLOGY,
  DEFAULT_STRATEGY,
  DIFFICULTIES,
  DIFFICULTY_RULES,
  IDEOLOGIES,
  IDEOLOGY_CONTENT,
  PRESIDENT_NAME_MAX,
  STRATEGIES,
  STRATEGY_CONTENT,
  type Difficulty,
  type GameOptions,
  type IdeologyId,
  type StrategyId,
} from '../../sim';
import { gameStore } from '../../store';
import { useSettings } from '../../store/settingsStore';
import { Button } from '../design/primitives';
import { currencyAmount, pct, formatCrore } from '../format';
import { useTutorial } from '../tutorial/tutorialStore';
import styles from './screens.module.css';

const countries = [...PLAYABLE_COUNTRIES].sort((a, b) => a.name.localeCompare(b.name));
const OPTION_IDS = [
  'tutorial',
  'regions',
  'noWars',
  'noRiots',
  'calmMonths',
] as const satisfies readonly (keyof GameOptions)[];

export function NewGame() {
  const { t } = useTranslation();
  const tutorialSeen = useSettings((s) => s.tutorialSeen);
  const [country, setCountry] = useState('IND');
  const home = COUNTRY_CONTENT[country]!;
  const [name, setName] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [ideology, setIdeology] = useState<IdeologyId>(DEFAULT_IDEOLOGY);
  const [strategy, setStrategy] = useState<StrategyId>(DEFAULT_STRATEGY);
  const [options, setOptions] = useState<GameOptions>({
    tutorial: !tutorialSeen,
    regions: true,
    noWars: false,
    noRiots: false,
    calmMonths: false,
  });

  const data = scenarioFor(country);
  const start = countryStart(country, difficulty);
  const { baseline } = start;
  const facts = [
    [t('newGame.people'), baseline.population.toLocaleString('en-US')],
    [
      t('newGame.output'),
      currencyAmount(country === 'IND' ? START_GDP * 1e7 : baseline.gdpUsd * baseline.rate, baseline.currency),
    ],
    [t('newGame.debt'), pct(start.debt)],
    [t('newGame.development'), baseline.hdi.toFixed(3)],
    [
      t('newGame.reserves'),
      data.reservesUsd === null ? t('newGame.unavailable') : currencyAmount(data.reservesUsd, 'USD'),
    ],
    [
      t('newGame.military'),
      militaryStrength(openingMilitary(start.forces, data.landlocked, baseline.population)).toFixed(1),
    ],
  ] as const;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    gameStore.getState().startNewGame({ country, presidentName: name, difficulty, ideology, strategy, options });
    if (options.tutorial) useTutorial.getState().start();
  };

  return (
    <main className={styles.menuScreen}>
      <form className={`${styles.menuCard} ${styles.form}`} onSubmit={submit}>
        <div className={styles.brand}>
          <span className={styles.eyebrow}>{t('newGame.eyebrow')}</span>
          <h1 className={styles.title}>{t('newGame.title')}</h1>
        </div>

        <div className={styles.field}>
          <label className={styles.fieldLabel} htmlFor="player-country">
            {t('newGame.country')}
          </label>
          <select
            id="player-country"
            className={styles.input}
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              setIdeology(COUNTRY_CONTENT[e.target.value]!.outlook);
            }}
          >
            {countries.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <span className={styles.hint}>{t('newGame.profile', { region: home.subregion, power: home.power })}</span>
          <section className={styles.profile} aria-label={t('newGame.countryFacts')}>
            <strong>{t(`newGame.government.${data.government}`)}</strong>
            <dl className={styles.facts}>
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <div className={styles.hint}>
              <strong>{t('newGame.borders')}</strong> ·{' '}
              {data.borders.map((id) => COUNTRY_CONTENT[id]!.name).join(', ') || t('common.none')}
            </div>
            {country !== 'IND' && data.resources.length > 0 && (
              <div className={styles.hint}>
                <strong>{t('newGame.stocks')}</strong> · {data.resources.map((g) => GOOD_CONTENT[g].name).join(', ')}
              </div>
            )}
            <div className={styles.hint}>{t('newGame.method')}</div>
          </section>
          {country !== 'IND' && (
            <span className={styles.hint}>
              {t('newGame.scenario', { sectors: home.strengths.map((s) => t(`economy.sectorNames.${s}`)).join(', ') })}
            </span>
          )}
        </div>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>{t('newGame.name')}</span>
          <input
            className={styles.input}
            value={name}
            maxLength={PRESIDENT_NAME_MAX}
            placeholder={t('newGame.namePlaceholder')}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
          />
          <span className={styles.hint}>{t('newGame.nameHint')}</span>
        </label>

        <div className={styles.field}>
          <span className={styles.fieldLabel} id="difficulty-label">
            {t('newGame.difficulty')}
          </span>
          <fieldset className={styles.choices} aria-labelledby="difficulty-label">
            {DIFFICULTIES.map((d) => (
              <label key={d} className={styles.choice}>
                <input
                  type="radio"
                  name="difficulty"
                  value={d}
                  checked={difficulty === d}
                  onChange={() => setDifficulty(d)}
                />
                <span className={styles.choiceTitle}>{t(`difficulty.${d}.title`)}</span>
                <span className={styles.choiceText}>{t(`difficulty.${d}.text`)}</span>
              </label>
            ))}
          </fieldset>
          <span className={styles.hint} data-testid="difficulty-rules">
            {t('newGame.difficultyRules', {
              treasury: formatCrore(start.treasury),
              approval: DIFFICULTY_RULES[difficulty].approval,
              fatigue: DIFFICULTY_RULES[difficulty].voterFatigue,
              reelection: DIFFICULTY_RULES[difficulty].reelectionApproval,
            })}
          </span>
        </div>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>{t('newGame.ideology')}</span>
          <select className={styles.input} value={ideology} onChange={(e) => setIdeology(e.target.value as IdeologyId)}>
            {IDEOLOGIES.map((id) => (
              <option key={id} value={id}>
                {IDEOLOGY_CONTENT[id].name}
              </option>
            ))}
          </select>
          <span className={styles.hint}>{IDEOLOGY_CONTENT[ideology].summary}</span>
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>{t('newGame.strategy')}</span>
          <select className={styles.input} value={strategy} onChange={(e) => setStrategy(e.target.value as StrategyId)}>
            {STRATEGIES.map((id) => (
              <option key={id} value={id}>
                {STRATEGY_CONTENT[id].name}
              </option>
            ))}
          </select>
          <span className={styles.hint}>{STRATEGY_CONTENT[strategy].summary}</span>
        </label>

        <fieldset className={styles.optionList}>
          <legend className={styles.fieldLabel}>{t('newGame.options')}</legend>
          {OPTION_IDS.map((id) => (
            <label key={id} className={styles.option}>
              <input
                type="checkbox"
                data-testid={`option-${id}`}
                checked={options[id]}
                onChange={(e) => setOptions({ ...options, [id]: e.target.checked })}
              />
              <span>
                <span className={styles.choiceTitle}>{t(`newGame.option.${id}.title`)}</span>
                <span className={styles.choiceText}>{t(`newGame.option.${id}.text`)}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <div className={styles.actions}>
          <Button onClick={() => gameStore.getState().goTo('menu')}>{t('common.back')}</Button>
          <Button type="submit" variant="primary">
            {t('newGame.begin')}
          </Button>
        </div>
      </form>
    </main>
  );
}
