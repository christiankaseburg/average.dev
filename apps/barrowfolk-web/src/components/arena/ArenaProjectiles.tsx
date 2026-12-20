import { Suspense, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ProjectileSnapshot } from '@average.dev/barrowfolk-shared';
import { extractOrientedArrowGroup } from './character/characterAssets';
import { useCharacterAssets } from './character/useCharacterAssets';

function FallbackArrowMesh() {
  return (
    <>
      {/* Arrow shaft oriented along +Z */}
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.025, 0.025, 0.9, 6]} />
        <meshStandardMaterial color="#8b5a2b" roughness={0.8} />
      </mesh>
      {/* Arrowhead */}
      <mesh position={[0, 0, 0.5]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <coneGeometry args={[0.065, 0.22, 6]} />
        <meshStandardMaterial
          color="#e2e8f0"
          emissive="#f59e0b"
          emissiveIntensity={0.45}
          metalness={0.8}
          roughness={0.25}
        />
      </mesh>
      {/* Fletching */}
      <mesh position={[0, 0, -0.4]}>
        <boxGeometry args={[0.16, 0.02, 0.18]} />
        <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.35} />
      </mesh>
      <mesh position={[0, 0, -0.4]} rotation={[0, 0, Math.PI / 2]}>
        <boxGeometry args={[0.16, 0.02, 0.18]} />
        <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.35} />
      </mesh>
    </>
  );
}

function BlenderArrowModel() {
  const { browDrawScene } = useCharacterAssets();
  const arrowGroup = useMemo(
    () => extractOrientedArrowGroup(browDrawScene, 0.95),
    [browDrawScene]
  );

  if (arrowGroup.children.length === 0) {
    return <FallbackArrowMesh />;
  }

  return <primitive object={arrowGroup} />;
}

interface ArrowProjectileProps {
  id: string;
  projectilesRef: RefObject<Map<string, ProjectileSnapshot>>;
}

function ArrowProjectile({ id, projectilesRef }: ArrowProjectileProps) {
  const groupRef = useRef<THREE.Group>(null);
  const initializedRef = useRef(false);

  useFrame((_, delta) => {
    const group = groupRef.current;
    const target = projectilesRef.current?.get(id);
    if (!group || !target) return;

    if (!initializedRef.current) {
      group.position.set(target.x, target.y, target.z);
      group.rotation.y = target.rotationY;
      initializedRef.current = true;
      return;
    }

    const alpha = Math.min(1, delta * 28);
    group.position.x = THREE.MathUtils.lerp(group.position.x, target.x, alpha);
    group.position.y = THREE.MathUtils.lerp(group.position.y, target.y, alpha);
    group.position.z = THREE.MathUtils.lerp(group.position.z, target.z, alpha);
    group.rotation.y = target.rotationY;
  });

  return (
    <group ref={groupRef}>
      <Suspense fallback={<FallbackArrowMesh />}>
        <BlenderArrowModel />
      </Suspense>
    </group>
  );
}

export interface ArenaProjectilesProps {
  projectiles: ProjectileSnapshot[];
  projectilesRef: RefObject<Map<string, ProjectileSnapshot>>;
}

export function ArenaProjectiles({
  projectiles,
  projectilesRef,
}: ArenaProjectilesProps) {
  return (
    <group>
      {projectiles.map((proj) => (
        <ArrowProjectile key={proj.id} id={proj.id} projectilesRef={projectilesRef} />
      ))}
    </group>
  );
}
