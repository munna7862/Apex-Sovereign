# India: Apex Sovereign

[![CI](https://github.com/munna7862/Power/actions/workflows/ci.yml/badge.svg)](https://github.com/munna7862/Power/actions/workflows/ci.yml)

A political and national strategy simulation. Choose a country and serve a five-year presidential term: run the economy and the budget, fund departments, build schools and hospitals, run the power grid, industry and trade, manage police and the armed forces, deal with crises and other nations, and face an election at the end.

Code name **Power**. Desktop app built with TypeScript, React, Vite and Electron. No ads, no in-app purchases. Original name, art, text and sound.

![Trailer](docs/release/trailer.gif)

## Country selection and diplomacy

Choose a country in **New Game**. India keeps its original starting conditions. International starts use a historical country profile. Preview population, national GDP, opening debt, human development, reserves, military strength and land neighbours before taking office. Each listed sector gains 0.5 percentage points of annual growth. Outside India, land borders affect nearby events, market prices and diplomatic relations.

The Economy screen converts GDP, debt and income to local currency at a fixed scenario rate. Budgets, orders and events share a rupee-based game ledger. Government type is descriptive. All campaigns share six regions and a five-year presidency. Earlier compatible saves retain their populations and budget units. See [scenario notes](planning/Phases/phase_11_country_starts.md) for sources and balance adjustments.

After the first monthly settlement, open **World** and look below the map for the **World bulletin**. Select a country in a report to see its priority, economy and defence indices, and current foreign agreements. The **Active wars** filter lists wars between foreign governments. The War overlay also shows these conflicts.

Foreign governments choose local or distant partners, negotiate trade and alliances, declare rivalries and impose sanctions. A hostile pair can escalate after 60 days. Wars cost both sides output and military capacity, increase world tension and can end in conquest or a one-year truce. Hostile governments can also declare war on you. **No wars** prevents escalation.

### Empires and world history

Open **World → Control** to see which governments rule each country. The map changes control of whole countries along existing boundaries. Defeating an empire frees its dependencies. Use **Play history** or drag the slider to replay changes across the last 180 recorded events. Playback pauses the game. Earlier compatible saves start recording from their existing map.

Below the map, **Superpowers** ranks independent governments by output, military strength, territories and defence partners. **Defence blocs** form automatically when a sponsor has two compatible allies. **Peace conference** lets you spend ₹4,000 crore to secure a one-year truce between two foreign governments if you are at peace with both. You gain 3 reputation and world tension falls by 4.

An expanding economy increases the size of contracts a country can accept. Your alliances, enemies, reputation and power affect how foreign countries align. Earlier compatible saves begin these monthly decisions after loading.

### International markets

Open **Trade Market** for the exchange rate, resource reserves, trade policy and emergency borrowing. Prices for 15 goods respond to global supply and demand, sanctions, conflict and the exchange rate. Economy keeps its fixed accounting conversion so historical comparisons remain consistent. The market rate changes import and export quotes. USD scenarios stay at parity.

- **Reserves** lets you extract one lot per month for ₹600 crore. The four energy resources enter stocks, gold is sold and rare earths supply electronics. Deposit counts are fictional game estimates derived from scenario resources and population, with additional gold and rare-earth profiles in `content/deposits.json`.
- **Trade policy** lets you invite up to eight willing partners to an economic union. Sanctions cut trade and reduce supply. In a coastal war a blockade costs ₹3,000 crore and four readiness points for one settlement. It reduces enemy exports and output while the war remains active.
- **Supply contracts** support all eligible countries. Choose a quantity, duration and requested price improvement. Longer agreements, friendly relations and union membership increase the acceptable concession. Prices stop at the world quote.
- **Emergency loan** offers ₹50,000 crore at half the usual international rate for two years when cash is low or a crisis is active. The 15% tariff limit lasts two years even if you repay early in Finance.
- Global oil shocks, banking failures and recessions last three months. Disruptions can limit private imports and idle factories. Shortages of steel, electronics or fuel delay military production by a week per affected month.

### Global campaigns

Under **Military → War**, choose any foreign country from the selector. The original five campaigns keep their authored fronts. Other opponents have ground and air fronts, plus a naval front for coastal countries. Use the same selector in intelligence operations for recon. Global rankings use public estimates. Allies contribute up to 15% each and 40% in total to combat strength. Shared allies and allies already at war stay out.

### Intelligence service

Open **Military → Agency** to recruit up to eight officers. A 30-day course improves an available officer by one grade, up to grade 3. Set the service priority to foreign intelligence or counterintelligence. Assignment results arrive on the first of the month. Each success builds network experience up to level 3. Recalling the officer closes the network and preserves training.

- Assign one field officer per country. Diplomatic reporting estimates where relations are heading. Reconnaissance refreshes the military strength range, and successful influence campaigns improve relations. Each field mission risks a scandal, detention, −15 relations and −5 reputation.
- A separate domestic watch can detect agents from that country. Keep a detainee for a one-for-one exchange or recruit a double agent for 180 days. You can also pay for an officer’s release. Counterintelligence sweeps under **Drills & Intelligence** improve detection.
- Choose an allied government to provide monthly reports on a third country. Up to three allies can share intelligence. Ending an alliance ends its agreement. The archive holds the latest 48 reports.

### Battlefield command

On **Military → War**, leave a campaign on automatic command or appoint a general to take direct control for the rest of that war. Existing saves open in automatic mode. The interactive diagram shows each front’s progress from home to opponent along its own lane. These lanes represent combat sectors, without moving national borders until settlement.

- **Troops** lets you select a sector, then move or recall a group. Four groups represent the current field force. Each additional group reinforces that sector. Groups in transit provide no bonus. The field marshal shortens movement from two days to one. Mobilise reserves or conscript once per campaign to add temporary groups at a cost in approval and money.
- **Supply lines** starts with 20 supplies. A convoy spends 1 Mt of national fuel and ₹900 crore to deliver 24 supplies. A quartermaster, escort fleet or base with a supporting ally shortens the trip. Bases last until the host withdraws support or the war ends. Running out reduces combat power to 73% and disables interception.
- **Air & sea** lets you assign patrols, missile defence, escorts and carriers. Every seventh day of a directly commanded campaign, a missile attack threatens four supplies and two readiness points. A supplied defence battery intercepts it. The defence chief reduces combat losses by 18% while supplied.
- Select a coastal sector with an assigned group, infantry, a deployed fleet and air patrols to launch one **amphibious landing** for 12 points of progress. It costs eight supplies and ₹2,400 crore.

When a country capitulates, choose reparations, white peace, annexation, a puppet government or a protectorate. Puppets pay ₹600 crore a month and protectorates contribute military support. Both keep their GDP and population. At 75% resistance a separatist uprising suspends support and drains readiness. This models civil war within a dependency without splitting it into provinces. Annexation transfers a balanced share of GDP and population and brings sanctions. Annexation begins at 35% resistance, rising by 3 points per month at peace or 6 at war. Relief costs ₹2,500 crore for a reduction of 25 points. At 100% the territory regains independence. You can also grant independence from its map panel or the War tab. Independence reverses territorial gains and leaves existing sanctions in place.

Open **World**, select another country and use **Diplomatic stance**.

- **Form alliance** at +25 relations or higher while at peace and free of bilateral sanctions. Allies cannot attack each other. Each adds 5 to the deterrence target, up to 15 in total. Breaking an alliance costs 12 reputation and 35 relations.
- **Declare enemy** ends friendly agreements with the usual penalties, blocks bilateral trade and lowers relations to −60 or worse. It does not declare war.
- End either arrangement in the country panel or **Diplomacy**. Relations take time to recover.

## Status

- **v2.0.0, Hands-on Governance** (Phase 8, Sprints 8.1-8.10): the first release with downloadable builds. It replaces the cabinet with departments that have star-rated services, and adds construction, an energy grid, industry, a trade market, an armoury, police and internal affairs, loans, a daily treasury and an advisor. Save schema is at v25; saves from 1.0 cannot be continued. See [CHANGELOG.md](CHANGELOG.md).
- **Phase 7**: Sprint 7.1, the **Android app** (Capacitor), is in progress; CI builds a debug APK on every pull request. The rest of the backlog (Parliament, states, Hindi, Steam) is re-ranked after launch.
- **v1.0.0** (tagged 2026-10-11, Phases 1-6) was never published as builds: its release run stopped on a determinism test recorded on Windows only. Installers come from the [Releases page](https://github.com/munna7862/Power/releases) from v2.0.0 on, or build them locally with `npm run dist` (see below).

## Tech stack

- TypeScript, React 19, Vite, Zustand, i18next
- Electron 44 and electron-builder (Windows, macOS, Linux)
- Capacitor 8 (Android)
- Zod-validated JSON game content
- Vitest (unit, architecture, save-compatibility and content tests), Playwright (end-to-end in Google Chrome, desktop smoke tests in Electron)
- ESLint, Prettier, GitHub Actions

## Run it

Requires Node.js 22+ (`.nvmrc` pins 24) and Google Chrome for the end-to-end tests.

```bash
npm ci
npm run dev              # browser, http://localhost:5180
npm run electron:start   # desktop app, production build
```

### Android

Building the APK locally needs JDK 21 and the Android SDK (Android Studio installs both). Without them, take `app-debug.apk` from the **Android build** job of any CI run.

```bash
npm run android:sync     # web build, copied into android/
npm run android:build    # debug APK: android/app/build/outputs/apk/debug/app-debug.apk
```

To try it on a phone, allow installs from your file manager or browser, open the APK and install. Phone saves stay in the app's private storage.

Desktop saves go to your user folder (`%APPDATA%\India Apex Sovereign\saves` on Windows), are written crash-safely and keep the last three autosaves. Saves from any earlier version keep loading (golden fixtures in `tests/fixtures/saves`).

## Commands

| Command                  | What it does                                                                    |
| ------------------------ | ------------------------------------------------------------------------------- |
| `npm run dev`            | Game in the browser with hot reload                                             |
| `npm run electron:dev`   | Desktop app against the dev server                                              |
| `npm run electron:start` | Build and run the desktop app as players get it                                 |
| `npm run build`          | Production web build into `dist/`                                               |
| `npm test`               | Unit tests (Vitest)                                                             |
| `npm run test:coverage`  | Unit tests with coverage (85% or more required on `src/sim`)                    |
| `npm run test:e2e`       | End-to-end tests in Google Chrome (Playwright)                                  |
| `npm run test:electron`  | Desktop smoke tests in the real Electron app                                    |
| `npm run verify`         | What CI runs: format, lint, typecheck, coverage, build, e2e                     |
| `npm run balance`        | Balance harness: 50 seeds x 5 years x 3 bots x 3 difficulties against KPI bands |
| `npm run dist`           | Desktop installers for this OS into `release/` (`npm run dist:win` for Windows) |
| `npm run screenshots`    | Release screenshots and the trailer GIF                                         |
| `npm run icon`           | App icon from `public/favicon.svg`                                              |
| `npm run android:sync`   | Web build copied into the Android project                                       |
| `npm run android:build`  | Debug APK (needs JDK 21 and the Android SDK)                                    |
| `npm run android:icons`  | Android launcher icons and splash screens from `public/favicon.svg`             |

## Project structure

| Path                   | Contents                                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `src/sim/`             | Pure, deterministic simulation core: no UI, no clock, seeded randomness                                                         |
| `content/`             | Game data as JSON: departments, facilities, police, power, industries, goods, weapons, 205 countries, 144 events, the world map |
| `src/store/`           | Zustand bridge between the simulation and the UI                                                                                |
| `src/platform/`        | Storage and shell adapters for the browser, Electron and the Android app                                                        |
| `src/ui/`              | React screens, design tokens, tutorial, handbook, audio; all UI text in `src/ui/i18n/`                                          |
| `electron/`            | Desktop main process, preload bridge, crash-safe save files                                                                     |
| `android/`             | The Capacitor Android project (generated, plus the icons and theme)                                                             |
| `tests/`               | Unit, architecture, save-compatibility, content-review and desktop tests                                                        |
| `e2e/`, `e2e-desktop/` | Playwright tests in Chrome, and Electron smoke tests                                                                            |
| `tools/`               | Balance harness, world-data builders, release tools                                                                             |
| `planning/`            | Master plan, phases and sprints                                                                                                 |

## CI and releases

- `.github/workflows/ci.yml` runs format check, lint, typecheck, unit tests with coverage, the web build and the Chrome end-to-end tests on every push and pull request, and builds the Android debug APK.
- `.github/workflows/release.yml` runs on a `v*` tag: it verifies, builds Windows, macOS and Linux installers, and publishes a GitHub release with the notes from `docs/release/<tag>.md` (and pushes to itch.io if configured). macOS and Linux builds are unsigned.

## Contributing

Read [AGENTS.md](AGENTS.md) first, then the [planning hub](planning/README.md) and the [master plan](planning/Master/master_plan.md). Credits and asset licences are in [CREDITS.md](CREDITS.md).
