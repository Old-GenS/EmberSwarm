# EmberSwarm

*The first fire is going out. Hold the dark back for as long as you can...*

EmberSwarm is a gothic bullet heaven. You move, and your hero fights on their own. The swarm grows
until the screen is full of fire and teeth. Dodge, grab the embers, pick your upgrades, and build
something that breaks the game before it breaks you. Every run ends at a realm boss.

**Play:** https://emberswarm.ogsapps.cc or on [itch.io](https://uncleruckus19.itch.io/emberswarm)
(desktop and phone, in the browser)

## Three heroes, three ways to survive (for now...)

- **Pyromancer:** bolts of ember from afar. Kills stoke her heat into a Blaze that speeds every
  spell.
- **Shadowblade:** close-range shadow arcs and a double dash that cuts through anything in the way.
- **Warden:** a heavy sunsteel sword and a warding shield that stops arrows cold. Getting hit fills
  his Wrath, and at full it blasts the swarm away.

## Two doomed realms (for now...)

- **The Ashen Reach:** cracked lava plains, cathedral ruins, and the Molten Warden waiting at the
  end.
- **The Whisperwood:** a harder forest of thorn thickets, spore bloaters, roots that burst from the
  ground, and the Pale Stag. It opens once you conquer the Reach.

## Build it until it breaks

- Weapons, modifiers and boons stack into resonances: combos like meteors falling on every fifth
  kill, or orbiting embers turning into shadow blades.
- Elites drop relic chests with powerful boons that come at a cost.
- Pacts make a run harder in exchange for more power.
- Shrines across the map grant fury, haste or speed.

## Controls

| Action | Desktop | Phone |
|---|---|---|
| Move | WASD / arrows | floating joystick where your thumb lands |
| Dash | Space / Shift | dash button, bottom right |
| Pick an upgrade or relic | click or 1–3 | tap |
| Reroll / Banish / Skip | R / B / X | buttons under the cards |
| Pause and Build screen | Esc, P or Tab | pause button |

Runs take about 10 minutes.

## Status

In active development. New heroes, realms and balance passes land often; every push to `main`
updates both the website and the itch.io build. Feedback is welcome in the
[issues](https://github.com/Old-GenS/Emberswarm/issues) or the itch.io comments.


## Develop

```
npm install
npm run dev              # local dev server
npm test                 # headless sim check + mechanics checks
npm run balance          # balance harness: bots over seeded runs, 11 targets, HTML report
npm run check:perf       # browser performance check
npm run check:audio      # browser audio check
```

Web, TypeScript, Vite and PixiJS. Cloudflare builds and serves https://emberswarm.ogsapps.cc on
every push to `main`, and a GitHub Action uploads the same build to itch.io.

- [docs/DEV-MODE.md](docs/DEV-MODE.md): dev mode and URL flags for playtesting later content.
- [docs/BALANCE.md](docs/BALANCE.md): balance targets, knobs and history.
- [AGENTS.md](AGENTS.md): the brief, decisions, project layout and lessons for contributors
  (human or agent).

## Credits and thanks

- **Design and direction:** stansz ([itch.io](https://uncleruckus19.itch.io/emberswarm)).
- **World and heroes:** from the sister project [Emberfall](https://github.com/Old-GenS/Emberfall),
  whose painted units, portraits and realms EmberSwarm reuses.
- **Music and sound:** synthesized at runtime from text scores by our own engine,
  [Toneweft](https://github.com/Old-GenS/toneweft) (MIT).
- **Rendering:** [PixiJS](https://pixijs.com) (MIT). Built with [Vite](https://vite.dev) and
  [TypeScript](https://www.typescriptlang.org).
- **Fonts:** [Cinzel](https://github.com/NDISCOVER/Cinzel) by Natanael Gama,
  [Cormorant Garamond](https://github.com/CatharsisFonts/Cormorant) by Christian Thalmann and
  [Inter](https://github.com/rsms/inter) by Rasmus Andersson, all under the SIL Open Font License
  1.1 ([OFL.txt](public/assets/fonts/OFL.txt)).
- **AI assistance:** code, graphics, sounds and text were made with AI assistance (art generated
  with [Krea](https://www.krea.ai); development assisted by Claude and DeepSeek).
- **Inspired by** the bullet-heaven and roguelite games that showed the way: Vampire Survivors,
  Brotato, Death Must Die, Halls of Torment and Hades.
- **Thanks** to everyone who plays and leaves feedback on itch.io and in the issues.

## License

- **Code:** MIT, see [LICENSE](LICENSE).
- **Art, music and sound:** all rights reserved, see [LICENSE-ASSETS.md](LICENSE-ASSETS.md).
- **Fonts:** SIL Open Font License 1.1, see [OFL.txt](public/assets/fonts/OFL.txt).
