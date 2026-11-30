// Optional burdens sworn before a run. Each pact makes the run harder and
// pays it back with richer embers. Pure data; the sim applies the effects by id.

export interface PactDef {
  id: string;
  name: string;
  /** The burden shown on the start screen. */
  burden: string;
}

/** Extra ember value per sworn pact (additive). */
export const PACT_EMBER_BONUS = 0.1;

export const PACTS: PactDef[] = [
  {
    id: 'pact-embers',
    name: 'Pact of Embers',
    burden: 'enemies have +25% health',
  },
  {
    id: 'pact-haste',
    name: 'Pact of Haste',
    burden: 'enemies move 15% faster',
  },
  {
    id: 'pact-teeth',
    name: 'Pact of Teeth',
    burden: 'enemies deal 30% more damage',
  },
  {
    id: 'pact-horde',
    name: 'Pact of the Horde',
    burden: '25% more regular spawns',
  },
  {
    id: 'pact-ash',
    name: 'Pact of Ash',
    burden: 'all healing is halved',
  },
];

const BY_ID: Record<string, PactDef> = {};
for (const p of PACTS) BY_ID[p.id] = p;

export function pactById(id: string): PactDef | undefined {
  return BY_ID[id];
}
