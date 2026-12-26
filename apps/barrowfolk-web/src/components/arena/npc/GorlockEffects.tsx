import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { NpcAction } from '@average.dev/barrowfolk-shared';
import {
  GORLOCK_ARC_SEGMENTS,
  GORLOCK_GEAR_NODE_PAIRS,
  buildJaggedArcRibbonPositions,
  createArcRibbonGeometry,
  createGorlockArcMaterial,
  enhanceGorlockGearMaterial,
  nextSparkDelaySeconds,
  pickGearArcPair,
  type EnhancedGorlockGearMaterial,
} from './gorlockShaders';

const ARC_POOL_SIZE = 5;

interface ActiveArcState {
  remaining: number;
  duration: number;
  seed: number;
  fromBone: THREE.Object3D | null;
  toBone: THREE.Object3D | null;
  jitterTimer: number;
}

export interface GorlockEffectsProps {
  targetGroup: THREE.Group;
  action?: NpcAction;
  isAlive?: boolean;
  actionRef?: RefObject<NpcAction>;
  aliveRef?: RefObject<boolean>;
}

/**
 * Attaches custom celestial cyan-white electricity shaders to Gorlock's
 * `Gorlock_Gears` material primitives and animates a zero-allocation pool of
 * jagged 3D lightning arcs that randomly spark between his orbiting gears,
 * chest clockwork core, and gauntlets.
 */
export function GorlockEffects({
  targetGroup,
  action = 'idle',
  isAlive = true,
  actionRef,
  aliveRef,
}: GorlockEffectsProps) {
  const arcGroupRef = useRef<THREE.Group>(null);
  const timeRef = useRef(0);
  const sparkPulseRef = useRef(0);
  const sparkSeedRef = useRef(1);
  const nextSurfaceSparkRef = useRef(0.18);
  const nextArcSpawnRef = useRef(0.1);
  const startLocalRef = useRef(new THREE.Vector3());
  const endLocalRef = useRef(new THREE.Vector3());

  const enhancedRef = useRef<EnhancedGorlockGearMaterial[]>([]);
  const boneMapRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const availablePairsRef = useRef<Array<readonly [string, string]>>([]);

  const arcPool = useMemo(() => {
    return Array.from({ length: ARC_POOL_SIZE }, () => {
      const geometry = createArcRibbonGeometry(GORLOCK_ARC_SEGMENTS);
      const material = createGorlockArcMaterial();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.visible = false;
      const state: ActiveArcState = {
        remaining: 0,
        duration: 0.1,
        seed: 1,
        fromBone: null,
        toBone: null,
        jitterTimer: 0,
      };
      return { geometry, material, mesh, state };
    });
  }, []);

  useEffect(() => {
    const swaps: Array<{
      mesh: THREE.Mesh;
      index: number | null;
      original: THREE.Material;
    }> = [];
    const enhancedList: EnhancedGorlockGearMaterial[] = [];
    const enhancedBySource = new Map<
      THREE.MeshStandardMaterial,
      EnhancedGorlockGearMaterial
    >();
    const bones = new Map<string, THREE.Object3D>();

    const getOrCreateEnhanced = (
      mat: THREE.MeshStandardMaterial
    ): EnhancedGorlockGearMaterial => {
      const cached = enhancedBySource.get(mat);
      if (cached) return cached;
      const enhanced = enhanceGorlockGearMaterial(mat);
      enhancedBySource.set(mat, enhanced);
      enhancedList.push(enhanced);
      return enhanced;
    };

    const isGearMaterial = (mat: THREE.Material | undefined): mat is THREE.MeshStandardMaterial => {
      if (!(mat instanceof THREE.MeshStandardMaterial)) return false;
      return /gorlock[\s_]+gears/i.test(mat.name) || Boolean(mat.userData?.gearFx);
    };

    targetGroup.traverse((obj) => {
      if (obj instanceof THREE.Bone || obj.name.startsWith('gear_') || obj.name.startsWith('ring_')) {
        bones.set(obj.name, obj);
      }

      if (obj instanceof THREE.SkinnedMesh && obj.skeleton) {
        for (const bone of obj.skeleton.bones) {
          bones.set(bone.name, bone);
        }
      }

      if (!(obj instanceof THREE.Mesh)) return;

      if (Array.isArray(obj.material)) {
        const nextMats = obj.material.slice();
        let changed = false;
        for (let i = 0; i < nextMats.length; i += 1) {
          const mat = nextMats[i];
          if (isGearMaterial(mat)) {
            swaps.push({ mesh: obj, index: i, original: mat });
            nextMats[i] = getOrCreateEnhanced(mat).material;
            changed = true;
          }
        }
        if (changed) {
          obj.material = nextMats;
        }
      } else if (isGearMaterial(obj.material)) {
        swaps.push({ mesh: obj, index: null, original: obj.material });
        obj.material = getOrCreateEnhanced(obj.material).material;
      }
    });

    enhancedRef.current = enhancedList;
    boneMapRef.current = bones;
    availablePairsRef.current = GORLOCK_GEAR_NODE_PAIRS.filter(
      ([a, b]) => bones.has(a) && bones.has(b)
    );

    return () => {
      for (const swap of swaps) {
        if (swap.index === null) {
          swap.mesh.material = swap.original;
        } else if (Array.isArray(swap.mesh.material)) {
          const mats = swap.mesh.material.slice();
          mats[swap.index] = swap.original;
          swap.mesh.material = mats;
        }
      }
      for (const entry of enhancedList) {
        entry.material.dispose();
      }
      enhancedRef.current = [];
      boneMapRef.current = new Map();
      availablePairsRef.current = [];
    };
  }, [targetGroup]);

  useEffect(() => {
    return () => {
      for (const arc of arcPool) {
        arc.geometry.dispose();
        arc.material.dispose();
      }
    };
  }, [arcPool]);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    timeRef.current += delta;

    const currentAction = actionRef?.current ?? action;
    const currentlyAlive = aliveRef?.current ?? isAlive;
    const aliveFactor = currentlyAlive && currentAction !== 'dead' ? 1.0 : 0.0;

    // Trigger stochastic surface spark flashes on Gorlock_Gears material.
    sparkPulseRef.current = Math.max(0, sparkPulseRef.current - delta * 5.2);
    if (aliveFactor > 0) {
      nextSurfaceSparkRef.current -= delta;
      if (nextSurfaceSparkRef.current <= 0) {
        sparkPulseRef.current =
          currentAction === 'attacking' || currentAction === 'hurt' ? 1.45 : 1.0;
        sparkSeedRef.current = Math.random() * 100 + 1;
        nextSurfaceSparkRef.current = nextSparkDelaySeconds(
          currentAction,
          Math.random()
        );
      }
    }

    const intensity =
      currentAction === 'attacking'
        ? 1.9
        : currentAction === 'hurt'
          ? 1.65
          : currentAction === 'walking'
            ? 1.25
            : 0.95;

    for (const entry of enhancedRef.current) {
      entry.uniforms.uTime.value = timeRef.current;
      entry.uniforms.uIntensity.value = intensity;
      entry.uniforms.uSparkPulse.value = sparkPulseRef.current;
      entry.uniforms.uSparkSeed.value = sparkSeedRef.current;
      entry.uniforms.uAlive.value = THREE.MathUtils.lerp(
        entry.uniforms.uAlive.value,
        aliveFactor,
        Math.min(1, delta * 8)
      );
    }

    // Spawn random 3D jagged lightning arcs between live gear/core/hand bones.
    const pairs = availablePairsRef.current;
    const bones = boneMapRef.current;
    if (aliveFactor > 0 && pairs.length > 0) {
      nextArcSpawnRef.current -= delta;
      if (nextArcSpawnRef.current <= 0) {
        const freeArc = arcPool.find((arc) => arc.state.remaining <= 0);
        if (freeArc) {
          const pair = pickGearArcPair(pairs, Math.random());
          if (pair) {
            const fromBone = bones.get(pair[0]) ?? null;
            const toBone = bones.get(pair[1]) ?? null;
            if (fromBone && toBone) {
              freeArc.state.fromBone = fromBone;
              freeArc.state.toBone = toBone;
              freeArc.state.duration = 0.065 + Math.random() * 0.095;
              freeArc.state.remaining = freeArc.state.duration;
              freeArc.state.seed = Math.random() * 200 + 1;
              freeArc.state.jitterTimer = 0;
              freeArc.mesh.visible = true;
            }
          }
        }
        nextArcSpawnRef.current = nextSparkDelaySeconds(
          currentAction,
          Math.random()
        );
      }
    }

    // Update active pooled arcs in-place in targetGroup local space.
    for (const arc of arcPool) {
      const st = arc.state;
      if (st.remaining <= 0 || !st.fromBone || !st.toBone || aliveFactor <= 0) {
        st.remaining = 0;
        arc.mesh.visible = false;
        arc.material.uniforms.uAlpha.value = 0;
        continue;
      }

      st.remaining -= delta;
      if (st.remaining <= 0) {
        arc.mesh.visible = false;
        arc.material.uniforms.uAlpha.value = 0;
        continue;
      }

      st.fromBone.getWorldPosition(startLocalRef.current);
      st.toBone.getWorldPosition(endLocalRef.current);
      const localSpace = arcGroupRef.current ?? targetGroup;
      localSpace.worldToLocal(startLocalRef.current);
      localSpace.worldToLocal(endLocalRef.current);

      st.jitterTimer -= delta;
      if (st.jitterTimer <= 0) {
        st.seed += 1.37;
        st.jitterTimer = 0.03;
      }

      const posAttr = arc.geometry.getAttribute('position') as THREE.BufferAttribute;
      buildJaggedArcRibbonPositions(
        startLocalRef.current,
        endLocalRef.current,
        posAttr.array as Float32Array,
        GORLOCK_ARC_SEGMENTS,
        currentAction === 'attacking' ? 0.075 : 0.052,
        currentAction === 'attacking' ? 0.19 : 0.13,
        st.seed
      );
      posAttr.needsUpdate = true;

      const lifeT = st.remaining / Math.max(0.01, st.duration);
      arc.material.uniforms.uTime.value = timeRef.current;
      arc.material.uniforms.uAlpha.value = Math.min(1, lifeT * 1.45);
    }
  });

  return (
    <group ref={arcGroupRef}>
      {arcPool.map((arc, idx) => (
        <primitive key={idx} object={arc.mesh} />
      ))}
    </group>
  );
}
