import type { RefObject } from 'react';
import type { NpcSnapshot } from '@average.dev/barrowfolk-shared';
import { NpcEntity } from './NpcEntity';

export interface ArenaNpcsProps {
  npcs: NpcSnapshot[];
  npcsRef: RefObject<Map<string, NpcSnapshot>>;
}

export function ArenaNpcs({ npcs, npcsRef }: ArenaNpcsProps) {
  if (npcs.length === 0) return null;
  return (
    <group>
      {npcs.map((npc) => (
        <NpcEntity key={npc.id} id={npc.id} initialNpc={npc} npcsRef={npcsRef} />
      ))}
    </group>
  );
}
