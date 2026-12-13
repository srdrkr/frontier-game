# Engine status (phase 2)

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
- Faction specials wired: Constitution, Scaling Policy, Iterative Deployment, First to Market, Self-Play, Open Weights, Network, Model Hub, Fine-Tune, Launch Cadence, Hardcore, Lean Build.

## Stubbed or missing (later phases)

- Diplomacy beyond war and truce (treaties, pacts, trade income, moods, standing): phase 5. Microsoft's Partnership and Enterprise depend on it.
- Intrusion teams, the Assembly, Mandate and Market victories: phase 5.
- Sea and air AI, transports, artillery, air refuel rules, zone of control: phase 5.
- Climate (warming, sea level): phase 5.
- Two Chairs, Indexed World (fog of war exists for the human player only), sell Cores, settlement cap, convergence-only: phase 6.

## First balance observations (for phase 3)

- Every AI converges on Open Assembly + Stewardship + Inquiry. Faction identity in policy is weak.
- Anthropic underperforms in 2 of 3 seeds (-1 Growth and -1 Industry hurt early expansion).
- Bloom frequency swings hard with small stress-tolerance changes.
- No faction reaches the Keystone by turn 300 yet (best: about 70 of 88 techs).
