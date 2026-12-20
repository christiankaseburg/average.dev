import { Grid } from '@react-three/drei';

export interface ArenaGroundProps {
  arenaSize: number;
}

const WALL_HEIGHT = 0.6;
const WALL_THICKNESS = 0.5;

export function ArenaGround({ arenaSize }: ArenaGroundProps) {
  const half = arenaSize / 2;
  const wallOffset = half + WALL_THICKNESS / 2;

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[arenaSize, arenaSize]} />
        <meshStandardMaterial color="#1a2232" roughness={0.92} metalness={0.05} />
      </mesh>

      <Grid
        position={[0, 0.01, 0]}
        args={[arenaSize, arenaSize]}
        cellSize={2}
        cellThickness={0.5}
        cellColor="#2b3750"
        sectionSize={10}
        sectionThickness={1.1}
        sectionColor="#6b5633"
        fadeDistance={70}
        fadeStrength={1}
        infiniteGrid={false}
      />

      {/* North / South boundary curbs */}
      <mesh position={[0, WALL_HEIGHT / 2, -wallOffset]} castShadow receiveShadow>
        <boxGeometry args={[arenaSize + WALL_THICKNESS * 2, WALL_HEIGHT, WALL_THICKNESS]} />
        <meshStandardMaterial color="#3c465a" roughness={0.75} metalness={0.2} />
      </mesh>
      <mesh position={[0, WALL_HEIGHT / 2, wallOffset]} castShadow receiveShadow>
        <boxGeometry args={[arenaSize + WALL_THICKNESS * 2, WALL_HEIGHT, WALL_THICKNESS]} />
        <meshStandardMaterial color="#3c465a" roughness={0.75} metalness={0.2} />
      </mesh>

      {/* East / West boundary curbs */}
      <mesh position={[-wallOffset, WALL_HEIGHT / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[WALL_THICKNESS, WALL_HEIGHT, arenaSize]} />
        <meshStandardMaterial color="#3c465a" roughness={0.75} metalness={0.2} />
      </mesh>
      <mesh position={[wallOffset, WALL_HEIGHT / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[WALL_THICKNESS, WALL_HEIGHT, arenaSize]} />
        <meshStandardMaterial color="#3c465a" roughness={0.75} metalness={0.2} />
      </mesh>
    </group>
  );
}
