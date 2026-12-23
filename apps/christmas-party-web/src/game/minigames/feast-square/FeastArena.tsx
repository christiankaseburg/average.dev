import { useEffect, useMemo } from 'react';
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { StaticProps, seededRandom, type PropTransform } from '../shared/StaticProps';
import { useGameRuntime } from '../../core/runtime';
import { getActiveFeastMap } from './feastWorld';

function createPlazaTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#eef6ff';
  ctx.fillRect(0, 0, 256, 256);

  // Soft snow-cobblestone checker tiles for clear spatial movement feedback
  ctx.fillStyle = '#dcebfa';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);

  ctx.strokeStyle = 'rgba(165, 200, 232, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 124);
  ctx.strokeRect(130, 2, 124, 124);
  ctx.strokeRect(2, 130, 124, 124);
  ctx.strokeRect(130, 130, 124, 124);

  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function buildFenceTransforms(halfExtent: number, segmentLen: number): PropTransform[] {
  const out: PropTransform[] = [];
  const count = Math.round((halfExtent * 2) / segmentLen);
  for (let i = 0; i < count; i += 1) {
    const offset = -halfExtent + segmentLen * (i + 0.5);
    out.push({ x: offset, y: 0, z: -halfExtent, rotY: 0, scale: 1 });
    out.push({ x: offset, y: 0, z: halfExtent, rotY: Math.PI, scale: 1 });
    out.push({ x: -halfExtent, y: 0, z: offset, rotY: Math.PI / 2, scale: 1 });
    out.push({ x: halfExtent, y: 0, z: offset, rotY: -Math.PI / 2, scale: 1 });
  }
  return out;
}

function buildOuterTrees(halfExtent: number): PropTransform[] {
  const rng = seededRandom(2026);
  const out: PropTransform[] = [];
  const count = 28;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    const dist = halfExtent + 7 + rng() * 10;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const pad = Math.max(Math.abs(x), Math.abs(z)) < halfExtent + 4.5 ? 1.35 : 1;
    out.push({
      x: x * pad,
      y: 0,
      z: z * pad,
      rotY: rng() * Math.PI * 2,
      scale: 1.4 + rng() * 1.1,
    });
  }
  return out;
}

/**
 * Festive fenced Feast Square plaza: snowy cobblestone floor matching `halfExtent`,
 * giant unconsumable centerpiece Christmas tree(s) matching server cylinder colliders,
 * candy-cane perimeter fence, and outer pine ring.
 */
export function FeastArena() {
  const runtime = useGameRuntime();
  const map = useMemo(() => getActiveFeastMap(), []);
  const size = map.halfExtent * 2;

  const plazaTex = useMemo(() => createPlazaTexture(), []);
  const fences = useMemo(
    () => buildFenceTransforms(map.halfExtent, map.fenceSegmentLength),
    [map.halfExtent, map.fenceSegmentLength],
  );
  const outerTrees = useMemo(() => buildOuterTrees(map.halfExtent), [map.halfExtent]);

  const obstacleGroups = useMemo(() => {
    const grouped = new Map<string, PropTransform[]>();
    for (const obs of map.obstacles) {
      const list = grouped.get(obs.assetKey) ?? [];
      list.push({ x: obs.x, y: 0, z: obs.z, rotY: obs.rotY ?? 0, scale: obs.scale });
      grouped.set(obs.assetKey, list);
    }
    return [...grouped.entries()];
  }, [map.obstacles]);

  useEffect(() => () => plazaTex?.dispose(), [plazaTex]);

  return (
    <group>
      {/* Wide outer snowfield */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.06, 0]} receiveShadow={runtime.quality.shadows}>
        <planeGeometry args={[180, 180]} />
        <meshLambertMaterial color="#e6f2fc" />
      </mesh>

      {/* Playable plaza floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow={runtime.quality.shadows}>
        <planeGeometry args={[size, size]} />
        <meshLambertMaterial map={plazaTex ?? undefined} color="#ffffff" />
      </mesh>

      {/* Soft snow mounds flush beneath unconsumable centerpiece obstacles (no eat ring) */}
      {map.obstacles.map((obs) => (
        <mesh
          key={obs.id}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[obs.x, 0.008, obs.z]}
          receiveShadow={runtime.quality.shadows}
        >
          <circleGeometry args={[obs.radius * 1.12, 28]} />
          <meshLambertMaterial color="#f7fbff" />
        </mesh>
      ))}

      {/* Giant unconsumable centerpiece Christmas tree (and any future map obstacles) */}
      {obstacleGroups.map(([assetKey, transforms]) => (
        <StaticProps
          key={assetKey}
          assetKey={assetKey}
          transforms={transforms}
          castShadow={runtime.quality.shadows}
        />
      ))}

      {/* Candy-cane perimeter fence matching server BoxColliders */}
      <StaticProps assetKey="candy_fence" transforms={fences} castShadow={runtime.quality.shadows} />

      {/* Cozy pine forest ringing the outside of the square */}
      <StaticProps assetKey="christmas_tree" transforms={outerTrees} castShadow={false} />
    </group>
  );
}
