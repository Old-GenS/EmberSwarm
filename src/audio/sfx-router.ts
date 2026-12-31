// Translates the sim's per-frame events and run-state transitions into Toneweft sounds/cues.
import type { World } from '../sim/world';
import type { RunState } from '../sim/world';
import type { GameAudio } from 'toneweft/game';
import type { ThemeId } from './audio';

/** Seconds to fade between the menu song and a realm's music. */
const SCREEN_FADE = 1.5;

export class SfxRouter {
  private prevState: RunState | null = null;
  private prevWorld: World | null = null;
  /** Half-second steps of the most-charged shrine already sounded (0 = none). */
  private shrineStep = 0;

  constructor(
    private audio: GameAudio<ThemeId>,
    private onScreen: (world: World, x: number, y: number) => boolean,
  ) {}

  /** Whether any meteor now falling will land in view. */
  private seesMeteor(world: World): boolean {
    return world.malive.some((alive, i) => alive === 1 && this.onScreen(world, world.mx[i], world.my[i]));
  }

  reset(): void {
    this.prevState = null;
    this.prevWorld = null;
  }

  /**
   * Call once per rendered frame after the sim steps and before world.clearEvents(). `running` is false
   * on the start screen, which has the menu song.
   */
  update(world: World, running: boolean): void {
    if (!running) {
      this.audio.playMusic('menu', false, { crossfade: SCREEN_FADE });
      this.prevWorld = null; // the next run starts its realm's music
      return;
    }
    if (world !== this.prevWorld) {
      this.audio.playMusic(world.realm.music, false, { crossfade: SCREEN_FADE });
      this.prevState = null;
    }

    const ev = world.events;
    if (ev.shots > 0) this.audio.sfx('bolt');
    if (ev.hits.length > 0) this.audio.sfx('hit');
    if (ev.kills.length > 0) this.audio.sfx('kill');
    if (ev.gemsPicked > 0) this.audio.sfx('ember');
    if (ev.playerHurt > 0) this.audio.sfx('hurt');
    if (ev.dashes > 0) this.audio.sfx('dash');
    if (ev.wraths > 0) this.audio.sfx('wrath');
    if (ev.blazes > 0) this.audio.sfx('fire-whoosh', { volume: 0.5 });
    if (ev.novas.length > 0) this.audio.sfx('nova');
    if (ev.shades > 0) this.audio.sfx('shade');
    if (ev.shatters > 0) this.audio.sfx('ice-crack', { volume: 0.35 });
    if (ev.chills > 0) this.audio.sfx('chill');
    if (ev.cleaves > 0) this.audio.sfx('heavy-swing', { volume: 0.8 });
    else if (ev.slashes.length > 0) this.audio.sfx('slash');
    if (ev.wardBlocks > 0) this.audio.sfx('shield-hit', { volume: 0.25 });
    if (ev.explosions.length > 0) this.audio.sfx('explode');
    if (ev.lances > 0) this.audio.sfx('lance');
    // Brimstone Bell rings and lands only for meteors the player can see.
    if (ev.bells > 0 && this.seesMeteor(world)) this.audio.sfx('bell');
    for (let i = 0; i < ev.meteors.length; i += 3) {
      if (this.onScreen(world, ev.meteors[i], ev.meteors[i + 1])) {
        this.audio.sfx('meteor');
        break;
      }
    }
    if (ev.enemyShots > 0) this.audio.sfx('spit');
    if (ev.telegraphs > 0) this.audio.sfx('telegraph');
    if (ev.charges > 0) this.audio.sfx('charge');
    if (ev.fuses > 0) this.audio.sfx('fuse');
    // Lava vents and roots erupt all run long, so they are silent; their glow is the warning.
    if (ev.hazardHits.length / 3 > ev.quietHits) this.audio.sfx('rock-crumble', { volume: 0.9 });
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
      this.audio.sfx('thunder', { volume: 0.6 });
      this.audio.setIntensity(true);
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
