import { useEffect, useMemo } from 'react';
import { Grid } from '@react-three/drei';
import * as THREE from 'three';
import { SURVIVAL_MAP_CONSTANTS } from '@average.dev/barrowfolk-shared';

export type ArenaGroundVariant = 'arena' | 'survival';

export interface ArenaGroundProps {
  arenaSize: number;
  variant?: ArenaGroundVariant;
  showGrid?: boolean;
  hidePerimeterCurbs?: boolean;
}

const WALL_HEIGHT = 0.65;
const WALL_THICKNESS = 0.55;

function createMeadowBackdropTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#6e8146';
  ctx.fillRect(0, 0, 256, 256);

  // Deterministic olive-meadow speckles matching TileMeadowGrass.glb
  const palette = ['#64773f', '#75884c', '#7e9053', '#5f713b', '#87935a'];
  let seed = 1337;
  const nextRand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 650; i += 1) {
    const x = nextRand() * 256;
    const y = nextRand() * 256;
    const w = 3 + nextRand() * 9;
    const h = 3 + nextRand() * 9;
    ctx.fillStyle = palette[Math.floor(nextRand() * palette.length)];
    ctx.globalAlpha = 0.35 + nextRand() * 0.3;
    ctx.fillRect(x, y, w, h);
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(35, 35);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function ArenaGround({
  arenaSize,
  variant = 'arena',
  showGrid = true,
  hidePerimeterCurbs = false,
}: ArenaGroundProps) {
  const half = arenaSize / 2;
  const wallOffset = half + WALL_THICKNESS / 2;
  const isSurvival = variant === 'survival';
  const groundPlaneSize = isSurvival
    ? arenaSize + SURVIVAL_MAP_CONSTANTS.WILDERNESS_BORDER_BUFFER * 2
    : arenaSize;
  const groundColor = isSurvival ? '#ffffff' : '#f8fafc';
  const gridCellColor = isSurvival ? '#d6c7ad' : '#cbd5e1';
  const gridSectionColor = isSurvival ? '#a69271' : '#94a3b8';

  const meadowTexture = useMemo(
    () => (isSurvival ? createMeadowBackdropTexture() : null),
    [isSurvival]
  );

  useEffect(() => {
    return () => {
      meadowTexture?.dispose();
    };
  }, [meadowTexture]);

  return (
    <group>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, isSurvival ? -0.028 : 0, 0]}
        receiveShadow
      >
        <planeGeometry args={[groundPlaneSize, groundPlaneSize]} />
        <meshStandardMaterial
          color={isSurvival && !meadowTexture ? '#6e8146' : groundColor}
          map={meadowTexture ?? undefined}
          roughness={isSurvival ? 0.96 : 0.95}
          metalness={0.0}
        />
      </mesh>

      {showGrid && (
        <Grid
          position={[0, 0.025, 0]}
          args={[arenaSize, arenaSize]}
          cellSize={2}
          cellThickness={isSurvival ? 0.55 : 0.6}
          cellColor={gridCellColor}
          sectionSize={10}
          sectionThickness={isSurvival ? 1.1 : 1.2}
          sectionColor={gridSectionColor}
          fadeDistance={isSurvival ? 110 : 80}
          fadeStrength={1}
          infiniteGrid={false}
        />
      )}

      {!hidePerimeterCurbs && (
        <>
          {/* North / South boundary curbs */}
          <mesh position={[0, WALL_HEIGHT / 2, -wallOffset]} castShadow receiveShadow>
            <boxGeometry args={[arenaSize + WALL_THICKNESS * 2, WALL_HEIGHT, WALL_THICKNESS]} />
            <meshStandardMaterial color="#64748b" roughness={0.8} metalness={0.1} />
          </mesh>
          <mesh position={[0, WALL_HEIGHT / 2, wallOffset]} castShadow receiveShadow>
            <boxGeometry args={[arenaSize + WALL_THICKNESS * 2, WALL_HEIGHT, WALL_THICKNESS]} />
            <meshStandardMaterial color="#64748b" roughness={0.8} metalness={0.1} />
          </mesh>

          {/* East / West boundary curbs */}
          <mesh position={[-wallOffset, WALL_HEIGHT / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[WALL_THICKNESS, WALL_HEIGHT, arenaSize]} />
            <meshStandardMaterial color="#64748b" roughness={0.8} metalness={0.1} />
          </mesh>
          <mesh position={[wallOffset, WALL_HEIGHT / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[WALL_THICKNESS, WALL_HEIGHT, arenaSize]} />
            <meshStandardMaterial color="#64748b" roughness={0.8} metalness={0.1} />
          </mesh>
        </>
      )}
    </group>
  );
}
