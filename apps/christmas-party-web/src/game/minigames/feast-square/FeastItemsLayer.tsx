import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  Color,
  DoubleSide,
  Euler,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three';
import {
  FEAST_ITEMS,
  FEAST_ITEM_KINDS,
  canEatItem,
  type FeastItemKind,
  type GameEvent,
} from '@average.dev/christmas-party-shared';
import { useInstancedGroup, useModelParts } from '../../../assets/InstancedGroup';
import { useGameRuntime } from '../../core/runtime';

const SWALLOW_SECONDS = 0.28;
const RESPAWN_POP_SECONDS = 0.32;
const RING_Y = 0.03;
const MAX_RINGS = 128;

const CAPACITY_BY_KIND: Readonly<Record<FeastItemKind, number>> = {
  peppermint: 28,
  ginger_cookie: 28,
  marshmallow: 28,
  cocoa_mug: 14,
  candy_cane: 14,
  present_stack: 14,
  snow_pile: 8,
  lamp_post: 8,
  bumper_snowman: 8,
  christmas_tree: 8,
  gingerbread_house: 8,
  golden_star: 4,
};

interface SwallowAnim {
  kind: FeastItemKind;
  startX: number;
  startY: number;
  startZ: number;
  rotY: number;
  eaterId: string;
  eaterX: number;
  eaterZ: number;
  elapsed: number;
}

interface EntityRecord {
  id: string;
  kind: FeastItemKind;
  x: number;
  z: number;
  rotY: number;
  state: string;
  stateTimer: number;
  seed: number;
}

const COLOR_EDIBLE = new Color('#2ecc71');
const COLOR_LOCKED = new Color('#e63946');
const COLOR_STAR = new Color('#ffd23f');

const tmpPos = new Vector3();
const tmpQuat = new Quaternion();
const tmpEuler = new Euler();
const tmpScale = new Vector3();
const tmpMatrix = new Matrix4();
const ZERO_SCALE = new Vector3(0.0001, 0.0001, 0.0001);

export function elasticPop(t: number): number {
  if (t >= 1) return 1;
  const clamped = Math.max(0, t);
  return 1 - Math.pow(1 - clamped, 3) * Math.cos(clamped * Math.PI * 1.5);
}

/**
 * Tracks client-side `'eaten' -> 'ready'` transitions so initially spawned `'ready'` items
 * (whose server `stateTimer` stays 0) render at full scale 1, while respawning items pop in.
 */
export function advanceReadyPopScale(
  id: string,
  state: string,
  dt: number,
  prevStates: Map<string, string>,
  popTimers: Map<string, number>,
): number {
  const prev = prevStates.get(id);
  prevStates.set(id, state);
  if (state !== 'ready') {
    popTimers.delete(id);
    return 1;
  }
  if (prev === 'eaten') {
    popTimers.set(id, 0);
  }
  const timer = popTimers.get(id);
  if (timer === undefined) return 1;
  const next = timer + Math.max(0, dt);
  if (next >= RESPAWN_POP_SECONDS) {
    popTimers.delete(id);
    return 1;
  }
  popTimers.set(id, next);
  return elasticPop(next / RESPAWN_POP_SECONDS);
}

/** One instanced mesh group for a single edible item kind, populated by the parent frame loop. */
function KindMeshPool({
  kind,
  register,
  castShadow,
}: {
  kind: FeastItemKind;
  register: (kind: FeastItemKind, group: ReturnType<typeof useInstancedGroup> | null) => void;
  castShadow: boolean;
}) {
  const spec = FEAST_ITEMS[kind];
  const parts = useModelParts(spec.assetKey);
  const group = useInstancedGroup(parts, CAPACITY_BY_KIND[kind], { castShadow, receiveShadow: false });

  useEffect(() => {
    register(kind, group);
    return () => register(kind, null);
  }, [kind, group, register]);

  return <primitive object={group.root} />;
}

/**
 * Renders every Feast Square edible item plus a crisp ground ring under each active object:
 * - Bright green pulsing ring when the local player is big enough to eat it.
 * - Gold ring for Golden Star power-ups.
 * - Muted red ring when the object is still too big.
 * Also animates a playful parabolic swallow arc into the eater on `feast_eat_item`.
 */
export function FeastItemsLayer() {
  const runtime = useGameRuntime();

  const poolsRef = useRef(new Map<FeastItemKind, ReturnType<typeof useInstancedGroup>>());
  const swallowsRef = useRef(new Map<string, SwallowAnim>());
  const prevStatesRef = useRef(new Map<string, string>());
  const popTimersRef = useRef(new Map<string, number>());
  const ringMeshRef = useRef<InstancedMesh>(null);
  const recordsRef = useRef<EntityRecord[]>([]);

  const ringAssets = useMemo(() => {
    const geometry = new RingGeometry(0.8, 1.0, 24);
    const material = new MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.78,
      side: DoubleSide,
      depthWrite: false,
    });
    return { geometry, material };
  }, []);

  useEffect(
    () => () => {
      ringAssets.geometry.dispose();
      ringAssets.material.dispose();
    },
    [ringAssets],
  );

  const registerPool = useMemo(
    () => (kind: FeastItemKind, group: ReturnType<typeof useInstancedGroup> | null) => {
      if (group) poolsRef.current.set(kind, group);
      else poolsRef.current.delete(kind);
    },
    [],
  );

  useEffect(() => {
    const mesh = ringMeshRef.current;
    if (!mesh) return;
    for (let i = 0; i < MAX_RINGS; i += 1) mesh.setColorAt(i, COLOR_EDIBLE);
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);

  useEffect(() => {
    const off = runtime.store.onGameEvent((event: GameEvent) => {
      if (event.type !== 'feast_eat_item') return;
      const sample = runtime.store.transforms.latest(`e:${event.entityId}`);
      if (!sample) return;
      swallowsRef.current.set(event.entityId, {
        kind: event.kind,
        startX: sample.x,
        startY: event.kind === 'golden_star' ? 0.68 : sample.y,
        startZ: sample.z,
        rotY: sample.rotY,
        eaterId: event.sessionId,
        eaterX: event.eaterX,
        eaterZ: event.eaterZ,
        elapsed: 0,
      });
    });
    return off;
  }, [runtime]);

  useFrame(({ clock }, dt) => {
    const clampedDt = Math.min(dt, 0.1);
    const time = clock.elapsedTime;
    const selfId = runtime.store.getSnapshot().selfSessionId;
    const selfScore = runtime.store.transforms.latest(`p:${selfId}`)?.feast?.score ?? 0;

    // Gather latest entity records
    const records = recordsRef.current;
    records.length = 0;
    runtime.store.transforms.forEachPrefix('e:', (key, sample) => {
      const id = key.slice(2);
      const kind = inferKind(id, sample.kind);
      if (!kind) return;
      records.push({
        id,
        kind,
        x: sample.x,
        z: sample.z,
        rotY: sample.rotY,
        state: sample.state || 'ready',
        stateTimer: sample.stateTimer,
        seed: id.charCodeAt(id.length - 1) * 1.37,
      });
    });

    const cursors = new Map<FeastItemKind, number>();
    let ringCount = 0;
    const ringMesh = ringMeshRef.current;

    const writeItem = (kind: FeastItemKind, px: number, py: number, pz: number, ry: number, s: number): void => {
      const pool = poolsRef.current.get(kind);
      if (!pool) return;
      const idx = cursors.get(kind) ?? 0;
      if (idx >= pool.count) return;
      tmpPos.set(px, py, pz);
      tmpQuat.setFromEuler(tmpEuler.set(0, ry, 0));
      tmpScale.setScalar(Math.max(0.0001, s));
      pool.setMatrix(idx, tmpMatrix.compose(tmpPos, tmpQuat, tmpScale));
      cursors.set(kind, idx + 1);
    };

    const writeRing = (x: number, z: number, r: number, color: Color): void => {
      if (!ringMesh || ringCount >= MAX_RINGS) return;
      tmpPos.set(x, RING_Y, z);
      tmpQuat.setFromEuler(tmpEuler.set(-Math.PI / 2, 0, 0));
      tmpScale.setScalar(Math.max(0.0001, r));
      ringMesh.setMatrixAt(ringCount, tmpMatrix.compose(tmpPos, tmpQuat, tmpScale));
      ringMesh.setColorAt(ringCount, color);
      ringCount += 1;
    };

    // Draw ready items & their ground rings
    for (let i = 0; i < records.length; i += 1) {
      const rec = records[i];
      const pop = advanceReadyPopScale(
        rec.id,
        rec.state,
        clampedDt,
        prevStatesRef.current,
        popTimersRef.current,
      );
      if (rec.state !== 'ready') continue;
      const spec = FEAST_ITEMS[rec.kind];
      const edible = canEatItem(selfScore, rec.kind);
      const bob = spec.spins ? Math.sin(time * 2.6 + rec.seed) * 0.08 : 0;
      const baseY = rec.kind === 'golden_star' ? 0.68 : 0;
      const spin = spec.spins ? rec.rotY + time * 1.4 : rec.rotY;

      writeItem(rec.kind, rec.x, baseY + bob, rec.z, spin, spec.scale * pop);

      const pulse = edible ? 1 + Math.sin(time * 4.5 + rec.seed) * 0.07 : 1;
      const ringColor = rec.kind === 'golden_star' ? COLOR_STAR : edible ? COLOR_EDIBLE : COLOR_LOCKED;
      writeRing(rec.x, rec.z, spec.radius * 1.15 * pulse * pop, ringColor);
    }

    // Draw active swallow animations (smooth hop + spin + shrink into eater)
    swallowsRef.current.forEach((sw, id) => {
      sw.elapsed += clampedDt;
      const t = Math.min(1, sw.elapsed / SWALLOW_SECONDS);
      if (t >= 1) {
        swallowsRef.current.delete(id);
        return;
      }
      const eaterPose = runtime.poses.get(sw.eaterId);
      const tx = eaterPose?.valid ? eaterPose.x : sw.eaterX;
      const tz = eaterPose?.valid ? eaterPose.z : sw.eaterZ;
      const ty = eaterPose?.valid ? eaterPose.y + 0.65 * (eaterPose.scale || 1) : 0.7;

      const ease = t * t;
      const px = sw.startX + (tx - sw.startX) * ease;
      const pz = sw.startZ + (tz - sw.startZ) * ease;
      const py = sw.startY + (ty - sw.startY) * ease + Math.sin(t * Math.PI) * 1.15;
      const spec = FEAST_ITEMS[sw.kind];
      writeItem(sw.kind, px, py, pz, sw.rotY + t * Math.PI * 5, spec.scale * (1 - ease * 0.92));

      // Ring pops outward briefly then vanishes
      writeRing(sw.startX, sw.startZ, spec.radius * (1.15 + t * 0.55) * (1 - t), COLOR_EDIBLE);
    });

    // Zero out unused mesh slots and commit
    poolsRef.current.forEach((pool, kind) => {
      const used = cursors.get(kind) ?? 0;
      for (let i = used; i < pool.count; i += 1) {
        pool.setMatrix(i, tmpMatrix.compose(tmpPos.set(0, -20, 0), tmpQuat.identity(), ZERO_SCALE));
      }
      pool.commit();
    });

    if (ringMesh) {
      for (let i = ringCount; i < MAX_RINGS; i += 1) {
        ringMesh.setMatrixAt(i, tmpMatrix.compose(tmpPos.set(0, -20, 0), tmpQuat.identity(), ZERO_SCALE));
      }
      ringMesh.count = Math.max(0, ringCount);
      ringMesh.instanceMatrix.needsUpdate = true;
      if (ringMesh.instanceColor) ringMesh.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group>
      {FEAST_ITEM_KINDS.map((kind) => (
        <KindMeshPool
          key={kind}
          kind={kind}
          register={registerPool}
          castShadow={runtime.quality.shadows}
        />
      ))}
      <instancedMesh
        ref={ringMeshRef}
        args={[ringAssets.geometry, ringAssets.material, MAX_RINGS]}
        frustumCulled={false}
        renderOrder={1}
      />
    </group>
  );
}

function inferKind(id: string, sampleKind?: string): FeastItemKind | null {
  if (sampleKind && sampleKind in FEAST_ITEMS) return sampleKind as FeastItemKind;
  if (id.startsWith('drop_star_')) return 'golden_star';
  if (id.startsWith('drop_bonus_')) {
    const num = Number(id.slice('drop_bonus_'.length)) || 0;
    const bonusKinds: readonly FeastItemKind[] = ['peppermint', 'ginger_cookie', 'marshmallow'];
    return bonusKinds[num % bonusKinds.length];
  }
  return null;
}
