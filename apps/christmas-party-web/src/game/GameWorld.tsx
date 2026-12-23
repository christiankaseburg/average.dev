import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import type { CharacterId } from '@average.dev/christmas-party-shared';
import { disposePlaceholders } from '../assets/placeholders';
import type { ClientMinigameModule } from './minigames/ClientMinigameModule';
import { disposeCourseTextures } from './minigames/shared/textures';
import { disposeBlobShadow } from './core/avatars/BlobShadow';
import { disposeNameTagTextures } from './core/avatars/nameTagTexture';
import { PlayerAvatar } from './core/avatars/PlayerAvatar';
import { CameraRig } from './core/CameraRig';
import { EffectsLayer } from './core/effects/EffectsLayer';
import { useGameEvents } from './core/events/useGameEvents';
import { Lighting } from './core/Lighting';
import { LocalPlayerDriver } from './core/prediction/LocalPlayerDriver';
import { LocalPredictor } from './core/prediction/localPredictor';
import { useGameRuntime } from './core/runtime';
import { Sky } from './core/Sky';
import { Snowfall } from './core/Snowfall';
import { useGameSelector } from './core/useGameSelector';

interface RosterEntry {
  sessionId: string;
  characterId: CharacterId;
  name: string;
}

/** Stable string form of the roster so React only re-renders avatars when it really changes. */
export function rosterKey(
  players: readonly { sessionId: string; characterId: string; name: string }[],
): string {
  return players
    .filter((p) => p.characterId)
    .map((p) => `${p.sessionId}|${p.characterId}|${p.name}`)
    .join(';');
}

export function parseRoster(key: string): RosterEntry[] {
  if (!key) return [];
  return key.split(';').map((entry) => {
    const [sessionId, characterId, ...name] = entry.split('|');
    return { sessionId, characterId: characterId as CharacterId, name: name.join('|') };
  });
}

export interface GameWorldProps {
  minigame: ClientMinigameModule;
}

/** Everything inside the canvas for one round of one minigame. */
export function GameWorld({ minigame }: GameWorldProps) {
  const runtime = useGameRuntime();
  const key = useGameSelector((s) => rosterKey(s.players));
  const selfId = useGameSelector((s) => s.selfSessionId);
  const roster = useMemo(() => parseRoster(key), [key]);
  const playerIds = useMemo(() => roster.map((p) => p.sessionId), [roster]);

  const world = useMemo(() => minigame.createWorld(), [minigame]);
  const driver = useMemo(
    () =>
      new LocalPlayerDriver({
        store: runtime.store,
        input: runtime.input,
        poses: runtime.poses,
        world,
        predictor: new LocalPredictor(world.colliders, world.movement),
      }),
    [runtime, world],
  );

  useGameEvents(runtime);
  useFrame((_, dt) => driver.update(dt), -30);

  useEffect(
    () => () => {
      disposePlaceholders();
      disposeNameTagTextures();
      disposeBlobShadow();
      disposeCourseTextures();
      runtime.poses.clear();
    },
    [runtime],
  );

  const Scene = minigame.Scene;
  const env = minigame.environment;
  return (
    <>
      <fog attach="fog" args={[env.fog, env.fogNear, env.fogFar]} />
      <Sky environment={env} />
      <Lighting environment={env} quality={runtime.quality} followLocal={minigame.camera !== 'arena-overview'} />
      <Snowfall count={runtime.quality.snowCount} />
      <CameraRig preset={minigame.camera} />
      <Scene />
      {roster.map((p) => (
        <PlayerAvatar
          key={p.sessionId}
          sessionId={p.sessionId}
          name={p.name}
          characterId={p.characterId}
          isSelf={p.sessionId === selfId}
          world={world}
          hideWhenInactive={minigame.hideInactiveAvatars}
          AvatarBody={minigame.AvatarBody}
          nameTagHeight={minigame.nameTagHeight}
        />
      ))}
      <EffectsLayer runtime={runtime} playerIds={playerIds} />
    </>
  );
}
