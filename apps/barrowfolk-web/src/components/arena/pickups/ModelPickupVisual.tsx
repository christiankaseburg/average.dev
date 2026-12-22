import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import type { ArenaItemSnapshot } from '@average.dev/barrowfolk-shared';
import {
  extractStaticItemGroup,
  getItemMeshNames,
} from '../character/characterAssets';
import { useCharacterAssets } from '../character/useCharacterAssets';
import { OrbPickupVisual } from './OrbPickupVisual';

export interface ModelPickupVisualProps {
  item: ArenaItemSnapshot;
  color: string;
  index: number;
}

export function ModelPickupVisual({ item, color, index }: ModelPickupVisualProps) {
  const { browDrawScene, swordScene } = useCharacterAssets();
  const groupRef = useRef<THREE.Group>(null);

  const meshNames = useMemo(() => getItemMeshNames(item), [item]);
  const meshKey = meshNames.join('|');

  const modelGroup = useMemo(
    () => extractStaticItemGroup(browDrawScene, swordScene, meshNames, 0.95),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [browDrawScene, swordScene, meshKey]
  );

  useFrame(({ clock }) => {
    const group = groupRef.current;
    if (!group) return;
    const t = clock.getElapsedTime() + index * 0.7;
    group.rotation.y = t * 1.15;
    group.position.y = 0.4 + Math.sin(t * 2.2) * 0.1;
  });

  const hasExtractedMeshes = (modelGroup.children[0]?.children.length ?? 0) > 0;
  if (meshNames.length === 0 || !hasExtractedMeshes) {
    return <OrbPickupVisual item={item} color={color} index={index} />;
  }

  return (
    <group ref={groupRef} position={[0, 0.4, 0]}>
      <primitive object={modelGroup} />
    </group>
  );
}
