import { useRef, type RefObject } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PlayerSnapshot } from '@average.dev/barrowfolk-shared';

const REMOTE_COLORS: readonly string[] = [
  '#38bdf8',
  '#34d399',
  '#a78bfa',
  '#fb7185',
  '#fb923c',
  '#818cf8',
];

function getPlayerColor(seed: string, isLocal: boolean): string {
  if (isLocal) return '#f3c97b';
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash + seed.charCodeAt(i) * (i + 1)) % REMOTE_COLORS.length;
  }
  return REMOTE_COLORS[hash];
}

function lerpAngle(current: number, target: number, factor: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * factor;
}

export interface BoxPlayerProps {
  sessionId: string;
  name: string;
  isHost: boolean;
  isLocal: boolean;
  playersRef: RefObject<Map<string, PlayerSnapshot>>;
}

export function BoxPlayer({
  sessionId,
  name,
  isHost,
  isLocal,
  playersRef,
}: BoxPlayerProps) {
  const groupRef = useRef<THREE.Group>(null);
  const initializedRef = useRef(false);
  const color = getPlayerColor(sessionId || name, isLocal);

  useFrame((_, delta) => {
    const group = groupRef.current;
    const target = playersRef.current?.get(sessionId);
    if (!group || !target) return;

    if (!initializedRef.current) {
      group.position.set(target.x, target.y, target.z);
      group.rotation.y = target.rotationY;
      initializedRef.current = true;
      return;
    }

    const alpha = Math.min(1, delta * 18);
    group.position.x = THREE.MathUtils.lerp(group.position.x, target.x, alpha);
    group.position.y = THREE.MathUtils.lerp(group.position.y, target.y, alpha);
    group.position.z = THREE.MathUtils.lerp(group.position.z, target.z, alpha);
    group.rotation.y = lerpAngle(group.rotation.y, target.rotationY, alpha);
  });

  return (
    <group ref={groupRef}>
      {/* Main box body (bottom rests cleanly on y = 0) */}
      <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          color={color}
          roughness={0.45}
          metalness={0.15}
          emissive={isLocal ? '#6e4e18' : '#000000'}
          emissiveIntensity={isLocal ? 0.35 : 0}
        />
      </mesh>

      {/* Front-facing visor bar (+Z) to show player facing direction */}
      <mesh position={[0, 0.65, 0.46]} castShadow>
        <boxGeometry args={[0.56, 0.16, 0.12]} />
        <meshStandardMaterial color="#0f172a" roughness={0.2} metalness={0.5} />
      </mesh>

      {/* Floating nameplate */}
      <Html position={[0, 1.5, 0]} center distanceFactor={14} style={{ pointerEvents: 'none' }}>
        <div
          style={{
            padding: '2px 8px',
            borderRadius: '999px',
            background: 'rgba(11, 14, 20, 0.82)',
            border: isLocal
              ? '1px solid rgba(243, 201, 123, 0.7)'
              : '1px solid rgba(255, 255, 255, 0.2)',
            color: isLocal ? '#f6e3ba' : '#edf2f7',
            fontSize: '12px',
            fontWeight: 600,
            fontFamily: 'Inter, system-ui, sans-serif',
            whiteSpace: 'nowrap',
            userSelect: 'none',
          }}
        >
          {isHost ? '★ ' : ''}
          {name}
          {isLocal ? ' (You)' : ''}
        </div>
      </Html>
    </group>
  );
}
