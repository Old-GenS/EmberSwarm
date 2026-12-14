// Translates the sim's per-frame events and run-state transitions into Toneweft sounds/cues.
import type { World } from '../sim/world';
import type { RunState } from '../sim/world';
import type { AudioEngine } from './audio';

/** World units from the hero within which hazard eruptions are heard (the view's half-diagonal is 500). */
const HEARING_RANGE = 520;

export class SfxRouter {
  private prevState: RunState | null = null;
  private prevWorld: World | null = null;
  /** Half-second steps of the most-charged shrine already sounded (0 = none). */
  private shrineStep = 0;

  constructor(private audio: AudioEngine) {}

  reset(): void {
    this.prevState = null;
    this.prevWorld = null;
  }

  /** Call once per rendered frame after the sim steps and before world.clearEvents(). */
  update(world: World): void {
    const first = this.prevWorld === null;
    if (world !== this.prevWorld) {
      // A new World object means a restart; the first update also cues the run theme.
      if (!first) this.audio.playMusic(world.realm.music, false);
      this.prevState = null;
    }
    if (first) this.audio.playMusic(world.realm.music, false);

    const ev = world.events;
    if (ev.shots > 0) this.audio.sfx('bolt');
    if (ev.hits.length > 0) this.audio.sfx('hit');
    if (ev.kills.length > 0) this.audio.sfx('kill');
    if (ev.gemsPicked > 0) this.audio.sfx('ember');
    if (ev.playerHurt > 0) this.audio.sfx('hurt');
    if (ev.dashes > 0) this.audio.sfx('dash');
    if (ev.wraths > 0) this.audio.sfx('wrath');
    if (ev.blazes > 0) this.audio.sfx('blaze');
    if (ev.novas.length > 0) this.audio.sfx('nova');
    if (ev.shades > 0) this.audio.sfx('shade');
    if (ev.shatters > 0) this.audio.sfx('shatter');
    if (ev.chills > 0) this.audio.sfx('chill');
    if (ev.cleaves > 0) this.audio.sfx('cleave');
    else if (ev.slashes.length > 0) this.audio.sfx('slash');
    if (ev.wardBlocks > 0) this.audio.sfx('ward');
    if (ev.explosions.length > 0) this.audio.sfx('explode');
    if (ev.lances > 0) this.audio.sfx('lance');
    if (ev.bells > 0) this.audio.sfx('bell');
    if (ev.meteors.length > 0) this.audio.sfx('meteor');
    if (ev.enemyShots > 0) this.audio.sfx('spit');
    if (ev.telegraphs > 0) this.audio.sfx('telegraph');
    if (ev.charges > 0) this.audio.sfx('charge');
    if (ev.fuses > 0) this.audio.sfx('fuse');
    // Only hazards near the camera are heard (off-screen lava vents erupt all run long).
    const hh = ev.hazardHits;
    for (let i = 0; i < hh.length; i += 3) {
      const reach = HEARING_RANGE + hh[i + 2];
      if (Math.hypot(hh[i] - world.px, hh[i + 1] - world.py) <= reach) {
        this.audio.sfx('slam');
        break;
      }
    }
    if (ev.chests > 0) this.audio.sfx('chest');
    if (ev.shrinesCharged > 0) this.audio.sfx('toll');
    // Charging: a climbing bell each half second while a shrine fills; resets when it drains.
    let charge = 0;
    for (const s of world.objects.shrines) if (!s.used && s.charge > charge) charge = s.charge;
    const step = Math.min(6, Math.floor(charge / 0.5));
    if (step > this.shrineStep && step >= 1) this.audio.sfx(`shrine${step}`);
    this.shrineStep = step;
    if (ev.levelUps > 0) this.audio.sfx('levelup');

    let bossBanner = false;
    let otherBanner = false;
    for (const banner of ev.banners) {
      if (banner === world.realm.bossBanner) bossBanner = true;
      else otherBanner = true;
    }
    if (bossBanner) {
      this.audio.sfx('boss');
      this.audio.setBossLayer(true);
    }
    if (otherBanner) this.audio.sfx('toll');

    if (world.state === 'dead' && this.prevState !== 'dead') {
      this.audio.sfx('defeat');
      this.audio.playMusic('menu');
    } else if (world.state === 'won' && this.prevState !== 'won') {
      this.audio.sfx('victory');
      this.audio.playMusic('menu');
    }

    this.prevWorld = world;
    this.prevState = world.state;
  }
}
