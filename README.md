# Emberswarm (placeholder name)

A dark gothic bullet heaven set in the world of [Emberfall](https://github.com/Old-GenS/Emberfall).
Pick a realm and a hero, swear optional pacts, and survive ten minutes: swarms, elites and
telegraphed attacks escalate while your build snowballs, until the realm boss rises. The Ashen
Reach ends at the Molten Warden; clearing it unlocks The Whisperwood, a listening forest that ends
at the Pale Stag.

**Play:** https://emberswarm.ogsapps.cc (desktop and phone)

## Controls

| Action | Desktop | Phone |
|---|---|---|
| Move | WASD / arrows | drag anywhere (floating joystick) |
| Dash | Space / Shift | dash button, bottom right |
| Pick an upgrade or relic | click or 1–3 | tap |
| Reroll / Banish / Skip | R / B / X | buttons under the cards |
| Pause and Build screen | Esc, P, Tab or I | pause button |

## What's in a run

- **Realms:** choose a realm on the start screen; realms can be gated behind clearing another.
  The Ashen Reach is open, and beating it unlocks The Whisperwood.
- **Heroes:** the Pyromancer (Ember Bolt from afar) and the Shadowblade (close-range Shade Arc,
  rides a blade-board, two dash charges that cut).
- **Upgrades:** six weapons (one Shadowblade-only), six modifiers, nine stat boons and five resonances (combos unlocked
  by pairing upgrades), with reroll, banish and skip on every level-up.
- **Enemies:** imps, hounds, brutes, chargers, casters, bombers, crawlers and clots in the Ashen
  Reach; spore motes, grey wolves, thornspitters, hollow treants and spore bloaters in The
  Whisperwood. Four elites with random affixes; the Molten Warden or the Pale Stag at 10:00.
- **Relics:** each elite drops a chest: choose one of two relics (each a boon with a cost) or a
  level-up.
- **Map objects:** district landmarks block movement and shots in formations of 1–10 pieces
  (clusters, walls with a gap, rings with entrances), shrines charge a 30-second damage,
  attack-speed or movement buff, and Whisperwood thorn thickets slow anything standing in them.
- **Pacts:** five optional burdens on the start screen, each paired with a power boon.
- Music and sound effects are synthesized with [Toneweft](https://github.com/Old-GenS/toneweft).

## Dev mode

For playtesting later realms and big builds without a grind: tap the start-screen title five times
within three seconds, or open the game with `?dev=1` (`?dev=0` turns it off). The setting is
remembered on the device and a small `DEV` badge shows while it is on. Dev mode unlocks every realm
card and adds start-screen choices for god mode, a start-at time (0:00, 5:00, 9:30 boss) and a start
level (1, 10, 20); the pause Build screen gets god mode, +1/+5 levels, summon boss and a 1×/2×/4×
speed cycle. Bots and balance runs never use it, so normal balance is unchanged.

Start at 5:00 or 9:30 hands the early minutes to the skilled bot (invulnerable, focused picks) and
fast-forwards in slices while a `Fast-forwarding… m:ss` toast counts up; you take over with the
bot's build. Quickest way to the Pale Stag: dev mode on, The Whisperwood, Start at 9:30.

URL flags for testing (combine with `&`): `?realm=whisperwood` (pick a realm, locks ignored),
`?god=1` (no contact damage), `?speed=N` (1–16), `?hero=shadowblade`, `?seed=N`, `?bot=1` (autopilot),
`?debug=1` (console hooks on `window.__game`: `boss()`, `grant(id, ranks)`, `stress(n)`). `?debug`,
`?bot`, `?god` and `?seed` skip the start screen.

## Develop

```
npm install
npm run dev              # local dev server
npm test                 # headless sim check + 67 mechanics checks
npm run balance          # balance harness: bots over seeded runs, 11 targets, HTML report
npm run check:perf       # browser perf check
npm run check:audio      # browser audio check
```

Web, TypeScript, Vite and PixiJS; deployed to Cloudflare Pages (https://emberswarm.ogsapps.cc) on every push to `main`. Work is tracked
in [GitHub issues](https://github.com/Old-GenS/Emberswarm/issues). The brief, decisions, project
layout and lessons for contributors (human or agent) are in [AGENTS.md](AGENTS.md); balance
targets, knobs and history are in [docs/BALANCE.md](docs/BALANCE.md).
