import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { DoubleSide, MeshBasicMaterial, RingGeometry, CircleGeometry, type Group, type Mesh } from 'three';
import {
  CHARACTER_REGISTRY,
  FEAST_CONFIG,
  PLAYER_RADIUS,
  canEatPlayer,
  feastScaleForScore,
  isCharacterId,
} from '@average.dev/christmas-party-shared';
import type { AvatarBodyProps } from '../ClientMinigameModule';
import { CharacterModel } from '../../core/avatars/CharacterModel';
import { useGameRuntime } from '../../core/runtime';

const RING_Y = 0.04;
const CHOMP_SECONDS = 0.26;
const SCALE_LERP_RATE = 8;

/**
 * Feast Square player body:
 * - Scales the character smoothly as Feast Score rises (updating `pose.scale` for NameTag & camera).
 * - Plays a playful elastic squash-and-stretch chomp bounce on every score gain.
 * - Draws a crisp colored ground ring matching the player's character accent.
 * - Highlights danger (red ring on bigger predators) and prey (green ring on edible rivals),
 *   plus a sparkling gold ring during the Golden Star buff.
 */
export function FeastAvatarBody({ sessionId, modelKey, pose, castShadow, isSelf }: AvatarBodyProps) {
  const runtime = useGameRuntime();
  const scaleGroupRef = useRef<Group>(null);
  const playerRingRef = useRef<Mesh>(null);
  const fillDiscRef = useRef<Mesh>(null);
  const statusRingRef = useRef<Mesh>(null);
  const stateRef = useRef({ currentScale: 1, lastScore: 0, chompTimer: 0 });

  const playerAccent = useMemo(() => {
    const players = runtime.store.getSnapshot().players;
    const player = players.find((p) => p.sessionId === sessionId);
    if (player && isCharacterId(player.characterId)) {
      return CHARACTER_REGISTRY[player.characterId].accent;
    }
    return '#4fb6ec';
  }, [runtime, sessionId]);

  const resources = useMemo(() => {
    const mainRingGeo = new RingGeometry(0.76, 1.0, 28);
    const fillGeo = new CircleGeometry(0.76, 28);
    const statusGeo = new RingGeometry(1.06, 1.24, 28);
    const mainRingMat = new MeshBasicMaterial({
      color: playerAccent,
      transparent: true,
      opacity: isSelf ? 0.92 : 0.78,
      side: DoubleSide,
      depthWrite: false,
    });
    const fillMat = new MeshBasicMaterial({
      color: playerAccent,
      transparent: true,
      opacity: isSelf ? 0.24 : 0.14,
      side: DoubleSide,
      depthWrite: false,
    });
    const statusMat = new MeshBasicMaterial({
      color: '#ffd23f',
      transparent: true,
      opacity: 0.9,
      side: DoubleSide,
      depthWrite: false,
    });
    return { mainRingGeo, fillGeo, statusGeo, mainRingMat, fillMat, statusMat };
  }, [playerAccent, isSelf]);

  useEffect(
    () => () => {
      resources.mainRingGeo.dispose();
      resources.fillGeo.dispose();
      resources.statusGeo.dispose();
      resources.mainRingMat.dispose();
      resources.fillMat.dispose();
      resources.statusMat.dispose();
    },
    [resources],
  );

  useFrame(({ clock }, dt) => {
    const clampedDt = Math.min(dt, 0.1);
    const sample = runtime.store.transforms.latest(`p:${sessionId}`);
    const feast = sample?.feast;
    const score = feast?.score ?? 0;
    const buffLeft = feast?.buffLeft ?? 0;
    const dashLeft = feast?.dashLeft ?? 0;

    const st = stateRef.current;
    if (score > st.lastScore) {
      st.chompTimer = CHOMP_SECONDS;
    }
    st.lastScore = score;

    const targetScale = feastScaleForScore(score);
    const lerpK = 1 - Math.exp(-SCALE_LERP_RATE * clampedDt);
    st.currentScale += (targetScale - st.currentScale) * lerpK;
    pose.scale = st.currentScale;

    let stretchY = 1;
    let squashXZ = 1;
    if (st.chompTimer > 0) {
      st.chompTimer = Math.max(0, st.chompTimer - clampedDt);
      const p = 1 - st.chompTimer / CHOMP_SECONDS;
      const wave = Math.sin(p * Math.PI);
      stretchY = 1 + wave * 0.24;
      squashXZ = 1 + wave * 0.12;
    }
    if (dashLeft > 0) {
      squashXZ *= 1.06;
      stretchY *= 0.92;
    }

    if (scaleGroupRef.current) {
      scaleGroupRef.current.scale.set(
        st.currentScale * squashXZ,
        st.currentScale * stretchY,
        st.currentScale * squashXZ,
      );
    }

    const ringRadius = PLAYER_RADIUS * st.currentScale * 1.48;
    const pulse = 1 + Math.sin(clock.elapsedTime * 5 + (isSelf ? 0 : 1.7)) * 0.04;
    if (playerRingRef.current) {
      playerRingRef.current.scale.setScalar(ringRadius * (buffLeft > 0 ? pulse * 1.04 : 1));
    }
    if (fillDiscRef.current) {
      fillDiscRef.current.scale.setScalar(ringRadius);
    }

    const statusMesh = statusRingRef.current;
    if (!statusMesh) return;
    const elapsed = runtime.store.getSnapshot().roundSeconds;
    const selfId = runtime.store.getSnapshot().selfSessionId;
    const selfScore = runtime.store.transforms.latest(`p:${selfId}`)?.feast?.score ?? 0;

    if (buffLeft > 0) {
      statusMesh.visible = true;
      statusMesh.scale.setScalar(ringRadius * (1.06 + Math.sin(clock.elapsedTime * 10) * 0.08));
      resources.statusMat.color.set('#ffd23f');
      resources.statusMat.opacity = 0.85;
      return;
    }
    if (!isSelf && elapsed >= FEAST_CONFIG.pvpGraceSeconds && canEatPlayer(score, selfScore, elapsed)) {
      statusMesh.visible = true;
      statusMesh.scale.setScalar(ringRadius * (1.08 + Math.sin(clock.elapsedTime * 12) * 0.08));
      resources.statusMat.color.set('#ff2e4d');
      resources.statusMat.opacity = 0.78;
      return;
    }
    if (!isSelf && elapsed >= FEAST_CONFIG.pvpGraceSeconds && canEatPlayer(selfScore, score, elapsed)) {
      statusMesh.visible = true;
      statusMesh.scale.setScalar(ringRadius * (1.05 + Math.sin(clock.elapsedTime * 8) * 0.06));
      resources.statusMat.color.set('#2ecc71');
      resources.statusMat.opacity = 0.72;
      return;
    }
    statusMesh.visible = false;
  });

  return (
    <group>
      <group ref={scaleGroupRef}>
        <CharacterModel modelKey={modelKey} pose={pose} castShadow={castShadow} />
      </group>
      <mesh
        ref={fillDiscRef}
        geometry={resources.fillGeo}
        material={resources.fillMat}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, RING_Y - 0.005, 0]}
        renderOrder={1}
      />
      <mesh
        ref={playerRingRef}
        geometry={resources.mainRingGeo}
        material={resources.mainRingMat}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, RING_Y, 0]}
        renderOrder={2}
      />
      <mesh
        ref={statusRingRef}
        geometry={resources.statusGeo}
        material={resources.statusMat}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, RING_Y + 0.006, 0]}
        visible={false}
        renderOrder={3}
      />
    </group>
  );
}
