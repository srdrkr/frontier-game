# Frontier Intelligence: phase 1 spec

Phase 1 of the plan (https://claude.ai/artifact/SyyKQ7xQ7ogcqfpmbyoCYU): the mechanics spec, glossary and data schema.

| File | What it is |
| --- | --- |
| `mechanics.md` | Every rule system, in our words, with starting numbers |
| `glossary.md` | Every game term. The only names used in code, data and UI |
| `schema.ts` | TypeScript types for every data file. Type-checks under `tsc --strict` |

Clean-room rules for this folder:

- It is the only rules input the build sees. No reference game files go in the repo.
- Numbers marked "start" are first-pass values. The phase 3 simulator retunes them.
- Faction content (leaders, specials, voice) is in the plan doc; section 17 of `mechanics.md` gives its data shape.

Deliberately left for phase 2: the full ~90-tech list (`data/techs.json`), the full text banks, and the exact Market victory price formula. `mechanics.md` section 8 lists the gates the tech list must include.
