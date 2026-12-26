import {
  Component,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { Html, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { NpcAction, NpcSnapshot } from '@average.dev/barrowfolk-shared';
import {
  getNpcVisualDefinition,
  normalizeNpcScene,
  resolveNpcClips,
  type NpcVisualDefinition,
} from './npcAssets';
import { GorlockEffects } from './GorlockEffects';

const LOOPING_NPC_ACTIONS: ReadonlySet<NpcAction> = new Set(['idle', 'walking']);

function getNpcTransitionFadeDuration(
  from: NpcAction | null,
  to: NpcAction
): number {
  if (to === 'hurt') return 0.06;
  if (to === 'attacking') return 0.1;
  if (from && LOOPING_NPC_ACTIONS.has(from) && LOOPING_NPC_ACTIONS.has(to)) {
    return 0.18;
  }
  if (from === 'attacking' && LOOPING_NPC_ACTIONS.has(to)) {
    return 0.18;
  }
  return 0.14;
}

class NpcModelErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function GltfNpcVisual({
  id,
  initialNpc,
  npcsRef,
  def,
  modelUrl,
  skeletalActionsRef,
}: {
  id: string;
  initialNpc: NpcSnapshot;
  npcsRef: RefObject<Map<string, NpcSnapshot>>;
  def: NpcVisualDefinition;
  modelUrl: string;
  skeletalActionsRef: RefObject<ReadonlySet<NpcAction>>;
}) {
  const gltf = useGLTF(modelUrl, false, true);
  const normalizedGroup = useMemo(
    () => normalizeNpcScene(gltf.scene, def.targetHeight),
    [gltf.scene, def.targetHeight]
  );
  const { clipsByAction, availableActions } = useMemo(
    () => resolveNpcClips(gltf.animations, def.animations),
    [gltf.animations, def.animations]
  );

  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsMapRef = useRef<Map<NpcAction, THREE.AnimationAction>>(new Map());
  const activeActionRef = useRef<NpcAction | null>(null);
  const fxActionRef = useRef<NpcAction>(initialNpc.isAlive ? initialNpc.action : 'dead');
  const fxAliveRef = useRef<boolean>(initialNpc.isAlive);
  const lastAttackSeqRef = useRef<number>(initialNpc.attackSeq);
  const lastHealthRef = useRef<number>(initialNpc.health);

  useEffect(() => {
    skeletalActionsRef.current = new Set(availableActions);
    if (availableActions.length === 0) {
      mixerRef.current = null;
      actionsMapRef.current = new Map();
      activeActionRef.current = null;
      return () => {
        skeletalActionsRef.current = new Set();
      };
    }

    const mixer = new THREE.AnimationMixer(normalizedGroup);
    const map = new Map<NpcAction, THREE.AnimationAction>();

    for (const [actionName, clip] of Object.entries(clipsByAction) as Array<
      [NpcAction, THREE.AnimationClip | undefined]
    >) {
      if (!clip) continue;
      const animAction = mixer.clipAction(clip);
      if (LOOPING_NPC_ACTIONS.has(actionName)) {
        animAction.setLoop(THREE.LoopRepeat, Infinity);
      } else {
        animAction.setLoop(THREE.LoopOnce, 1);
        animAction.clampWhenFinished = true;
      }
      map.set(actionName, animAction);
    }

    mixerRef.current = mixer;
    actionsMapRef.current = map;
    activeActionRef.current = null;

    const initialActionName: NpcAction = !initialNpc.isAlive
      ? 'dead'
      : initialNpc.action;
    const initialAction = map.get(initialActionName) ?? map.get('idle');
    if (initialAction) {
      initialAction.reset().play();
      activeActionRef.current = map.has(initialActionName)
        ? initialActionName
        : 'idle';
    }

    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(normalizedGroup);
      mixerRef.current = null;
      actionsMapRef.current = new Map();
      activeActionRef.current = null;
      skeletalActionsRef.current = new Set();
    };
  }, [
    normalizedGroup,
    clipsByAction,
    availableActions,
    skeletalActionsRef,
    initialNpc.isAlive,
    initialNpc.action,
  ]);

  useFrame((_, delta) => {
    const mixer = mixerRef.current;
    const target = npcsRef.current?.get(id);
    if (!mixer || !target) return;

    mixer.update(delta);

    const actionsMap = actionsMapRef.current;
    const desiredAction: NpcAction =
      !target.isAlive || target.action === 'dead' ? 'dead' : target.action;
    fxActionRef.current = desiredAction;
    fxAliveRef.current = target.isAlive && target.action !== 'dead';
    const isNewAttack =
      target.attackSeq !== lastAttackSeqRef.current && target.isAlive;
    const tookDamage =
      target.isAlive &&
      target.health < lastHealthRef.current &&
      desiredAction === 'hurt';
    lastHealthRef.current = target.health;

    const shouldRestart =
      desiredAction !== activeActionRef.current || isNewAttack || tookDamage;

    if (!shouldRestart) return;

    const effectiveAction = actionsMap.has(desiredAction)
      ? desiredAction
      : actionsMap.has('idle')
        ? 'idle'
        : null;
    if (!effectiveAction) return;

    const prevAction = activeActionRef.current
      ? actionsMap.get(activeActionRef.current)
      : undefined;
    const nextAction = actionsMap.get(effectiveAction);
    if (!nextAction) return;

    const prevName = activeActionRef.current;
    if (prevAction === nextAction) {
      nextAction.reset().setEffectiveWeight(1).play();
    } else {
      const fadeSec = getNpcTransitionFadeDuration(prevName, effectiveAction);
      for (const [name, action] of actionsMap.entries()) {
        if (name !== prevName && action !== nextAction) {
          action.stop();
        }
      }
      if (prevAction) {
        prevAction.fadeOut(fadeSec);
      }
      nextAction.reset().setEffectiveWeight(1).fadeIn(fadeSec).play();
    }
    activeActionRef.current = effectiveAction;
    lastAttackSeqRef.current = target.attackSeq;
  });

  return (
    <>
      <primitive object={normalizedGroup} />
      {def.npcType === 'gorlock_boss' && (
        <GorlockEffects
          targetGroup={normalizedGroup}
          actionRef={fxActionRef}
          aliveRef={fxAliveRef}
        />
      )}
    </>
  );
}

function lerpAngle(current: number, target: number, factor: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * factor;
}

export interface NpcEntityProps {
  id: string;
  initialNpc: NpcSnapshot;
  npcsRef: RefObject<Map<string, NpcSnapshot>>;
}

/**
 * Renders a single server-authoritative NPC with smooth 60fps interpolation,
 * optimized Meshy.ai GLB visuals, and skeletal AnimationMixer playback (falling
 * back to procedural walk/attack/death motion when a GLB lacks clips).
 */
export function NpcEntity({ id, initialNpc, npcsRef }: NpcEntityProps) {
  const groupRef = useRef<THREE.Group>(null);
  const visualRef = useRef<THREE.Group>(null);
  const initializedRef = useRef(false);
  const animTimeRef = useRef(0);
  const lungeTimerRef = useRef(0);
  const lastAttackSeqRef = useRef(initialNpc.attackSeq);
  const skeletalActionsRef = useRef<ReadonlySet<NpcAction>>(new Set());
  const def = getNpcVisualDefinition(initialNpc.npcType);

  useFrame((_, delta) => {
    const group = groupRef.current;
    const visual = visualRef.current;
    const target = npcsRef.current?.get(id);
    if (!group || !visual || !target) return;

    animTimeRef.current += delta;

    if (!initializedRef.current) {
      group.position.set(target.x, target.y, target.z);
      group.rotation.y = target.rotationY;
      initializedRef.current = true;
    } else {
      const alpha = Math.min(1, delta * 14);
      group.position.x = THREE.MathUtils.lerp(group.position.x, target.x, alpha);
      group.position.y = THREE.MathUtils.lerp(group.position.y, target.y, alpha);
      group.position.z = THREE.MathUtils.lerp(group.position.z, target.z, alpha);
      group.rotation.y = lerpAngle(group.rotation.y, target.rotationY, alpha);
    }

    if (target.attackSeq !== lastAttackSeqRef.current) {
      lastAttackSeqRef.current = target.attackSeq;
      lungeTimerRef.current = 0.25;
    }

    const skeletalActions = skeletalActionsRef.current;

    if (!target.isAlive || target.action === 'dead') {
      if (skeletalActions.has('dead')) {
        visual.position.set(0, 0, 0);
        visual.rotation.set(0, 0, 0);
        return;
      }
      visual.rotation.x = THREE.MathUtils.lerp(
        visual.rotation.x,
        -Math.PI / 2,
        Math.min(1, delta * 10)
      );
      visual.position.y = THREE.MathUtils.lerp(
        visual.position.y,
        0.2,
        Math.min(1, delta * 10)
      );
      visual.position.z = 0;
      return;
    }

    if (lungeTimerRef.current > 0) {
      lungeTimerRef.current = Math.max(0, lungeTimerRef.current - delta);
      if (skeletalActions.has('attacking')) {
        visual.position.z = 0;
        visual.rotation.x = 0;
      } else {
        const t = lungeTimerRef.current / 0.25;
        visual.position.z = Math.sin(t * Math.PI) * 0.42;
        visual.rotation.x = Math.sin(t * Math.PI) * 0.28;
      }
    } else {
      visual.position.z = THREE.MathUtils.lerp(
        visual.position.z,
        0,
        Math.min(1, delta * 12)
      );
      visual.rotation.x = THREE.MathUtils.lerp(
        visual.rotation.x,
        0,
        Math.min(1, delta * 12)
      );
    }

    if (target.action === 'walking' && !skeletalActions.has('walking')) {
      visual.position.y = Math.abs(Math.sin(animTimeRef.current * 8.5)) * 0.08;
      visual.rotation.z = Math.sin(animTimeRef.current * 8.5) * 0.06;
    } else {
      visual.position.y = THREE.MathUtils.lerp(
        visual.position.y,
        0,
        Math.min(1, delta * 10)
      );
      visual.rotation.z = THREE.MathUtils.lerp(
        visual.rotation.z,
        0,
        Math.min(1, delta * 10)
      );
    }
  });

  const hpPct =
    initialNpc.maxHealth > 0
      ? Math.max(0, Math.min(100, (initialNpc.health / initialNpc.maxHealth) * 100))
      : 0;

  return (
    <group ref={groupRef}>
      <group ref={visualRef}>
        {def.modelUrl && (
          <NpcModelErrorBoundary fallback={null}>
            <Suspense fallback={null}>
              <GltfNpcVisual
                id={id}
                initialNpc={initialNpc}
                npcsRef={npcsRef}
                def={def}
                modelUrl={def.modelUrl}
                skeletalActionsRef={skeletalActionsRef}
              />
            </Suspense>
          </NpcModelErrorBoundary>
        )}
      </group>
      {initialNpc.isAlive && (
        <Html
          position={[0, def.targetHeight + 0.35, 0]}
          center
          distanceFactor={16}
          style={{ pointerEvents: 'none' }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '2px',
            }}
          >
            <span
              style={{
                fontSize: '10px',
                fontWeight: 700,
                color: '#fef2f2',
                background: 'rgba(15, 23, 42, 0.85)',
                padding: '1px 5px',
                borderRadius: '4px',
                whiteSpace: 'nowrap',
              }}
            >
              {def.label}
            </span>
            <div
              style={{
                width: '40px',
                height: '5px',
                borderRadius: '999px',
                background: 'rgba(15, 23, 42, 0.75)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${hpPct}%`,
                  height: '100%',
                  background:
                    initialNpc.npcType === 'gorlock_boss'
                      ? '#0ea5e9'
                      : initialNpc.npcType === 'minotaur_boss'
                        ? '#dc2626'
                        : '#22c55e',
                }}
              />
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}
