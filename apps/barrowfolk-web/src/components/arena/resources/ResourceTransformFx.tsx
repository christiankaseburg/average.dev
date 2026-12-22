import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ResourceType } from '@average.dev/barrowfolk-shared';
import {
  MAP_ASSET_REGISTRY,
  createProceduralMapParts,
  disposeInstancedParts,
  extractNormalizedInstancedMeshParts,
  type InstancedMeshPart,
} from '../map/mapAssets';
import {
  createResourceDissolveMaterial,
  createShockwaveRingMaterial,
} from './resourceTransformShaders';

export interface ResourceFxEvent {
  id: number;
  kind: 'hit' | 'deplete';
  resourceType: ResourceType;
  x: number;
  z: number;
  rotationY: number;
}

interface ParticleState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  vrx: number;
  vry: number;
  scale: number;
}

class FxErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

function seededRand(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function buildParticles(
  seed: number,
  count: number,
  isStone: boolean,
  isDeplete: boolean
): ParticleState[] {
  const list: ParticleState[] = [];
  for (let i = 0; i < count; i += 1) {
    const r1 = seededRand(seed + i * 1.31);
    const r2 = seededRand(seed + i * 2.77);
    const r3 = seededRand(seed + i * 4.19);
    const r4 = seededRand(seed + i * 6.07);
    const angle = r1 * Math.PI * 2;
    const speed = (isDeplete ? 1.8 : 1.1) + r2 * (isDeplete ? 3.2 : 1.6);
    list.push({
      x: (r3 - 0.5) * (isStone ? 0.9 : 0.7),
      y: isStone ? 0.4 + r4 * 0.9 : 0.9 + r4 * 2.1,
      z: (r4 - 0.5) * (isStone ? 0.9 : 0.7),
      vx: Math.cos(angle) * speed,
      vy: (isDeplete ? 2.6 : 1.8) + r3 * (isStone ? 3.0 : 2.2),
      vz: Math.sin(angle) * speed,
      rx: r1 * Math.PI,
      ry: r2 * Math.PI,
      vrx: (r3 - 0.5) * 9,
      vry: (r4 - 0.5) * 9,
      scale: (isDeplete ? 0.14 : 0.1) + r2 * (isStone ? 0.16 : 0.12),
    });
  }
  return list;
}

function ShockwaveRing({
  kind,
  maxRadius,
  duration,
}: {
  kind: ResourceType;
  maxRadius: number;
  duration: number;
}) {
  const elapsedRef = useRef(0);
  const meshRef = useRef<THREE.Mesh>(null);
  const material = useMemo(() => createShockwaveRingMaterial(kind), [kind]);
  const geometry = useMemo(() => new THREE.PlaneGeometry(maxRadius * 2, maxRadius * 2), [maxRadius]);

  useEffect(() => {
    return () => {
      material.dispose();
      geometry.dispose();
    };
  }, [material, geometry]);

  useFrame((_, delta) => {
    elapsedRef.current += delta;
    const progress = Math.min(1, elapsedRef.current / duration);
    material.uniforms.uProgress.value = progress;
    if (meshRef.current) {
      meshRef.current.visible = progress < 1;
    }
  });

  return (
    <mesh
      ref={meshRef}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0.06, 0]}
      geometry={geometry}
      material={material}
      raycast={() => null}
    />
  );
}

function ParticleBurst({
  seed,
  kind,
  count,
  duration,
  isDeplete,
}: {
  seed: number;
  kind: ResourceType;
  count: number;
  duration: number;
  isDeplete: boolean;
}) {
  const isStone = kind === 'stone';
  const elapsedRef = useRef(0);
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const particles = useMemo(
    () => buildParticles(seed, count, isStone, isDeplete),
    [seed, count, isStone, isDeplete]
  );
  const geometry = useMemo(
    () =>
      isStone
        ? new THREE.DodecahedronGeometry(1, 0)
        : new THREE.BoxGeometry(1.1, 0.35, 0.9),
    [isStone]
  );
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: isStone ? '#c2b69e' : isDeplete ? '#6d8f44' : '#8d6239',
        roughness: 0.92,
        flatShading: true,
      }),
    [isStone, isDeplete]
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dt = Math.min(delta, 0.05);
    elapsedRef.current += dt;
    const t = Math.min(1, elapsedRef.current / duration);
    const fadeScale = 1 - t * t;
    const gravity = isStone ? 12.5 : 8.2;

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      p.vy -= gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;

      if (p.y < 0.06) {
        p.y = 0.06;
        p.vy *= isStone ? -0.35 : -0.15;
        p.vx *= 0.65;
        p.vz *= 0.65;
      }

      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, 0);
      dummy.scale.setScalar(Math.max(0.001, p.scale * fadeScale));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, particles.length]}
      castShadow={false}
      receiveShadow={false}
      frustumCulled={false}
      raycast={() => null}
    />
  );
}

function ShaderMeshTransform({
  parts,
  event,
  onComplete,
}: {
  parts: readonly InstancedMeshPart[];
  event: ResourceFxEvent;
  onComplete: (id: number) => void;
}) {
  const isStone = event.resourceType === 'stone';
  const duration = isStone ? 0.95 : 1.25;
  const elapsedRef = useRef(0);
  const doneRef = useRef(false);
  const pivotRef = useRef<THREE.Group>(null);
  const fallYaw = useMemo(() => event.rotationY + Math.PI / 3, [event.rotationY]);

  const shaderMaterials = useMemo(() => {
    const height = isStone ? 1.45 : 4.2;
    return parts.map((part) => {
      const std = part.material instanceof THREE.MeshStandardMaterial ? part.material : null;
      return createResourceDissolveMaterial(event.resourceType, {
        baseMap: std?.map ?? null,
        baseColorHex: std?.color ? `#${std.color.getHexString()}` : undefined,
        height,
      });
    });
  }, [parts, event.resourceType, isStone]);

  useEffect(() => {
    return () => {
      for (const mat of shaderMaterials) {
        mat.dispose();
      }
      disposeInstancedParts(parts);
    };
  }, [shaderMaterials, parts]);

  useFrame((_, delta) => {
    if (doneRef.current) return;
    elapsedRef.current += delta;
    const t = Math.min(1, elapsedRef.current / duration);

    const dissolveProgress = isStone
      ? Math.max(0, Math.min(1, t / 0.92))
      : Math.max(0, Math.min(1, (t - 0.28) / 0.72));

    for (const mat of shaderMaterials) {
      mat.uniforms.uTime.value = elapsedRef.current;
      mat.uniforms.uProgress.value = dissolveProgress;
    }

    if (!isStone && pivotRef.current) {
      const fallT = Math.min(1, elapsedRef.current / 0.56);
      const easedFall = fallT * fallT * fallT;
      pivotRef.current.rotation.z = -easedFall * (Math.PI * 0.44);
    }

    if (t >= 1) {
      doneRef.current = true;
      onComplete(event.id);
    }
  });

  return (
    <group position={[event.x, 0, event.z]}>
      <group rotation={[0, fallYaw, 0]}>
        <group ref={pivotRef}>
          {parts.map((part, idx) => (
            <mesh
              key={idx}
              geometry={part.geometry}
              material={shaderMaterials[idx]}
              castShadow
              receiveShadow={false}
              raycast={() => null}
            />
          ))}
        </group>
      </group>
      <ParticleBurst
        seed={event.id}
        kind={event.resourceType}
        count={isStone ? 22 : 18}
        duration={isStone ? 0.9 : 1.15}
        isDeplete
      />
      <ShockwaveRing
        kind={event.resourceType}
        maxRadius={isStone ? 2.4 : 2.8}
        duration={isStone ? 0.72 : 0.88}
      />
    </group>
  );
}

function ProceduralDepleteFx({
  event,
  onComplete,
}: {
  event: ResourceFxEvent;
  onComplete: (id: number) => void;
}) {
  const assetId = event.resourceType === 'wood' ? 'olive_tree' : 'limestone_boulder';
  const parts = useMemo(() => createProceduralMapParts(assetId), [assetId]);
  return <ShaderMeshTransform parts={parts} event={event} onComplete={onComplete} />;
}

function GltfDepleteFx({
  event,
  modelUrl,
  onComplete,
}: {
  event: ResourceFxEvent;
  modelUrl: string;
  onComplete: (id: number) => void;
}) {
  const assetId = event.resourceType === 'wood' ? 'olive_tree' : 'limestone_boulder';
  const gltf = useGLTF(modelUrl, false, true);
  const parts = useMemo(
    () => extractNormalizedInstancedMeshParts(gltf.scene, MAP_ASSET_REGISTRY[assetId]),
    [gltf.scene, assetId]
  );
  return <ShaderMeshTransform parts={parts} event={event} onComplete={onComplete} />;
}

function HitBurstEffect({
  event,
  onComplete,
}: {
  event: ResourceFxEvent;
  onComplete: (id: number) => void;
}) {
  const elapsedRef = useRef(0);
  const doneRef = useRef(false);

  useFrame((_, delta) => {
    if (doneRef.current) return;
    elapsedRef.current += delta;
    if (elapsedRef.current >= 0.55) {
      doneRef.current = true;
      onComplete(event.id);
    }
  });

  return (
    <group position={[event.x, 0, event.z]}>
      <ParticleBurst
        seed={event.id}
        kind={event.resourceType}
        count={12}
        duration={0.55}
        isDeplete={false}
      />
      <ShockwaveRing kind={event.resourceType} maxRadius={1.35} duration={0.4} />
    </group>
  );
}

export interface ResourceTransformFxProps {
  events: readonly ResourceFxEvent[];
  onComplete: (id: number) => void;
}

export function ResourceTransformFx({ events, onComplete }: ResourceTransformFxProps) {
  if (events.length === 0) return null;

  return (
    <group>
      {events.map((event) => {
        if (event.kind === 'hit') {
          return <HitBurstEffect key={event.id} event={event} onComplete={onComplete} />;
        }
        const assetId = event.resourceType === 'wood' ? 'olive_tree' : 'limestone_boulder';
        const modelUrl = MAP_ASSET_REGISTRY[assetId].modelUrl;
        const fallback = (
          <ProceduralDepleteFx event={event} onComplete={onComplete} />
        );
        if (!modelUrl) {
          return <group key={event.id}>{fallback}</group>;
        }
        return (
          <FxErrorBoundary key={event.id} fallback={fallback}>
            <Suspense fallback={fallback}>
              <GltfDepleteFx
                event={event}
                modelUrl={modelUrl}
                onComplete={onComplete}
              />
            </Suspense>
          </FxErrorBoundary>
        );
      })}
    </group>
  );
}
