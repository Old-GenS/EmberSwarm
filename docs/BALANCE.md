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
  `orbit-chain`, `nova-burn`, `splinter-pyre`, `stats`, `lance-bell`, `bolt-sunfall`.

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
| `xpBase` / `xpLinear` / `xpPow` | 5 / 2.2 / 1.25 | 3–6 / 1.5–4 / 1.2–1.6 | XP to next level: `round(xpBase + (L−1)·xpLinear + (L−1)^xpPow)` |
| `magnet` | 110 | 70–110 | starting pickup radius (world units) |
| `ownedWeight` | 3 | 1–4 | how much more often owned upgrades are offered (unowned weigh 1) |
| `rateMul` | 0.6 | 0.6–1.0 | spawn rate in the phases from 3:00 to 9:30 |
| `hpMulScale` | 0.6 | 0.6–1.0 | enemy health growth from 3:00 on |
| `bossHp` | 6000 | 2500–6000 | Molten Warden health |
| `paleStagHp` | 7700 | 2500–10000 | Pale Stag health |
| `heraldHp` | 6500 | 3000–10000 | Winter's Herald health |
| `thicketSlow` | 0.55 | 0.4–0.75 | movement multiplier inside a Whisperwood thicket |
| `iceSpeedMul` | 1.4 | 1.1–1.4 | movement multiplier on Frostveil black ice (player and enemies) |
| `vent.playerDamage` | 14 | 8–24 | damage an Ashen lava-vent eruption deals to the player |
| `vent.enemyDamage` | 45 | 20–80 | damage a vent eruption deals to each enemy standing on it |
| `enemyDamageMul` | 0.8 | 0.7–1.0 | all damage the player takes |
| `lanceLength` | 360 | 280–440 | Ember Lance thrust reach in world units before the range upgrade |
| `lanceDamage` | 22 | 16–34 | Ember Lance base damage per thrust |
| `pyromancer.heatPerKill` | 0.5 | 0.5–2 | Kindling Heat added per kill at level 1 |
| `pyromancer.heatLevelScale` | 0.02 | 0–0.06 | heat per kill × (1 + level × this) |
| `pyromancer.blazeTime` | 3 | 3–6 | seconds of Blaze at full heat (s) |
| `pyromancer.blazeCooldownMul` | 0.85 | 0.6–0.85 | weapon cooldown-timer multiplier during Blaze |
| `pyromancer.brandBonus` | 0.05 / 0.1 / 0.15 | 0.05–0.4 each, increasing | extra damage taken by branded foes per Cinder Brand rank |
| `bigTargetMul.*` | bolt 0.5, shard 1.5, orbit 2, slash 0.5, shade 1.0, nova 0.5, explosion 2.0, burn 0.5, lance 2, meteor 1.2, thorns 2.0, cleave 0.5, ward 0.5, wrath 2.0, charge 1, vent 0.5 | 0.5–2.0 each | damage against the **boss only**, per damage source |
| `shrine.fury` | 1.3 | 1.15–1.3 | Fury shrine damage multiplier |
| `shrine.haste` | 0.75 | 0.75–0.88 | Haste shrine cooldown multiplier (lower is faster) |
| `shrine.swift` | 1.25 | 1.1–1.25 | Swift shrine speed multiplier |
| `shrine.buffTime` | 30 | 15–30 | shrine buff duration (s) |
| `shadowblade.speed` | 150 | 150–170 | Shadowblade movement speed |
| `shadowblade.armour` | 0 | 0–1 (integer) | Shadowblade armour points |
| `shadowblade.arcDamage` | 14 | 14–26 | Shade Arc base damage |
| `shadowblade.arcRadius` | 95 | 95–125 | Shade Arc base radius (rank 5 keeps +25) |
| `shadowblade.dashCutDamage` | 20 | 20–45 | Umbral Step dash cut damage |
| `shadowblade.healPerKill` | 0.5 | 0.5–2 | health restored per slash kill |
| `shadowblade.healCapPerSec` | 2 | 2–8 | most slash-kill healing per second |
| `shadowblade.dashCutLevelScale` | 0.005 | 0–0.06 | Umbral Step dash cut damage × (1 + level × this) |
| `shadowblade.afterimageDamage` | 18 | 10–30 | Afterimage shade cut damage before the global multiplier |
| `shadowblade.crescentDamage` | 12 | 6–20 | Crescent wave base damage before rank and global multipliers |
| `shadowblade.eclipseMul` | 1.6 | 1.2–2.0 | Cinder Orbit damage multiplier while Eclipse is owned |
| `shadowblade.maxHp` | 115 | 100–130 | Shadowblade starting max health |
| `warden.speed` | 120 | 110–135 | Warden movement speed |
| `warden.maxHp` | 165 | 150–220 | Warden starting max health |
| `warden.armour` | 2 | 1–3 (integer) | Warden armour points |
| `warden.cleaveDamage` | 26 | 18–40 | Sunsteel Cleave base damage |
| `warden.cleaveRadius` | 115 | 95–140 | Sunsteel Cleave radius before the area boon |
| `warden.cleaveCooldown` | 1.3 | 1.0–1.6 | Sunsteel Cleave cooldown (s) |
| `warden.wardDamage` | 8 | 5–14 | Sun Ward scorch damage per tick |
| `warden.wrathPerDamage` | 1.0 | 0.6–1.6 | Wrath gained per point of damage taken after armour |
| `warden.wrathDamage` | 90 | 40–90 | Wrath shockwave damage |
| `warden.chargeDamage` | 40 | 15–40 | Shield Charge contact damage |

Balance-relevant design constants (not knobs; changing them is a design decision): elite health
5× a regular enemy of its type (`ELITE_HP_MUL`), elites move at least 95 units/s
(`ELITE_MIN_SPEED`), the dash (110 units in 0.15 s, 0.25 s invulnerable, 2.5 s cooldown; the
Shadowblade holds two charges and refills one at a time), the
700 regular-enemy cap, pact burdens and boons (`src/content/pacts.ts`), relic boons and costs
(`src/content/relics.ts`), and every upgrade's rank table (`src/sim/upgrades.ts`; Funeral Pyre, Wheel of
Cinders, Cascading Ruin and Dawn Lance now require rank 1 of each prerequisite, lowered from 2
for the 2026-12-08 T8 pass).

## Current result

**Latest (2026-12-08, Frostveil).** The third realm, The Frostveil, adds black ice, five rime enemies
and the Winter's Herald (blizzard fan, ice spikes, frozen tomb, Long Night below half health). Two
16-seed tuning rounds on seeds 121–136 (Pyromancer) moved only `heraldHp` 7000 → 6500 and
`iceSpeedMul` 1.25 → 1.4. Verification on seeds 101–120: Pyromancer **8 of 11** (T5 120.5 s and
T11 64.0 s pass; win 50%), Shadowblade **7 of 11** (T5 95.8 s and T11 55.5 s pass; win 55%), Warden
**6 of 11** (T5 152.9 s passes, T11 28.0 s fails; win 70%). Against the Whisperwood's current
45% / 85% / 15% skilled win rates, only the Shadowblade is below his realm's rate; the Pyromancer
and Warden are above it. T5 passes on all three heroes; T11 misses on the Warden. Full tables below.

**Latest (2026-12-08, Shadowblade kit).** Afterimage (dash shade cuts), Crescent (travelling Shade
Arc wave) and Eclipse (violet, harder-hitting orbit blades) complete the kit; Umbral Step's cut now
scales with level, and the hero bans `long-fuse`, `splinter` and `dawn-lance`. Four held-out rounds on
seeds 101–116 ended at `dashCutLevelScale` 0.005 (0–0.06), with `afterimageDamage` 18,
`crescentDamage` 12 and `eclipseMul` 1.6 designed. dsh also lowered `maxHp` to 100; that was put
back to 115, the owner's playtest value. Seeds 1–20 with `maxHp` 115: **7 of 11** (T6 1.8×, T7
640.7, T8 20%, T9 23.0 fail; T2 75%, T3 60%, T5 131.3 s, T11 74.4 s pass).
dsh's realm comparison (seeds 101–120, measured with `maxHp` 100, so not the shipped build) read
Ashen 65%/60% and Whisperwood 90%/85% reach/win; unconfirmed, see the Whisperwood note under Open
findings. Pyromancer and Warden 3-seed compares print `identical: yes`.

**Latest (2026-12-08, Warden rework).** Sunsteel Cleave replaces Ember Aegis as the Warden's starting
weapon; Sun Ward and the Sun Bastion resonance join the kit, and his ban list is `ember-lance`,
`dawn-lance`, `long-fuse`. The dsh tuning rounds chased T5/T11 into the knob extremes (`cleaveDamage`
40 at a 1.0 s cooldown, `wardDamage` 14), which made the danger bot win 90% on seeds 1–20 (5 of 11).
Those were reset to the designed values: `warden.speed` 120, `cleaveDamage` 26, `cleaveRadius` 115,
`cleaveCooldown` 1.3, `wardDamage` 8, `bigTargetMul.cleave` 0.5, `ward` 0.5, `thorns` 0.75.

Seeds 1–20, Warden **7 of 11**: T2 40%, T6 3.7×, T9 23.0 fail; T3 35%, T5 179.3 s, T11 48.5 s pass.
Boss medians come mostly from the cleave (65% of boss damage on `cleave-ward`). Same seeds 101–120,
skilled reach/win: Ashen 65%/45%, Whisperwood 20%/20%, so realm 2 stays harder; the Whisperwood's
T11 is 30.7 s (the known short Pale Stag fight). Pyromancer and Shadowblade 3-seed compares print
`identical: yes`.

**Latest (2026-12-07, Pyromancer kit + fixes).** The kit adds Kindling Heat/Blaze, Seeking
Embers, Cinder Brand, Sunfall and hero bans. The dsh run measured `bolt-sunfall` killing the boss in
26–27 s; two causes were found and fixed afterwards: (1) Seeking Embers steered a piercing bolt back
at the foe it had just hit, so it looped through the boss; homing now skips the last-hit foe and the
boss (median boss kill on seeds 1–6: 20.7 s → 49.2 s); (2) the path's core counted the starting
Ember Bolt rank, so the focused danger bot committed to it in every run; the core now leaves Ember
Bolt out. Knobs stay where dsh left them (`heatPerKill` 0.5, `heatLevelScale` 0.02, `blazeTime` 3,
`blazeCooldownMul` 0.85, `brandBonus` 0.05/0.1/0.15); they were pushed to the slow end while the
homing bug inflated the path and can be raised again in the next Pyromancer/Whisperwood pass.

Seeds 1–20, Pyromancer **8 of 11** (before the kit: 9 of 11): T2 35%, T6 2.8×, T8 40% fail; T3 35%,
T5 127.7 s, T9 22.0, T11 45.5 s pass. Boss medians: orbit-chain 127.7 s, nova-burn 124.6 s,
splinter-pyre 102.8 s, stats 74.9 s, lance-bell 100.3 s, bolt-sunfall 45.5 s.

Realm comparison on the same seeds 101–120, skilled bot reach/win: before the kit Ashen 60%/60%,
Whisperwood 30%/30%; after the kit Ashen 50%/40%, Whisperwood 55%/55% (Whisperwood 101–120: 7 of 11;
T6 2.6×, T9 24.0, T11 32.8 s fail). These 20-seed bot comparisons are too noisy to call
the Whisperwood easier; see Open findings. Shadowblade and Warden 3-seed compares print `identical: yes`.

**Latest (2026-12-07, Ember Lance thrust).** Held-out 101–116: Pyromancer 8 of 11 (T3 69%, T6 1.6×,
T8 44% fail; lance-bell boss 93.3 s). Seeds 1–20: Pyromancer 9 of 11 (T2 45%, T8 45% fail; unchanged
count and fails) and Shadowblade 9 of 11 (T8 25%, T9 23.0 fail; was 8 of 11). Whisperwood 101–120
Pyromancer 7 of 11, reach/win 30%/30% (unchanged, still harder than the Ashen Reach's 45%/45%). The
new knobs are `lanceLength` 360 and `lanceDamage` 22; nothing else moved. Details in History.

Held-out seeds 101–120, both heroes (2026-12-04, tuning pass after blocker formations). The full
per-round log is in `.handoff/report.md`.

**Pyromancer: 10 of 11.**

| T1 | T2 | T3 | T4 | T5 | T6 | T7 | T8 | T9 | T10 | T11 |
|---|---|---|---|---|---|---|---|---|---|---|
| 57.0 s ✓ | 65% ✓ | 65% ✗ | 227.1 s ✓ | 134.7 s ✓ | 1.4× ✓ | 179.9 ✓ | 55% ✓ | 22.0 ✓ | 37.0 ✓ | 94.1 s ✓ |

God-mode boss-kill medians: orbit-chain 94.1 s, nova-burn 106.4 s, splinter-pyre 134.7 s, stats 95.9 s,
lance-bell 116.2 s. The XP curve and `enemyDamageMul` brought T2/T9 into range and left T3 just over
its 60% ceiling.

**Shadowblade: 9 of 11.**

| T1 | T2 | T3 | T4 | T5 | T6 | T7 | T8 | T9 | T10 | T11 |
|---|---|---|---|---|---|---|---|---|---|---|
| 72.9 s ✓ | 55% ✓ | 50% ✓ | 265.1 s ✓ | 91.8 s ✓ | 1.4× ✓ | 574.8 ✓ | 20% ✗ | 23.0 ✗ | 38.0 ✓ | 65.3 s ✓ |

God-mode boss-kill medians: arc-nova 91.8 s, arc-orbit 83.9 s, stats 65.3 s (14 of 20 runs killed the
boss; missing runs count as non-kills in the median). Lowering speed to 150 and armour to 0 fixed his
over-safe T2/T3 and T11; T7 is close to its 600 ceiling. T8 is bottlenecked by arc-orbit's
Wheel of Cinders (offered by 6:00 in 4 of 20 seeds; arc-nova's Funeral Pyre made it in 15 of 20).
T9 remains one level over.

**Not measured by the default matrix:** relics (bots take the chest's level-up unless `--relics` is passed) and pacts (bots play without pacts unless `--pacts` is passed); see [Relics and pacts](#relics-and-pacts).

### Verification on seeds 1–20 (2026-12-04, after the tuning pass)

| Hero | Before (seeds 1–20) | After | Fails after |
|---|---|---|---|
| Pyromancer | 9 of 11 (T3 70%, T9 25.0) | **9 of 11** | T2 45% (skilled bot reaches the boss; 50–80%), T8 45% |
| Shadowblade | 6 of 11 (T2/T3 100%, T8 45%, T9 27.0, T11 43.0 s) | **8 of 11** | T6 1.8×, T7 663.6 (minute-9 swarm on one path), T8 20% |

17 of 22 against 15 of 22 before, so the pass was applied. The Shadowblade's skilled bot now wins 55%
(was 100%); the Pyromancer's reach rate sits just under its band. Both level at 22.0 by 6:00.

### Design fix before shipping (2026-12-06, seeds 101–120)

The first table below came from a Whisperwood mix that put too many shooters and bombers in early
and gave the Ashen charger/crawler/clot share to 1-XP Spore Motes, so builds were weaker (same kills,
about three levels behind at 5:00). Fixes, all design data (no tuning knob moved): the Whisperwood
mix now mirrors the Ashen danger shares column by column (brute→treant, caster→spitter,
bomber→bloater, charger→wolf, crawler/clot→mote), Grey Wolf XP 2 → 3, and the rooter fires every
8 s for 12 damage (was 6 s / 14).

| Hero | Before the fix | After |
|---|---|---|
| Pyromancer | 7 of 11 (reach/win 0%) | **7 of 11**: T2 30%, T6 1.8×, T9 25.0 fail; skilled win 30% |
| Shadowblade | 8 of 11 (reach 35%, win 25%) | **6 of 11**: T1 127.0 s, T6 1.8×, T8 25%, T9 25.0, T11 38.9 s fail; reach 65%, win 60% |

The forest is now winnable but still harder for the Pyromancer than the Ashen Reach; the
Shadowblade's Pale Stag fight is short (38.9 s against the 45 s floor). The owner wants realm 2 harder than realm 1 (2026-12-06), so its lower win rates are intended;
a later tuning pass should keep it harder, and only fix outliers such as the short Shadowblade Stag
fight.

## The Whisperwood (seeds 101–120, 2026-12-06)

First findings for realm 2, before any tuning. The Ashen Reach is unchanged: its 3-seed
Pyromancer and Shadowblade compares both print `identical: yes`. New knobs are `paleStagHp` 6000
and `thicketSlow` 0.55; no existing tuning value moved. The Whisperwood roster uses the existing
caster/bomber behaviours plus the new rooter, so these numbers include the new line hazards and
thicket slow.

**Pyromancer: 7 of 11.**

| T1 | T2 | T3 | T4 | T5 | T6 | T7 | T8 | T9 | T10 | T11 |
|---|---|---|---|---|---|---|---|---|---|---|
| 73.9 s ✓ | 0% ✗ | 0% ✗ | 291.1 s ✓ | 96.0 s ✓ | 1.4× ✓ | 165.9 ✓ | 45% ✗ | 22.0 ✓ | 36.0 ✓ | 67.4 s ✓ |

God-mode boss-kill medians: orbit-chain 71.9 s, nova-burn 70.9 s, splinter-pyre 96.0 s, stats
72.7 s, lance-bell 67.4 s. The danger bot dies at a median 306.8 s and never reaches the boss:
contact and thornspitter shots dominate. This is a finding, not a target to fix by removing the
roster; the forest fights harder than the Ashen Reach before its first tuning pass.

**Shadowblade: 8 of 11.**

| T1 | T2 | T3 | T4 | T5 | T6 | T7 | T8 | T9 | T10 | T11 |
|---|---|---|---|---|---|---|---|---|---|---|
| 90.5 s ✓ | 35% ✗ | 25% ✗ | 294.6 s ✓ | 90.4 s ✓ | 1.4× ✓ | 535.5 ✓ | 20% ✗ | 24.0 ✗ | 37.5 ✓ | 63.6 s ✓ |

God-mode boss-kill medians: arc-nova 88.7 s, arc-orbit 90.4 s, stats 63.6 s. He reaches the boss in
35% of danger runs, wins 25%, and T7 (535.5) sits under its 600 ceiling; T8 and T9 are the same
offer-path and pacing misses as on the Ashen Reach.

## The Frostveil (seeds 101–120, 2026-12-08)

The third realm is unlocked by clearing the Whisperwood. Its phase table is the Whisperwood's with
rates ×1.1 and health ×1.15 from 3:00 on; the roster is rime imp, rime wolf, frost wraith (chilling
caster), ice golem (shatter on death), frost bomber and the Winter's Herald. Black ice speeds every
body on it but eases the player's turns, so the skilled bot treats it as a mild cost like a thicket.
The Herald has three telegraphed attacks and, below half health, Long Night (attack cooldowns ×0.75
and two frost wraiths join).

Two held-out rounds, Pyromancer on seeds 121–136, moved only the two new knobs:

| Round | `heraldHp` | `iceSpeedMul` | Pyro pass | T5 | T11 | Skilled win |
|---|---|---|---|---|---|---|
| designed | 7000 | 1.25 | 7 of 11 | 181.3 s ✗ | 59.4 s ✓ | 56% |
| final | 6500 | 1.4 | 7 of 11 | 144.4 s ✓ | 51.8 s ✓ | 63% |

The lower boss health brought T5 inside its range and kept T11 above its floor; the higher ice
multiplier did not pull the win rate below the Whisperwood's. No more rounds were added.

**Pyromancer: 8 of 11.**

| T1 | T2 | T3 | T4 | T5 | T6 | T7 | T8 | T9 | T10 | T11 |
|---|---|---|---|---|---|---|---|---|---|---|
| 56.2 s ✓ | 50% ✓ | 50% ✓ | 331.5 s ✓ | 120.5 s ✓ | 1.9× ✗ | 102.9 ✓ | 40% ✗ | 23.0 ✗ | 35.0 ✓ | 64.0 s ✓ |

God-mode boss-kill medians: orbit-chain 120.3 s, nova-burn 98.1 s, splinter-pyre 120.5 s, stats
70.8 s, lance-bell 110.8 s, bolt-sunfall 64.0 s. Skilled reach/win 50%/50%; the Whisperwood rates
measured on the current build are 45%, so the Frostveil is not harder for her on these seeds.

**Shadowblade: 7 of 11.**

| T1 | T2 | T3 | T4 | T5 | T6 | T7 | T8 | T9 | T10 | T11 |
|---|---|---|---|---|---|---|---|---|---|---|
| 122.5 s ✗ | 70% ✓ | 55% ✓ | 406.0 s ✓ | 95.8 s ✓ | 1.7× ✗ | 382.8 ✓ | 35% ✗ | 25.0 ✗ | 39.0 ✓ | 55.5 s ✓ |

God-mode boss-kill medians: arc-nova 83.8 s, arc-orbit 95.8 s, arc-eclipse 91.9 s, stats 55.5 s.
Skilled reach/win 70%/55%, below the Whisperwood's 85% win rate; T1, T6, T8 and T9 are the familiar
survival, path-spread and pacing misses.

**Warden: 6 of 11.**

| T1 | T2 | T3 | T4 | T5 | T6 | T7 | T8 | T9 | T10 | T11 |
|---|---|---|---|---|---|---|---|---|---|---|
| 97.1 s ✓ | 90% ✗ | 70% ✗ | 363.6 s ✓ | 152.9 s ✓ | 5.5× ✗ | 112.3 ✓ | 75% ✓ | 26.0 ✗ | 37.0 ✓ | 28.0 s ✗ |

God-mode boss-kill medians: cleave-ward 152.9 s, cleave-nova 121.3 s, stats 28.0 s. T5 passes but
the stats path kills the Herald in 28.0 s, below the 45 s floor; skilled reach/win 90%/70% is well
above the Whisperwood's 15%. The realm is easier for the Warden's bot on these seeds, not harder.

**Finding.** The Frostveil's higher spawn rate and health give the bots more XP, so their builds
come together faster; that outweighs the extra danger for the Pyromancer and Warden. The Herald's
long telegraphs are also dodgeable, and his fight is a single target with no fast adds until half
health. A failing target is an acceptable outcome; the design is not bent to meet a number.

## Relics and pacts

Opt-in measurement added for issue #28 (same 20 seeds per hero, 101–120, Ashen Reach, skilled bot, focused picks, god off). `--relics` has the bot take a named relic whenever a chest offers it and the level-up otherwise; `--pacts` swears one pact for the whole run. The baseline is today's behaviour (chest level-up, no pact). Offer % is the share of runs whose chests offered that relic; end is the median run end time. These are findings; no relic or pact was changed.

### Pyromancer

| Relic | Offered | End p50 | Boss reach | Win |
|---|---|---|---|---|
| Glass Ember | 35% | 621.7 s | 50% | 45% |
| Ashen Pact | 25% | 637.3 s | 50% | 40% |
| Hollow Crown | 15% | 510.9 s | 45% | 45% |
| Wick of Haste | 20% | 637.3 s | 50% | 40% |
| Cinder Heart | 20% | 637.7 s | 50% | 45% |
| Grave Lantern | 25% | 647.5 s | 50% | 40% |
| Martyr's Bell | 30% | 482.9 s | 40% | 35% |
| Molten Shell | 30% | 668.7 s | 55% | 50% |
| Thorned Crown | 20% | 611.0 s | 50% | 40% |
| Ember Tithe | 35% | 493.8 s | 45% | 40% |
| Baseline (no relic / no pact) | — | 637.3 s | 50% | 40% |

| Pact | End p50 | Boss reach | Win |
|---|---|---|---|
| Pact of Embers | 647.8 s | 50% | 50% |
| Pact of Haste | 362.5 s | 35% | 35% |
| Pact of Teeth | 647.5 s | 50% | 45% |
| Pact of the Horde | 663.5 s | 85% | 85% |
| Pact of Ash | 662.6 s | 75% | 70% |
| Baseline (no relic / no pact) | 637.3 s | 50% | 40% |

### Shadowblade

| Relic | Offered | End p50 | Boss reach | Win |
|---|---|---|---|---|
| Glass Ember | 35% | 688.5 s | 70% | 65% |
| Ashen Pact | 50% | 690.4 s | 75% | 65% |
| Hollow Crown | 30% | 691.9 s | 65% | 60% |
| Wick of Haste | 20% | 684.2 s | 70% | 65% |
| Cinder Heart | 25% | 703.4 s | 65% | 60% |
| Grave Lantern | 30% | 669.3 s | 75% | 75% |
| Martyr's Bell | 45% | 661.2 s | 55% | 55% |
| Molten Shell | 35% | 736.9 s | 80% | 65% |
| Thorned Crown | 25% | 701.1 s | 70% | 60% |
| Ember Tithe | 50% | 691.9 s | 75% | 65% |
| Baseline (no relic / no pact) | — | 688.5 s | 70% | 65% |

| Pact | End p50 | Boss reach | Win |
|---|---|---|---|
| Pact of Embers | 672.2 s | 65% | 50% |
| Pact of Haste | 680.3 s | 70% | 70% |
| Pact of Teeth | 706.5 s | 85% | 80% |
| Pact of the Horde | 702.0 s | 100% | 90% |
| Pact of Ash | 673.2 s | 75% | 70% |
| Baseline (no relic / no pact) | 688.5 s | 70% | 65% |

### Warden

| Relic | Offered | End p50 | Boss reach | Win |
|---|---|---|---|---|
| Glass Ember | 50% | 669.9 s | 60% | 45% |
| Ashen Pact | 45% | 518.4 s | 45% | 35% |
| Hollow Crown | 20% | 688.0 s | 60% | 35% |
| Wick of Haste | 35% | 688.5 s | 70% | 45% |
| Cinder Heart | 25% | 702.8 s | 70% | 45% |
| Grave Lantern | 30% | 682.1 s | 65% | 50% |
| Martyr's Bell | 40% | 682.1 s | 60% | 40% |
| Molten Shell | 40% | 682.1 s | 55% | 35% |
| Thorned Crown | 35% | 607.6 s | 55% | 35% |
| Ember Tithe | 65% | 584.0 s | 45% | 40% |
| Baseline (no relic / no pact) | — | 700.6 s | 65% | 45% |

| Pact | End p50 | Boss reach | Win |
|---|---|---|---|
| Pact of Embers | 501.8 s | 30% | 30% |
| Pact of Haste | 452.2 s | 20% | 20% |
| Pact of Teeth | 714.2 s | 60% | 40% |
| Pact of the Horde | 671.2 s | 60% | 55% |
| Pact of Ash | 682.8 s | 85% | 80% |
| Baseline (no relic / no pact) | 700.6 s | 65% | 45% |

**Finding:** Pact of the Horde (Pyromancer win +45 points over baseline) and Pact of Ash (Pyromancer +30, Warden +35) differ by more than 25 points; no relic does. The Horde is a large positive on the Pyromancer but only +10 on the Warden and exactly +25 on the Shadowblade; Ash is positive on two heroes. These are unmodified observations, not tuning.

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
| 2026-12-04 | (working tree) | Tuning pass: exposed `TUNING.shrine` and `shadowblade.speed`/`armour` (values unchanged, both 3-seed compares `identical: yes`), then `xpBase` 3→5, `xpLinear` 1.55→2.2, `xpPow` 1.2→1.25, `enemyDamageMul` 0.7→0.8, Shadowblade speed 170→150 and armour 1→0; shrine values and all other knobs unchanged | Held-out 101–120: Pyro **10 of 11** (T3 65% fail; T5 134.7 s, T6 1.4×, T8 55%, T9 22.0, T11 94.1 s); SB **9 of 11** (T8 20%, T9 23.0 fail; T2 55%, T3 50%, T5 91.8 s, T6 1.4×, T7 574.8, T11 65.3 s). Five further rounds tried steeper XP, `ownedWeight` 2/4 and more damage: all lost more passing targets than they fixed (details in `.handoff/report.md`) |
| 2026-12-04 | (working tree) | Shadowblade double dash: two dash charges, one refills at a time on the normal cooldown (1.5 s for him); every dash keeps the same distance, invulnerability, trail and Umbral Step cut. Pyromancer keeps one charge and its 3-seed compare prints `identical: yes`. No tuning | Held-out 101–120 Shadowblade: **7 of 11** (T6 1.5×, T8 25%, T9 23.0 fail; T1 72.9 s, T2 70%, T3 60%, T4 265.1 s, T5 102.0 s, T7 595.4, T10 38.5, T11 66.1 s) |
| 2026-12-05 | (playtest) | Owner found the Shadowblade too hard after the tuning pass and double dash: `shadowblade.maxHp` 100 → 115 (range 100–130) | Seeds 1–20 Shadowblade: 8 of 11 (T2 80% and T3 60%, both at the top of their bands; T6 1.6×, T8 25%, T9 23.0 fail). Pyromancer unchanged |
| 2026-12-07 | (working tree) | Ember Lance becomes a thrust: a fixed-origin beam extends in 0.15 s, holds to 0.35 s, fades in place and hits each enemy at most once per thrust (no travelling projectile). New knobs `lanceLength` 360 (allowed 280–440) and `lanceDamage` 22 (allowed 16–34); no other knob, target or range changed. The bleed vignette and heartbeat are UI/audio only | Held-out 101–116: Pyro **8 of 11** (T3 69%, T6 1.6×, T8 44% fail; lance-bell boss 93.3 s vs 116.2 s with the old projectile on the same seeds). Seeds 1–20: Pyro **9 of 11** (T2 45%, T8 45%; same count and fails as before), SB **9 of 11** (T8 25%, T9 23.0; was 8 of 11). Whisperwood 101–120 Pyro **7 of 11**, reach/win 30%/30% (unchanged; still harder than Ashen 45%/45%) |

| 2026-12-07 | (working tree) | Pyromancer kit: Kindling Heat/Blaze passive, Seeking Embers and Cinder Brand modifiers, Sunfall resonance, `bannedUpgrades`, heat bar/Blaze glow/brand marks, blaze SFX, `bolt-sunfall` bot path and balance build. New knobs only: `pyromancer.heatPerKill` 0.5 (0.5–2), `heatLevelScale` 0.02 (0–0.06), `blazeTime` 3 (3–6), `blazeCooldownMul` 0.85 (0.6–0.85), `brandBonus` 0.05/0.1/0.15 (0.05–0.4 each, increasing). Everything else frozen. Shadowblade and Warden 3-seed compares `identical: yes` | Held-out 101–116: Pyro **7 of 11** (was 8; T3 63%, T6 5.2×, T8 44%, T11 27.0 s fail; T2 63% passes, T9 22.0). `bolt-sunfall` boss 27.0 s vs 100.4–141.0 s for the other paths. Seeds 1–20: **7 of 11** (was 9; T3 65%, T6 4.9×, T8 40%, T11 26.2 s). Whisperwood 101–120: **7 of 11**, reach/win 75%/75% (was 30%/30%; now above Ashen 65%/65%, so not harder). Four rounds exhausted the allowed heat/brand range; the spread is the mandated `bolt-sunfall` build, not a knob |
| 2026-12-07 | (working tree) | Pyromancer kit fixes: Seeking Embers skips the last-hit foe and the boss; `bolt-sunfall` core leaves out the starting Ember Bolt. No knob changes | Seeds 1–20 Pyro **8 of 11** (T2 35%, T6 2.8×, T8 40% fail; T11 45.5 s passes). Same seeds 101–120 reach/win: Ashen 50%/40%, Whisperwood 55%/55% (before the kit 60%/60% and 30%/30%) |
| 2026-12-08 | (working tree) | Shadowblade kit: level-scaling Umbral Step cut, Afterimage, Crescent, Eclipse, bans `long-fuse`/`splinter`/`dawn-lance`, `arc-eclipse` bot path and one more balance build. New knobs `dashCutLevelScale` 0.005 (0–0.06), `afterimageDamage` 18 (10–30), `crescentDamage` 12 (6–20), `eclipseMul` 1.6 (1.2–2.0); `bigTargetMul.shade` 0.5 (0.5–2.0); `maxHp` 115→100 (100–130). Four held-out rounds (101–116): designed 7 of 11 (T11 31.1 fail), then 8 of 11 at scale 0 (T3 69), 7 of 11 at 0.01 (T11 43.7), final 8 of 11 at 0.005/maxHp 100 (T3 63, T6 1.9×, T8 19%, T9 24.0). Seeds 1–20 **7 of 11**; 101–120 reach/win Ashen 65%/60%, Whisperwood 90%/85% |
| 2026-12-08 | (working tree) | Shadowblade `maxHp` restored 100 → 115 (owner's playtest value; dsh had lowered it while tuning) | Seeds 1–20 Shadowblade **7 of 11** (T2 75%, T3 60%, T5 131.3 s, T11 74.4 s pass; T6 1.8×, T7 640.7, T8 20%, T9 23.0 fail) |
| 2026-12-08 | (working tree) | #27 build spread and resonance timing (dsh, 3 held-out rounds; the VM timed out before its report, so results were re-measured here): `bigTargetMul` shard 1→1.5, shade 0.5→1.0, explosion 1→2.0, meteor 2→1.2, thorns 0.75→2.0, wrath 1→2.0; Funeral Pyre, Wheel of Cinders, Cascading Ruin and Dawn Lance need rank 1 of each part (was 2). dsh also lowered `ownedWeight` 3→2; that dropped the Warden to 6 of 11 and broke the Frostveil god-mode run, so it stays at 3 | Seeds 1–20: Pyro **9 of 11** (was 8; T2 40%, T6 2.2× fail; T8 55% passes), SB **9 of 11** (was 7; T7 633.1, T9 23.0 fail; T6 1.2×, T8 50% pass), Warden **8 of 11** (was 7; T2 40%, T6 2.9×, T9 23.0 fail; T8 85% passes). 97 mechanics lines ok |
| 2026-12-08 | (working tree) | Realm ladder: `npm run balance -- --ladder` (skilled bot, 40 seeds, every hero × realm; bands Ashen 40–60%, Whisperwood 25–45%, Frostveil 15–35% win, stepping down). Whisperwood from 3:00: `whisperwood.rateMul` 1.2, `hpMul` 1.3; the Frostveil now builds on the Whisperwood with `frostveil.rateMul` 1.15, `hpMul` 1.2 | Seeds 101–140 win: Pyro 48% / 35% / 15% (passes); Shadowblade 58% / 58% / 25% (Whisperwood not harder for him); Warden 35% / 5% / 8% (too weak in every realm). Ladder FAIL on two heroes; the Frostveil is now the hardest realm for every hero |
| 2026-12-08 | (working tree) | Ladder fixes: Whisperwood spore mote hp 9→14 and grey wolf 15→20, root-burst telegraph 1.0→1.3 s; Frostveil ice golems raise root bursts (and still shatter); Shadowblade `afterimageDamage` 18→14, `crescentDamage` 12→9; Warden `armour` 2→3, `maxHp` 165→170, `cleaveDamage` 26→32 | Seeds 101–140 win (Ashen / Whisperwood / Frostveil): Pyro 48 / 25 / 15 (passes); Shadowblade 60 / 43 / 13 (steps down; Frostveil 2 points under its band); Warden 55 / 18 / 28 (Ashen in band; the Whisperwood is still harder for him than the Frostveil: his Sun Ward blocks the Frostveil's shots, while root bursts and contact swarms in the Whisperwood get through) |
| 2026-12-08 | (working tree) | Warden Bulwark braces against ground hazards (root bursts, boss circles): half damage. A Shield Charge hazard-immunity window was tried first and changed nothing (his single charge is rarely ready), so it was removed. `cleaveDamage` 32→30 (31 and 32 also measured) | Warden seeds 101–140 win (Ashen / Whisperwood / Frostveil): 52 / 30 / 30, all inside their bands; Whisperwood and Frostveil tie (within 40-seed noise). At cleave 32: 62 / 35 / 30; at 31: 67 / 30 / 28 |


## Open findings

- **Whisperwood difficulty after the hero kits is unconfirmed.** 20-seed bot runs suggested it got
  easier for the Pyromancer and Shadowblade (and harder for the Warden), but those numbers swing by
  about ±20 points from luck and the bot's build choice, and some mixed game versions. The owner's
  playtests find the Whisperwood harder; no change was made (2026-12-08). The fast Pale Stag kills
  (T11 26–38 s on some build paths) are the clearer finding.

  Clean measurement (commit `e1d80a2`, seeds 101–140, skilled bot, focused picks, reach/win):

  | Hero | Ashen Reach | Whisperwood |
  |---|---|---|
  | Pyromancer | 50% / 45% | 45% / 45% |
  | Shadowblade | 75% / 65% | 88% / 85% |
  | Warden | 55% / 40% | 20% / 15% |

  The realm is not uniformly easier: about even for the Pyromancer, easier for the Shadowblade,
  much harder for the Warden. Realm difficulty is left as is (owner playtests); the Shadowblade's
  Whisperwood edge and the Warden's Whisperwood struggle are hero findings, not realm ones.
- **T3 is the Pyromancer's remaining miss** (65% against a 30–60% range) and **T9 the Shadowblade's**
  (23.0 against 15–22); the Shadowblade also misses T8 (20%). The old shared T9/T3 overshoot is gone.
- **T8's arc-orbit bottleneck is the offer path, not the shrine or XP.** Wheel of Cinders needs
  Cinder Orbit 2 and Forked Flame 2, but the fixed path priority ranks Shade Arc (max 5) first, so the
  bot often spends its 6:00 offers on Shade Arc. Wheel was offered by 6:00 in 4 of 20 seeds while
  arc-nova's Funeral Pyre made it in 15 of 20. Raising `ownedWeight` (more Shade Arc repeats) made
  this worse; lowering it to 2 lost too much build power elsewhere.
- **XP is the only shared pacing lever and it trades T9 against T5/T6/T7/T8.** A modest bump
  (`xpLinear` 2.2→2.3) fixed T9 for both heroes on 16 seeds but flipped T6 to 1.7–1.9× and T3 for the
  Shadowblade; steeper curves (5/2.4/1.3, 6/2.7/1.2) also pushed his T7 past 600 and T5 past 180.
  There is no shared curve that fixes T9 without giving back a different target.
- **Shadowblade's survival package now sits in range** (T2 55%, T3 50%) after speed 150 / armour 0.
  T7 is close to its 600 ceiling (574.8), so any future XP or swarm change must re-check T7 first.
- **The danger bots run from elites,** so they kill them late and rarely pick up chests; check
  features that need engagement with a targeted simulation (as done for elites on 2026-11-30).
- **Close-range big-target is now measured.** The old `nova`/`burn` 2.0 values were tuned with the
  Pyromancer 200–330 units from the boss. Lowering `nova`, `burn`, `explosion` and `slash` and raising
  `orbit` gives the melee bot a real boss fight without slowing the Pyromancer's paths past T5/T6.
  `bigTargetMul` still trades off across Pyro's splinter/nova paths, so re-check both heroes together.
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
| 2026-12-06 | (working tree) | M5 The Whisperwood: realm entry and `unlockedBy` Ashen, five-enemy roster and rooter, Pale Stag (rush/stampede/grace), circle/cone/line hazards, realm object weights and thorn thickets, Whisperwood landmarks/districts, per-realm phase table and scheduled counterparts, `whisper` music, bot line/thicket awareness, five mechanics checks. New knobs only: `paleStagHp` 6000, `thicketSlow` 0.55; every existing tuning value unchanged | Ashen Reach 3-seed compares `identical: yes` for both heroes. Whisperwood seeds 101–120: Pyro **7 of 11** (T2/T3 0%, T8 45%; T5 96.0 s, T6 1.4×, T7 165.9, T11 67.4 s); SB **8 of 11** (T2 35%, T3 25%, T8 20%, T9 24.0; T5 90.4 s, T6 1.4×, T7 535.5, T11 63.6 s). No tuning applied |
| 2026-12-07 | (working tree) | Third hero, the Warden: tank def, Ember Aegis weapon, Bulwark passive (Wrath shockwave, Shield Charge), `thornguard`/`iron-wrath`, Warden bot paths, aura/Wrath UI and wrath SFX. Final knobs after five held-out rounds: `warden.speed` 135, `maxHp` 165, `armour` 2, `aegisDamage` 9, `aegisRadius` 100, `wrathPerDamage` 1.0, `wrathDamage` 90, `chargeDamage` 40; `bigTargetMul` aegis 0.75, wrath 1, charge 1. Pyromancer and Shadowblade 3-seed compares `identical: yes` | Held-out 101–116: Warden **8 of 11** (T6 2.3×, T8 31%, T9 23.0 fail; T1 114.3 s, T2 63%, T3 50%, T5 107.7 s, T7 536.6, T11 46.1 s). Seeds 1–20: **5 of 11** (T2 50%, T3 35%, T4 367.7 s, T10 37.5 pass; T1 126.3 s, T5 ∞, T6 ∞, T7 604.6, T8 30%, T9 23.0, T11 35.4 s fail). Whisperwood 101–120: **5 of 11**, reach/win 45%/40% |
| 2026-12-08 | (working tree) | Warden rework: Sunsteel Cleave (starting weapon, 180° heavy sweep, rank-5 360° overhead slam) replaces Ember Aegis; Sun Ward (shot-blocking/scorching band, rank-3 reflection) and Sun Bastion resonance added; `thornguard` damage source renamed `thorns`; Warden bans `ember-lance`/`dawn-lance`/`long-fuse`; `cleave-ward`/`cleave-nova` bot paths. Five held-out rounds; final knobs `warden.speed` 110, `cleaveDamage` 40, `cleaveRadius` 115, `cleaveCooldown` 1.0, `wardDamage` 14, `bigTargetMul.cleave` 0.5, `ward` 2.0, `thorns` 0.75; other Warden knobs unchanged. Pyromancer and Shadowblade 3-seed compares `identical: yes` | Held-out 101–116: **7 of 11** (T3 69%, T6 2.9×, T9 23.0, T11 41.9 s fail; T5 121.0 s). Seeds 1–20: **5 of 11** (T1 124.4 s, T2 95%, T3 90%, T6 3.9×, T9 24.0, T11 27.4 s fail; T5 106.7 s). Whisperwood 101–120: **7 of 11**, reach/win 60%/55% (T1 128.2 s, T6 3.4×, T9 26.0, T11 26.4 s fail; T5 90.6 s). T11 remains below 45 s; T5 passes |
| 2026-12-08 | (working tree) | Warden knobs reset from the dsh extremes to the designed values: `speed` 120, `cleaveDamage` 26, `cleaveCooldown` 1.3, `wardDamage` 8, `bigTargetMul.ward` 0.5 | Seeds 1–20 Warden **7 of 11** (T2 40%, T6 3.7×, T9 23.0 fail; T5 179.3 s and T11 48.5 s pass; skilled win 35%). Same seeds 101–120 reach/win: Ashen 65%/45%, Whisperwood 20%/20% |
| 2026-12-08 | (working tree) | Pale Stag fight length (#26): `paleStagHp` 6000 → 7700, allowed range extended 2500–8000 → 2500–10000. Held-out seeds 121–136 (16 seeds, Whisperwood) tried 8800 (all T11 pass, Warden T5 196.7 s fails) then 7700, where all three heroes pass T5 and T11 (Pyro T5 115.6 s / T11 51.7 s; SB 79.0 / 45.8 s; Warden 179.8 / 51.9 s). Verification seeds 101–120: Pyro T5 103.1 s pass, T11 41.6 s fail; SB 91.4 s / 45.2 s pass; Warden 187.1 s / 37.3 s fail (no single HP can pass both T5 and T11 for the Warden on these seeds). Also #28: opt-in `--relics`/`--pacts` balance modes and the `relic-policy` mechanics check; no relic or pact changed. Ashen 3-seed references `identical: yes` for all three heroes | Held-out 121–136: all three heroes pass T5 and T11 at 7700. Seeds 101–120 Whisperwood: Pyro T5 pass / T11 fail, SB both pass, Warden both fail. Relic/pact tables above |
| 2026-12-08 | (working tree) | M6 The Frostveil (#29–#32): third realm and Whisperwood unlock, frost-statue/obelisk/crystal blockers and glacier/shrine-field districts, black ice (`iceSpeedMul`), rime imp / rime wolf / frost wraith (chill) / ice golem (shatter) / frost bomber, Winter's Herald (blizzard fan, ice spikes, frozen tomb, Long Night), frost phase table, `frost` music, shatter/chill SFX, bot ice cost, realm card and six mechanics checks. New knobs only: `heraldHp` 7000 → 6500 after two 16-seed rounds (121–136), `iceSpeedMul` 1.25 → 1.4 (allowed 1.1–1.4); every existing knob frozen. Ashen Reach and Whisperwood 3-seed compares `identical: yes` for all three heroes | Seeds 101–120 Frostveil: Pyro **8 of 11** (T5 120.5 s, T11 64.0 s, win 50%); SB **7 of 11** (T5 95.8 s, T11 55.5 s, win 55%); Warden **6 of 11** (T5 152.9 s, T11 28.0 s fail, win 70%). T5 passes on all three; T11 misses on the Warden; Pyro and Warden win rates are above the Whisperwood's 45%/15%, so the realm is not harder for their bots |
| 2026-12-08 | (working tree) | Unique realm map traps and shrines: per-realm shrine art (Ashen/Whisperwood/Frostveil), the Frostveil's black ice drawn as a baked glassy sheet instead of tinted thicket, Ashen lava vents (`vent.playerDamage` 14 (8–24), `vent.enemyDamage` 45 (20–80), `bigTargetMul.vent` 0.5), 160 larger/faster Frostveil snowflakes, and a `--realms` filter on the balance ladder. Whisperwood and Frostveil 3-seed compares print `identical: yes` for all three heroes | Ashen ladder, seeds 101–140, skilled bot: Pyromancer **48%**, Shadowblade **55%**, Warden **50%** win (all in the 40–60 band; before this change 48 / 60 / 52). Ladder PASS. No tuning applied |
