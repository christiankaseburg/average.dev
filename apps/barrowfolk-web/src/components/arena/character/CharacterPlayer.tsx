import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PlayerAction, PlayerSnapshot } from '@average.dev/barrowfolk-shared';
import {
  BOW_AIM_YAW_OFFSET,
  applyCharacterAppearance,
  buildUnifiedCharacterRig,
  getAppearanceKey,
  getClipStartTime,
  getClipTimeScale,
} from './characterAssets';
import { useCharacterAssets } from './useCharacterAssets';

const LOOPING_ACTIONS: ReadonlySet<PlayerAction> = new Set([
  'idle',
  'run',
  'chop',
  'mine',
]);

const LOCOMOTION_ACTIONS: ReadonlySet<PlayerAction> = new Set(['idle', 'run']);
const ACTIVE_COMMIT_ACTIONS: ReadonlySet<PlayerAction> = new Set([
  'chop',
  'mine',
  'sword',
  'punch',
  'bow_draw',
]);
const RECOVERY_ACTIONS: ReadonlySet<PlayerAction> = new Set([
  'chop',
  'mine',
  'sword',
  'punch',
  'bow_release',
]);

function getTransitionFadeDuration(
  from: PlayerAction | null,
  to: PlayerAction
): number {
  if (from === 'bow_draw' && to === 'bow_release') return 0.04;
  if (to === 'bow_draw') return 0.08;
  if (from && LOCOMOTION_ACTIONS.has(from) && LOCOMOTION_ACTIONS.has(to)) {
    return 0.18;
  }
  if (from && LOCOMOTION_ACTIONS.has(from) && ACTIVE_COMMIT_ACTIONS.has(to)) {
    return 0.11;
  }
  if (from && RECOVERY_ACTIONS.has(from) && LOCOMOTION_ACTIONS.has(to)) {
    return 0.22;
  }
  return 0.14;
}

function lerpAngle(current: number, target: number, factor: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * factor;
}

export interface CharacterPlayerProps {
  sessionId: string;
  name: string;
  isHost: boolean;
  isLocal: boolean;
  health: number;
  maxHealth: number;
  isAlive: boolean;
  lootCount?: number;
  isNearbyLootTarget?: boolean;
  playersRef: RefObject<Map<string, PlayerSnapshot>>;
  localAimYawRef?: RefObject<number | null>;
  hideLocalNameplate?: boolean;
}

export function CharacterPlayer({
  sessionId,
  name,
  isHost,
  isLocal,
  health,
  maxHealth,
  isAlive,
  lootCount = 0,
  isNearbyLootTarget = false,
  playersRef,
  localAimYawRef,
  hideLocalNameplate = false,
}: CharacterPlayerProps) {
  const { browDrawScene, swordScene, baseCharacterScene, clipsByAction } =
    useCharacterAssets();
  const groupRef = useRef<THREE.Group>(null);
  const lootGlowRef = useRef<THREE.MeshBasicMaterial>(null);
  const lootHaloRef = useRef<THREE.Mesh>(null);
  const pulseTimeRef = useRef(0);
  const initializedRef = useRef(false);
  const activeActionNameRef = useRef<PlayerAction | null>(null);
  const lastAttackSeqRef = useRef<number>(-1);
  const lastAppearanceKeyRef = useRef('');

  const rig = useMemo(
    () => buildUnifiedCharacterRig(browDrawScene, swordScene, baseCharacterScene),
    [browDrawScene, swordScene, baseCharacterScene]
  );

  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsMapRef = useRef<Map<PlayerAction, THREE.AnimationAction>>(new Map());

  useEffect(() => {
    const mixer = new THREE.AnimationMixer(rig.root);
    const map = new Map<PlayerAction, THREE.AnimationAction>();

    for (const [actionName, clip] of Object.entries(clipsByAction) as Array<
      [PlayerAction, THREE.AnimationClip | undefined]
    >) {
      if (!clip) continue;
      const animAction = mixer.clipAction(clip);
      if (LOOPING_ACTIONS.has(actionName)) {
        animAction.setLoop(THREE.LoopRepeat, Infinity);
      } else {
        animAction.setLoop(THREE.LoopOnce, 1);
        animAction.clampWhenFinished = true;
      }
      map.set(actionName, animAction);
    }

    mixerRef.current = mixer;
    actionsMapRef.current = map;
    activeActionNameRef.current = null;
    lastAttackSeqRef.current = -1;
    lastAppearanceKeyRef.current = '';

    const initialAction = map.get('idle');
    if (initialAction) {
      initialAction.reset().play();
      activeActionNameRef.current = 'idle';
    }

    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(rig.root);
      mixerRef.current = null;
      actionsMapRef.current = new Map();
      activeActionNameRef.current = null;
    };
  }, [rig, clipsByAction]);

  useFrame((_, delta) => {
    mixerRef.current?.update(delta);

    if (!isAlive && lootCount > 0) {
      pulseTimeRef.current += delta;
      const pulse = 0.5 + 0.5 * Math.sin(pulseTimeRef.current * 4.2);
      if (lootGlowRef.current) {
        lootGlowRef.current.opacity = isNearbyLootTarget
          ? 0.14 + pulse * 0.12
          : 0.08 + pulse * 0.07;
      }
      if (lootHaloRef.current) {
        const s = isNearbyLootTarget ? 1.0 + pulse * 0.08 : 1.0 + pulse * 0.04;
        lootHaloRef.current.scale.set(s, s, 1);
      }
    }

    const group = groupRef.current;
    const target = playersRef.current?.get(sessionId);
    if (!group || !target) return;

    const desiredActionName: PlayerAction = target.isAlive ? target.action : 'death';
    const isBowAiming =
      target.isAlive &&
      target.weapon === 'bow' &&
      (desiredActionName === 'bow_draw' || desiredActionName === 'bow_release');
    const aimOffset = isBowAiming ? BOW_AIM_YAW_OFFSET : 0;

    if (!initializedRef.current) {
      group.position.set(target.x, target.y, target.z);
      group.rotation.y = target.rotationY + aimOffset;
      initializedRef.current = true;
    } else {
      const alpha = Math.min(1, delta * 18);
      group.position.x = THREE.MathUtils.lerp(group.position.x, target.x, alpha);
      group.position.y = THREE.MathUtils.lerp(group.position.y, target.y, alpha);
      group.position.z = THREE.MathUtils.lerp(group.position.z, target.z, alpha);
      const isHarvestingAction =
        desiredActionName === 'chop' || desiredActionName === 'mine';
      const localAimYaw =
        isLocal && target.isAlive && !isHarvestingAction
          ? localAimYawRef?.current
          : null;
      const desiredYaw =
        (typeof localAimYaw === 'number' ? localAimYaw : target.rotationY) + aimOffset;
      const rotAlpha =
        typeof localAimYaw === 'number'
          ? Math.min(1, delta * 26)
          : isHarvestingAction
            ? Math.min(1, delta * 14)
            : alpha;
      group.rotation.y = lerpAngle(group.rotation.y, desiredYaw, rotAlpha);
    }

    // Update equipment, weapon, and drawn-arrow visibility when changed.
    const nextAppearanceKey = getAppearanceKey(
      target.equipment,
      target.weapon,
      desiredActionName
    );
    if (nextAppearanceKey !== lastAppearanceKeyRef.current) {
      lastAppearanceKeyRef.current = nextAppearanceKey;
      applyCharacterAppearance(
        rig.meshByName,
        target.equipment,
        target.weapon,
        desiredActionName
      );
    }

    // Switch or replay animations on action or attackSeq change.
    const actionsMap = actionsMapRef.current;
    const isActionChanged = desiredActionName !== activeActionNameRef.current;
    const isNewAttack =
      target.attackSeq !== lastAttackSeqRef.current &&
      !LOOPING_ACTIONS.has(desiredActionName);

    if (isActionChanged || isNewAttack) {
      const prevName = activeActionNameRef.current;
      const prevAction = prevName ? actionsMap.get(prevName) : undefined;
      const nextAction = actionsMap.get(desiredActionName) ?? actionsMap.get('idle');

      if (nextAction) {
        const clip = nextAction.getClip();
        const startTime = getClipStartTime(desiredActionName, clip.duration);
        const timeScale = getClipTimeScale(desiredActionName, clip.duration);

        if (!isActionChanged || prevAction === nextAction) {
          // Same-clip replay (e.g., repeated sword/punch): reset at full weight
          // without fading in alone against the bind pose.
          nextAction.reset();
          nextAction.time = startTime;
          nextAction.setEffectiveTimeScale(timeScale).setEffectiveWeight(1).play();
        } else {
          const fadeSec = getTransitionFadeDuration(prevName, desiredActionName);
          for (const [name, action] of actionsMap.entries()) {
            if (name !== prevName && action !== nextAction) {
              action.stop();
            }
          }
          if (prevAction) {
            prevAction.fadeOut(fadeSec);
          }
          nextAction.reset();
          nextAction.time = startTime;
          nextAction
            .setEffectiveTimeScale(timeScale)
            .setEffectiveWeight(1)
            .fadeIn(fadeSec)
            .play();
        }

        activeActionNameRef.current = desiredActionName;
        lastAttackSeqRef.current = target.attackSeq;
      }
    } else if (LOOPING_ACTIONS.has(desiredActionName)) {
      lastAttackSeqRef.current = target.attackSeq;
    }
  });

  const hpPercent = maxHealth > 0 ? Math.max(0, Math.min(100, (health / maxHealth) * 100)) : 0;
  const hasLoot = !isAlive && lootCount > 0;
  const ringColor = isNearbyLootTarget
    ? '#fbbf24'
    : hasLoot
      ? '#f59e0b'
      : '#94a3b8';

  const deadLabel = isNearbyLootTarget
    ? hasLoot
      ? `[E] Loot ${name} (${lootCount})`
      : `[E] ${name} (Empty)`
    : `${name} ✕ · ${hasLoot ? `${lootCount} loot` : 'Empty'}`;

  return (
    <group ref={groupRef}>
      <primitive object={rig.root} />

      {!isAlive && (
        <group>
          {hasLoot && (
            <>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
                <circleGeometry args={[1.02, 36]} />
                <meshBasicMaterial
                  ref={lootGlowRef}
                  color={ringColor}
                  transparent
                  opacity={isNearbyLootTarget ? 0.2 : 0.11}
                  depthWrite={false}
                />
              </mesh>
              <mesh
                ref={lootHaloRef}
                rotation={[-Math.PI / 2, 0, 0]}
                position={[0, 0.035, 0]}
              >
                <ringGeometry args={[1.24, 1.48, 36]} />
                <meshBasicMaterial
                  color={ringColor}
                  transparent
                  opacity={isNearbyLootTarget ? 0.52 : 0.3}
                  depthWrite={false}
                />
              </mesh>
            </>
          )}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
            <ringGeometry args={[1.02, 1.24, 36]} />
            <meshBasicMaterial
              color={ringColor}
              transparent
              opacity={hasLoot ? 0.92 : 0.35}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {!(isLocal && hideLocalNameplate && isAlive) && (
      <Html position={[0, !isAlive ? 1.5 : 2.2, 0]} center distanceFactor={14} style={{ pointerEvents: 'none' }}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '3px',
            userSelect: 'none',
          }}
        >
          <div
            style={{
              padding: '2px 8px',
              borderRadius: '999px',
              background: isNearbyLootTarget
                ? 'rgba(35, 26, 17, 0.95)'
                : 'rgba(11, 14, 20, 0.82)',
              border: isNearbyLootTarget
                ? '1.5px solid #fbbf24'
                : isLocal
                  ? '1px solid rgba(243, 201, 123, 0.7)'
                  : !isAlive && hasLoot
                    ? '1px solid rgba(245, 158, 11, 0.75)'
                    : '1px solid rgba(255, 255, 255, 0.2)',
              color: !isAlive
                ? isNearbyLootTarget
                  ? '#fef3c7'
                  : hasLoot
                    ? '#fde68a'
                    : '#cbd5e1'
                : isLocal
                  ? '#f6e3ba'
                  : '#edf2f7',
              fontSize: '12px',
              fontWeight: isNearbyLootTarget ? 700 : 600,
              fontFamily: 'Inter, system-ui, sans-serif',
              whiteSpace: 'nowrap',
            }}
          >
            {!isAlive
              ? deadLabel
              : `${isHost ? '★ ' : ''}${name}${isLocal ? ' (You)' : ''}`}
          </div>
          {isAlive && (
            <div
              style={{
                width: '54px',
                height: '5px',
                borderRadius: '999px',
                background: 'rgba(15, 23, 42, 0.88)',
                border: '1px solid rgba(255,255,255,0.18)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${hpPercent}%`,
                  height: '100%',
                  background: hpPercent > 50 ? '#22c55e' : hpPercent > 25 ? '#eab308' : '#ef4444',
                  transition: 'width 120ms ease',
                }}
              />
            </div>
          )}
        </div>
      </Html>
      )}
    </group>
  );
}
