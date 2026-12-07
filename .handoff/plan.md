# Emberswarm: third hero, the Warden (tank)

## Goal

Add a third playable hero, **the Warden**, a tank who wades into the swarm instead of running from
it. Slow, heavily armoured, high health. He kills by standing in the crowd (a burning aura), gets
stronger from being hit (Wrath), and his single dash is a Shield Charge that knocks foes aside.
Follow how the Shadowblade was added (hero def, hero-only upgrades, tuning group, bot paths,
balance build paths, hero card, Build screen). Read `AGENTS.md` first (Balance workflow, Playtest
decisions) and `docs/BALANCE.md`.

The Pyromancer and the Shadowblade must play byte-identically to before.

## Files to touch

- `src/content/defs.ts` (`HEROES.warden`), `src/content/tuning.ts` (`warden` group, bigTargetMul keys)
- `src/sim/upgrades.ts` (Warden-only upgrades), `src/sim/weapons.ts` (Ember Aegis),
  `src/sim/world.ts` (Wrath, Shield Charge, thorns, damage sources, events)
- `src/sim/bot.ts` (Warden build paths and melee engagement)
- `tools/balance/targets.ts` (`buildsFor('warden')`)
- `src/render/renderer.ts` (aura, shockwave, charge visuals), `src/ui/hud.ts`, `src/style.css`,
  `index.html` (hero card, Wrath meter, Build screen rows)
- `src/audio/sfx-router.ts`, `sfx/emberswarm.sfx` (wrath, charge sounds)
- `public/assets/portraits/warden.jpg` (copy from `~/code/emberfall` is not available in the VM;
  see Step 1)
- `tools/mechanics-check.ts`, `docs/BALANCE.md`, `AGENTS.md`

## Steps

1. `npm ci`. The Warden sprite already exists (`public/assets/units/warden.webp`, in
   `manifest.json`). The portrait `public/assets/portraits/warden.jpg` is already committed in the
   repo by the time you run (check it exists; if missing, use `assets/units/warden.webp` as the
   portrait and say so in the report).
2. **Identity references first** (before any code change; append a line to
   `.handoff/progress.log` before each balance run):
   `npm run balance -- --seeds 3 --jobs 3 --out /tmp/ref-p.json` and
   `npm run balance -- --seeds 3 --jobs 3 --hero shadowblade --out /tmp/ref-s.json`.
3. **Tuning group** in `src/content/tuning.ts`, each with an `allowed range` comment like the
   `shadowblade` group:
   - `warden.speed: 120` (allowed range 110–135)
   - `warden.maxHp: 180` (allowed range 150–220)
   - `warden.armour: 2` (allowed range 1–3, integer)
   - `warden.aegisDamage: 9` (allowed range 6–14) — damage per pulse
   - `warden.aegisRadius: 80` (allowed range 70–100)
   - `warden.wrathPerDamage: 1.0` (allowed range 0.6–1.6) — Wrath gained per point of damage taken
     (after armour)
   - `warden.wrathDamage: 60` (allowed range 40–90) — shockwave damage
   - `warden.chargeDamage: 25` (allowed range 15–40)
   - `bigTargetMul` gains `aegis: 0.5`, `wrath: 1`, `charge: 0.5` (allowed range 0.5–2.0 each, as
     the existing comment says). Add `'aegis' | 'wrath' | 'charge'` to `DamageSource`.
4. **Hero def** (`HEROES.warden` in `defs.ts`): name `Warden`, title `The last wall of the
   reach`, portrait `assets/portraits/warden.jpg`, sprite `warden`, height 62, radius 14, speed /
   maxHp / armour from `TUNING.warden`, `startRanks: { 'ember-aegis': 1 }`, `passive: 'bulwark'`,
   `dashCharges: 1`, `offerWeights`: ranged/projectile upgrades lighter (`forked-flame`, `splinter`,
   `long-fuse`, `ember-lance`, `dawn-lance` 0.4; `ember-bolt` 0.5) and close-range ones heavier
   (`ash-nova`, `cinder-orbit`, `kindled-wounds`, `cinderfall`, `wide-ash`, `ember-heart` 1.5).
   No mount (he walks, with the existing idle bob).
5. **Ember Aegis** (weapon, `hero: 'warden'`, maxRank 5, in `upgrades.ts` + `weapons.ts`): every
   0.5 s, every enemy within `aegisRadius * stats.areaMul` of the player takes `aegisDamage *
   stats.damageMul` (source `'aegis'`) with a small push outward (`20 / emass`). Ranks:
   2 damage +30%; 3 radius +20; 4 pulse every 0.4 s; 5 damage +30% and hits set foes burning
   (reuse the existing burn with 3 s at 4 dps). Rank text in the style of Shade Arc. Push one
   `novas`-like render event per pulse only if it is cheap; otherwise the renderer draws the aura
   from player position and rank alone (preferred: a persistent faint ring that brightens briefly
   on each pulse, driven by a public `aegisPulse` timer).
6. **Bulwark passive (`world.ts`)**, only when `hero.passive === 'bulwark'`:
   - **Wrath**: `wrath` (0–100, public). Every time the player takes damage, add the final damage
     × `wrathPerDamage`. At 100: release a shockwave (radius 170 × `areaMul`): every enemy inside
     takes `wrathDamage × damageMul` (source `'wrath'`) and is knocked back (`260 / emass`); enemy
     shots inside are removed; set `wrath = 0`; push to `events.novas` (so the existing nova
     visual shows it) and add `events.wraths++` for sound.
   - **Shield Charge**: the Warden's dash uses the normal dash movement, but every enemy within
     `radius + erad + 14` of the player during the dash takes `chargeDamage × damageMul` (source
     `'charge'`) once per dash (reuse `dashHit`) and is pushed sideways out of the path
     (perpendicular to the dash direction, away from the line, `180 / emass`). Dash cooldown
     multiplier 1.4 (longer than the others). Follow how `umbralStep` is wired.
7. **Warden-only upgrades** (`hero: 'warden'`):
   - `thornguard` (modifier, maxRank 3): an enemy that deals contact damage to the Warden takes
     `[8, 14, 20][r-1] × damageMul` back (source `'aegis'`).
   - `iron-wrath` (modifier, maxRank 3): Wrath gain ×`[1.25, 1.5, 1.75][r-1]` and the shockwave
     radius +`[15, 30, 45][r-1]`.
   Texts: `Foes that strike you take N damage.` / `Wrath fills N% faster; the shockwave grows.`
8. **Bot and balance.**
   - `bot.ts`: `isMeleeHero` also returns true when the hero starts with `ember-aegis` (the only
     change in that check). Add focused paths `aegis-nova` (`ember-aegis`, `ash-nova`,
     `kindled-wounds`, `funeral-pyre`) and `aegis-orbit` (`ember-aegis`, `cinder-orbit`,
     `forked-flame`, `wheel-of-cinders`) with priority lists mirroring `arc-nova`/`arc-orbit`
     (swap `shade-arc` for `ember-aegis`, add `thornguard` and `iron-wrath` after the core);
     `focusedPaths` returns the Warden paths when the hero starts with `ember-aegis`.
   - `tools/balance/targets.ts`: `buildsFor('warden')` = `aegis-nova` (resonance
     `funeral-pyre`), `aegis-orbit` (`wheel-of-cinders`), `stats`. The `stats` path must work for
     the Warden too (it may already).
   - All new bot logic must leave Pyromancer and Shadowblade runs byte-identical.
9. **UI.**
   - Hero card: `HERO_SUMMARIES.warden = 'A burning aura up close; wrath when struck.'`. The start
     screen must fit three hero cards on desktop and phone (portrait 390 px wide): adjust
     `#hero-cards` width/wrap in `style.css` as needed.
   - `HERO_PASSIVES.bulwark = 'Bulwark — taking damage fills Wrath; at full, a shockwave blasts foes
     away. Dash is a Shield Charge that hits and shoves foes aside'`.
   - Build screen stats: add `Armour` row if not shown, and `Wrath` (current %) for the Warden.
   - Wrath meter: a thin bar under the HP bar (dark red to ember gold), only for the Warden,
     glowing briefly when it releases.
10. **Render.** Aegis: a faint ember ring at `aegisRadius × areaMul` around the Warden (reuse the
    baked ring texture, additive, alpha ~0.25, up to ~0.6 for 0.12 s after each pulse). Shield
    Charge: reuse the dash trail. Wrath shockwave: the existing nova effect via `events.novas`,
    tinted deep red-gold if the nova renderer allows a tint without affecting other heroes'
    novas. No new image files.
11. **Sound.** `sfx wrath` (a low boom: sine 60>35 body with low bandpassed noise, a bit louder
    than `nova` but under `hurt`, in the existing style) and play it on `events.wraths`. The
    aegis pulse is silent. Keep sounds dark and quiet.
12. **Mechanics checks** (`tools/mechanics-check.ts`): `aegis` (imps within the radius lose hp
    within 1 s; one outside does not), `wrath` (deal 100 damage to a Warden through the normal
    damage path or a test helper; the next step releases a shockwave that damages a nearby imp and
    resets wrath), `shield-charge` (a dash through an imp damages it once and moves it off the
    line), `thornguard` (contact damage hurts the attacker), `warden-identity` (a Pyromancer and a
    Shadowblade World never have nonzero `wrath`). Update the mechanics count and list in
    `AGENTS.md`.
13. **Identity:** `npm run balance -- --seeds 3 --jobs 3 --compare /tmp/ref-p.json --out /tmp/c-p.json`
    and the same for `--hero shadowblade` against `/tmp/ref-s.json`: both print `identical: yes`.
14. **Warden balance.** Tune only the `warden.*` knobs and the three new `bigTargetMul` keys
    within their ranges, on held-out seeds:
    `npm run balance -- --seeds 16 --seed-start 101 --jobs 3 --hero warden --out /tmp/w<n>.json`.
    At most 5 rounds. Aim for as many of T1–T11 passing as you can; the designed identity must
    hold: the Warden is the slowest hero and the tankiest, and his kills come mostly from close
    range. Then verify: `npm run balance -- --seeds 20 --jobs 3 --hero warden --out /tmp/v-w.json`.
    Also run the Whisperwood once:
    `npm run balance -- --seeds 20 --seed-start 101 --jobs 3 --hero warden --realm whisperwood --out /tmp/ww.json`.
    Never meet a target by removing, hiding, shrinking or making rare the feature it measures. A
    failing target is an acceptable outcome; a bent game is not.
15. **Docs.** `docs/BALANCE.md`: knobs table rows for the `warden` group and new bigTargetMul keys,
    a History row with the final values and the seeds 1–20 and Whisperwood results. `AGENTS.md`:
    the Warden in Project layout (heroes line, bot paths), a playtest-decision line `The Warden
    (tank) has one Shield Charge, Ember Aegis and Wrath (2026-12-07)`.
16. `npm run build`, then a screenshot check with playwright-core (system Chromium at
    `/usr/lib64/chromium-browser/chromium-browser`) over `dist/` with a tiny static server
    (script in `/tmp`):
    - `.handoff/shots/start.png` (1280×720) and `.handoff/shots/start-phone.png` (390×844): the
      start screen showing all three hero cards.
    - `.handoff/shots/warden.png`: `?debug=1&seed=1&hero=warden&god=1`, about 40 s in (use
      `?speed=4`), showing the aura ring and the Wrath bar.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; every mechanics line `ok`, including `aegis`, `wrath`, `shield-charge`,
   `thornguard`, `warden-identity`.
4. Step 13 prints `identical: yes` for both the Pyromancer and the Shadowblade.
5. `npm run check:sfx` exits 0.
6. `npm run check:audio` exits 0.
7. `/tmp/v-w.json` exists; the report lists the Warden's PASS count on seeds 1–20, each failing
   target, the final knob values, and the Whisperwood PASS count and reach/win rates.
8. The three screenshots exist.
9. `git status --short` lists only files from Files to touch (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside Files to touch when it has to; list every such file in the report
  under "outside the plan", one line each saying why.
- `src/sim` stays DOM-free and deterministic (seeded `Rng` only; no `Math.random` or clock).
- Do not change any existing knob, target, range, or the Pyromancer/Shadowblade behaviour.
- The only checks to run are the Acceptance commands, the Step 2/13/14 balance runs and Step 16. If
  something outside Acceptance fails, note it in the report and finish.

## Out of scope

- New art (Krea), a Warden mount, new relics or pacts, resonances, Whisperwood tuning, retuning the
  other heroes.

## If blocked

Stop and report what failed, with the command output. If identity (Step 13) fails, find and fix the
Warden code that leaks into other heroes before anything else; if you cannot, stop and report.
