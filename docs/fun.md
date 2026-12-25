# What makes it fun: breakthroughs, sparks, incidents

Three passes after Jeremiah's 2026-12-25 note that the game "needs to be much more fun" and that research should be the best part of it.

## The problem

Playing it through before this work: a tech every 6 to 8 turns early on, nothing changed on the day one landed, and about 25 unlocks that the game described had no code behind them. The first 40 turns had few decisions.

## Pass 1: research

- **Breakthroughs** (`src/data/breakthroughs.json`): 24 techs on 6 paths, four steps each. When one lands you pick one of two options for good. Some options are abilities, some are always on. All four steps earn the path's mastery.
- The first faction in the world to a breakthrough gets Credits and a share of the next tech.
- **Abilities** (`src/engine/powers.ts`): 15 of them, on the bar under the map (Shift+1 to 9), each with a recharge time. The AI uses them too (`aiPowers`).
- **The tree** (`app/ResearchScreen.tsx`): columns are tiers, bands are flavors. Hovering lights the whole route. Clicking a locked tech aims at it (`routeTo`, `routeCost`).
- **The reveal** (`app/Reveal.tsx`): breakthroughs take the whole screen. Each path has a 3D emblem that gains parts with each step (`app/map3d/emblems.ts`).
- The unlocks with no code behind them now work, except the transport bay, the amphibious module and the Atrocity bans.

## Pass 2: the slow start

- **Sparks** (`src/data/sparks.json`, `src/engine/sparks.ts`): 86 techs have a deed, such as "Win 4 fights" or "Own 2 coastal settlements", that makes them 40% cheaper. Only techs you can start, or the ones right behind them, count. The side panel lists the closest ones.
- Counts of deeds come from the log: `log()` adds one to `f.deeds[kind]` for the faction named in the entry. A new log kind is a new deed for free.
- The AI leans toward builds and terraforming that finish a spark (`sparkWants`).
- Each lab lands knowing one tech (`startTech` in `factions.json`), and the Seat makes 2 Labs.

## Pass 3: more to decide

- **Incidents** (`src/data/incidents.json`, `src/engine/incidents.ts`): 24 short stories, one every 11 to 17 turns, each with two answers. Some answers are gambles and show their odds. None comes twice in a game.
- **The final act**: when a faction starts the Keystone, everyone hears about it and rivals turn on the builder, as they already did for the Compute Corner (`finalBid` in `state.ts`).

## Adding more

- A spark needs only a line in `sparks.json`. New kinds of need go in `facts()`.
- An incident needs only an entry in `incidents.json`. `{town}` is filled in with a settlement's name.
- A new ability needs an entry in `breakthroughs.json`, a case in `usePower` and a sign in `app/signs.tsx`.

## Ideas not built

- Land units crossing shallow sea. It would open up islands and give Dominion a chance.
- Incidents that involve rivals by name, with their leaders' portraits.
- Choices that come back later: a second incident that follows from the first.
