import { Suspense } from 'react';
import { Html } from '@react-three/drei';
import type { ArenaItemSnapshot } from '@average.dev/barrowfolk-shared';
import { ModelPickupVisual } from './ModelPickupVisual';
import { OrbPickupVisual } from './OrbPickupVisual';

function getPickupColor(item: ArenaItemSnapshot): string {
  if (item.weapon === 'sword') return '#d97706';
  if (item.weapon === 'bow') return '#059669';
  return '#0284c7';
}

interface PickupNodeProps {
  item: ArenaItemSnapshot;
  index: number;
  isNearby: boolean;
}

function PickupNode({ item, index, isNearby }: PickupNodeProps) {
  const color = getPickupColor(item);

  return (
    <group position={[item.x, 0, item.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[isNearby ? 0.48 : 0.45, isNearby ? 0.72 : 0.64, 24]} />
        <meshBasicMaterial color={isNearby ? '#f59e0b' : color} transparent opacity={isNearby ? 0.95 : 0.85} />
      </mesh>

      {item.visualType === 'orb' ? (
        <OrbPickupVisual item={item} color={color} index={index} />
      ) : (
        <Suspense fallback={<OrbPickupVisual item={item} color={color} index={index} />}>
          <ModelPickupVisual item={item} color={color} index={index} />
        </Suspense>
      )}

      <Html position={[0, 1.55, 0]} center distanceFactor={15} style={{ pointerEvents: 'none' }}>
        <div
          style={{
            padding: '2px 8px',
            borderRadius: '6px',
            background: isNearby ? '#0f172a' : 'rgba(15, 23, 42, 0.92)',
            border: isNearby ? '1.5px solid #fbbf24' : `1px solid ${color}`,
            color: isNearby ? '#fef3c7' : '#f8fafc',
            fontSize: isNearby ? '12px' : '11px',
            fontWeight: isNearby ? 700 : 600,
            fontFamily: 'Inter, system-ui, sans-serif',
            whiteSpace: 'nowrap',
            boxShadow: '0 2px 6px rgba(15, 23, 42, 0.35)',
          }}
        >
          {isNearby ? `[E] ${item.label}` : item.label}
        </div>
      </Html>
    </group>
  );
}

export interface ArenaPickupsProps {
  items: ArenaItemSnapshot[];
  nearbyItemId?: string | null;
}

export function ArenaPickups({ items, nearbyItemId = null }: ArenaPickupsProps) {
  return (
    <group>
      {items.map((item, idx) => (
        <PickupNode
          key={item.id}
          item={item}
          index={idx}
          isNearby={nearbyItemId === item.id}
        />
      ))}
    </group>
  );
}
