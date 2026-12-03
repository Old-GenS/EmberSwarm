/** Scenery props scattered by world cell. Pure data; the renderer places them. */
export interface PropDef {
  id: string;
  file: string;
  size: number;
  weight: number;
  flat: boolean;
}

export const PROPS: PropDef[] = [
  { id: 'pillar', file: 'assets/props/pillar.webp', size: 120, weight: 2, flat: false },
  { id: 'graves', file: 'assets/props/graves.webp', size: 90, weight: 3, flat: false },
  { id: 'bones', file: 'assets/props/bones.webp', size: 80, weight: 2, flat: false },
  { id: 'brazier', file: 'assets/props/brazier.webp', size: 80, weight: 2, flat: false },
  { id: 'arch', file: 'assets/props/arch.webp', size: 130, weight: 1, flat: false },
  { id: 'stump', file: 'assets/props/stump.webp', size: 85, weight: 2, flat: false },
  { id: 'angel', file: 'assets/props/angel.webp', size: 95, weight: 1, flat: false },
  { id: 'coffin', file: 'assets/props/coffin.webp', size: 100, weight: 1, flat: false },
  { id: 'rubble', file: 'assets/props/rubble.webp', size: 95, weight: 3, flat: false },
  { id: 'crack', file: 'assets/props/crack.webp', size: 140, weight: 3, flat: true },
];
