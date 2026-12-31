// Plays bot runs through the game's own SfxRouter and writes down which sounds it asks for, and when.
// Prints JSON. Bundled and run by tools/mix-check.mjs.
import { SfxRouter } from '../../src/audio/sfx-router';
import type { audio } from '../../src/audio/audio';
import { SOUND_GROUPS } from '../../src/audio/sound-groups';
import { BOTS, chestPick, pickBy } from '../../src/sim/bot';
import { STEP, World } from '../../src/sim/world';

/** One sound asked for: seconds into the fight, name, volume, pitch. */
type Play = [number, string, number, number];

const SECONDS = 60;

/** Records from `from` to a minute later, or until the run ends. Null when it ends before `from`. */
function fight(name: string, hero: string, realm: string, seed: number, from: number, bossFight: boolean, nearDeath = false) {
  const w = new World(seed, hero, [], realm);
  const plays: Play[] = [];
  const fake = {
    sfx: (sound: string, o: { volume?: number; pitch?: number } = {}) => {
      if (w.time >= from) plays.push([w.time - from, sound, o.volume ?? 1, o.pitch ?? 1]);
      return true;
    },
    playMusic: () => {},
    setIntensity: () => {},
  };
  const router = new SfxRouter(fake as unknown as typeof audio);
  let heartbeatAt = -Infinity;
  let peak = 0;
  while (w.time < from + SECONDS) {
    // Bots rarely live to the boss, so the way there is safe, and the fight itself is not.
    w.invulnerable = w.time < from;
    if (w.state === 'chest') chestPick(w);
    else if (w.state === 'levelup') w.choose(pickBy('focused', w));
    if (w.state === 'dead' || w.state === 'won') break;
    // Some fights start close to death, for the heartbeat.
    if (nearDeath && w.time >= from && w.time < from + 15) w.hp = Math.min(w.hp, w.stats.maxHp * 0.28);
    w.step(BOTS.skilled(w));
    // Keep the fight going, so every fight is a full minute.
    if (w.time >= from && w.hp < w.stats.maxHp * 0.12) w.hp = w.stats.maxHp * 0.6;
    if (bossFight && w.bossSlot >= 0 && w.time < from + SECONDS) w.ehp[w.bossSlot] = Math.max(w.ehp[w.bossSlot], 1e4);
    router.update(w, true);
    w.clearEvents();
    // The heartbeat is played by the HUD (src/ui/hud.ts).
    const hp = w.hp / w.stats.maxHp;
    if (hp < 0.3 && w.time - heartbeatAt >= (hp < 0.15 ? 1.1 : 1.8)) {
      heartbeatAt = w.time;
      fake.sfx('heartbeat');
    }
    if (w.time >= from) peak = Math.max(peak, w.enemyCount);
  }
  return { name, hero, enemies: peak, seconds: Math.max(0, Math.min(SECONDS, w.time - from)), plays };
}

/** Every hero in each realm, early to late, and against a boss. */
const FIGHTS = ['pyromancer', 'shadowblade', 'warden'].flatMap((hero) => [
  () => fight(`${hero} 3:00`, hero, 'ashen-reach', 1, 180, false),
  () => fight(`${hero} 6:00`, hero, 'whisperwood', 2, 360, false),
  () => fight(`${hero} 8:00`, hero, 'frostveil', 3, 480, false, true),
  () => fight(`${hero} boss`, hero, 'ashen-reach', 4, 598, true),
]);

// Without a number: how many fights there are, and the groups. With one: that fight.
const index = process.argv[2];
console.log(JSON.stringify(index === undefined ? { count: FIGHTS.length, groups: SOUND_GROUPS } : FIGHTS[Number(index)]()));
