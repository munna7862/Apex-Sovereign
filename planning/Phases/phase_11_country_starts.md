# Phase 11 — Country starts

## What changes

New international games save their opening population, HDI, dollar GDP, reporting currency and fixed rate in the nation baseline. Legacy campaigns keep their original units. India's calibrated economy, military, diplomatic neighbours and six regional shares remain the reference scenario. Government labels give context. All campaigns retain presidential gameplay.

## Data

[Credits and source links](../../CREDITS.md) cover the static snapshot in `content/scenarios.json`. It is keyed by playable country code. The game makes no network requests for statistics. Values are historical estimates from different years.

- World Development Indicators use the latest non-null observation for 2023–24 from `SP.POP.TOTL`, `NY.GDP.MKTP.CD`, `PA.NUS.FCRF`, `FI.RES.TOTL.CD` and `MS.MIL.XPND.CD`. GDP, reserves including gold and defence spending are in current USD. Currency rates are local units per USD.
- IMF DataMapper series `GGXWDG_NGDP` supplies 2024 debt as a percentage of GDP. UNDP's 2025 composite indices file supplies HDI for 2023.
- Where unavailable, population and GDP fall back to the game's Natural Earth profiles. Rounded scenario estimates cover Taiwan (23.4 million people, USD 800 billion) and Vatican (800 people, USD 20 million). The Factbook supplies fallback exchange rates from varying years. Shared currencies use the issuer's rate. Venezuela uses a rounded 36.56 and Zimbabwe uses USD for reporting. India preserves the original scenario figures.
- Factbook land boundaries are matched to playable codes and made reciprocal. The game counts Greenland separately for Canada's northern border and excludes the naval base on Cuba. Map geometry is unchanged. Natural resources are matched to the game's traded goods. An empty list means no mapped bonus. Government types are grouped into broad categories.

## Balance

- The ledger represents 33 million units of opening GDP in every scenario. One ledger unit converts to the same fraction of national GDP fixed at the start. GDP, debt, income and cash move with the simulation. Partner trade limits represent 3% of partner GDP converted into the same units.
- Gross debt starts between 8% and 85% of GDP before difficulty adjustments, with 56% for missing observations. Opening cash uses 85% of the difficulty allowance plus the reserves/GDP ratio, capped at 125%. Missing reserves give the standard allowance. Reserves affect initial liquidity only.
- Opening schools, clinics and other facilities use local population and an HDI multiplier from 0.78 to 1.20. Missing HDI uses a bounded logarithmic estimate from income per person. Police staffing follows population with at least one officer per region. Service effects and police ratios compare each country with its own opening network. The opening network is already funded. Each matched resource gives 50% extra starting stock.
- Equipment scales with the cube root of defence expenditure relative to USD 85 billion, bounded between 1% and 160%. Missing data uses relative world power. Opening formations are limited to 5% of the population, rounded down to whole units. Landlocked countries start without naval units. These are game formations, not real inventories.

Existing saves retain their economic units and forces. Updated geographic borders apply to international diplomacy and trade distance in existing campaigns too.
