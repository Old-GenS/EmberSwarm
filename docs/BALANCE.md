# Balance log

The single place for Emberswarm's balance: what is measured, the knobs, the current result and how
it got here. Add a row to [History](#history) after every change that moves balance, and update
[Current result](#current-result) and [Knobs](#knobs) in the same commit.

## How balance is measured

`npm run balance` plays seeded runs headless with bots and reports 11 targets PASS/FAIL, plus a JSON
file and a self-contained HTML report (`balance-report/`, git-ignored). Two halves of the fun are
measured separately (the agreed fun: *dodge a screen full of danger while the build snowballs*):

- **Danger:** three bots that can die. `still` never moves (the floor), `kiter` runs from enemies,
  `skilled` scores 16 directions at two time horizons, holds 200–330 units from the boss, leaves
  telegraphs early, avoids crowds and dashes out of danger. All three draft with the `focused` pick
  policy (commit to the build path with the most ranks).
- **Build power:** the `skilled` bot in god mode (cannot die), forced down one build path each:
  `orbit-chain`, `nova-burn`, `splinter-pyre`, `stats`, `lance-bell`.

Flags: `--seeds N`, `--seed-start N`, `--jobs N`, `--hero ID`, `--out FILE`, `--compare FILE`,
`--strict`. The harness measures; it never tunes.

## Targets

| ID | Measures | Range | Why |
|---|---|---|---|
| T1 | `still` bot median death time | < 120 s | danger is real: standing still must kill you |
| T2 | `skilled` bot reaches the boss | 50–80% | a competent player usually sees the boss, not always |
| T3 | `skilled` bot wins | 30–60% | the boss is a real fight |
| T4 | `kiter` outlives `still` (median) | kiter > still | moving matters |
| T5 | god mode: every path's median boss-kill time | ≤ 180 s | every build can finish the boss |
| T6 | god mode: slowest path vs fastest path (boss kill) | ≤ 1.5× | no build path is far better or worse against the boss |
| T7 | god mode: average enemies alive in minute 9, every path | < 600 | builds keep up with the swarm |
| T8 | god mode: each path offered its own resonance by 6:00 | ≥ 50% of seeds | builds come together mid-run |
| T9 | god mode: median level at 6:00 | 15–22 | pacing: decisions keep coming |
| T10 | god mode: median level at 10:00 | ≤ 45 | the upgrade pool is not exhausted before the boss |
| T11 | god mode: every path's median boss-kill time | ≥ 45 s | the boss is a fight, not a pop |

Targets are defined in `tools/balance/targets.ts`. Changing a target or its range is a design
decision, recorded in History.

## Knobs

All live in `src/content/tuning.ts`, each with its allowed range in a comment. Tuning passes may
move only these, only inside their ranges.

| Knob | Now | Allowed range | What it does |
|---|---|---|---|
| `xpBase` / `xpLinear` / `xpPow` | 3 / 1.55 / 1.2 | 3–6 / 1.5–4 / 1.2–1.6 | XP to next level: `round(xpBase + (L−1)·xpLinear + (L−1)^xpPow)` |
| `magnet` | 110 | 70–110 | starting pickup radius (world units) |
| `ownedWeight` | 3 | 1–4 | how much more often owned upgrades are offered (unowned weigh 1) |
| `rateMul` | 0.6 | 0.6–1.0 | spawn rate in the phases from 3:00 to 9:30 |
| `hpMulScale` | 0.6 | 0.6–1.0 | enemy health growth from 3:00 on |
| `bossHp` | 6000 | 2500–6000 | Molten Warden health |
| `enemyDamageMul` | 0.7 | 0.7–1.0 | all damage the player takes |
| `bigTargetMul.*` | bolt 0.5, shard 1, orbit 1, slash 1, nova 2, explosion 2, burn 2, lance 2, meteor 2 | 0.5–2.0 each | damage against the **boss only**, per damage source |
| `shadowblade.arcDamage` | 14 | 14–26 | Shade Arc base damage |
| `shadowblade.arcRadius` | 95 | 95–125 | Shade Arc base radius (rank 5 keeps +25) |
| `shadowblade.dashCutDamage` | 20 | 20–45 | Umbral Step dash cut damage |
| `shadowblade.healPerKill` | 0.5 | 0.5–2 | health restored per slash kill |
| `shadowblade.healCapPerSec` | 2 | 2–8 | most slash-kill healing per second |
| `shadowblade.maxHp` | 100 | 100–130 | Shadowblade starting max health |

Balance-relevant design constants (not knobs; changing them is a design decision): elite health
5× a regular enemy of its type (`ELITE_HP_MUL`), elites move at least 95 units/s
(`ELITE_MIN_SPEED`), the dash (110 units in 0.15 s, 0.25 s invulnerable, 2.5 s cooldown), the
700 regular-enemy cap, pact burdens and boons (`src/content/pacts.ts`), relic boons and costs
(`src/content/relics.ts`), and every upgrade's rank table (`src/sim/upgrades.ts`).

## Current result

Pyromancer, `main` at 2026-11-30 (after ember merging), seeds 1–20: **8 of 11**.

| T1 | T2 | T3 | T4 | T5 | T6 | T7 | T8 | T9 | T10 | T11 |
|---|---|---|---|---|---|---|---|---|---|---|
| 63.7 s ✓ | 55% ✓ | 55% ✓ | 425 s ✓ | 115 s ✓ | 1.5× ✗ | 176 ✓ | 30% ✗ | 23 ✗ | 40 ✓ | 77 s ✓ |

T6 misses by a hair; T9 (level 23 at 6:00, cap 22) moved with ember merging; T8 is the main open
miss. A next pass would slow the XP curve slightly and look at resonance timing.

**Shadowblade** (seeds 1–20, 2026-12-01, after melee survivability, melee-aware bot and
`arc-nova`/`arc-orbit` paths): **7 of 11** (was 3 of 11). T1 91 s ✓, T2 65% ✓, T3 55% ✓, T4 421 s ✓,
T5 64 s ✓, T6 1.9× ✗, T7 590 ✓, T8 30% ✗, T9 23.5 ✗, T10 40 ✓, T11 33.5 s ✗. God-mode boss-kill
medians: arc-nova 36.5 s, arc-orbit 64.5 s, stats 72.5 s.

Held-out seeds 101–120 (the tuning set) read worse, 4 of 11:

| T1 | T2 | T3 | T4 | T5 | T6 | T7 | T8 | T9 | T10 | T11 |
|---|---|---|---|---|---|---|---|---|---|---|
| 86.5 s ✓ | 85% ✗ | 80% ✗ | 481.8 s ✓ | 63.7 s ✓ | 2.5× ✗ | 610.8 ✗ | 40% ✗ | 23 ✗ | 41 ✓ | 25.2 s ✗ |

The melee package overshoots survival: the skilled bot reaches the boss in 85% and wins 80%, where
the target is 50–80% reach and 30–60% wins, and the arc paths kill the boss much faster than the
stats path (arc-nova median 25.2 s vs stats 41.0 s; T6/T11 miss). T7/T8/T9 sit at or near their
edges as on the Pyromancer. A 3-seed Pyromancer run with `--compare` against
`.handoff/ref/sb-pyro-101-3.json` prints `identical: yes`.

**Not measured:** relics (bots always take the chest's level-up) and pacts (bots play without pacts).

## History

Results are seeds 1–20 for the Pyromancer unless noted. "Identical" means a 3-seed `--compare`
against the previous `main` printed `identical: yes`.

| Date | Commit | Change | Result |
|---|---|---|---|
| 2026-11-29 | `b1f32fc` | Harness v2: bots, build matrix, targets T1–T8 | baseline 2 of 8: builds far too weak (690 alive in minute 9 in god mode, no boss kills, no resonance by 6:00) |
| 2026-11-29 | `a6b008a` | Tuning pass 1: XP curve to the fast end, magnet 110, owned weight 2, enemy health growth ×0.65, boss 2500 | 5 of 8; the boss targets measured the bot (it never engaged the boss) |
| 2026-11-29 | `9248b2e` | Skilled bot v2: engages the boss, routes embers, avoids crowds | 7 of 8; constants were swept on seeds 1–10 and generalised only partly |
| 2026-11-29 | `7e2b697` | Added `--seed-start` and pacing targets T9–T11; pass 2 tried slower XP | main 8 of 11; pass 2 **rejected** (6 of 11): with a ~60-rank pool, pacing and build power conflict |
| 2026-11-29 | `c49d42a` | Upgrade pool ~60 → ~90 ranks (2 weapons, 2 modifiers, a boon, 2 resonances, higher caps) | 5 of 11 untuned (offers diluted, raised caps melt the boss) |
| 2026-11-29 | `8a8f510` | Tuning pass 3 on held-out seeds: XP 3/2.0/1.2, owned weight 4, spawns ×0.7, health growth ×0.6, boss 5000 | 7 of 11; same pass/fail set held-out and verification |
| 2026-11-29 | `be88b23` | Danger bots draft with `focused` (commit to a path) | 9 of 11 (skilled reach 5% → 50%) |
| 2026-11-30 | `1074f02` | Design: most resonances need rank 2; per-source damage multiplier against big targets; boss 6000 | 11 of 11 on seeds 1–20, 9 of 11 on seeds 1–40 (same count as before, both misses improved) |
| 2026-11-30 | `d7631c7` | Dash | 9 of 11 (T6 1.6×, T8 25%) |
| 2026-11-30 | `8854e02` | Five enemy behaviours | 10 of 11; deaths now from shots and hazards too |
| 2026-11-30 | `24acc06` | Elite affixes | 7 of 11 (harder on purpose) |
| 2026-11-30 | `96725ec` | Tuning pass 4: `enemyDamageMul` 0.7 (new), spawns ×0.6, XP linear 1.55, owned weight 3, shard 2.0 | 9 of 11 (T3 70%, T6 2.5×) |
| 2026-11-30 | `6a2bd7c` | Tuning pass 5: big-target range 0.5–2.0, bolt 0.5 (plain stat-stacking should not be the best boss killer), shard 1.0 | 9 of 11 (T6 1.7×); held-out 10 of 11 |
| 2026-11-30 | `21a77ce` `9f44a44` `7281c5a` `f976322` `c0ed762` | Reroll/banish/skip, relics, pacts, heroes, build screen | identical (bots don't use them) |
| 2026-11-30 | `c9b8e26` | Playtest: elites 15× → 5× health, big-target multiplier boss-only, elite minimum speed 95; pacts give power boons | 8 of 11 (T3 65%, T6 1.6×, T8 45%) |
| 2026-11-30 | (readability) | Embers merge every 0.5 s (radius 28, or 48 above 300 gems; value preserved); damage numbers and effects budget are render-only | 8 of 11 (T6 1.5×, T8 30%, T9 level 23); easier for the bots: less walking to collect XP, so T3 now passes (55%) and levelling is slightly faster |
| 2026-12-01 | (issue #21) | Shadowblade melee package: hero armour and maxHp knob, slash-kill healing (per-kill and per-second caps), melee-aware skilled bot (boss band 60–110, crowd weight ×0.35), per-hero `arc-nova`/`arc-orbit` build paths, six Shadowblade knobs | Seeds 1–20: 7 of 11 (was 3; T6 1.9×, T8 30%, T9 23.5, T11 33.5 s fail). Held-out 101–120: 4 of 11 (survival overshoots there). Pyromancer `identical: yes`. Final knobs at the low end: arc 14, radius 95, dash cut 20, heal 0.5 (2/s), max health 100, armour 1 |

## Open findings

- **T6, T8, T9 sit at or near their edges.** The next Pyromancer pass should use 20 held-out seeds per round
  and verify on seeds 1–40.
- **The danger bots run from elites,** so they kill them late and rarely pick up chests; check
  features that need engagement with a targeted simulation (as done for elites on 2026-11-30).
- **Shadowblade:** 7 of 11 on seeds 1–20 but 4 of 11 on the held-out tuning seeds (survival
  overshoots there). The arc-nova path melts the boss (36.5 s median): the melee bot stands inside
  Ash Nova's radius, where nova and burn hit the boss with their ×2 big-target multipliers.
- **Big-target multipliers assume ranged play.** `nova` and `burn` were set to 2.0 while the Pyromancer's
  bot stayed 200–330 units from the boss, out of nova range. A human who fights close with nova will
  out-damage the measured numbers. Revisit `bigTargetMul.nova`/`burn` with a close-range check.
- **Relic and pact balance** is unmeasured until bots choose them.

## Rules

- Never meet a target by removing, hiding, shrinking or making rare the feature it measures. A
  failing target is an acceptable outcome; a bent game is not.
- Tune on held-out seeds (`--seed-start 101`, 16–20 seeds per round); verify on seeds 1–20, and
  1–40 when results sit near target edges. Fewer seeds per round fitted noise more than once.
- Changes that should not move balance get an identity check: a 3-seed reference, then
  `--compare` must print `identical: yes`. New randomness that bots don't use comes from a separate
  seeded `Rng`.
- Process notes for running tuning through dsh are in `AGENTS.md` ("Balance workflow").
