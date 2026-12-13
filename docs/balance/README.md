# Balance findings, phase 3

Latest run: [500 games, 350 turns, Standard map](2026-12-13-500-games.md). Seeds 10000 to 10499.

## Where it stands

Four factions sit in a tight band (Meta 20.6%, DeepMind 20.2%, Anthropic 19.2%, Microsoft 17.0%). OpenAI is a little low at 12.6%. Hugging Face (7.2%) and xAI (3.2%) are clearly behind. The target is no faction above 20%: Meta misses it by less than one point, inside the noise.

Almost every game ends on score at turn 350. One game in 500 reached the Keystone. Winning is therefore mostly a tech-and-population race for now.

## What the numbers say

1. **Open Assembly is the dominant governance choice.** Six factions run it 72% to 98% of the time. xAI hates it, so xAI can't take it, and falls back to Doctrine (Research -2) 58% of the time. That one lockout explains most of xAI's gap: it ends with 40 techs against 58 to 63 for everyone else.
2. **Research compounds.** The factions with Research or research specials lead. The score rewards techs directly, and techs unlock everything else.
3. **Hugging Face's Accord edge doesn't pay yet.** Lattice yields and co-opted swarms are worth less than the Revenue and Resolve it gives up. It also expands slowly (second settlement around turn 21).
4. **Conquest doesn't pay yet.** xAI declares about 2 wars a game and captures 1.4 settlements, but the land-only AI can't press an attack. This is expected until phase 5 adds sea and air AI.
5. **Microsoft wins on Landmarks** (4.7 a game, double anyone else). It turns Revenue into rush-bought Landmarks.

## Changes made this phase

- The AI values each charter by projecting one turn of its whole economy under it, rather than by fixed weights. Charters now differ by faction.
- Faction ratings retuned over three 76-game rounds: Microsoft, OpenAI, xAI, Hugging Face and Anthropic all changed (see git history of `src/data/factions.json`).
- AI war odds lowered.

## Recommended next tuning (hypotheses to test)

- Make Open Assembly cost more: add Order -1 or Resolve -1. Expect its share to drop below 60% and xAI to recover some.
- Or move xAI's hated choice from Open Assembly to Stewardship, which fits its voice and isn't dominant.
- Give Hugging Face's Accord a payoff that shows in the score: for example, co-opted swarms count as population, or Accord adds Labs on lattice tiles.
- Speed late research by about 20% so Convergence happens in some games before turn 350.
- Score winners on a fuller victory mix once diplomacy, the Assembly and Market victory land in phase 5.

## Running it yourself

```
npm run batch -- --games=1000 --turns=350          # all cores, writes sim-results/<timestamp>/
npm run batch -- --games=200 --overrides='{"rules.research.costLinear":7}'
npx tsx src/sim/merge.ts --out=sim-results/all dirA dirB
```

On 4 cores a game takes about 6 to 10 seconds of wall time, so 1,000 games is roughly 2 to 3 hours.
