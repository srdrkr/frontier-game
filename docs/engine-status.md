# Engine status

AI-vs-AI games on a Standard map run 300 turns without errors in about 25 to 50 seconds.

## Working

- Map generation: elevation, wind-driven rainfall, rockiness, lattice, groves, rivers, resources, obelisks, caches, the Arbiter wreck. Seeded and deterministic.
- Settlements: founding, territory, 21-tile work radius, tile governor, growth boxes, size caps, starvation, production, retooling, rush-buy, unit upkeep, stockpile.
- Citizens: Steady / Restless / Inspired, difficulty content limit, empire-size unrest, order units, Morale allocation, Counselor governor, Unrest and Surge.
- Power: waste by distance (Seat and Relay Hubs), sliders with charter caps, facility multipliers, specialists, bankruptcy.
- All ten ratings via the data tables; charter grid with favored bonus and hated lockout; switch unrest.
- Research: 88-tech tree, cost curve, contact discount, blind research, Open Corpus and Meta's Open Weights.
- Units: workshop designs and cost formula, prototypes, experience, A* movement with terrain and road/rail costs, obelisks, caches.
- Combat: conventional and signal combat with the spec's modifiers, stack death, capture, co-opting Remnant units, bounties.
- The Remnant: ecological stress, blooms, spontaneous spawns, lattice creep, swarms that hunt stressed settlements.
- Landmarks: race, completion, most effects; Convergence victory via the Keystone. Dominion and time victories.
- Human player (phase 4): command API in `src/engine/player.ts` (orders, found, terraform, automation, build queue and governor, research goals, charter, sliders, war and truce), fog of war, start-of-turn processing, save and load (`src/engine/save.ts`).
- Simple AI: charter choice by faction weights, sliders, builds, settling, terraforming, garrisons, Remnant hunting, war and truce.
- Faction specials wired: Constitution, Scaling Policy, Iterative Deployment, First to Market, Self-Play, Open Weights, Network, Model Hub, Fine-Tune, Launch Cadence, Hardcore, Lean Build. Phase 6 added Two Chairs (truce bonus, trade during war), Indexed World (map terrain known from turn 1; matters for the human, since AIs don't use fog), Partnership (Microsoft gets half its Pact partners' Labs and pays them half that in credits), and Open Weights now shares Meta's research with Treaty and Pact partners. Orbital builds take Launch Cadence; Hardcore pays for one unit abroad.
- Faction writing (phase 6): `src/data/passages.json` holds an in-voice passage for every tech and charter choice, `src/data/voices.json` holds leader lines for diplomacy and special descriptions. `app/text.ts` reads both.
- Charter forecast (phase 6, `charterForecast` in `player.ts`): per-turn totals under any choice, shown on the Charter screen.

- Diplomacy (phase 5, `diplomacy.ts`): relation states, Mood with reasons and memory, Standing, Strength, treachery and notice, trade income, deals (truce, treaty, pact, tech and credit trades, gifts, demands, joint war, submission), AI diplomacy and offers to the human. Microsoft's Partnership and Enterprise and Anthropic's Constitution use it.
- Assembly (`assembly.ts`): founding, sessions, population votes, Chair, Supreme Chair (Mandate), the other proposals, AI voting and calling.
- Victory (`victory.ts`): Dominion (elimination or submission), Market (Compute Corner), Convergence, Mandate, shared victory for Pact partners, time.
- Intrusion (`intrusion.ts`) and the workshop (`workshop.ts`).

## Phase 6 balance

100 games, 500 turns: every faction wins 9% to 19% (docs/balance/README.md). Start sites are shuffled; they used to go best-first in faction order.

## Victory mix (phase 5 sims)

16 games, Standard map, 500-turn limit, seeds 1000 to 1015: Convergence 8, Market 4, Score 3, Mandate 1, Dominion 0. Market price scale is 1.0 (rules.victory.marketPriceScale). At 0.35 Market won 14 of 16. Pacts need Warm mood and a 20-turn Treaty; with looser pacts, Mandate won 9 of 16 through shared-victory blocs.

## Stubbed or missing (later phases)

- Air AI, air refuel rules, zone of control.
- Atrocities (the ban proposals only flip a flag). 
- Climate (warming, sea level): phase 5.
- Sell Cores, settlement cap, convergence-only rules: not built yet.

## First balance observations (for phase 3)

- Every AI converges on Open Assembly + Stewardship + Inquiry. Faction identity in policy is weak.
- Anthropic underperforms in 2 of 3 seeds (-1 Growth and -1 Industry hurt early expansion).
- Bloom frequency swings hard with small stress-tolerance changes.
- No faction reaches the Keystone by turn 300 yet (best: about 70 of 88 techs).

## 3D map (phase 7)

The map view is three.js now. See [art.md](art.md). The engine didn't change.

## Fun passes (phase 8)

Breakthroughs, abilities, sparks, incidents and the Keystone alarm. See [fun.md](fun.md). Artillery, medics, cloak, Gates, warheads, convoys, drop rigs and the other modules listed as stubs before now have code.

Rivals and endings (phase 9): rafts, transports, amphibious attacks, AI ships and campaigns, the Keystone's waking clock, Dominion by first Seats, incidents with rivals and follow-ups, Islands maps. See pass 4 in [fun.md](fun.md).
