// Passive relics offered by elite chests. Each is a strong boon with a real
// cost; the sim applies the effects by id (see World.applyRelic). Pure data.

export interface RelicDef {
  id: string;
  name: string;
  boon: string;
  cost: string;
}

export const RELICS: RelicDef[] = [
  {
    id: 'glass-ember',
    name: 'Glass Ember',
    boon: '+50% damage',
    cost: '−30% max health',
  },
  {
    id: 'ashen-pact',
    name: 'Ashen Pact',
    boon: 'embers worth +30%',
    cost: 'enemies move 15% faster',
  },
  {
    id: 'hollow-crown',
    name: 'Hollow Crown',
    boon: '+1 Ember Bolt and +1 lance per volley',
    cost: '−15% damage',
  },
  {
    id: 'wick-of-haste',
    name: 'Wick of Haste',
    boon: 'weapon cooldowns ×0.8',
    cost: 'dash cooldown ×1.4',
  },
  {
    id: 'cinder-heart',
    name: 'Cinder Heart',
    boon: 'your dash leaves a burning trail (player burn patches, as Cinderfall, along the dash path, 2 s, burn 6 dps)',
    cost: 'dash cooldown ×1.2',
  },
  {
    id: 'grave-lantern',
    name: 'Grave Lantern',
    boon: 'pickup radius +80%',
    cost: '−10 max health',
  },
  {
    id: 'martyrs-bell',
    name: "Martyr's Bell",
    boon: "when you take damage, a nova (radius 110, damage 20 × damage multiplier, source 'nova') bursts from you",
    cost: 'you take +20% damage',
  },
  {
    id: 'molten-shell',
    name: 'Molten Shell',
    boon: '+40 max health (and heal 40)',
    cost: 'move 10% slower',
  },
  {
    id: 'thorned-crown',
    name: 'Thorned Crown',
    boon: 'an enemy that touches you takes 30 damage',
    cost: '−1 banish (min 0)',
  },
  {
    id: 'ember-tithe',
    name: 'Ember Tithe',
    boon: '+2 rerolls now',
    cost: 'the next level-up offers only 2 cards',
  },
];

const BY_ID: Record<string, RelicDef> = {};
for (const r of RELICS) BY_ID[r.id] = r;

export function relicById(id: string): RelicDef | undefined {
  return BY_ID[id];
}
