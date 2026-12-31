// Translates the sim's per-frame events and run-state transitions into Toneweft sounds/cues.
import type { World } from '../sim/world';
import type { RunState } from '../sim/world';
import type { GameAudio } from 'toneweft/game';
import type { ThemeId } from './audio';
import type { SoundName } from './sound-groups';

/** Seconds to fade between the menu song and a realm's music. */
const SCREEN_FADE = 1.5;

/** Attacks and constant sounds make room for danger: this much of their volume, for this many seconds after it. */
const ROOM_VOLUME = 0.5;
const ROOM_SECONDS = 0.5;

/** How far each half second of a shrine's charge climbs from D3: D minor up to D4. */
const SHRINE_SEMITONES = [0, 3, 5, 7, 10, 12];

/** The Warden's sword is heavier than the other blades. */
const CLEAVE_PITCH = 0.75;

export class SfxRouter {
  private prevState: RunState | null = null;
  private prevWorld: World | null = null;
  /** Half-second steps of the most-charged shrine already sounded (0 = none). */
  private shrineStep = 0;
  /** World time until which attacks and constant sounds stay down. */
  private roomUntil = 0;

  constructor(private audio: GameAudio<ThemeId>) {}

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
      this.roomUntil = 0;
    }

    const ev = world.events;
    const shrineCharged = ev.shrinesCharged > 0;

    // Danger, first, so what plays in the same frame already makes room.
    if (ev.playerHurt > 0) this.danger(world, 'hurt');
    if (ev.telegraphs > 0) this.danger(world, 'telegraph');
    if (ev.charges > 0 || ev.fuses > 0) this.danger(world, 'windup');
    // Lava vents and roots erupt all run long, so they are silent; their glow is the warning.
    if (ev.hazardHits.length / 3 > ev.quietHits) this.danger(world, 'slam');
    if (ev.banners.includes(world.realm.bossBanner)) {
      this.danger(world, 'boss');
      this.audio.setIntensity(true);
    }
    // A charged shrine has a banner too, but it is a reward.
    const warnings = ev.banners.filter((banner) => banner !== world.realm.bossBanner).length - (shrineCharged ? ev.shrinesCharged : 0);
    if (warnings > 0) this.danger(world, 'toll');

    // Rewards.
    if (ev.chests > 0 || shrineCharged) this.audio.sfx('chest');
    if (ev.levelUps > 0) this.audio.sfx('levelup');
    let charge = 0;
    for (const s of world.objects.shrines) if (!s.used && s.charge > charge) charge = s.charge;
    const step = Math.min(SHRINE_SEMITONES.length, Math.floor(charge / 0.5));
    if (step > this.shrineStep) this.audio.sfx('shrine', { pitch: 2 ** (SHRINE_SEMITONES[step - 1] / 12) });
    this.shrineStep = step;

    // The player's attacks. Brimstone Bell is silent, at the owner's request: its circle and burst show it.
    if (ev.shots > 0 || ev.lances > 0) this.quiet(world, 'shot');
    if (ev.cleaves > 0) this.quiet(world, 'swing', CLEAVE_PITCH);
    else if (ev.slashes.length > 0 || ev.shades > 0) this.quiet(world, 'swing');
    // Wrath is a nova too, so it would play both.
    if (ev.wraths > 0 || ev.blazes > 0) this.quiet(world, 'surge');
    else if (ev.explosions.length > 0 || ev.novas.length > 0) this.quiet(world, 'burst');
    if (ev.dashes > 0) this.quiet(world, 'dash');

    // Constant. Enemy shots, Sun Ward blocks, chills and breaking ice golems are silent.
    if (ev.kills.length > 0) this.quiet(world, 'kill');
    else if (ev.hits.length > 0 && world.bossSlot >= 0) this.quiet(world, 'hit');
    if (ev.gemsPicked > 0) this.quiet(world, 'ember');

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

  private danger(world: World, name: SoundName): void {
    if (this.audio.sfx(name)) this.roomUntil = world.time + ROOM_SECONDS;
  }

  private quiet(world: World, name: SoundName, pitch = 1): void {
    this.audio.sfx(name, { pitch, volume: world.time < this.roomUntil ? ROOM_VOLUME : 1 });
  }
}
