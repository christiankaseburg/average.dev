import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import type { ArenaItemSnapshot } from '@average.dev/barrowfolk-shared';

export interface OrbPickupVisualProps {
  item: ArenaItemSnapshot;
  color: string;
  index: number;
}

export function OrbPickupVisual({ item, color, index }: OrbPickupVisualProps) {
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const t = clock.getElapsedTime() + index * 0.7;
    mesh.rotation.y = t * 1.4;
    mesh.position.y = 0.65 + Math.sin(t * 2.4) * 0.14;
  });

  return (
    <mesh ref={meshRef} position={[0, 0.65, 0]} castShadow>
      {item.kind === 'weapon' ? (
        <octahedronGeometry args={[0.32, 0]} />
      ) : (
        <boxGeometry args={[0.42, 0.42, 0.42]} />
      )}
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={0.45}
        roughness={0.3}
        metalness={0.4}
      />
    </mesh>
  );
}
