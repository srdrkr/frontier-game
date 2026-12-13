# Frontier Intelligence

A turn-based 4X strategy game. Seven factions descended from today's AI labs settle Tessera in 2526 and argue, build and fight their way to one of four victories.

- `spec/`: mechanics spec, glossary and data schema. The only rules input the build uses.
- `src/data/`: game data (JSON). Every tunable number lives here.
- `src/engine/`: headless rules engine, plain TypeScript, no rendering.
- `src/sim/`: AI-vs-AI simulation runner and balance batch tool.
- `app/`: the playable 2D prototype (React, canvas map). The engine runs in the page.

```
npm install
npm run dev     # play in the browser at the printed localhost address
npm run build   # writes dist/index.html, one self-contained file you can open directly
npm test        # rules tests
npm run sim     # headless AI game
npm run batch -- --games=500   # balance run, see docs/balance/
```

Clean-room rule: no files from any other game go in this repo.

## Status

Phases 1 to 3 are merged: spec, headless engine, AI and balance simulator. Phase 4, the playable 2D prototype, is on `phase-4-prototype`. Phase 5 (diplomacy, Assembly, workshop, intrusion, all four victories) is on `phase-5-depth`, built on top of phase 4. See `docs/prototype.md` for how to play and what's missing, and `docs/engine-status.md` for engine coverage.
