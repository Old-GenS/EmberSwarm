# Emberswarm: blocker formations, remove reliquaries, readable Brimstone Bell

## Goal

Playtest changes to the map objects and the Brimstone Bell. Read `AGENTS.md` first.
1. Remove reliquaries completely; occupied object cells become blocker formations or shrines.
2. Blocker cells hold formations of 1–10 pieces in varied shapes (cluster, wall with a gap, ring
   with entrances) instead of 1–2 pieces.
3. Brimstone Bell meteors are readable in a crowded fight: a distinct falling meteor and an impact
   burst that the effects budget never fades.

## Files to touch

- `src/content/objects.ts`, `src/content/defs.ts`
- `src/sim/objects.ts`, `src/sim/world.ts`, `src/sim/weapons.ts`, `src/sim/bot.ts`
- `src/render/renderer.ts`
- `tools/mechanics-check.ts`, `tools/balance/run.ts`
- `public/assets/objects/reliquary.webp` → `git mv` to `art/candidates/reliquary.webp`
- `AGENTS.md`, `README.md`, `docs/BALANCE.md`

## Steps

1. `npm ci`. Read `AGENTS.md`, `src/content/objects.ts`, `src/sim/objects.ts`, the object parts of
   `src/sim/world.ts`, `src/sim/bot.ts`, `src/render/renderer.ts`, `tools/mechanics-check.ts`.
2. **Remove reliquaries.** Delete `RELIQUARY`, the `reliquary` enemy (index 9 in `ENEMIES`, the last
   entry) and `EnemyDef.object`, reliquary placement/activation/reward code, the world's object-enemy
   death branch, `objectEnemyCount`, `isObjectEnemy` and every use (auto-aim in `world.ts` and
   `weapons.ts` goes back to plain nearest enemy), the bot's reliquary detour, the renderer's
   reliquary pool, reliquary banners, the `reliquary-break` mechanics check and the director check's
   reliquary/object exclusions that no longer apply, and `objectEnemyCount` in `tools/balance/run.ts`.
   Keep `events.objectsBroken` only if still used; otherwise remove it and its `sfx-router` line.
3. **Weights:** `OBJECT_WEIGHTS = { blocker: 0.6, shrine: 0.4 }`. `OBJECT_CHANCE` stays 0.75.
4. **Formations** (replace `BLOCKER_GROUP` and `blockersAt`; all randomness from the existing cell
   hash, never the sim `Rng`):
   - Add to `src/content/objects.ts`:
     `FORMATION_COUNTS = [0.22, 0.22, 0.18, 0.12, 0.08, 0.06, 0.04, 0.03, 0.03, 0.02]` (probability of
     1..10 pieces, salt 6), `FORMATION_SHAPES = { line: 0.3, ring: 0.25 }` (salt 11; the rest is
     cluster; `line` needs ≥ 4 pieces and `ring` ≥ 6, otherwise cluster),
     `FORMATION_EXTENT = 260` (no piece centre farther than this from the anchor),
     `FORMATION_GAP = { min: 40, max: 90 }` (edge-to-edge spacing in clusters),
     `WALL_GAP = 90` (edge-to-edge opening in a line), `RING_GAP_SLOTS = 2`.
   - Anchor: the existing hashed cell position when the formation has ≤ 4 pieces; the cell centre
     when it has ≥ 5.
   - Piece art: each piece picks its own art with `blockerPieceAt(seed, x, y)` at its position, and
     its radius from `BLOCKER_STYLES`.
   - `cluster`: the first piece at the anchor; each next piece tries up to 8 hashed angles around a
     hashed existing piece at distance `rA + rB + gap` (gap hashed in `FORMATION_GAP`); accept the
     first spot that is at least `rA + rB + FORMATION_GAP.min` from every placed piece and within
     `FORMATION_EXTENT`; skip the piece if none fits.
   - `line`: pieces along a hashed direction through the anchor, centred on it, neighbours spaced
     `rA + rB + 20` centre-to-centre; when the count is ≥ 5, one hashed interior junction is widened
     by `WALL_GAP`. Pieces beyond `FORMATION_EXTENT` are dropped.
   - `ring`: `count + RING_GAP_SLOTS` evenly spaced slots on a circle of radius
     `min(240, max(140, count × 30))` around the anchor; skip two opposite slots (the entrances);
     place the pieces in the rest.
   - No piece within 200 of the world origin (the start stays clear); cell (0, 0) stays empty.
   - Blocker sprite pool: 96. Activation (±1 cells active, ±2 torn down) is unchanged.
5. **Brimstone Bell readability** (renderer only; sim timing and damage unchanged):
   - Falling meteor: a dedicated sprite per meteor slot using the white `spiritTex` tinted
     `0xffd27a`, scale 2.2, falling from 260 world units above the marker to the marker over the
     meteor's remaining time, plus three trail sprites above it (offsets 18/36/54, alpha 0.5/0.3/0.15,
     scale 1.6/1.2/0.9). Replace the current orb.
   - Impact: a dedicated pool of 12 impact sprites (fire-burst fx texture, additive), scaled to the
     blast radius, 0.35 s life, alpha 1 → 0, growing 0.6 → 1.1 of radius, **not** subject to the
     effects budget (`fxAlpha`/`fxScale`). Stop sending meteor impacts through `spawnFx`.
   - Marker: in the last 0.12 s before impact its alpha rises to 0.85.
6. `tools/mechanics-check.ts`: add `formations` (seed 7, scan cells until 400 blocker cells: every
   count 1..10 occurs, both `line` and `ring` occur; no two pieces of one formation closer than
   `rA + rB + 20`; every piece within `FORMATION_EXTENT` of its anchor; no piece within 200 of the
   origin). Remove `reliquary-break`. Report the new printed line count.
7. Docs: update `AGENTS.md` (Project layout object entries, the map-object playtest decision:
   "no reliquaries; formations of 1–10 blockers; shrines"), `README.md` feature bullet,
   `docs/BALANCE.md` History row and Current result tables from Acceptance 5.
8. `npm run build`, then `node tools/perf-check.mjs --only desktop-bot --seconds 25 --shots .handoff/shots`.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; every mechanics line is `ok`; `grep -rn -i reliquar src tools` prints nothing.
4. `npm run check:perf` exits 0 (stress cpu p50 ≤ 10 ms); report the table.
5. `npm run balance -- --seeds 20 --jobs 3 --out balance-report/form-pyro.json` and
   `npm run balance -- --hero shadowblade --seeds 20 --jobs 3 --out balance-report/form-sb.json`
   exit 0; report both T1–T11 tables (findings, not something to fix).
6. `.handoff/shots/desktop-bot.png` exists.
7. `git status --short` lists only files from Files to touch, the two `balance-report/form-*` files
   and `.handoff/`.

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- Do not change `src/content/tuning.ts` or balance targets. No tuning in this chunk.
- Before each balance or perf run, append one line to `.handoff/progress.log`.
- The only checks to run are the Acceptance commands and Step 8. If something outside Acceptance
  fails, note it in the report and finish.

## Out of scope

- New art or sounds, shrine changes, district themes, minimap.

## If blocked

Stop and report what failed, with the command output.
