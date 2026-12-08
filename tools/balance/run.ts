// One headless run -> RunStats. No wall-clock timings: results are identical on
// every machine and at every --jobs count.
import { BOTS, chestPick, chestRelicPick, pickBy, type BotId, type PickId } from '../../src/sim/bot';
import { STEP, World } from '../../src/sim/world';

export interface RunConfig {
  seed: number;
  bot: BotId;
  pick: PickId;
  god: boolean;
  hero: string;
  /** Realm id the run takes place in. */
  realm?: string;
  maxMinutes?: number;
  /** Opt-in relic measurement: take this relic whenever a chest offers it. */
  relic?: string;
  /** Opt-in pact measurement: swear this single pact before the run. */
  pact?: string;
}

export interface MinuteStats {
  minute: number;
  killsM: number;
  spawnedM: number;
  damageM: number;
  aliveAvg: number;
  alivePeak: number;
  level: number;
  hp: number;
}

export interface RunStats {
  endTime: number;
  outcome: 'dead' | 'won' | 'timeout';
  lastHurtBy: 'none' | 'contact' | 'shot' | 'hazard';
  level: number;
  kills: number;
  spawned: number;
  damageTaken: number;
  bossSpawnTime: number | null;
  bossKillTime: number | null;
  minutes: MinuteStats[];
  resonanceOffered: Record<string, number>;
  resonanceTaken: Record<string, number>;
  /** Only present in relic-measurement runs: the target relic was offered by a chest. */
  relicOffered?: boolean;
}

interface Bucket {
  killsM: number;
  spawnedM: number;
  damageM: number;
  aliveSum: number;
  aliveSteps: number;
  alivePeak: number;
  level: number;
  hp: number;
}

export function runOne(cfg: RunConfig): RunStats {
  const w = new World(cfg.seed, cfg.hero, cfg.pact ? [cfg.pact] : [], cfg.realm ?? 'ashen-reach');
  w.invulnerable = cfg.god;
  const maxMinutes = cfg.maxMinutes ?? 15;
  const maxSteps = Math.round((maxMinutes * 60) / STEP);

  let bossSpawnTime: number | null = null;
  let bossKillTime: number | null = null;
  let lastKills = 0;
  let lastSpawned = 0;
  let lastDamage = 0;
  const buckets = new Map<number, Bucket>();
  const resonanceOffered: Record<string, number> = {};
  const resonanceTaken: Record<string, number> = {};
  let relicOffered = false;

  for (let s = 0; s < maxSteps; s++) {
    if (w.state === 'dead' || w.state === 'won') break;
    // Resolve every queued chest/level-up before stepping again.
    if (w.state === 'chest') {
      if (cfg.relic) {
        if (w.relicChoices.includes(cfg.relic)) relicOffered = true;
        chestRelicPick(w, cfg.relic);
      } else {
        chestPick(w);
      }
    }
    while (w.state === 'levelup') {
      for (const u of w.choices) {
        if (u.kind === 'resonance' && resonanceOffered[u.id] === undefined) {
          resonanceOffered[u.id] = w.time;
        }
      }
      const index = pickBy(cfg.pick, w);
      const chosen = w.choices[index];
      if (chosen && chosen.kind === 'resonance' && resonanceTaken[chosen.id] === undefined) {
        resonanceTaken[chosen.id] = w.time;
      }
      w.choose(index);
    }
    if (w.state === 'dead' || w.state === 'won') break;

    const minute = Math.floor(w.time / 60);
    w.step(BOTS[cfg.bot](w));

    if (w.bossSlot >= 0 && bossSpawnTime === null) bossSpawnTime = w.time;
    if (w.state === 'won' && bossKillTime === null) {
      bossKillTime = w.time;
      if (bossSpawnTime === null) bossSpawnTime = w.time;
    }

    let b = buckets.get(minute);
    if (!b) {
      b = { killsM: 0, spawnedM: 0, damageM: 0, aliveSum: 0, aliveSteps: 0, alivePeak: 0, level: w.level, hp: w.hp };
      buckets.set(minute, b);
    }
    b.killsM += w.kills - lastKills;
    b.spawnedM += w.spawned - lastSpawned;
    b.damageM += w.damageTaken - lastDamage;
    const alive = w.enemyCount;
    b.aliveSum += alive;
    b.aliveSteps++;
    if (alive > b.alivePeak) b.alivePeak = alive;
    b.level = w.level;
    b.hp = w.hp;
    lastKills = w.kills;
    lastSpawned = w.spawned;
    lastDamage = w.damageTaken;
  }

  const minutes: MinuteStats[] = [];
  for (const minute of [...buckets.keys()].sort((a, b) => a - b)) {
    const b = buckets.get(minute)!;
    minutes.push({
      minute,
      killsM: b.killsM,
      spawnedM: b.spawnedM,
      damageM: b.damageM,
      aliveAvg: b.aliveSteps > 0 ? b.aliveSum / b.aliveSteps : 0,
      alivePeak: b.alivePeak,
      level: b.level,
      hp: b.hp,
    });
  }

  const outcome: RunStats['outcome'] = w.state === 'dead' ? 'dead' : w.state === 'won' ? 'won' : 'timeout';
  return {
    endTime: w.time,
    outcome,
    lastHurtBy: w.lastHurtBy,
    level: w.level,
    kills: w.kills,
    spawned: w.spawned,
    damageTaken: w.damageTaken,
    bossSpawnTime,
    bossKillTime,
    minutes,
    resonanceOffered,
    resonanceTaken,
    ...(cfg.relic ? { relicOffered } : {}),
  };
}

export interface RunResult {
  cfg: RunConfig;
  stats: RunStats;
}
