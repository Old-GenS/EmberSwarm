# Emberswarm: scenery props on the map (render-only)

## Goal

The map is one tiled ground texture plus a shade layer, so it looks empty and gives no sense of
movement. Scatter the ten painted props in `public/assets/props/*.webp` (already committed, keyed
with alpha, longest side 384 px) across the world, deterministically by world cell, drawn under every
gameplay layer. Render-only: the simulation (`src/sim/`) must not change and balance runs must stay
byte-identical. Read `AGENTS.md` first (Performance rules: no per-frame filters, pooled sprites).

## Files to touch

- `src/content/props.ts` — new, pure data.
- `src/render/renderer.ts` — prop layer, texture loading, per-frame placement.
- `AGENTS.md` — one line under Project layout for `src/content/props.ts` and the prop layer in the
  `src/render/` entry.
- `README.md` — one line in the features list: scenery props.

## Steps

1. `npm ci`. Then make the balance reference **before any code change**:
   `npm run balance -- --seeds 3 --jobs 3 --out /tmp/ref.json`.
2. Create `src/content/props.ts` exporting
   `export interface PropDef { id: string; file: string; size: number; weight: number; flat: boolean }`
   and `export const PROPS: PropDef[]` with exactly these entries (`size` = drawn length of the
   texture's longest side in world units; heroes are 58 tall):

   | id | size | weight | flat |
   |---|---|---|---|
   | pillar | 120 | 2 | false |
   | graves | 90 | 3 | false |
   | bones | 80 | 3 | false |
   | brazier | 80 | 2 | false |
   | arch | 130 | 1 | false |
   | stump | 85 | 2 | false |
   | angel | 95 | 1 | false |
   | coffin | 100 | 1 | false |
   | rubble | 95 | 3 | false |
   | crack | 140 | 3 | true |

   `file` is `assets/props/<id>.webp`. No imports, no side effects.
3. In `src/render/renderer.ts`:
   - Constants: `PROP_CELL = 260` (world units per placement cell), `PROP_CHANCE = 0.45`,
     `PROP_POOL = 48`, `PROP_MARGIN = 160` (world units beyond the visible edge),
     `PROP_TINT = 0xa09490`, `PROP_ALPHA = 0.9`, `PROP_FLAT_ALPHA = 0.75`.
   - Load all ten textures once at init alongside the other `loadTexture` calls.
   - Add a `propLayer` Container as the **first** child of `this.world` (before `shadowLayer`), so
     every shadow, hazard, telegraph, gem, unit, bullet and effect draws above props.
   - Create `PROP_POOL` Sprites once in `propLayer`, all `visible = false`.
   - A pure integer hash `propHash(cx: number, cy: number, salt: number): number` returning a uint32
     (e.g. `Math.imul`-based mixing). Fixed salts, not the sim RNG and not `Math.random`.
   - Each frame, after the camera is known: compute the visible world rectangle (the same camera and
     zoom the ground uses) grown by `PROP_MARGIN`, and loop over every cell `(cx, cy)` it overlaps.
     Skip cell `(0, 0)`. For each cell: `u = propHash(cx, cy, 1) / 2**32`; skip if `u >= PROP_CHANCE`.
     Pick the kind by `weight` from `propHash(cx, cy, 2)`. Position = cell origin +
     `(0.15 + 0.7 * h3) * PROP_CELL`, `(0.15 + 0.7 * h4) * PROP_CELL` (h3, h4 from salts 3 and 4,
     scaled to 0–1). Scale so the longest side equals `size * (0.85 + 0.3 * h5)`. Mirror horizontally
     when `h6 < 0.5`. Flat props: anchor `(0.5, 0.5)`, rotation `h7 * 2π`, alpha `PROP_FLAT_ALPHA`,
     no tint. Upright props: anchor `(0.5, 0.9)`, rotation 0, tint `PROP_TINT`, alpha `PROP_ALPHA`.
     Assign pooled sprites in order; stop when the pool is used up; hide the unused rest.
   - Only transforms, texture swaps, tint, alpha and visibility per frame. No filters, no new
     objects per frame.
4. Update `AGENTS.md` and `README.md` as listed in Files to touch.
5. `npm run build`, then save screenshots for review:
   `node tools/perf-check.mjs --only desktop-bot --shots .handoff/shots` and
   `node tools/perf-check.mjs --only phone-stress-500 --shots .handoff/shots`.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0 (52 mechanics checks).
4. `npm run balance -- --seeds 3 --jobs 3 --compare /tmp/ref.json --out /tmp/after.json` exits 0 and
   prints `identical: yes`.
5. `npm run check:perf` exits 0 (every stress scenario's cpu p50 ≤ 10 ms); report the cpu p50 table.
6. `git diff --stat -- src/sim` prints nothing.
7. `git status --short` lists only `src/content/props.ts`, `src/render/renderer.ts`, `AGENTS.md`,
   `README.md` (plus `.handoff/`).
8. `.handoff/shots/` holds the screenshots from Step 5.

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- Do not touch `src/sim/`, `src/content/tuning.ts`, `src/content/defs.ts`, the props' image files, or
  any balance target.
- Before each balance or perf run, append one line to `.handoff/progress.log`.
- The only checks to run are the Acceptance commands and Step 5's screenshots. If something outside
  Acceptance fails, note it in the report and finish.

## Out of scope

- Collision, obstacles, interactive props, animation or glow on props, new art, per-run variation.

## If blocked

Stop and report what failed, with the command output.
