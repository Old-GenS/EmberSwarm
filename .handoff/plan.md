# EmberSwarm: build path spread (T6) and resonance timing (T8), all heroes (#27)

## Goal

Every hero misses T6 (in god mode, the slowest build path's median boss kill must be ≤ 1.5× the
fastest) and most miss T8 (each build path offered its resonance by 6:00 in ≥ 50% of seeds). Bring
both closer for all three heroes on the Ashen Reach with the levers below, without lowering any
hero's PASS count. Read `AGENTS.md` (Balance workflow) and `docs/BALANCE.md` first.

Current Ashen Reach results on seeds 1–20: Pyromancer 8 of 11 (T2, T6 2.8×, T8 40% fail),
Shadowblade 7 of 11 (T6 1.8×, T7, T8 20%, T9 fail), Warden 7 of 11 (T2, T6 3.7×, T9 fail).

## Files to touch

- `src/content/tuning.ts` (only the knobs listed in Step 3)
- `src/sim/upgrades.ts` (only resonance `requires` ranks, Step 3)
- `docs/BALANCE.md`, `AGENTS.md`

## Steps

1. `npm ci`.
2. **Baselines** (append a line to `.handoff/progress.log` before each balance run), each hero
   `pyromancer`, `shadowblade`, `warden` on held-out seeds:
   `npm run balance -- --seeds 16 --seed-start 121 --jobs 3 --hero <hero> --out /tmp/base-<hero>.json`.
   Read each path's median boss kill and T8 offer rate per path from the JSON/report.
3. **Levers** (and nothing else):
   - `TUNING.ownedWeight` within its allowed range 1–4 (shared by all heroes).
   - `TUNING.bigTargetMul.<source>` entries within 0.5–2.0 each (boss-only damage per source). Use
     these to pull the slowest path's boss kill down or the fastest path's up. Each source is shared
     by every hero that uses it: check all three heroes after any change.
   - Resonance `requires` ranks in `src/sim/upgrades.ts`: each resonance's required rank may be
     lowered by at most 1 per entry (e.g. `['ember-lance', 2]` → `['ember-lance', 1]`), only for a
     path whose T8 rate is below 50%.
4. **Rounds:** at most 3, each running all three heroes on seeds 121–136 as in Step 2. Goals, in
   order: no hero's PASS count drops below its Step 2 count; T8 improves for every path below 50%;
   T6 gets closer to 1.5× for every hero. Keep T5 (≤ 180 s) and T11 (≥ 45 s) passing where they pass
   now. Pick the round with the best total PASS count across heroes; ties go to the smallest T6.
5. **Verify** on seeds 1–20, each hero: `npm run balance -- --seeds 20 --jobs 3 --hero <hero> --out
   /tmp/v-<hero>.json`. Also run each hero once in the Whisperwood on seeds 101–120
   (`--realm whisperwood --out /tmp/w-<hero>.json`) and report T5/T11 there.
6. **Docs.** `docs/BALANCE.md`: changed knob rows, a History row with every round's per-hero PASS
   counts, T6 and T8, and the final seeds 1–20 results per hero. `AGENTS.md`: only if a resonance
   requirement changed (one line in the upgrades description).

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; every mechanics line `ok` (update a mechanics check only if it asserts a
   resonance requirement you changed, and say so).
4. `/tmp/v-pyromancer.json`, `/tmp/v-shadowblade.json`, `/tmp/v-warden.json` exist; the report gives
   each hero's seeds 1–20 PASS count (none below the counts in the Goal), T6 and T8 per hero, and the
   final values of every changed knob and requirement.
5. `npm run check:audio` exits 0.
6. `git status --short` lists only files from Files to touch (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside Files to touch when it has to; list every such file in the report
  under "outside the plan", one line each saying why.
- No other knob, target, range, upgrade effect, hero, enemy or realm change.
- Never meet a target by removing, hiding, shrinking or making rare the feature it measures. A
  failing target is an acceptable outcome; a bent game is not.
- The only checks to run are the Acceptance commands and the balance runs in Steps 2, 4 and 5. If
  something outside Acceptance fails, note it in the report and finish.

## Out of scope

- Realm difficulty, hero kits, relics and pacts, new content.

## If blocked

Stop and report what failed, with the command output. If no round keeps every hero's PASS count,
keep the current values, report all rounds, and finish.
