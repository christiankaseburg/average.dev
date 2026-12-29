import type { StructureDefinitionResolver, StructureSnapshot } from '../building';
import { buildMapColliders, type MapCollisionData } from '../maps/collision';
import type { MapDefinition, ResourceNodeSnapshot } from '../maps/types';
import { NPC_COLLISION_RADIUS, PLAYER_COLLISION_RADIUS } from '../player/constants';
import {
  buildSpatialBoxGrid,
  buildSpatialCircleGrid,
  type SpatialBoxGrid,
  type SpatialCircleGrid,
} from './spatialGrid';
import { buildStructureColliders } from './structures';
import type { CircleCollider2D, WorldBox } from './types';

export interface ActorColliderSourcePlayer {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly alive: boolean;
}

export interface ActorColliderSourceNpc {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly alive: boolean;
  readonly role?: string;
  readonly collisionRadius?: number;
}

/**
 * Collects solid circle colliders for alive players and non-defender NPCs.
 * Shared identically by authoritative server simulation and local client prediction.
 */
export function collectActorColliders(
  players: Iterable<ActorColliderSourcePlayer>,
  npcs: Iterable<ActorColliderSourceNpc>,
  excludeId?: string
): CircleCollider2D[] {
  const out: CircleCollider2D[] = [];
  for (const player of players) {
    if (!player.alive || player.id === excludeId) {
      continue;
    }
    out.push({
      id: player.id,
      x: player.x,
      z: player.z,
      radius: PLAYER_COLLISION_RADIUS,
    });
  }
  for (const npc of npcs) {
    if (!npc.alive || npc.role === 'defender' || npc.id === excludeId) {
      continue;
    }
    out.push({
      id: npc.id,
      x: npc.x,
      z: npc.z,
      radius: npc.collisionRadius ?? NPC_COLLISION_RADIUS,
    });
  }
  return out;
}

/**
 * Incremental shared collision world used by both `palisade-api` and `palisade-web`.
 * Lazily rebuilds structure boxes and spatial grids only when inputs mark dirty.
 */
export class WorldCollisionIndex {
  private map: MapDefinition;
  private resources: readonly ResourceNodeSnapshot[] | undefined;
  private mapCollision: MapCollisionData;
  private staticCircleGrid: SpatialCircleGrid = buildSpatialCircleGrid([]);
  private structureColliders: WorldBox[] = [];
  private solidBoxes: WorldBox[] = [];
  private solidBoxGrid: SpatialBoxGrid = buildSpatialBoxGrid([]);
  private projectileBoxes: WorldBox[] = [];
  private projectileBoxGrid: SpatialBoxGrid = buildSpatialBoxGrid([]);
  private structuresDirty = true;
  private structuresProvider: (() => readonly StructureSnapshot[]) | null = null;
  private structureResolver: StructureDefinitionResolver | undefined;
  private cachedStructures: readonly StructureSnapshot[] = [];

  constructor(
    initialMap: MapDefinition,
    initialResources?: readonly ResourceNodeSnapshot[],
    structureResolver?: StructureDefinitionResolver
  ) {
    this.map = initialMap;
    this.resources = initialResources;
    this.structureResolver = structureResolver;
    this.mapCollision = buildMapColliders(initialMap, initialResources);
    this.staticCircleGrid = buildSpatialCircleGrid(this.mapCollision.movementCircles);
    this.structuresDirty = true;
  }

  setStructureSource(
    provider: () => readonly StructureSnapshot[],
    resolver?: StructureDefinitionResolver
  ): void {
    this.structuresProvider = provider;
    if (resolver) {
      this.structureResolver = resolver;
    }
    this.structuresDirty = true;
  }

  setMap(map: MapDefinition, resources?: readonly ResourceNodeSnapshot[]): void {
    this.map = map;
    this.resources = resources;
    this.mapCollision = buildMapColliders(map, resources);
    this.staticCircleGrid = buildSpatialCircleGrid(this.mapCollision.movementCircles);
    this.structuresDirty = true;
  }

  setResources(resources: readonly ResourceNodeSnapshot[] | undefined): void {
    this.resources = resources;
    this.mapCollision = buildMapColliders(this.map, resources);
    this.staticCircleGrid = buildSpatialCircleGrid(this.mapCollision.movementCircles);
    this.structuresDirty = true;
  }

  setStructures(
    structures: readonly StructureSnapshot[],
    resolver?: StructureDefinitionResolver
  ): void {
    this.cachedStructures = structures;
    if (resolver) {
      this.structureResolver = resolver;
    }
    this.structuresDirty = true;
  }

  markStructuresDirty(): void {
    this.structuresDirty = true;
  }

  getMapCollision(): MapCollisionData {
    return this.mapCollision;
  }

  getStaticCircleGrid(): SpatialCircleGrid {
    return this.staticCircleGrid;
  }

  getStructureColliders(): readonly WorldBox[] {
    this.ensureFresh();
    return this.structureColliders;
  }

  getSolidBoxes(): readonly WorldBox[] {
    this.ensureFresh();
    return this.solidBoxes;
  }

  getSolidBoxGrid(): SpatialBoxGrid {
    this.ensureFresh();
    return this.solidBoxGrid;
  }

  getProjectileBoxes(): readonly WorldBox[] {
    this.ensureFresh();
    return this.projectileBoxes;
  }

  getProjectileBoxGrid(): SpatialBoxGrid {
    this.ensureFresh();
    return this.projectileBoxGrid;
  }

  private ensureFresh(): void {
    if (!this.structuresDirty) {
      return;
    }
    const snapshots = this.structuresProvider ? this.structuresProvider() : this.cachedStructures;
    this.structureColliders =
      snapshots.length > 0
        ? buildStructureColliders(snapshots, this.structureResolver)
        : [];
    this.solidBoxes =
      this.mapCollision.movementBoxes.length > 0
        ? [...this.structureColliders, ...this.mapCollision.movementBoxes]
        : this.structureColliders;
    this.solidBoxGrid = buildSpatialBoxGrid(this.solidBoxes);
    this.projectileBoxes =
      this.mapCollision.projectileBoxes.length > 0
        ? [...this.structureColliders, ...this.mapCollision.projectileBoxes]
        : this.structureColliders;
    this.projectileBoxGrid = buildSpatialBoxGrid(this.projectileBoxes);
    this.structuresDirty = false;
  }
}
