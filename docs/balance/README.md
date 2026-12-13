# Balance findings, phase 3

Latest run: [500 games after fixes](2026-12-13-500-games-after-fixes.md). Earlier run: [500 games before fixes](2026-12-13-500-games.md). Both use seeds 10000 to 10499, 350 turns, Standard map.

## Where it stands

| Faction | Before fixes | After fixes | Techs before / after |
| --- | --- | --- | --- |
| Anthropic | 19.2% | 24.6% | 60 / 72 |
| Meta | 20.6% | 24.6% | 63 / 76 |
| DeepMind | 20.2% | 19.2% | 61 / 71 |
| Hugging Face | 7.2% | 13.6% | 47 / 59 |
| Microsoft | 17.0% | 8.2% | 58 / 69 |
| OpenAI | 12.6% | 7.2% | 61 / 71 |
| xAI | 3.2% | 2.6% | 40 / 55 |

The bug fixes lifted every economy (about 12 more techs each) and doubled Hugging Face's win rate. The spread did not narrow: Anthropic and Meta now sit above the 20% target and xAI is still last. Every game still ends on score at turn 350.

## Bugs found and fixed

1. **Garrisons left home.** The starting scout and defender shared one design, so the AI treated every defender built before turn 80 as a scout and sent it exploring. Capitals sat empty and some fell. The scout is now tagged by unit.
2. **Settlers cost 110 Materials.** Non-combat payload costs were on a different scale from combat ones. Settler, Shapers, transport, convoy and intrusion payloads now cost 3, 2, 2, 3 and 2 (a settler is 40 Materials on a walker).
3. **Island starts.** Some factions started on landmasses too small to expand without boats and stayed at one settlement all game. Starts now need a landmass of 80+ tiles, relaxing only if the map can't seat everyone.
4. **Coordination stacking.** The charter AI could stack Coordination penalties to -5 (xAI -1, Directorate -2, Allocation -2), which wastes all Power outside the seat. It now penalizes Coordination below -2.

## Tuning applied

- Open Assembly: Order -1 added.
- Score: +0.5 per settlement for each positive Accord level.
- Charter AI: Labs weighted 1.6x (a one-turn projection undervalues research), Resolve and Logistics weighted lower.

## What the numbers say now

1. **Open Assembly is even more dominant** (97% to 100% for everyone allowed to take it). Order -1 isn't enough, and weighting Labs higher pushed the AI toward it. xAI, locked out, runs Provisional 70% of the time.
2. **Research leaders win.** Anthropic and Meta run Open Assembly plus Inquiry plus Abundance and finish with the most techs.
3. **Microsoft and OpenAI dropped** because the charter AI now favors Stewardship and Inquiry over Open Market, which fed their Revenue plans.
4. **xAI's economy improved (55 techs, up from 40) but it still trails.** Its plan is conquest, which the AI can't press until phase 5.

## Recommended next tuning (hypotheses to test)

- Open Assembly: raise the cost to Order -2 or Logistics -3, or drop its slider cap to 90%. Target: under 70% adoption.
- Move xAI's hated choice from Open Assembly to Stewardship. Earlier test (before the AI fix) showed little change, so rerun it.
- Revisit faction balance after phase 5 lands war, sea and air AI, since xAI and the score-only victory both depend on it.

## Running it yourself

```
npm run batch -- --games=1000 --turns=350          # all cores, writes sim-results/<timestamp>/
npm run batch -- --games=200 --overrides='{"rules.research.costLinear":7}'
npx tsx src/sim/merge.ts --out=sim-results/all dirA dirB
```

On 4 cores a game takes about 10 to 25 seconds of wall time (later games run longer), so 1,000 games is roughly 3 to 4 hours.
