# What makes it fun: breakthroughs, sparks, incidents, rivals

Four passes after Jeremiah's 2026-12-25 note that the game "needs to be much more fun" and that research should be the best part of it.

## The problem

Playing it through before this work: a tech every 6 to 8 turns early on, nothing changed on the day one landed, and about 25 unlocks that the game described had no code behind them. The first 40 turns had few decisions.

## Pass 1: research

- **Breakthroughs** (`src/data/breakthroughs.json`): 24 techs on 6 paths, four steps each. When one lands you pick one of two options for good. Some options are abilities, some are always on. All four steps earn the path's mastery.
- The first faction in the world to a breakthrough gets Credits and a share of the next tech.
- **Abilities** (`src/engine/powers.ts`): 15 of them, on the bar under the map (Shift+1 to 9), each with a recharge time. The AI uses them too (`aiPowers`).
- **The tree** (`app/ResearchScreen.tsx`): columns are tiers, bands are flavors. Hovering lights the whole route. Clicking a locked tech aims at it (`routeTo`, `routeCost`).
- **The reveal** (`app/Reveal.tsx`): breakthroughs take the whole screen. Each path has a 3D emblem that gains parts with each step (`app/map3d/emblems.ts`).
- The unlocks with no code behind them now work, except the Atrocity bans (the transport bay and amphibious module came in pass 4).

## Pass 2: the slow start

- **Sparks** (`src/data/sparks.json`, `src/engine/sparks.ts`): 86 techs have a deed, such as "Win 4 fights" or "Own 2 coastal settlements", that makes them 40% cheaper. Only techs you can start, or the ones right behind them, count. The side panel lists the closest ones.
- Counts of deeds come from the log: `log()` adds one to `f.deeds[kind]` for the faction named in the entry. A new log kind is a new deed for free.
- The AI leans toward builds and terraforming that finish a spark (`sparkWants`).
- Each lab lands knowing one tech (`startTech` in `factions.json`), and the Seat makes 2 Labs.

## Pass 3: more to decide

- **Incidents** (`src/data/incidents.json`, `src/engine/incidents.ts`): 24 short stories, one every 11 to 17 turns, each with two answers. Some answers are gambles and show their odds. None comes twice in a game.
- **The final act**: when a faction starts the Keystone, everyone hears about it and rivals turn on the builder, as they already did for the Compute Corner (`finalBid` in `state.ts`).

## Pass 4: rivals and endings

The problem: rivals almost never took a settlement across water, 9 games in 10 ended with a quiet Keystone, and the stories were about nobody in particular.

- **Crossing water** (`movement.ts`): Deep Navigation lets land units raft over the shallows, Naval Doctrine over any sea, 3 tiles a turn. Rafts fight badly and get shot at easily. A ship with a transport bay carries units at its own speed (T to board). The amphibious module attacks from the water with no penalty.
- **Campaigns** (`campaign.ts`): a rival at war picks a settlement, gathers a force nearby, and sets out when it has enough. The target hears about it with a turn estimate. Beating the whole force pays salvage in Credits.
- **The Keystone can be stolen** (`victory.ts`): a finished Keystone takes 12 turns to wake. Whoever holds its settlement when it opens wins. Taking it adds 5 turns to the clock.
- **Dominion you can reach**: hold more than 60% of the first Seats, where each faction began, for 10 turns. That is 5 of 7. The world goes after the smallest one you took.
- **One list of clocks** (`app/Threats.tsx`): every win that is counting down, and every force headed for you, sits at the top of the side panel.
- **Last screens** (`app/endings.ts`): each way to win has its own closing words for winning, sharing and losing, and a list of the turns people will remember.
- **Stories about rivals**: 19 more incidents, 43 in all. They name a rival you've met and show their leader. Eight are follow-ups to an earlier answer, 7 to 14 turns later. Some start wars or end them.
- **Difficulty** (`difficulties.json`): it now sets what rivals pay to build, how fast they learn and how readily they go to war with you. A rival is far less likely to start a second war on you while one is on. Governors build defenders when a force is coming.
- **Islands**: a world type with a start on each land mass, for games decided at sea.

## Adding more

- A spark needs only a line in `sparks.json`. New kinds of need go in `facts()`.
- An incident needs only an entry in `incidents.json`. `{town}` is filled in with a settlement's name. With `rival` set to `any`, `peace` or `war`, `{rival}` and `{leader}` work too. `next: { id, in }` on an outcome brings back a story marked `sequel`.
- A new ability needs an entry in `breakthroughs.json`, a case in `usePower` and a sign in `app/signs.tsx`.

## Ideas not built

- Rivals that use air units.
- Atrocity bans with real teeth.
- Longer story chains, three or more steps, that end in something unique.
