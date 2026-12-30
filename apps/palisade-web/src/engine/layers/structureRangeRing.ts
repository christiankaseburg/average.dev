import * as THREE from 'three';
import {
  getNpcArchetype,
  type StructureDefinition,
} from '@average.dev/palisade-shared';

export interface ResolvedAttackRange {
  readonly radiusMeters: number;
  readonly colorHex: string;
}

export interface AttackRangeRingHandle {
  readonly group: THREE.Group;
  setRange(x: number, z: number, radiusMeters: number, colorHex: string): void;
  hide(): void;
  dispose(): void;
}

const DEFAULT_RANGE_COLOR = '#f59e0b';

function resolveRangeColor(def: StructureDefinition): string {
  if (def.id === 'coastal_watchtower') {
    return '#38bdf8';
  }
  if (def.id === 'arcane_watchtower') {
    return '#a855f7';
  }
  if (def.id === 'wood_tower') {
    return '#f59e0b';
  }
  return def.primitive?.accentColor || DEFAULT_RANGE_COLOR;
}

/**
 * Resolves attack range radius and accent tint for any turret or auto-garrisoned tower.
 * Kept client-side to avoid coupling `building` and `npcs` inside `palisade-shared`.
 */
export function resolveStructureAttackRange(
  def: StructureDefinition | undefined
): ResolvedAttackRange | null {
  if (!def) {
    return null;
  }
  if (def.turret && def.turret.rangeMeters > 0) {
    return {
      radiusMeters: def.turret.rangeMeters,
      colorHex: resolveRangeColor(def),
    };
  }
  if (def.autoGarrison) {
    const arch = getNpcArchetype(def.autoGarrison.archetypeId);
    if (arch && arch.attackRangeMeters > 0) {
      return {
        radiusMeters: arch.attackRangeMeters,
        colorHex: resolveRangeColor(def),
      };
    }
  }
  return null;
}

/**
 * Reusable translucent ground ring showing a tower's attack range in build mode.
 */
export function createAttackRangeRingMesh(): AttackRangeRingHandle {
  const group = new THREE.Group();
  group.name = 'TowerAttackRangeRing';
  group.visible = false;
  group.userData.isHighlightOutline = true;

  const fillGeo = new THREE.CircleGeometry(1, 64);
  fillGeo.rotateX(-Math.PI / 2);
  const fillMat = new THREE.MeshBasicMaterial({
    color: DEFAULT_RANGE_COLOR,
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const fillMesh = new THREE.Mesh(fillGeo, fillMat);
  fillMesh.name = 'TowerAttackRangeFill';
  fillMesh.renderOrder = 5;
  fillMesh.userData.isHighlightOutline = true;

  const ringGeo = new THREE.RingGeometry(0.975, 1.0, 64);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: DEFAULT_RANGE_COLOR,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.name = 'TowerAttackRangeOutline';
  ringMesh.position.y = 0.005;
  ringMesh.renderOrder = 6;
  ringMesh.userData.isHighlightOutline = true;

  group.add(fillMesh, ringMesh);

  return {
    group,
    setRange(x: number, z: number, radiusMeters: number, colorHex: string): void {
      const r = Math.max(0.5, radiusMeters);
      group.position.set(x, 0.08, z);
      group.scale.set(r, 1, r);
      fillMat.color.set(colorHex);
      ringMat.color.set(colorHex);
      group.visible = true;
    },
    hide(): void {
      group.visible = false;
    },
    dispose(): void {
      fillGeo.dispose();
      fillMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
    },
  };
}
