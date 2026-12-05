# Emberswarm (placeholder name)

A dark gothic bullet heaven set in the world of [Emberfall](https://github.com/Old-GenS/Emberfall).
Pick a realm and a hero, swear optional pacts, and survive ten minutes of the Ashen Reach: swarms, elites and
telegraphed attacks escalate while your build snowballs, until the Molten Warden rises.

**Play:** https://old-gens.github.io/Emberswarm/ (desktop and phone)

## Controls

| Action | Desktop | Phone |
|---|---|---|
| Move | WASD / arrows | drag anywhere (floating joystick) |
| Dash | Space / Shift | dash button, bottom right |
| Pick an upgrade or relic | click or 1–3 | tap |
| Reroll / Banish / Skip | R / B / X | buttons under the cards |
| Pause and Build screen | Esc, P, Tab or I | pause button |

## What's in a run

- **Realms:** choose a realm on the start screen; realms can be gated behind clearing another
  (the Ashen Reach is open now).
- **Heroes:** the Pyromancer (Ember Bolt from afar) and the Shadowblade (close-range Shade Arc,
  rides a blade-board, two dash charges that cut).
- **Upgrades:** six weapons (one Shadowblade-only), six modifiers, nine stat boons and five resonances (combos unlocked
  by pairing upgrades), with reroll, banish and skip on every level-up.
- **Enemies:** imps, hounds, brutes, chargers, casters, bombers, crawlers and clots; four elites with
  random affixes; the Molten Warden at 10:00.
- **Relics:** each elite drops a chest: choose one of two relics (each a boon with a cost) or a
  level-up.
- **Map objects:** district landmarks block movement and shots in formations of 1–10 pieces
  (clusters, walls with a gap, rings with entrances), and shrines charge a 30-second damage,
  attack-speed or movement buff.
- **Pacts:** five optional burdens on the start screen, each paired with a power boon.
- Music and sound effects are synthesized with [Toneweft](https://github.com/Old-GenS/toneweft).

## Develop

```
npm install
npm run dev              # local dev server
npm test                 # headless sim check + 61 mechanics checks
npm run balance          # balance harness: bots over seeded runs, 11 targets, HTML report
npm run check:perf       # browser perf check
npm run check:audio      # browser audio check
```

Web, TypeScript, Vite and PixiJS; deployed to GitHub Pages on every push to `main`. Work is tracked
in [GitHub issues](https://github.com/Old-GenS/Emberswarm/issues). The brief, decisions, project
layout and lessons for contributors (human or agent) are in [AGENTS.md](AGENTS.md); balance
targets, knobs and history are in [docs/BALANCE.md](docs/BALANCE.md).
