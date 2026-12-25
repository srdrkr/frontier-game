# Frontier Intelligence: mechanics spec

Version 0.1, phase 1. This is the only rules input the build uses. Every system is described in our own words and our own terms (see `glossary.md`). Numbers marked "start" are first-pass values to be retuned by the balance simulator in phase 3. All numbers live in data files, never in code.

Contents:

1. Turn structure and game setup
2. Map and terrain
3. Terraforming and climate
4. Settlements
5. Citizens, unrest and surges
6. Power, waste and sliders
7. The charter grid and ratings
8. Research
9. Units and the workshop
10. Combat
11. The Remnant
12. Facilities, orbitals and Landmarks
13. Diplomacy
14. Intrusion
15. The Assembly
16. Victory and score
17. Factions (data shape)
18. Difficulty and AI handicaps

---

## 1. Turn structure and game setup

- The game starts in 2526 and lasts up to 500 turns (one turn per year). Turn limit and start year are data.
- Each game seats 7 factions drawn from the roster (player picks theirs; the rest are random unless set).
- Turn order: factions act in seat order. Within a faction's turn the engine runs, in order: settlement upkeep (growth, production, power split, unrest) for every settlement, research progress, Remnant activity near that faction, then the faction's orders.
- Every random roll uses a seeded generator owned by the game state, so a save plus its seed replays exactly.
- Starting kit per faction (start): 2 Settler modules, 2 Shapers, 1 Scout walker, 1 Defender walker, 10 Credits. Factions may add to this.
- Arrival scatter: each faction lands on its own landmass region with at least 12 tiles between Seats.

## 2. Map and terrain

### Grid

- Square tiles, 8-way movement. Map wraps east to west, not north to south.
- Sizes (start): Tiny 32x64, Small 40x80, Standard 50x100, Large 64x128, Huge 80x160.

### Tile properties

Each tile has independent values:

| Property | Values | Main effect |
| --- | --- | --- |
| Elevation | -3 to -1 (sea depth), 0 to +3 (land height) | Power from collectors, rainfall shadow, artillery bonus |
| Rainfall | Arid, Moderate, Wet | Nutrients |
| Rockiness | Flat, Rolling, Rugged | Materials; movement; defense |
| Cover | None, Grove, Lattice | Movement; yields; concealment |
| Resource | None, Nutrient, Materials, Power | +2 to that yield (start) |
| River | Yes/No | +1 Power, faster movement along it, defense bonus |

Base yields (start), before improvements:

| | Nutrients | Materials | Power |
| --- | --- | --- | --- |
| Arid | 0 | | |
| Moderate | 1 | | |
| Wet | 2 | | |
| Flat | +0 | 0 | |
| Rolling | +0 | 1 | |
| Rugged | -1 (min 0) | 1 (2 with a mine) | |
| Ocean shelf (-1) | 1 | 0 | 0 |
| Deep ocean (-2, -3) | 1 | 0 | 0 |

- Elevation sets collector output: elevation 0 gives 1, +1 gives 2, +2 gives 3, +3 gives 4 (start).
- Rainfall comes from prevailing winds blowing east to west; high ground wrings out moisture, so the downwind side is drier. Raising or lowering land changes rainfall on neighboring tiles.
- Yield caps: before the matching "yield ceiling" tech, no tile produces more than 2 of a yield, except Settlement tiles and Resource tiles. One tech lifts each yield's cap to unlimited.

### Movement

- Movement points per turn come from the Frame. Each point is 3 thirds, so roads can cost a fraction.
- Costs (start): flat or rolling 1; rugged 2; grove 2; lattice 3 for land units (1 for Remnant units, or with the right tech); river crossing +1 unless along a road; road 1/3; rail 0 within the faction's own territory.
- Zone of control: a land unit cannot move from one tile next to an enemy unit directly to another tile next to the same enemy, unless it attacks or the target tile holds a friendly unit or settlement.

### Territory

- Each settlement claims tiles within 8 steps that are closer to it than to any other faction's settlement. Ties go to the older settlement.
- Units outside home territory cause unrest (see Order).
- Entering a rival's territory without a Treaty is a diplomatic incident if the rival objects.

## 3. Terraforming and climate

### Improvements

Built by Shapers. Times are in Shaper-turns (start); two Shapers on a tile split the time.

| Improvement | Turns | Effect | Requires |
| --- | --- | --- | --- |
| Road | 1 | Movement costs 1/3 | none |
| Rail | 3 | Free movement in own territory | Make tech, tier 3 |
| Farm | 4 | +1 Nutrients | none |
| Enricher | 8 | +1 Nutrients on a farmed tile | Insight tech, tier 3 |
| Mine | 8 | +1 Materials (+2 on rugged); -1 Nutrients | none |
| Collector | 4 | Power by elevation | none |
| Tide array | 4 | Sea version of collector (+3 Power on shelf) | Reach tech, tier 1 |
| Kelp bed | 4 | Sea farm, +2 Nutrients | none |
| Sea platform | 8 | Sea mine, +1 Materials | Make tech, tier 1 |
| Grove | 4 | Plant a grove: 1/2/1 yield, spreads slowly, cuts ecological stress | none |
| Condenser | 12 | +1 rainfall level on 8 neighbors, +50% Nutrients on its own tile | Insight tech, tier 2 |
| Reflector | 12 | +1 Power to each neighboring collector | Insight tech, tier 2 |
| Deep tap | 24 | +6 Materials, +6 Power, no Nutrients. Big ecological stress | Insight tech, tier 2 |
| Spring | 18 | Creates a river from this tile downhill | Insight tech, tier 2 |
| Raise / lower land | 12 | Elevation +1 or -1. Can raise sea into land | Make tech, tier 4 |
| Level terrain | 8 | Rockiness down one step | none |
| Clear lattice | 6 | Removes lattice | none |
| Plant lattice | 6 | Adds lattice (for Accord-friendly play) | Insight tech, tier 2 |
| Bunker | 5 | +50% defense, units don't all die when one loses | Force tech, tier 2 |
| Airstrip | 10 | Air units can refuel | Force tech, tier 2 |
| Sensor | 4 | +25% defense within 2 tiles, sees cloaked units | none |

Exclusions: farm, mine, collector, condenser, reflector and deep tap are mutually limited. A tile may hold farm+collector, or farm+enricher+collector, or mine alone, or condenser+farm, or a deep tap alone. Collector and mine cannot share a tile. A reflector needs open ground.

### Climate

- Every settlement adds ecological stress each turn (section 11). Faction-wide excess stress adds to a global warming counter.
- When the warming counter crosses its threshold, sea level rises by one step: shelf tiles at -1 that are next to land flood unless protected by a Seawall facility; elevation of every tile shifts down one level in effect.
- Two Assembly measures (section 15) push the other way: Solar Shade lowers temperature (drier world, sea drops) and Thaw the Poles raises sea level.

## 4. Settlements

### Founding

- A Settler module founds a settlement of size 1 on its tile. The module is used up.
- Cannot found within 2 tiles of another settlement (start).
- Founding gives a free Habitat Core facility (counts as nothing; marks the center). The center tile always yields at least 1/1/1 and gets a free farm, mine or collector effect if terrain allows.
- Settlements at sea are allowed on shelf tiles after a Reach tech.

### Work radius

- 21 tiles: the 5x5 square around the center minus its 4 corners.
- Each citizen works one tile in the radius that no other settlement works, or is a specialist.
- The engine auto-assigns tiles (governor) with player overrides. The default governor weights Nutrients until growth is positive, then Materials, then Power.

### Growth

- Growth box size (start) = (size + 1) x 10 Nutrients, then multiplied by (1 - 0.1 x Growth rating), with the result clamped to at least 30% of base.
- Surplus Nutrients fill the box. When full, size +1 and the box empties (Pantry facility keeps half).
- Negative surplus drains the box; if empty, size -1.
- Population caps (start): size 7 without a Habitat Expansion facility, size 14 without a Habitat Tower. At the cap, surplus is wasted.
- Population boom: at Growth rating 6 or more, or Growth rating 3+ with the settlement in a Surge, a settlement grows by 1 each turn regardless of Nutrients, as long as surplus is positive.

### Production

- Materials fill the build box of the current item. Item costs are in "rows": cost in Materials = rows x 10 x (1 - 0.1 x Industry rating). Industry is clamped -3 to +5.
- Retooling (start): switching within the same category (unit to unit, facility to facility, Landmark to Landmark) is free. Crossing categories loses 50% of progress beyond the first 10 Materials. Switching to a Landmark from anything else is always penalized.
- Rush-buy (start): Credits = 2 x remaining Materials + (remaining Materials)^2 / 20. Doubled for Landmarks. Doubled again if the box is empty. Units cost half the facility rate.
- Unit upkeep: units beyond the free count (Logistics) cost 1 Materials per turn each. If Materials cannot cover upkeep, the newest unit disbands.
- Convoys can add their carried Materials to another settlement's build box (full value for units and facilities, half for Landmarks; start).

### Capture and loss

- Capturing a settlement: size -1, a random facility may be destroyed (start: 1 in 3 per facility), and the new owner gets part of the loser's tech (one random tech the loser knew and the winner didn't, start).
- A settlement of size 1 captured or reduced to 0 is destroyed. Destroying a settlement is an atrocity only if done on purpose (Raze order).

## 5. Citizens, unrest and surges

### Base mood

- Each settlement starts each turn with all working citizens as Steady, then the engine marks some as Restless:
  - Base content limit (start): the first 4 citizens are Steady at Normal difficulty. Every citizen past that is Restless. Difficulty shifts the limit (section 18).
  - Empire size: for every N settlements beyond the map's comfort number, each settlement gets 1 extra Restless (start: comfort = 6 on Standard; N = 6). Hugging Face halves this.
  - Some facilities and Landmarks add Restless (a Gene Mill makes 1).
- Then, in order:
  1. Facilities and Landmarks that remove Restless.
  2. Order units: each military unit stationed in the settlement, up to the Order rating's limit, turns 1 Restless to Steady (2 at Order 3).
  3. Morale allocation: every 2 Morale Power turns 1 Restless to Steady, or 1 Steady to Inspired once there are no Restless left.
  4. Specialists never count as Restless or Inspired.

### Unrest

- If Restless > Inspired, the settlement is in Unrest: no surplus Materials or Power this turn, no growth, and units cannot be built.
- Three consecutive turns of Unrest let a rival's Intrusion team incite a revolt at half price.

### Surge

- If Inspired >= half of working citizens, Restless = 0, and size >= 3, the settlement is in a Surge.
- Surge effect: the faction's Revenue rating counts as +1 higher for that settlement (start). With Growth rating >= 3 it also triggers a boom (section 4).

### Units abroad

- Order rating controls unrest from military units outside home territory (start, per Order rating):

| Order | Effect |
| --- | --- |
| -3 | 2 Restless per unit abroad |
| -2 | 1 Restless per unit abroad |
| -1 | 1 Restless per unit abroad beyond the first |
| 0 or higher | none |

Order also sets how many units can keep order in a settlement: -2 none, -1 one, 0 one, 1 two, 2 three, 3 three at double effect.

### Specialists

| Specialist | Yield (start) | Available |
| --- | --- | --- |
| Operator | +3 Credits | always |
| Counselor | +2 Morale | always |
| Researcher | +3 Labs | Reach tech, tier 2 |
| Engineer | +3 Credits, +2 Labs | Make tech, tier 4 (replaces Operator) |
| Mediator | +2 Credits, +2 Morale | Insight tech, tier 4 |
| Theorist | +1 Morale, +3 Labs | Insight tech, tier 5 (replaces Researcher) |

- Only settlements of size 5 or more can use specialists beyond the first (start).

## 6. Power, waste and sliders

### Gross Power

- Sum of worked tiles' Power, plus Revenue rating effects, plus trade income, plus facility bonuses that add flat Power.

### Revenue rating effects (start)

| Revenue | Effect |
| --- | --- |
| -3 | -2 Power per settlement |
| -2 | -1 Power per settlement |
| -1 | -1 Power at the Seat |
| 0 | none |
| 1 | +1 Power per settlement |
| 2 | +1 Power per tile producing Power |
| 3 | as 2, plus trade income +1 step |
| 4 | as 3, plus +2 Power per settlement, trade +2 steps |
| 5 | as 4, but +4 per settlement, trade +3 steps |

### Waste

- Waste fraction for a settlement (start) = min(1, distance_to_seat x 3 / (100 x (4 + Coordination))). Distance is in tiles, capped at 16 for this formula on Large and Huge maps. A Relay Hub facility acts as a second Seat for this formula.
- At Coordination -4 or lower, every settlement loses all Power except the Seat (paralysis).
- Waste applies to gross Power before the split.

### Split

- Net Power splits into Credits, Labs and Morale by the faction's sliders, in 10% steps.
- No slider can exceed the faction's slider cap (start 80%; Open Assembly raises it to 100%, Directorate lowers it to 60%).
- Facilities then multiply their own share in that settlement (for example, Exchange +50% Credits).

### Upkeep

- Each facility has a Credit upkeep per turn. If Credits go below 0, the engine sells one facility at a random settlement (start: lowest-value first) and warns the player.

### Trade

- Trade income: each Treaty or Pact partner adds Credits to each of your settlements, based on the two settlements' Power, divided by a constant (start: sum of both / 8, at most 2 per pair per settlement before Revenue steps). Pact doubles it. Microsoft's Enterprise doubles it again for Microsoft.

## 7. The charter grid and ratings

### Ratings

Ten ratings, each an integer. Each has a stepped effect table (start tables below and in data). The final rating = faction offset + charter choices + Landmarks + facility effects (few). Values beyond the table's ends clamp to the end row.

Tables not given elsewhere (start):

**Coordination** (see Waste formula; extra rows): -4 paralysis; -3 to +4 feed the formula; +4 also removes the empire-size Restless penalty for settlements within 8 tiles of the Seat.

**Logistics** (free units per settlement): -4: none, each unit costs 2, new settlements start with no Materials; -3: none, each costs 1, no starting Materials; -2: 1 free, no starting Materials; -1: 1 free; 0: 2 free; 1: 3 free; 2: 4 free; 3: 4 free or up to settlement size, whichever is larger.

**Resolve**: -4: -3 levels, positive modifiers halved; -3: -2 levels, halved; -2: -1 level, halved; -1: -1 level; 0: none; 1: +1 level; 2: +1 level, +2 on defense; 3: +2 levels, +3 on defense; 4: +3 levels.

**Growth**: -3: near zero growth (box x 4); -2: -20%; -1: -10%; 0: none; 1 to 5: +10% per step; 6+: population boom.

**Accord**: -3: heavy ecological stress multiplier (x2), -3 lattice yield; -2: x1.5, -2 lattice yield; -1: x1.25, -1 lattice yield; 0: normal; 1: can co-opt Remnant units (low odds); 2: better odds, stress x0.75; 3: best odds, stress x0.5. Each point also gives +10% in signal combat.

**Security**: -2: rival Intrusion actions cost 50% less, succeed more; -1: 25% less; 0: normal; 1: +1 level for your Intrusion teams, rivals pay +50%; 2: +2 levels, rivals pay double; 3: +3 levels, your settlements and units cannot be bought.

**Industry**: -3 to +5, each step changes build cost by 10% (negative raises cost).

**Research**: -5 to +5, each step changes Labs by 10%.

### The grid

Four categories. Each category has a default (no effect) and three choices. Every choice has a tech prerequisite. Changing any choice causes 1 turn of Unrest risk in every settlement (start: +2 Restless for 2 turns), except for Anthropic (Constitution).

| Category | Choice | Effects (start) | Unlocked by |
| --- | --- | --- | --- |
| Governance | Provisional (default) | none | start |
| Governance | Directorate | Order +2, Logistics +2, Coordination -2; slider cap 60% | Force, tier 1 |
| Governance | Open Assembly | Coordination +2, Growth +2, Logistics -2, Order -1; slider cap 100% | Insight, tier 1 |
| Governance | Doctrine | Resolve +1, Security +2, Research -2 | Insight, tier 1 |
| Economy | Subsistence (default) | none | start |
| Economy | Open Market | Revenue +2, Accord -3, Order -5 | Make, tier 2 |
| Economy | Allocation | Growth +2, Industry +1, Coordination -2 | Reach, tier 2 |
| Economy | Stewardship | Accord +2, Coordination +2, Growth -2 | Insight, tier 2 |
| Values | Survival (default) | none | start |
| Values | Dominion | Resolve +2, Logistics +2, Industry -2 | Force, tier 3 |
| Values | Inquiry | Research +2, Coordination +1, Security -2 | Reach, tier 3 |
| Values | Prosperity | Industry +1, Revenue +1, Resolve -2 | Make, tier 3 |
| Horizon | None (default) | none | start |
| Horizon | Distributed Mind | Coordination +2, Accord +2, Research +2, Order -3 | Insight, tier 6 |
| Horizon | Abundance | Growth +2, Revenue +2, Industry +2, Resolve -2 | Make, tier 6 |
| Horizon | Total Alignment | Order +2, Resolve +2, Security +2, Logistics -3 | Force, tier 6 |

Note for tuning: Open Market's Order -5 is deliberately brutal; it makes the strongest economy unable to wage foreign war without paying in unrest. Keep that shape even if the number moves.

### Favored and hated

- Each faction favors one choice and hates one. A faction's own favored choice gives it +1 on that choice's first listed bonus (start). The faction cannot select its hated choice.
- AI diplomacy: an AI's Mood toward you drops one step while you run its hated choice, rises one step while you run its favored choice.

## 8. Research

### Structure

- About 90 techs in a dependency graph. Each tech has 0 to 2 prerequisites and a tier (1 to 10), computed as one more than its highest prerequisite.
- Each tech has a flavor vector: four weights 0 to 4 for Reach, Insight, Make, Force. AI and blind research use these.
- Every tech unlocks at least one concrete thing: a facility, unit part, improvement, charter choice, Landmark, specialist, or rule change. A tech that unlocks nothing is a bug.
- Full tech list is data (`data/techs.json`), written in phase 2. Required gates the list must contain: one yield-cap tech per yield (Nutrients, Materials, Power), Assembly founding, Intrusion teams, each charter choice, each Frame, Core tiers 2 to 4, Market victory, Keystone Prelude, Keystone.

### Cost

- Cost of the faction's Nth tech (start): cost(N) = round(K_map x (12 x N + 0.8 x N^2)), with K_map = 1.0 on Standard. Target: a strong builder on Standard reaches the Keystone around turn 300 to 350.
- Each other faction you have Contact with that knows the tech reduces its cost by 10% (start; max 40%).
- Labs over the cost carry over to the next tech.

### Choosing

- Directed: the player picks a target tech; the engine researches its prerequisites in order.
- Blind: the player sets flavor priorities; the engine picks a random available tech weighted by them. Blind research gets +10% Labs (start). This is the default for the AI.

### Acquiring tech other ways

- Trade or gift in diplomacy.
- Steal with Intrusion teams.
- Capture a settlement.
- Caches and the Arbiter wreck.
- Landmarks (for example, Open Corpus gives any tech known to 3 or more contacted factions).
- Meta's Open Weights (known to 2 or more contacted factions).

## 9. Units and the workshop

A design = Frame + Payload + Shielding + Core + up to 2 Modules (1 until a Force tech, tier 3). Designs are named automatically from their parts and can be renamed.

### Frames (start)

| Frame | Domain | Moves | Cost factor | Notes | Unlocked by |
| --- | --- | --- | --- | --- | --- |
| Walker | Land | 1 | 1 | Infantry; +25% attacking settlements | start |
| Crawler | Land | 2 | 2 | Mobile; +25% in open ground | Force, tier 1 |
| Hover | Land | 3 | 3 | Mobile; ignores lattice cost | Make, tier 5 |
| Skiff | Sea | 4 | 4 | Can carry 2 units with Transport | Reach, tier 1 |
| Hull | Sea | 6 | 6 | Can carry 4 units with Transport | Force, tier 3 |
| Jet | Air | 8 | 8 | Must end within 2 turns at a settlement, airstrip or carrier; air superiority possible | Force, tier 4 |
| Rotor | Air | 8 | 8 | Attacks several times per turn; loses 30% health per turn away from base | Force, tier 5 |
| Grav | Air | 8 | 8 | No refuel limit | Reach, tier 8 |
| Strike drone | Air | 12 | 12 | One-use missile | Force, tier 7 |

### Payloads (start)

Combat payloads have an attack value and a cost factor. Values below are the starting ladder; names are ours.

| Payload | Attack | Cost | Unlocked by |
| --- | --- | --- | --- |
| Sidearm | 1 | 1 | start |
| Pulse rifle | 2 | 2 | Make, tier 1 |
| Kinetic driver | 4 | 4 | Reach, tier 2 |
| Arc cannon | 5 | 5 | Make, tier 2 |
| Guided rack | 6 | 6 | Force, tier 3 |
| Coil cannon | 8 | 8 | Reach, tier 4 |
| Lance | 10 | 10 | Make, tier 5 |
| Ion bolt | 12 | 12 | Reach, tier 6 |
| Shard launcher | 13 | 13 | Force, tier 6 |
| Phase lance | 16 | 16 | Reach, tier 7 |
| Grav driver | 20 | 20 | Reach, tier 8 |
| Null lance | 24 | 24 | Reach, tier 9 |
| Harmonic emitter | 6 (x1.25 vs Remnant) | 8 | Insight, tier 4 |
| Signal pulse | signal | 10 | Insight, tier 2 (with Accord 1) |

Non-combat payloads:

| Payload | Cost | Effect |
| --- | --- | --- |
| Settler module | 3 | Founds a settlement (costs 1 pop if settlement size > 1) |
| Shapers kit | 2 | Terraforms |
| Transport bay | 2 | Carries units (sea and air frames) |
| Convoy hold | 3 | Carries Materials or Credits |
| Intrusion kit | 2 | Espionage actions |
| Orbital strike | 12 | Strike drone warhead |
| Lattice warhead | 32 | Strike drone; destroys a settlement and every unit within 1 tile. Atrocity. Banned until the Assembly lifts the ban |

### Shielding (start)

| Shielding | Defense | Cost | Unlocked by |
| --- | --- | --- | --- |
| None | 1 | 1 | start |
| Plate | 2 | 2 | Make, tier 1 |
| Composite | 3 | 3 | Make, tier 2 |
| Weave | 4 | 4 | Make, tier 3 |
| Field wall | 5 | 5 | Force, tier 4 |
| Phase sheath | 6 | 6 | Reach, tier 5 |
| Dense plate | 8 | 8 | Make, tier 6 |
| Inverse plate | 10 | 10 | Reach, tier 8 |
| Stasis shell | 12 | 12 | Insight, tier 9 |
| Harmonic shell | 3 (x1.25 vs Remnant) | 5 | Insight, tier 4 |
| Signal shield | signal | 6 | Insight, tier 6 |

### Cores (start)

| Core | Level | Health | Cost divisor | Unlocked by |
| --- | --- | --- | --- | --- |
| Fission | 1 | 10 | 1.0 | start |
| Fusion | 2 | 20 | 1.25 | Make, tier 4 |
| Quantum | 3 | 30 | 1.5 | Reach, tier 7 |
| Singular | 4 | 40 | 1.75 | Reach, tier 9 |

### Modules (start set)

| Module | Cost | Effect |
| --- | --- | --- |
| Long sensors | 0 | Sees 2 tiles |
| Cloak | 1 | Invisible except to sensors and adjacent units; ignores zone of control |
| Amphibious | 1 | Attacks from a ship |
| Drop rig | 2 | Air drop within 8 tiles of a settlement or airstrip |
| Heavy shapers | 1 | Shapers work twice as fast |
| Hardened | 1 | Ignores 50% of signal combat penalties |
| Ward | 1 | +50% defense vs signal combat |
| Interceptor | ratio | Air superiority: +100% vs air, can attack air |
| Anti-air | ratio | +100% defense vs air |
| Blink drive | 2 | Teleport to any own settlement once per turn |
| Repair bay | 1 | Units in the same tile heal 10% extra |
| Medic | 1 | Unit heals fully at a settlement in one turn |
| Jammer | ratio | +50% defense vs mobile units |
| Fanatic | 1 | +25% attack |
| Polymorphic code | 1 | +50% Intrusion team success |
| Clean core | 2 | No upkeep cost |
| Artillery | 1 | Bombards 2 tiles away |
| Carrier deck | 1 | Air units can land on it |
| Deep pressure hull | 1 | Ignores sea depth limits |
| Non-lethal | 0 | Captures settlements without killing defenders' pop |
| Overcharge | 1 | +1 move, takes 10% damage per turn |
| Docking clamps | 1 | Transport loads and unloads without spending moves |

"ratio" cost (start): 0 if attack <= defense, 1 if attack <= 2 x defense, else 2.

### Cost formula (start)

```
base = (payload_cost + shielding_cost) * frame_cost_factor / 2
cost_rows = ceil( base * (1 + 0.25 * sum(module_cost)) / core_divisor ) + 1
prototype: cost_rows * 1.5 unless a Proving Ground facility exists or faction special waives it
```

Clamp cost_rows to at least 2. Non-combat designs use payload cost as the whole base.

### Upgrades

- Units can be upgraded in a friendly settlement to a newer design with the same Frame family. Cost (start): 2 x (new cost - old cost) in Credits, minimum 4 Credits per row. Fabricator Landmark halves it.

### Experience

- Levels: Raw, Trained, Seasoned, Veteran, Hardened, Elite, Legendary. Each level above Trained adds 12.5% to combat strength (start). Raw is -12.5%.
- New units start at Trained, adjusted by Resolve rating and training facilities.
- A unit gains a level on a won fight with odds (start) 1 in 2 for Raw to Trained, falling to 1 in 8 at Elite to Legendary. Obelisks give 1 level once per unit.
- DeepMind's Self-Play doubles training facility effects.

## 10. Combat

### Conventional

- Attacker strength = attack value x experience x attack modifiers. Defender strength = defense value x experience x defense modifiers.
- Combat runs in rounds. Each round the attacker wins with probability A / (A + D). The loser of the round loses health equal to the winner's Core level x 1 (start). Fight ends when one side reaches 0.
- Modifiers (start):

| Modifier | Value |
| --- | --- |
| Settlement, base | +25% defense |
| Perimeter Wall facility | +100% defense vs land |
| Shoreline Battery facility | +100% vs sea |
| Air Screen facility | +100% vs air |
| Rugged terrain | +50% defense |
| Rolling | +25% defense |
| River | +25% defense |
| Bunker | +50% defense |
| Sensor within 2 tiles | +25% defense |
| Walker attacking a settlement | +25% attack |
| Mobile unit in open ground | +25% attack |
| Artillery from higher ground | +25% per elevation step |
| Air drop that turn | -50% attack |
| Non-combat unit defending vs combat | -50% defense |
| Ship in port when attacked | +100% to attacker |
| Fanatic module | +25% attack |
| xAI Hardcore | +25% attack |

- Stacks: if the defender of a stack outside a settlement or bunker loses, every unit in the stack dies.
- The defender is the unit in the tile with the best defense odds against this attacker.
- Retreat: a fast unit (more moves than the opponent) disengages at 1 health remaining instead of dying, once per fight (start).

### Artillery

- Units with the Artillery module bombard up to 2 tiles away. Bombardment damage is capped (start): 50% of max health vs units in settlements or bunkers, 99% in the open, 100% at sea.

### Air

- Jets and rotors cannot be attacked by land units without Anti-air or Interceptor. Interceptor gets +100% vs air and -50% vs ground (start).

### Signal combat

Used whenever either side is a Remnant unit with a signal payload or shield, or a faction unit with Signal pulse or Signal shield.

- Payload and Shielding values are ignored. Both sides start at strength 1.
- Domain ratio (start): attacker vs land defender 3 : 2; vs sea or air defender 1 : 1.
- Experience applies. For faction units, experience in signal combat comes from Resolve, not training.
- Accord: +10% per Accord point to the faction side, attacking or defending (start).
- Ward module: +50% defense. Remnant Study Lab facility and certain Landmarks add more.
- Lattice tile: Remnant units defending in lattice get +50%.

## 11. The Remnant

### Ecological stress

- Each settlement accumulates stress each turn (start):
  - stress = max(0, materials_produced - tolerance) + improvement_count_weight
  - tolerance = 8 + 2 x (number of Groves within radius / 3) + facility bonuses
  - improvement weights: mine 1/3, deep tap 1, condenser 1/2, raise/lower land 1 at time of change.
  - multiplied by Accord's stress multiplier.
- Stress accumulates in the settlement's stress meter. Each turn, chance of a bloom (start) = meter / 100. On bloom the meter resets to 0.
- Faction-wide stress above a threshold feeds the global warming counter.

### Bloom

- A bloom picks a tile near the settlement (prefers improved tiles), turns it and up to 2 neighbors into lattice (destroying improvements), and spawns 1 to 3 drift swarms or a spire, scaled by the game turn and the settlement's size.
- The faction is warned one turn ahead when the meter passes 75.

### Spontaneous activity

- Remnant units spawn on lattice far from settlements at a low rate (start: 1 per 400 lattice tiles per turn) and wander toward the nearest stressed settlement.
- Lattice spreads into adjacent untended tiles at a slow rate (start: 1% chance per lattice edge tile per turn). Groves block spread.

### Remnant units (start)

| Unit | Domain | Moves | Health | Notes |
| --- | --- | --- | --- | --- |
| Drift swarm | Land | 1 (3 in lattice) | 10 to 30 by game age | Signal combat. Can besiege settlements, which makes Restless |
| Spire | Land | 0 | 30 | Bombards 2 tiles. Spawns swarms rarely |
| Deep swarm | Sea | 6 | 30 | Carries up to 2 drift swarms |
| Lattice wisp | Air | 8 | 20 | Late-game, fast, fragile |

### Co-opting

- At Accord 1 or more, a faction unit that wins a fight against a Remnant unit has a chance (start: 25% / 40% / 60% at Accord 1/2/3) to co-opt it instead of destroying it. Hugging Face can co-opt at any Accord at the Accord-1 rate.
- Co-opted Remnant units cost no upkeep for 10 turns.
- Bounty: destroying a Remnant unit pays Credits (start: 10 x health / 10).

### Lattice use

- Lattice yields 0/0/0 until Accord techs: tier 2 gives +1 Power, tier 4 +1 Nutrients, tier 6 +1 Materials. Accord rating adds to lattice yields (+1 per point to one yield, start: Power).
- Hugging Face and Accord-heavy charters turn lattice into a strength. That is the point.

### Keystone reaction

- While any faction builds the Keystone Prelude or Keystone, Remnant activity rate across Tessera is multiplied (start x3), and blooms prefer the builder's settlements.

## 12. Facilities, orbitals and Landmarks

### Facilities (start list)

Costs in rows (x10 Materials), upkeep in Credits per turn.

| Facility | Rows | Upkeep | Effect | Unlocked by |
| --- | --- | --- | --- | --- |
| Seat | 5 | 0 | Capital. Waste measured from here | start (one only) |
| Relay Hub | 10 | 2 | Second waste origin | Insight, tier 4 |
| Commons | 4 | 1 | 2 Restless become Steady | Insight, tier 1 |
| Pantry | 4 | 0 | Keeps half the growth box on growth; +1 Nutrients/Materials/Power at center | Reach, tier 1 |
| Perimeter Wall | 5 | 0 | +100% defense vs land | Force, tier 1 |
| Exchange | 8 | 1 | +50% Credits | Make, tier 2 |
| Data Node | 8 | 1 | +50% Labs | Reach, tier 1 |
| Remnant Study Lab | 6 | 1 | +2 Labs, +50% signal defense | Insight, tier 2 |
| Proving Ground | 6 | 1 | No prototype surcharge | Make, tier 3 |
| Habitat Expansion | 8 | 2 | Size cap to 14 | Make, tier 3 |
| Habitat Tower | 16 | 4 | Removes size cap | Make, tier 6 |
| Immersion Theater | 6 | 3 | +50% Morale, 2 Restless become Steady | Insight, tier 3 |
| Garden Atrium | 12 | 4 | 2 Steady become Inspired | Insight, tier 6 |
| Grove Works | 12 | 3 | +50% Credits and Morale; Groves +1 Nutrients | Insight, tier 4 |
| Fusion Lab | 12 | 3 | +50% Credits and Labs | Make, tier 4 |
| Quantum Lab | 24 | 4 | +50% Credits and Labs | Reach, tier 7 |
| Med Center | 12 | 3 | +50% Labs and Morale | Insight, tier 3 |
| Nano Clinic | 24 | 4 | +50% Labs and Morale | Insight, tier 7 |
| Assembly Line | 20 | 4 | +50% Materials | Make, tier 5 |
| Nano Fab | 32 | 6 | +50% Materials | Make, tier 8 |
| Field Converter | 20 | 5 | +25% Materials | Reach, tier 7 |
| Gene Mill | 10 | 2 | +25% Materials, +1 Restless | Insight, tier 3 |
| Correction Center | 10 | 2 | No Restless; Labs -50% here | Force, tier 3 |
| Command Post | 4 | 1 | Land units built here +2 levels | Force, tier 1 |
| Drydock | 8 | 2 | Sea units +2 levels, sea defense +100% | Force, tier 2 |
| Aerospace Yard | 8 | 2 | Air units +2 levels, air defense +100% | Force, tier 4 |
| Augment Clinic | 10 | 2 | All units +2 levels | Insight, tier 5 |
| Remnant Preserve | 10 | 2 | Stress tolerance +6; lattice +1 Nutrients here | Insight, tier 3 |
| Accord Temple | 20 | 3 | Stress tolerance +12; signal combat +25% | Insight, tier 6 |
| Gate | 10 | 2 | Units teleport between Gates | Reach, tier 8 |
| Countermeasures Office | 10 | 2 | Intrusion teams from here +2 levels; rival actions here x2 cost | Force, tier 4 |
| Kelp Works | 8 | 1 | Sea tiles +1 Nutrients | Reach, tier 3 |
| Undersea Line | 12 | 4 | Sea tiles +1 Materials | Make, tier 5 |
| Thermal Line | 8 | 0 | Sea tiles +1 Power | Insight, tier 4 |
| Seawall | 8 | 0 | Protects from sea level rise; allows a settlement on shelf | Reach, tier 2 |
| Point Defense | 12 | 2 | Stops strike drones | Force, tier 7 |
| Shoreline Battery | 6 | 0 | +100% defense vs sea | Force, tier 2 |
| Air Screen | 8 | 1 | +100% defense vs air | Force, tier 4 |
| Stockpile | 0 | 0 | Converts Materials to Credits 1:1 | start |
| Keystone Array | 60 | 5 | Alternative Convergence path piece (see section 16) | Reach, tier 10 |

### Orbitals (start)

Built like facilities; each adds to all of the builder's settlements, capped at settlement size per settlement.

| Orbital | Rows | Effect |
| --- | --- | --- |
| Sky Farm | 12 | +1 Nutrients each settlement |
| Solar Mirror | 12 | +1 Power each settlement |
| Asteroid Rig | 12 | +1 Materials each settlement |
| Defense Platform | 12 | Strike drone interception |

### Landmarks (start list, about 40)

One per world. A faction that loses a race keeps 100% of the Materials if it switches to another Landmark that turn, 50% otherwise (start). Effects are faction-wide unless "here".

| Landmark | Rows | Effect | Unlocked by |
| --- | --- | --- | --- |
| Human Atlas | 20 | +1 Inspired in every settlement | Insight, tier 1 |
| Unified Command | 20 | Command Post in every settlement | Force, tier 1 |
| Climate Model | 20 | Terraforming 50% faster | Insight, tier 1 |
| Grand Exchange | 20 | +1 Power on every tile here | Make, tier 1 |
| Listening Choir | 20 | Contact with every faction; see their stats | Insight, tier 2 |
| Civic Shield | 30 | Perimeter Wall in every settlement | Force, tier 3 |
| Shared Reality | 30 | Data Nodes also make 1 Restless Steady | Reach, tier 3 |
| Transit Net | 30 | New settlements start at size 3 | Make, tier 3 |
| Lattice Walkers | 30 | Lattice costs 1 move for your units | Insight, tier 3 |
| Neural Ward | 30 | +50% defense in signal combat | Insight, tier 4 |
| Harbor Command | 30 | Sea units +2 moves | Force, tier 3 |
| Open Corpus | 30 | Get any tech known to 3+ contacted factions | Reach, tier 3 |
| Supercollider | 30 | +100% Labs here | Reach, tier 4 |
| Quiet Discipline | 30 | Size caps raised by 2; Order +1 | Insight, tier 5 |
| Continuance Clinic | 30 | Choose: 1 Restless Steady everywhere, or +2 Credits per settlement | Insight, tier 4 |
| Watchtower Protocol | 30 | Immune to Intrusion actions | Force, tier 4 |
| Remnant Codex | 40 | Stress tolerance +6 everywhere; lattice +1 Power | Insight, tier 5 |
| Cyborg Foundry | 40 | Augment Clinic in every settlement | Insight, tier 6 |
| Grand Theory | 40 | +100% Labs here | Reach, tier 6 |
| Dream Engine | 40 | +50% signal attack | Insight, tier 6 |
| Babel Key | 40 | Two free techs | Insight, tier 7 |
| Backbone | 40 | +1 Labs per trade link and per Data Node | Reach, tier 6 |
| Fabricator | 40 | Units repair fully each turn in settlements; upgrades half price | Make, tier 6 |
| Living Refinery | 40 | Logistics +2 | Make, tier 7 |
| Mass Cloning | 50 | Population boom everywhere | Insight, tier 8 |
| Self-Running City | 50 | Facility upkeep halved; +1 Order unit per settlement | Reach, tier 8 |
| Ageless Society | 50 | +1 Inspired per settlement | Insight, tier 8 |
| Space Elevator | 50 | +100% Power here; orbitals half cost | Make, tier 8 |
| Singularity Forge | 60 | Field Converter in every settlement | Reach, tier 9 |
| Matter Relay | 60 | +2 Materials per settlement | Reach, tier 9 |
| Hive Mind | 60 | Settlements never enter Unrest; Security +2 | Force, tier 8 |
| Cloud Academy | 30 | Air units +2 moves and +2 levels | Force, tier 5 |
| Shadow Net | 40 | Intrusion teams +2 levels, double success | Force, tier 6 |
| Power Grid | 30 | Exchange in every settlement | Make, tier 5 |
| Lattice Harmonics | 50 | Lattice +1 to all yields | Insight, tier 8 |
| Keystone Prelude | 60 | Starts the Convergence; Remnant x3 activity | Insight, tier 10 |
| Keystone | 200 | Convergence victory | Insight, tier 10 (after Prelude) |
| Compute Corner | special | Market victory (section 16) | Make, tier 8 |

## 13. Diplomacy

### States

| State | Meaning |
| --- | --- |
| Unknown | No contact. Gained by meeting units or territory, or by Landmark |
| Contact | Can talk |
| Truce | No attacks for 10 turns (start); breaking it is treachery |
| Treaty | Open borders, trade income, no attacks |
| Pact | Shared vision, units can share tiles and settlements, double trade, shared victory |
| Vendetta | War |
| Submission | Junior partner; cannot declare war on the senior; gives tribute |

- Breaking a Treaty or Pact without a 1-turn warning is treachery: Standing drops 2 steps with everyone. Anthropic's Constitution doubles the drop for anyone who breaks a deal with them.

### AI attitude

- Mood (9 steps, best to worst): Warm, Friendly, Cordial, Neutral, Uneasy, Cool, Hostile, Bitter, Seething.
- Standing (8 steps): Exemplary, Trusted, Reliable, Fair, Unreliable, Untrustworthy, Treacherous, Pariah.
- Strength (7 steps): Overwhelming, Strong, Formidable, Adequate, Weak, Feeble, Negligible. Compares military score and economy to the AI's own.
- Mood moves on: charter favored/hated, gifts, trade, shared enemies, border pressure, treachery, atrocities, Assembly votes against the AI.
- AI goals each turn: one of Expand, Discover, Build, Conquer (weights from the faction data). The goal shifts with game state.

### Deals

- Tradeable: techs, Credits (lump or per turn), maps, settlements, Remnant co-opted units, Assembly votes for the next session, joint war against a third party, ending a war on a third party.
- Threats: demand tech or Credits with an implied war. The AI weighs Strength and Mood.

### Atrocities

- Lattice warhead use, compliance implants, razing a settlement of size 4+, mass Remnant seeding near a rival.
- Effects: Standing -3 steps, every AI Mood -2 toward you, and the Assembly may vote sanctions (trade with you blocked for 10 turns). Lifted if the Assembly repeals the ban.

## 14. Intrusion

- Intrusion teams move like walkers (or by sea/air frames). Entering a rival settlement opens the action menu. The team is used up unless it succeeds with the "return" roll (start 25%).
- Actions and base cost (start):

| Action | Cost | Effect |
| --- | --- | --- |
| Establish datalink | 0 | Permanent visibility of that settlement |
| Steal tech | 0 | Random tech the target knows and you don't |
| Drain credits | 0 | Take 25% of target faction's Credits (cap) |
| Sabotage | 0 | Destroy a random or chosen facility (chosen is harder) |
| Incite unrest | 25 x size | Settlement enters Unrest 3 turns |
| Plant virus | 0 | Target's Labs -50% for 5 turns |
| Buy settlement | value-based | Settlement and its units defect |
| Buy unit | value-based | Unit defects |

- Success odds (start): base 60% minus 10% per Security level difference, adjusted by team experience. Failure: team dies; target is told who sent it if a second roll fails (50%).
- Any action against a faction you have a Treaty or Pact with is treachery if discovered.

## 15. The Assembly

- Founded when any faction learns the Assembly tech (Insight, tier 3) and at least 3 factions have Contact. Any faction may then call a session; sessions are at least 20 turns apart (start).
- Votes: each faction's votes = its total population, plus Landmark and Chair bonuses (start: Chair +10%). Hugging Face and Meta populations make them strong here.
- Sessions vote on one proposal. Proposals (start):

| Proposal | Requires | Effect |
| --- | --- | --- |
| Elect Chair | none | Chair breaks ties, sees all units, +10% votes |
| Elect Supreme Chair | Insight, tier 8 | Majority of all votes (not just votes cast) wins Mandate victory |
| Share the Arbiter core | Reach, tier 5 | Every faction gets 500 Credits (scaled by map) |
| Free Trade Compact | Make, tier 6 | Trade income doubled for all |
| Repeal Free Trade | Make, tier 6 | Trade income halved |
| Solar Shade | Reach, tier 7 | Cooling; sea level drops one step |
| Thaw the Poles | Insight, tier 7 | Sea level rises one step |
| Lift atrocity ban | Force, tier 3 | Atrocities stop costing Standing; Lattice warheads usable |
| Restore atrocity ban | Force, tier 3 | Reverses the lift |

- Abstain is allowed. A proposal passes with more yes than no. The Elect Supreme Chair proposal needs a majority of all votes in the world, not of votes cast, and only factions in Contact with every other faction may be candidates (start).

## 16. Victory and score

| Victory | Condition |
| --- | --- |
| Dominion | Hold more than 60% of the first Seats still standing (5 of 7, at least 3) for 10 turns, yourself or through factions in Submission to you. Or every other faction eliminated or in Submission to you or a Pact partner |
| Mandate | Elected Supreme Chair |
| Market | Start the Compute Corner (Credits = sum of buy prices of every rival settlement, start formula in data). After 20 turns it completes and you win, unless your Seat is captured or you lose Market tech access in the meantime |
| Convergence | Complete the Keystone, then hold its settlement for the 12 turns it takes to wake. If it's captured, the clock moves back 5 turns and runs for the new owner |
| Shared | A Pact partner's victory is also yours if you agree at game start (option on by default) |
| Time | At the turn limit, highest score wins |

Score (start): 1 per citizen, 2 per Inspired, 1 per tech, 5 per Landmark, 0.5 per settlement for each positive Accord level, +50 for any victory, plus difficulty multiplier.

Anthropic note: Scaling Policy pushes them toward Convergence but makes the Force tier units they need to defend the Keystone more expensive. That tension is intended.

## 17. Factions (data shape)

Faction content (leaders, ideology, ratings, specials, favored and hated, voice) is in the plan doc. Each faction file holds:

- id, display name, leader(s) with name, title, portrait key, longevity method
- color, sigil key
- rating offsets (ten integers)
- specials: list of rule hooks by id with parameters (for example `iterativeDeployment`, `openWeights`, `twoChairs`)
- favored choice id, hated choice id
- AI goal weights (Expand, Discover, Build, Conquer)
- starting kit changes
- settlement name list (our own names)
- voice: a text bank for diplomacy lines, tech discovery passages and Landmark passages

Specials are implemented as rule hooks with named entry points (on tech discovered, on charter change, on combat roll, on trade calc, on unit cost) so each is a small, testable function.

## 18. Difficulty and AI handicaps

Six levels (start names): Novice, Apprentice, Practitioner, Expert, Master, Frontier.

| Level | Content citizens (before Restless) | AI Materials cost | AI Labs |
| --- | --- | --- | --- |
| Novice | 6 | 130% | 70% |
| Apprentice | 5 | 115% | 85% |
| Practitioner | 4 | 100% | 100% |
| Expert | 3 | 90% | 110% |
| Master | 2 | 80% | 120% |
| Frontier | 1 | 70% | 130% |

The human faction's content citizens follow the table; AI factions always use Practitioner's limit. Handicaps change only the AI; the rules stay identical.
