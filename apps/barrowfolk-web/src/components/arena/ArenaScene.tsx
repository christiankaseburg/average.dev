import type { RefObject } from 'react';
import { Canvas } from '@react-three/fiber';
import type { PlayerSnapshot } from '@average.dev/barrowfolk-shared';
import { ArenaGround } from './ArenaGround';
import { BoxPlayer } from './BoxPlayer';
import { FollowCamera } from './FollowCamera';

export interface ArenaSceneProps {
  arenaSize: number;
  players: PlayerSnapshot[];
  localSessionId: string;
  playersRef: RefObject<Map<string, PlayerSnapshot>>;
}

export function ArenaScene({
  arenaSize,
  players,
  localSessionId,
  playersRef,
}: ArenaSceneProps) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [0, 11, 13], fov: 50, near: 0.1, far: 160 }}
      style={{ width: '100%', height: '100%', display: 'block' }}
    >
      <color attach="background" args={['#0d121c']} />
      <fog attach="fog" args={['#0d121c', 30, 85]} />

      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#b8d0ff', '#1e2430', 0.5]} />
      <directionalLight
        position={[18, 28, 16]}
        intensity={1.25}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-35}
        shadow-camera-right={35}
        shadow-camera-top={35}
        shadow-camera-bottom={-35}
      />

      <ArenaGround arenaSize={arenaSize} />
      <FollowCamera localSessionId={localSessionId} playersRef={playersRef} />

      {players.map((player) => (
        <BoxPlayer
          key={player.sessionId}
          sessionId={player.sessionId}
          name={player.name}
          isHost={player.isHost}
          isLocal={player.sessionId === localSessionId}
          playersRef={playersRef}
        />
      ))}
    </Canvas>
  );
}
