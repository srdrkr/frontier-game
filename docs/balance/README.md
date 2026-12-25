# Balance findings, rivals and endings (phase 9)

Rivals now invade across water, a finished Keystone can be stolen, and holding most of the first Seats wins. 500 turns, Standard map, seeds from 1000. Settings changed between runs, so read across with care.

| Faction | Before (40 games) | First campaigns (36) | Stories and new knobs (36) | Dominion by Seats (36) | Final (48) |
| --- | --- | --- | --- | --- | --- |
| Microsoft | 3% | 39% | 14% | 19% | 25% |
| Meta | 15% | 14% | 11% | 11% | 23% |
| DeepMind | 20% | 14% | 19% | 8% | 17% |
| xAI | 15% | 8% | 14% | 8% | 13% |
| OpenAI | 33% | 22% | 28% | 31% | 10% |
| Anthropic | 8% | 3% | 6% | 11% | 6% |
| Hugging Face | 8% | 0% | 8% | 11% | 6% |

| Ending | Before | Final |
| --- | --- | --- |
| Convergence | 90% | 58% |
| Market | 0% | 29% |
| Mandate | 10% | 10% |
| Dominion | 0% | 2% |

Games end around turn 194 (156 to 225). Settlements change hands about 40 times a game, up from about 15.

What changed: a settlement's worth in the Compute Corner price went from 25 to 45 and the price scale from 1.0 to 1.25, because Market won too often once wars made factions large. Microsoft and Hugging Face got new ratings. OpenAI's Industry point became a Resolve point.

Not on target yet: with 48 games the 95% range on Microsoft is about 14% to 39%, so 25% could be luck. Anthropic and Hugging Face have been low in every run, and that isn't luck. Hugging Face loses about 10 settlements a game.

A hands-off human (governors, automated units, truces accepted) lived to turn 130 in 10 of 12 small-map games on the default difficulty, after a check that found one wiped out by turn 122 in every islands game. Games without a human ignore difficulty, so the tables above are unaffected.

Ideas to test: Microsoft at conquer weight 1, Anthropic at expand weight 3, and Hugging Face without its Revenue penalty.

# Balance findings, fun passes (phase 8)

Breakthroughs, sparks and incidents changed the race, so the phase 6 numbers no longer hold. 40 games, 500 turns, Standard map, seeds from 1000:

| Faction | First run with breakthroughs (28 games) | Final (40 games) |
| --- | --- | --- |
| OpenAI | 39% | 33% |
| DeepMind | 11% | 20% |
| Meta | 25% | 15% |
| xAI | 0% | 15% |
| Anthropic | 7% | 8% |
| Hugging Face | 14% | 8% |
| Microsoft | 4% | 3% |

Not on target yet: OpenAI is above 20% and Microsoft rarely wins. With 40 games, the 95% range on OpenAI is about 20% to 48%.

Victory mix: Convergence 36, Mandate 4. Games end around turn 195 (139 to 243).

What changed:

1. Research had started to run away late (one tech a turn by turn 145), so tech cost gained a cubic term: `costCubic` 0.01, `costQuadratic` 0.6.
2. The head start for being first in the world went from 35% to 25% of the next tech.
3. Techs known by factions you've met are cheaper than before (12% each, up to 50%), which helps whoever is behind.
4. Open Weights needs three contacts who know a tech (was two). First to Market pays 15 Credits (was 25).
5. Ratings: OpenAI, Meta and xAI lost some; Anthropic, DeepMind and Microsoft gained one point where they were weakest.

Ideas to test: OpenAI without its Industry point; a reason to win by something other than the Keystone (Convergence is 90% of wins).

# Balance findings, phase 6

Final run: [run 9](2026-12-19-phase6-run9-final.md), 100 games, 500 turns, Standard map. Target met: no faction above 20%.

| Faction | Run 1 (phase 6 start) | Run 8 (fair starts) | Run 9 (final) |
| --- | --- | --- | --- |
| Meta | 13% | 8% | 19% |
| Hugging Face | 7% | 17% | 19% |
| xAI | 10% | 18% | 17% |
| OpenAI | 18% | 9% | 13% |
| Microsoft | 8% | 16% | 12% |
| DeepMind | 26% | 22% | 11% |
| Anthropic | 18% | 10% | 9% |

Victory mix in run 9: Convergence 62, Market 26, Score 8, Mandate 4. Dominion still never happens (no sea or air invasion AI).

What mattered:

1. **Seat bias.** `pickStarts` returned sites best first and factions took them in list order, so Anthropic (listed first) always got the best start. Runs 2 to 7 chased that with rating and special changes that did nothing or backfired (Industry 0 put Anthropic at 46%). Starts are now shuffled with the game RNG.
2. **Wandering settlers.** When a rival settled near an AI settler's target, it re-searched 12 tiles out and could walk 15 turns before founding. It now drops a stale target, looks within 5 tiles first, and founds in place when blocked.
3. **DeepMind** swapped +1 Revenue for +1 Security (Research +2 stays).

Noise: with 100 games the 95% range on a 20% rate is about 13% to 29%, so single runs swing by 8 points or more. Treat anything inside 15% to 22% as on target.

Runs 2 to 7 are kept for the record (`2026-12-19-phase6-run*.md`); their tuning was rolled back.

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
