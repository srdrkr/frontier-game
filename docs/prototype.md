# Playable 2D prototype (phase 4)

The goal of this phase: play a full game, ugly but complete, and find out whether it's fun.

## Running it

- `npm run dev`, then open the address Vite prints. Edits to the engine or UI reload the page.
- Or `npm run build` and open `dist/index.html` directly. It's one file with everything inlined, so it works offline and can be copied anywhere.

The game autosaves in the browser after every turn ("Continue saved game" on the start screen). Save downloads a file you can load from the start screen, which also moves a game between browsers.

## What you can do

- Start a game as any of the seven core factions, on any map size and difficulty, with a turn limit and seed.
- Move units (click a tile, or right-click/shift-click onto your own stack), attack with odds shown first, found settlements, terraform, hold, skip, disband, or hand a unit to the AI (Automate).
- Settlement screen: yields, growth, citizens and mood, worked tiles, facilities, build list with costs and turns, a build queue (shift-click), rush-buy, and an optional governor that picks builds.
- Research screen: pick from available techs, set any locked tech as a goal (it researches the cheapest path), or go blind for the speed bonus.
- Charter screen: all four categories, with the rating changes each choice would cause and every rating's current effects.
- Power split (Credits, Labs, Morale) from the top bar.
- Factions screen: contacts, scores, declare war, propose a truce.
- Fog of war, event feed, full log, end-of-game scores.

Press `?` in the game for the controls.

## Playtest 1 changes

- A settlement that finishes its build with nothing queued now opens on its own next turn, with a notice. The side panel lists every settlement with nothing to build.
- One click on your settlement opens it. Units on its tile are listed in the side panel.
- Unit orders are a menu with hotkeys and a plain description of each. Terraform jobs show what they do and the tile's yields before and after (keys 1 to 9).
- Build options, facilities, research unlocks and terraforms show what they do in text, not only on hover.

Carried forward from the playtest: the map and menus need to be more visually distinct, and outcomes should be visible everywhere (phases 5 to 7).

## Phase 5 additions

- Diplomacy (D): Contact, Truce, Treaty, Pact, Vendetta and Submission. Each faction shows its Mood toward you with the reasons behind it (charter, borders, Standing, gifts, wars, betrayals), how strong you look to them, and trade income. Every proposal shows whether they'd accept and why before you send it. Offers and demands from AIs open the screen at the start of your turn.
- Treaties give trade income (shown in each settlement's Power). Pacts double it, share vision and tiles, and share victory. Breaking a Treaty or Pact without a turn's notice is treachery and costs Standing with everyone.
- Assembly (V): votes by population, Chair election, Supreme Chair (Mandate victory), Free Trade, sharing the Arbiter core, sea level and atrocity-ban proposals. A session shows a live forecast of every faction's vote and why. AI-called sessions wait a turn for your vote.
- Workshop (W): build designs from unlocked parts with live attack, defense, moves and cost; name them; retire old ones.
- Intrusion teams: move next to a rival settlement and the unit panel lists each action with its odds and cost.
- Victory (G): progress on Dominion, Mandate, Market and Convergence, and the button to begin the Compute Corner.

## Missing until later phases

- Sea and air AI and transports. You can build sea and air units, but the AI doesn't use them yet. In sims the AI rarely wins by Dominion because it can't invade across water.
- Atrocities (lattice warheads, compliance implants) aren't in yet, so the atrocity ban proposals have no effect beyond the flag.
- Phase 7 replaced the flat map with the 3D one (see [art.md](art.md)). Leader portraits, sound and the restyled menus are phase 8.
- Manual tile assignment and specialist choice: the governor works tiles for you.

## Notes on the build

- The engine runs on the page's main thread. AI turns take about 50 to 100 ms on a Small map, so a worker isn't needed yet. It can move into a Web Worker without engine changes if late-game turns get slow.
- `window.__frontier` exposes the live game for the console and for automated playtests.
