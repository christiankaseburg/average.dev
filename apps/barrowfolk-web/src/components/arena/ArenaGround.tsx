import { Grid } from '@react-three/drei';

export interface ArenaGroundProps {
  arenaSize: number;
}

const WALL_HEIGHT = 0.65;
const WALL_THICKNESS = 0.55;

export function ArenaGround({ arenaSize }: ArenaGroundProps) {
  const half = arenaSize / 2;
  const wallOffset = half + WALL_THICKNESS / 2;

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[arenaSize, arenaSize]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.95} metalness={0.0} />
      </mesh>

      <Grid
        position={[0, 0.01, 0]}
        args={[arenaSize, arenaSize]}
        cellSize={2}
        cellThickness={0.6}
        cellColor="#cbd5e1"
        sectionSize={10}
        sectionThickness={1.2}
        sectionColor="#94a3b8"
        fadeDistance={80}
        fadeStrength={1}
        infiniteGrid={false}
      />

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
    </group>
  );
}
