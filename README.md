# Frontier Intelligence

A turn-based 4X strategy game. Seven factions descended from today's AI labs settle Tessera in 2526 and argue, build and fight their way to one of four victories.

- `spec/`: mechanics spec, glossary and data schema. The only rules input the build uses.
- `src/data/`: game data (JSON). Every tunable number lives here.
- `src/engine/`: headless rules engine, plain TypeScript, no rendering.
- `src/sim/`: AI-vs-AI simulation runner.

```
npm install
npm test        # rules tests
npm run sim     # headless AI game
```

Clean-room rule: no files from any other game go in this repo.

## Status

Phase 2 (headless engine) is in progress on `phase-2-engine`. See `docs/engine-status.md` for what's implemented and what's stubbed.
