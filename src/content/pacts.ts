// Optional pacts sworn before a run. Each pact raises the danger and grants a
// matching power boon. Pure data; the sim applies the effects by id.

export interface PactDef {
  id: string;
  name: string;
  /** The burden shown on the start screen. */
  burden: string;
  /** The power boon shown on the start screen. */
  boon: string;
}

export const PACTS: PactDef[] = [
  {
    id: 'pact-embers',
    name: 'Pact of Embers',
    burden: 'enemies have +25% health',
    boon: 'your damage ×1.2',
  },
  {
    id: 'pact-haste',
    name: 'Pact of Haste',
    burden: 'enemies move 15% faster',
    boon: 'move ×1.15 and dash cooldown ×0.85',
  },
  {
    id: 'pact-teeth',
    name: 'Pact of Teeth',
    burden: 'enemies deal 30% more damage',
    boon: '+50 max health and armour 2',
  },
  {
    id: 'pact-horde',
    name: 'Pact of the Horde',
    burden: '25% more regular spawns',
    boon: 'weapon cooldowns ×0.85',
  },
  {
    id: 'pact-ash',
    name: 'Pact of Ash',
    burden: 'all healing is halved',
    boon: '+0.2 area and magnet ×1.3',
  },
];

const BY_ID: Record<string, PactDef> = {};
for (const p of PACTS) BY_ID[p.id] = p;

export function pactById(id: string): PactDef | undefined {
  return BY_ID[id];
}
