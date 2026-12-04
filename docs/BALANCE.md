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
| `bigTargetMul.*` | bolt 0.5, shard 1, orbit 2, slash 0.5, nova 0.5, explosion 1, burn 0.5, lance 2, meteor 2 | 0.5–2.0 each | damage against the **boss only**, per damage source |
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

Seeds 1–20, both heroes (2026-12-03, after blocker formations and reliquary removal). No knobs
changed; the feature was tuned only to the design values in `src/content/objects.ts`.

**Pyromancer: 9 of 11.**

| T1 | T2 | T3 | T4 | T5 | T6 | T7 | T8 | T9 | T10 | T11 |
|---|---|---|---|---|---|---|---|---|---|---|
| 66.9 s ✓ | 70% ✓ | 70% ✗ | 412.7 s ✓ | 105.4 s ✓ | 1.4× ✓ | 129.8 ✓ | 60% ✓ | 25.0 ✗ | 41.0 ✓ | 74.9 s ✓ |

God-mode boss-kill medians: orbit-chain 82.1 s, nova-burn 105.4 s, splinter-pyre 92.1 s, stats 74.9 s,
lance-bell 79.6 s. Removing the reliquary ember/heal/magnet rewards pulls the snowball back toward the
targets (T3 and T9 still overshoot). That is a finding from the feature, not a target to fix by
weakening it.

**Shadowblade: 6 of 11.**

| T1 | T2 | T3 | T4 | T5 | T6 | T7 | T8 | T9 | T10 | T11 |
|---|---|---|---|---|---|---|---|---|---|---|
| 88.9 s ✓ | 100% ✗ | 100% ✗ | 253.3 s ✓ | 59.6 s ✓ | 1.4× ✓ | 447.2 ✓ | 45% ✗ | 27.0 ✗ | 45.0 ✓ | 43.0 s ✗ |

God-mode boss-kill medians: arc-nova 45.3 s, arc-orbit 59.6 s, stats 43.0 s (19 of 20 runs killed the
boss; the missing run counts as a non-kill in the median). The Shadowblade still survives too well
(T2/T3) and levels too fast (T9), and the stats path sits just under T11's 45 s floor.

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
| 2026-12-01 | (working tree) | Close-range big-target pass: `nova` 2→0.5, `burn` 2→0.5, `explosion` 2→1, `slash` 1→0.5, `orbit` 1→2; only `bigTargetMul` changed | Held-out 101–120: Pyro 9 of 11 (T5/T6/T11 114.4 s / 1.4× / 79.6 s; T2 45% and T9 23 fail); SB 6 of 11 (T5/T6/T11 68.9 s / 1.2× / 58.9 s; T2/T3/T7/T8/T9 fail). Every other target held its previous pass/fail state on shared seeds |
| 2026-12-02 | (rejected) | Tuning pass for T8/T9/T6 (dsh, 8 held-out rounds; VM timed out in the final run): `xpLinear` 1.55→1.8, `lance` 2→1, `meteor` 2→1, `slash` 0.5→1.5; `ownedWeight` 4 tried, kept 3 | **Rejected.** Seeds 1–20: Pyro 9 of 11 (T6 1.6×, T3 65% fail; T8 55%, T9 22.0 now pass); SB 5 of 11 (was 9: T2 95%, T3 85%, T7 611, T8 10%, T9 22.5, T11 43.2 s fail). `slash` 1.5 overshoots the Shadowblade's boss kill, and one XP curve can't put both heroes in T9 with T8 intact. Next: tune `xpLinear` alone (1.7–1.8) with `slash` ≤ 0.75, or accept T8/T9 near their edges |
| 2026-12-03 | (working tree) | Map objects: hashed blockers/reliquaries/shrines (0.75 occupancy, 45/35/20 kind weights), reliquary ember/heal/magnet rewards, shrine 30 s fury/haste/swift buffs, blocker collision and cover; `aliveAvg` excludes object enemies. No `tuning.ts` knobs changed | Seeds 1–20: Pyro 5 of 11 (T2/T3 95%, T6 1.6×, T9 41.0, T10 63.0, T11 27.8 s; T7 24.8, T8 80%); SB 5 of 11 (T2/T3 100%, T8 40%, T9 35.0, T10 62.0, T11 14.5 s; T6 1.3×, T7 92.1). Object rewards make builds snowball much harder and are the next balance finding |
| 2026-12-03 | (working tree) | Blocker formations: 1–10 pieces per occupied cell (cluster, line with a gap, ring with entrances), kind weights 60/40 blocker/shrine, all reliquaries and their ember/heal/magnet rewards removed; Brimstone Bell meteor/impact readability is render-only. No `tuning.ts` knobs changed | Seeds 1–20: Pyro 9 of 11 (T3 70%, T9 level 25.0 fail; T5 105.4 s, T6 1.4×, T8 60%, T11 74.9 s); SB 6 of 11 (T2/T3 100%, T8 45%, T9 level 27.0, T11 43.0 s fail; T5 59.6 s, T6 1.4×, T7 447.2). Removing reliquary rewards pulled both heroes back toward the targets |

## Open findings

- **T9 is the remaining shared pacing miss** (Pyromancer 25.0, Shadowblade 27.0 against 15–22), and
  T3 overshoots for both (70% / 100%). The Shadowblade also misses T2, T8 and T11. Removing the
  reliquary rewards improved the Pyromancer's targets more than the Shadowblade's.
- **The danger bots run from elites,** so they kill them late and rarely pick up chests; check
  features that need engagement with a targeted simulation (as done for elites on 2026-11-30).
- **Shadowblade survives too well on the held-out set:** T2 85% and T3 80% against 50–80% / 30–60%.
  The close-range big-target pass fixed the boss (T5/T6/T11), so the remaining work is the melee
  survival package, not boss damage.
- **Close-range big-target is now measured.** The old `nova`/`burn` 2.0 values were tuned with the
  Pyromancer 200–330 units from the boss. Lowering `nova`, `burn`, `explosion` and `slash` and raising
  `orbit` gives the melee bot a real boss fight without slowing the Pyromancer's paths past T5/T6.
  `bigTargetMul` still trades off across Pyro's splinter/nova paths, so re-check both heroes together.
- **T8/T9 pull against each other across heroes (2026-12-02).** A steeper XP curve (`xpLinear` 1.8)
  fixed both for the Pyromancer but left the Shadowblade at level 22.5 with resonances offered by 6:00
  in only 10% of seeds. He levels faster (melee kills next to him, slash healing keeps him
  collecting), so a shared curve may need a per-hero answer or an accepted miss.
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

### Verification of the close-range big-target pass (2026-12-02, seeds 1–20)

Pyromancer **8 of 11** (T6 1.7×, T8 30%, T9 23.0 fail; same count as before, T6 was 1.5×).
Shadowblade **9 of 11** (was 7: T6 now 1.3×, T11 59.0 s; T8 30%, T9 23.5 fail).
