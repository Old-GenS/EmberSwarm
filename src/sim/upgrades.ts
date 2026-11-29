// Level-up upgrades. Placeholder stat upgrades for the scaffold; behaviour-changing
// upgrades (chain, orbit, split, on-kill effects) replace most of these next.
import type { World } from './world';

export interface UpgradeDef {
  id: string;
  name: string;
  desc: string;
  maxRank: number;
  apply: (w: World) => void;
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'kindling', name: 'Kindling', desc: 'Ember Bolt deals +25% damage.', maxRank: 5, apply: (w) => (w.stats.damageMul += 0.25) },
  { id: 'quickflame', name: 'Quickflame', desc: 'Ember Bolt fires 20% faster.', maxRank: 5, apply: (w) => (w.stats.fireRateMul *= 1.2) },
  { id: 'twin-flame', name: 'Twin Flame', desc: 'Ember Bolt fires one more bolt.', maxRank: 4, apply: (w) => (w.stats.projectiles += 1) },
  { id: 'searing', name: 'Searing', desc: 'Bolts pierce one more enemy.', maxRank: 4, apply: (w) => (w.stats.pierce += 1) },
  { id: 'ashwalker', name: 'Ashwalker', desc: 'Move 10% faster.', maxRank: 3, apply: (w) => (w.stats.speedMul += 0.1) },
  {
    id: 'ember-heart',
    name: 'Ember Heart',
    desc: '+20 max health, and heal 20.',
    maxRank: 5,
    apply: (w) => {
      w.stats.maxHp += 20;
      w.hp = Math.min(w.stats.maxHp, w.hp + 20);
    },
  },
  { id: 'soulpull', name: 'Soulpull', desc: 'Pick up embers from 40% farther.', maxRank: 3, apply: (w) => (w.stats.magnet *= 1.4) },
  { id: 'smoulder', name: 'Smoulder', desc: 'Regenerate 0.5 health per second.', maxRank: 3, apply: (w) => (w.stats.regen += 0.5) },
];
