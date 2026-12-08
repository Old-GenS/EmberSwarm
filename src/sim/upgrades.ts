// Level-up definition table and the two operations the world needs:
// rollChoices (what is offered) and applyUpgrade (what taking one does).
// Behaviour-changing upgrades are read by weapons.ts from w.ranks; only stat
// boons mutate PlayerStats here.
import { TUNING } from '../content/tuning';
import type { World } from './world';

export type UpgradeKind = 'weapon' | 'modifier' | 'stat' | 'resonance';

export interface UpgradeDef {
  id: string;
  name: string;
  kind: UpgradeKind;
  maxRank: number;
  /** only offered when this hero is playing; omitted for every shared upgrade */
  hero?: string;
  /** every entry must be reached before this upgrade can be offered */
  requires?: [id: string, rank: number][];
  /** describes what taking rank `rank` gives */
  desc(rank: number): string;
}

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'ember-bolt',
    name: 'Ember Bolt',
    kind: 'weapon',
    maxRank: 5,
    desc: (r) =>
      r === 2
        ? 'Hurl one more bolt.'
        : r === 3
          ? 'Bolt damage +30%.'
          : r === 4
            ? 'Hurl one more bolt.'
            : r === 5
              ? 'Bolt cooldown ×0.75.'
              : 'Hurl a bolt of ember at the nearest foe.',
  },
  {
    id: 'shade-arc',
    name: 'Shade Arc',
    kind: 'weapon',
    maxRank: 5,
    hero: 'shadowblade',
    desc: (r) =>
      r === 2
        ? 'Arc damage +30%.'
        : r === 3
          ? 'The arc widens to 140°.'
          : r === 4
            ? 'Arc cooldown 0.6 s.'
            : r === 5
              ? 'The arc reaches farther.'
              : 'Every 0.8 s, a shadow arc cuts the foes in front of you.',
  },
  {
    id: 'afterimage',
    name: 'Afterimage',
    kind: 'modifier',
    maxRank: 2,
    hero: 'shadowblade',
    desc: (r) =>
      r === 2
        ? 'The shade slashes twice and wider.'
        : 'Each dash leaves a shade that slashes once where you started.',
  },
  {
    id: 'crescent',
    name: 'Crescent',
    kind: 'modifier',
    maxRank: 3,
    hero: 'shadowblade',
    desc: (r) =>
      r === 2
        ? 'The wave travels farther.'
        : r === 3
          ? 'The wave cuts twice as hard.'
          : 'Shade Arc sends a crescent wave forward.',
  },
  {
    id: 'sunsteel-cleave',
    name: 'Sunsteel Cleave',
    kind: 'weapon',
    maxRank: 5,
    hero: 'warden',
    desc: (r) =>
      r === 2
        ? 'Cleave damage +30%.'
        : r === 3
          ? 'The sweep reaches 25 farther.'
          : r === 4
            ? 'Cleave cooldown ×0.8.'
            : r === 5
              ? 'Every third sweep is an overhead slam that hits all around you.'
              : 'Every 1.3 s, a heavy sunsteel sweep cleaves everything before you.',
  },
  {
    id: 'sun-ward',
    name: 'Sun Ward',
    kind: 'weapon',
    maxRank: 5,
    hero: 'warden',
    desc: (r) =>
      r === 2
        ? 'Ward damage +40%.'
        : r === 3
          ? 'Blocked shots fly back at your foes.'
          : r === 4
            ? 'The ward scorches every 0.35 s.'
            : r === 5
              ? 'The ward widens and reaches farther.'
              : 'Your shield casts a ward before you that stops enemy shots and scorches foes.',
  },
  {
    id: 'cinder-orbit',
    name: 'Cinder Orbit',
    kind: 'weapon',
    maxRank: 5,
    desc: (r) =>
      r === 2
        ? 'One more ember circles you.'
        : r === 3
          ? 'Ember damage +40%.'
          : r === 4
            ? 'One more ember; orbit radius 80.'
            : r === 5
              ? 'One more ember; the orbit spins 30% faster.'
              : 'Two embers circle you, burning what they touch.',
  },
  {
    id: 'ash-nova',
    name: 'Ash Nova',
    kind: 'weapon',
    maxRank: 5,
    desc: (r) =>
      r === 2
        ? 'Nova radius 115.'
        : r === 3
          ? 'Nova damage +40%.'
          : r === 4
            ? 'Nova cooldown 2.4 s.'
            : r === 5
              ? 'Nova radius 140; damage +30%.'
              : 'Every 3.2 s, a nova blasts nearby foes away from you.',
  },
  {
    id: 'ember-lance',
    name: 'Ember Lance',
    kind: 'weapon',
    maxRank: 5,
    desc: (r) =>
      r === 2
        ? 'A second lance thrusts behind you.'
        : r === 3
          ? 'Lance damage +40%.'
          : r === 4
            ? 'Lance cooldown 1.6 s.'
            : r === 5
              ? 'Lances grow wider; damage +30%.'
              : 'Every 2.2 s, a lance of flame thrusts out, piercing everything along it.',
  },
  {
    id: 'brimstone-bell',
    name: 'Brimstone Bell',
    kind: 'weapon',
    maxRank: 5,
    desc: (r) =>
      r === 2
        ? 'One more meteor.'
        : r === 3
          ? 'Meteor blast radius 65.'
          : r === 4
            ? 'Meteor damage +40%.'
            : r === 5
              ? 'The bell tolls every 3 s; one more meteor.'
              : 'Every 4 s, a bell calls 3 meteors down on nearby foes.',
  },
  {
    id: 'forked-flame',
    name: 'Forked Flame',
    kind: 'modifier',
    maxRank: 3,
    desc: (r) => `Bolts leap to ${r} more ${r === 1 ? 'foe' : 'foes'}.`,
  },
  {
    id: 'seeking-embers',
    name: 'Seeking Embers',
    kind: 'modifier',
    maxRank: 2,
    hero: 'pyromancer',
    desc: (r) =>
      r === 1 ? 'Ember Bolts curve toward the nearest foe.' : 'Bolts seek harder and deal 20% more damage.',
  },
  {
    id: 'cinder-brand',
    name: 'Cinder Brand',
    kind: 'modifier',
    maxRank: 3,
    hero: 'pyromancer',
    desc: (r) =>
      `Ember Bolt hits brand foes for 4 s; branded foes take ${Math.round(TUNING.pyromancer.brandBonus[r - 1] * 100)}% more damage.`,
  },
  {
    id: 'splinter',
    name: 'Splinter',
    kind: 'modifier',
    maxRank: 3,
    desc: (r) => `Slain foes burst into ${1 + r} splinters.`,
  },
  {
    id: 'ashen-echo',
    name: 'Ashen Echo',
    kind: 'modifier',
    maxRank: 3,
    desc: (r) => `Bolts that miss burst into embers for ${[40, 55, 70][r - 1]}% damage.`,
  },
  {
    id: 'cinderfall',
    name: 'Cinderfall',
    kind: 'modifier',
    maxRank: 3,
    requires: [['kindled-wounds', 1]],
    desc: (r) => `Foes that burn to death leave burning ground for ${[2, 3, 4][r - 1]} s.`,
  },
  {
    id: 'kindled-wounds',
    name: 'Kindled Wounds',
    kind: 'modifier',
    maxRank: 3,
    desc: (r) => `Hits set foes burning for 3 s at ${[4, 6, 8][r - 1]} damage per second.`,
  },
  {
    id: 'thornguard',
    name: 'Thornguard',
    kind: 'modifier',
    maxRank: 3,
    hero: 'warden',
    desc: (r) => `Foes that strike you take ${[8, 14, 20][r - 1]} damage.`,
  },
  {
    id: 'iron-wrath',
    name: 'Iron Wrath',
    kind: 'modifier',
    maxRank: 3,
    hero: 'warden',
    desc: (r) => `Wrath fills ${[25, 50, 75][r - 1]}% faster; the shockwave grows.`,
  },
  {
    id: 'pyre',
    name: 'Pyre',
    kind: 'modifier',
    maxRank: 3,
    desc: (r) => `Slain foes have a ${[20, 35, 50][r - 1]}% chance to explode.`,
  },
  {
    id: 'kindling',
    name: 'Kindling',
    kind: 'stat',
    maxRank: 8,
    desc: () => 'All damage +20%.',
  },
  {
    id: 'quickflame',
    name: 'Quickflame',
    kind: 'stat',
    maxRank: 8,
    desc: () => 'All weapon cooldowns ×0.88.',
  },
  {
    id: 'wide-ash',
    name: 'Wide Ash',
    kind: 'stat',
    maxRank: 5,
    desc: () => 'Area of effect +15%.',
  },
  {
    id: 'searing',
    name: 'Searing',
    kind: 'stat',
    maxRank: 3,
    desc: () => 'Bolts pierce one more foe.',
  },
  {
    id: 'long-fuse',
    name: 'Long Fuse',
    kind: 'stat',
    maxRank: 3,
    desc: () => 'Bolts fly 20% farther; lances reach 20% farther.',
  },
  {
    id: 'ashwalker',
    name: 'Ashwalker',
    kind: 'stat',
    maxRank: 3,
    desc: () => 'Move 10% faster.',
  },
  {
    id: 'ember-heart',
    name: 'Ember Heart',
    kind: 'stat',
    maxRank: 6,
    desc: () => '+20 max health, and heal 20.',
  },
  {
    id: 'soulpull',
    name: 'Soulpull',
    kind: 'stat',
    maxRank: 3,
    desc: () => 'Pick up embers from 40% farther.',
  },
  {
    id: 'smoulder',
    name: 'Smoulder',
    kind: 'stat',
    maxRank: 3,
    desc: () => 'Regenerate 0.5 health per second.',
  },
  {
    id: 'wheel-of-cinders',
    name: 'Wheel of Cinders',
    kind: 'resonance',
    maxRank: 1,
    requires: [
      ['cinder-orbit', 1],
      ['forked-flame', 1],
    ],
    desc: () => 'Embers that hit a foe loose a chained bolt at another.',
  },
  {
    id: 'funeral-pyre',
    name: 'Funeral Pyre',
    kind: 'resonance',
    maxRank: 1,
    requires: [
      ['ash-nova', 1],
      ['kindled-wounds', 1],
    ],
    desc: () => 'Nova damage is doubled on burning foes; nova kills explode.',
  },
  {
    id: 'cascading-ruin',
    name: 'Cascading Ruin',
    kind: 'resonance',
    maxRank: 1,
    requires: [
      ['splinter', 1],
      ['pyre', 1],
    ],
    desc: () => 'Every pyre explosion throws three splinters.',
  },
  {
    id: 'last-rite',
    name: 'Last Rite',
    kind: 'resonance',
    maxRank: 1,
    requires: [
      ['brimstone-bell', 2],
      ['pyre', 2],
    ],
    desc: () => 'Meteor kills always erupt; the bell calls one more meteor.',
  },
  {
    id: 'sunfall',
    name: 'Sunfall',
    kind: 'resonance',
    maxRank: 1,
    hero: 'pyromancer',
    requires: [
      ['ember-bolt', 3],
      ['brimstone-bell', 2],
    ],
    desc: () => 'Every 5th Ember Bolt kill calls a Brimstone meteor on the spot.',
  },
  {
    id: 'dawn-lance',
    name: 'Dawn Lance',
    kind: 'resonance',
    maxRank: 1,
    requires: [
      ['ember-lance', 1],
      ['forked-flame', 1],
    ],
    desc: () => 'Lances split into three forking bolts at the tip as they fade.',
  },
  {
    id: 'eclipse',
    name: 'Eclipse',
    kind: 'resonance',
    maxRank: 1,
    hero: 'shadowblade',
    requires: [
      ['shade-arc', 3],
      ['cinder-orbit', 2],
    ],
    desc: () => 'Orbiting embers become shadow blades that cut harder.',
  },
  {
    id: 'sun-bastion',
    name: 'Sun Bastion',
    kind: 'resonance',
    maxRank: 1,
    hero: 'warden',
    requires: [
      ['sunsteel-cleave', 3],
      ['sun-ward', 2],
    ],
    desc: () => 'Each cleave sends a ward pulse outward; Wrath fills 25% faster.',
  },
];

const BY_ID: Record<string, UpgradeDef> = {};
for (const u of UPGRADES) BY_ID[u.id] = u;

export function upgradeById(id: string): UpgradeDef | undefined {
  return BY_ID[id];
}

export function requirementsMet(w: World, u: UpgradeDef): boolean {
  if (!u.requires) return true;
  for (const [id, rank] of u.requires) if ((w.ranks[id] ?? 0) < rank) return false;
  return true;
}

/** Apply one rank of an upgrade: increment its rank and apply stat effects. */
export function applyUpgrade(w: World, id: string): void {
  const u = BY_ID[id];
  if (!u) return;
  const cur = w.ranks[id] ?? 0;
  if (cur >= u.maxRank) return;
  w.ranks[id] = cur + 1;
  switch (id) {
    case 'kindling':
      w.stats.damageMul += 0.2;
      break;
    case 'quickflame':
      w.stats.cooldownMul *= 0.88;
      break;
    case 'wide-ash':
      w.stats.areaMul += 0.15;
      break;
    case 'searing':
      w.stats.pierce += 1;
      break;
    case 'ashwalker':
      w.stats.speedMul += 0.1;
      break;
    case 'ember-heart':
      w.stats.maxHp += 20;
      w.heal(20);
      break;
    case 'soulpull':
      w.stats.magnet *= 1.4;
      break;
    case 'smoulder':
      w.stats.regen += 0.5;
      break;
    case 'long-fuse':
      w.stats.lifeMul += 0.2;
      break;
  }
}

/**
 * Three distinct offers. A resonance that is available always takes the first
 * slot; the rest are random distinct picks from the remaining pool.
 */
export function rollChoices(w: World): UpgradeDef[] {
  const pool = UPGRADES.filter(
    (u) =>
      (!u.hero || u.hero === w.hero.id) &&
      (w.ranks[u.id] ?? 0) < u.maxRank &&
      requirementsMet(w, u) &&
      !w.banished.includes(u.id) &&
      !w.hero.bannedUpgrades.includes(u.id),
  );
  const picks: UpgradeDef[] = [];
  const resonances = pool.filter((u) => u.kind === 'resonance');
  if (resonances.length > 0) {
    const r = resonances.splice(w.rng.int(resonances.length), 1)[0];
    picks.push(r);
    const at = pool.indexOf(r);
    if (at >= 0) pool.splice(at, 1);
  }
  const weightOf = (u: UpgradeDef): number =>
    ((w.ranks[u.id] ?? 0) >= 1 ? TUNING.ownedWeight : 1) * (w.hero.offerWeights[u.id] ?? 1);
  while (picks.length < 3 && pool.length > 0) {
    // Weighted draw without replacement: one rng.next() per slot against the
    // cumulative weight. ownedWeight = 1 reproduces the old uniform int(n) pick.
    let total = 0;
    for (const u of pool) total += weightOf(u);
    let r = w.rng.next() * total;
    let index = 0;
    for (; index < pool.length - 1; index++) {
      const weight = weightOf(pool[index]);
      if (r < weight) break;
      r -= weight;
    }
    picks.push(pool.splice(index, 1)[0]);
  }
  return picks;
}
