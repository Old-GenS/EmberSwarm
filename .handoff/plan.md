# Emberswarm: tuning pass after map objects (both heroes)

## Goal

On seeds 1–20 the Pyromancer passes 9 of 11 (fails T3 skilled win 70%, T9 level 25 at 6:00) and the
Shadowblade 6 of 11 (fails T2 reach 100%, T3 win 100%, T8 45%, T9 level 27, T11 fastest boss kill
43 s). Read `AGENTS.md` and `docs/BALANCE.md` first. First expose four more knobs without changing
any value (byte-identical runs), then tune on held-out seeds so both heroes pass as many targets as
possible, keeping every target that passes today passing.

## Files to touch

- `src/content/tuning.ts` — new knobs (Step 2) and tuned values.
- `src/content/objects.ts`, `src/sim/objects.ts` — shrine buffs read from `TUNING.shrine`; shrine
  banners built from the values.
- `src/content/defs.ts` — Shadowblade `speed` and `armour` read from `TUNING.shadowblade`.
- `docs/BALANCE.md` — Knobs table, Current result (both heroes), History row, Open findings.

## Steps

1. `npm ci`. Make the reference before any change:
   `npm run balance -- --seeds 3 --jobs 3 --out /tmp/ref-p.json` and
   `npm run balance -- --hero shadowblade --seeds 3 --jobs 3 --out /tmp/ref-s.json`.
2. **Expose knobs, values unchanged** (each with an `allowed range` comment like the others):
   - `TUNING.shrine = { fury: 1.3, haste: 0.75, swift: 1.25, buffTime: 30 }` with ranges fury
     1.15–1.3, haste 0.75–0.88, swift 1.1–1.25, buffTime 15–30. `SHRINE.buffs`/`SHRINE.buffTime`
     come from it. The three shrine banners are built from the values (e.g. fury 1.3 →
     `+30% damage`, haste 0.75 → `+33% attack speed` = `round((1/haste − 1) × 100)`, swift 1.25 →
     `+25% speed`, and `for N s` from `buffTime`).
   - `TUNING.shadowblade.speed = 170` (range 150–170) and `TUNING.shadowblade.armour = 1`
     (range 0–1, integer) used by the Shadowblade hero entry in `defs.ts`.
   - Then `npm run balance -- --seeds 3 --jobs 3 --compare /tmp/ref-p.json --out /tmp/c-p.json`
     and the Shadowblade equivalent against `/tmp/ref-s.json` must both print `identical: yes`.
3. **Tune.** Only these knobs may change, each within its allowed range: `xpBase`, `xpLinear`,
   `xpPow`, `ownedWeight`, `rateMul`, `hpMulScale`, `enemyDamageMul`, `bossHp`, the nine
   `bigTargetMul` values, every `TUNING.shadowblade` knob, and every `TUNING.shrine` knob.
   Everything else is frozen (object frequency, formations, weights and every design value in
   `src/content/objects.ts` and `defs.ts` stay as they are).
   Each round run **both** heroes on held-out seeds:
   `npm run balance -- --seed-start 101 --seeds 16 --jobs 3 --out /tmp/p-N.json` and
   `npm run balance -- --hero shadowblade --seed-start 101 --seeds 16 --jobs 3 --out /tmp/s-N.json`.
   Priority: keep every target that passes today passing for both heroes; then the Shadowblade's
   T3/T2 (he is too safe), T9 for both, T11 and T8 for the Shadowblade, T3 for the Pyromancer.
   Start with the Shadowblade-only knobs for his survival, and the XP curve for T9 (it moves both
   heroes, so check both each round). Log every round (changed knobs → both heroes' T1–T11) in the
   report. **At most 6 rounds.**
4. Final: the same two commands with `--seeds 20`, `--out balance-report/tune6-pyro.json` and
   `--out balance-report/tune6-sb.json`. Update `docs/BALANCE.md` with the final knob values and both
   tables.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0 (every mechanics line `ok`).
4. Step 2's two compares printed `identical: yes` (quote them in the report).
5. Both final 20-seed held-out commands exit 0; report both tables and the final knob table with
   every changed knob inside its range.
6. `git status --short` lists only files from Files to touch, the two `balance-report/tune6-*`
   files and `.handoff/`.

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- Only the knobs in Step 3 may change, only within range. Never meet a target by removing, hiding,
  shrinking or making rare the feature it measures. A failing target is an acceptable outcome; a
  bent game is not.
- Never run balance on seeds 1–20. Before each balance run, append one line to
  `.handoff/progress.log`.
- The only checks to run are the Acceptance commands and the tuning rounds.

## Out of scope

- Code changes beyond Step 2, new knobs beyond Step 2, targets, bots, the harness.

## If blocked

Keep the best values by the priority above, report per-round values, and stop.
