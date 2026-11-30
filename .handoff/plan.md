# Emberswarm: tuning pass 5 — path balance against the boss (issue #19)

## Goal

After tuning pass 4 the balance harness (`npm run balance`; read `AGENTS.md` first, especially
"When tuning balance numbers") passes 9 of 11 targets on seeds 1–20. The misses:

- **T6 2.5×** (slowest path's median boss kill vs fastest; target ≤ 1.5×). The plain-stats path
  (Ember Bolt + stat boons) kills the boss fastest (~50–63 s) while nova-burn and lance-bell take
  ~117 s with their big-target multipliers already at the 2.0 ceiling. Owner direction from the
  brief: builds should win through synergies, "not just stat bumps", so the stats path should not be
  the best boss killer. **Design change:** the big-target multiplier range widens to 0.5–2.0 for
  every source, so bolt (and orbit) can be weaker against elites and the boss without changing how
  they clear the swarm.
- **T3 70%** (skilled bot wins; target 30–60%): slightly too easy. `enemyDamageMul` may rise.

## Files to touch

- `src/content/tuning.ts` — the `bigTargetMul` range comment (now `allowed range 0.5–2.0 each`)
  and knob values only.

## Steps

### 0. Setup and identity check
`npm ci`. Read `AGENTS.md`, `src/content/tuning.ts`, `tools/balance/*.ts`. Run
`npm run balance -- --seed-start 101 --seeds 3 --jobs 3 --out /tmp/start.json --compare .handoff/ref/p4-101-3.json`;
it must print `identical: yes`.

### 1. Tune (held-out seeds only)

| knob | now | allowed range |
|---|---|---|
| `bigTargetMul.*` (bolt, shard, orbit, nova, explosion, burn, lance, meteor) | 1, 2, 1, 2, 2, 2, 2, 2 | **0.5**–2.0 each |
| `bossHp` | 6000 | 2500–6000 |
| `enemyDamageMul` | 0.7 | 0.7–1.0 |

All other knobs are frozen at their current values. Each round:
`npm run balance -- --seed-start 101 --seeds 16 --jobs 3 --out /tmp/round-N.json`. Priority: keep
T1, T2, T4, T5, T7, T8, T9, T10, T11 passing; then T6; then T3. Suggested order: lower
`bigTargetMul.bolt` until the stats path is no longer far ahead (watch the per-path boss medians in
the JSON), lower `orbit` only if orbit-chain becomes the fastest, then `bossHp` to keep T5 ≤ 180 s
and T11 ≥ 45 s, then `enemyDamageMul` for T3. Change one or two knobs per round; log every round
(knobs → T1–T11 and the five per-path boss medians).

Final: `npm run balance -- --seed-start 101 --seeds 20 --jobs 3 --out balance-report/pass5-holdout.json`.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0 (30 mechanics checks unchanged).
4. Step 0's identity check printed `identical: yes`.
5. The final 20-seed held-out command exits 0 and prints 11 target rows (report the table and the
   per-path boss medians).
6. Every final knob is inside its range (final table in the report).
7. `git diff --stat` shows only `src/content/tuning.ts` (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- Only the knobs in Step 1 may change, only within their ranges. Everything else is frozen.
- Never meet a target by removing, hiding, shrinking or making rare the feature it measures.
  A failing target is an acceptable outcome; a bent game is not.
- Never run balance on seeds 1–20. Before starting any balance run, append one line to
  `.handoff/progress.log`.
- The only checks to run are the Acceptance commands and the tuning rounds.

## Out of scope

Anything outside `src/content/tuning.ts`.

## If blocked

Keep the best values by the priority above, report per-round values, and stop.
