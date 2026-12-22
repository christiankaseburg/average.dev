import { useCallback, useMemo, useState } from 'react';
import {
  BUILDABLE_DEFINITIONS,
  DEFAULT_EQUIPMENT_LOADOUT,
  NPC_DEFINITIONS,
  createEmptyLoadout,
  type BuildableDefinition,
  type EquipmentLoadout,
  type EquipmentSlot,
  type NpcAction,
  type NpcDefinition,
  type NpcType,
  type PlayerAction,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';
import type { BuildableRenderMode } from '../components/arena/builder/BuildableVisual';
import {
  ACTIVE_CHARACTER_VARIANT,
  GREEK_HEROIC_CHARACTER_MODEL_URL,
  LEGACY_CHARACTER_MODEL_URL,
  type CharacterModelVariant,
} from '../components/arena/character/characterAssets';
import {
  THUMBNAIL_ITEM_ENTRIES,
  formatAllProfilesExport,
  formatSingleProfileExport,
  getThumbnailDisplayProfile,
  type ThumbnailDisplayProfile,
} from '../components/arena/character/itemThumbnails';

export type DevStudioCategory = 'items' | 'player' | 'npc' | 'object' | 'map';
export type DevStudioPlayerRigId = 'character_bundle' | 'greek_heroic_base';
export type ItemStudioExportMode = 'selected' | 'all';

export interface DevStudioPlayerRigEntry {
  id: DevStudioPlayerRigId;
  variant: CharacterModelVariant;
  label: string;
  badge: string;
  rigged: boolean;
  modelUrl: string;
  description: string;
}

export const DEV_STUDIO_PLAYER_RIGS: readonly DevStudioPlayerRigEntry[] = [
  {
    id: 'greek_heroic_base',
    variant: 'greek_heroic',
    label: 'Greek Heroic Base',
    badge: 'Active',
    rigged: true,
    modelUrl: GREEK_HEROIC_CHARACTER_MODEL_URL,
    description:
      'Active 1.77m Greek heroic character with silk loincloth motion, helm/cape slot bones, Greek-fitted Hatchet & 2H Pickaxe, and 9 animation clips (legacy armor/clothing hidden).',
  },
  {
    id: 'character_bundle',
    variant: 'legacy',
    label: 'Character.glb (Legacy)',
    badge: 'Legacy',
    rigged: true,
    modelUrl: LEGACY_CHARACTER_MODEL_URL,
    description:
      'Legacy rigged hero bundle with original armor/clothing meshes and all 9 animation clips.',
  },
];
export type DevStudioMapAssetId =
  | 'survival_map'
  | 'arena_ground'
  | 'wood_node'
  | 'stone_node'
  | 'tile_limestone_plaza'
  | 'tile_cobble_path'
  | 'tile_resource_ground'
  | 'tile_meadow_grass'
  | 'border_cliff'
  | 'border_cliff_corner'
  | 'ruin_pillar'
  | 'wall_junction_pillar';

export interface NpcDraft {
  label: string;
  description: string;
  targetHeight: number;
  baseHealth: number;
  baseSpeed: number;
  baseDamage: number;
  attackRange: number;
  attackCooldownMs: number;
  radius: number;
}

export interface ObjectDraft {
  label: string;
  description: string;
  woodCost: number;
  stoneCost: number;
  maxHealth: number;
  width: number;
  depth: number;
  height: number;
  blocksMovement: boolean;
  blocksProjectiles: boolean;
}

export type DevStudioMapAssetSection = 'maps' | 'resources';

export interface DevStudioMapAssetEntry {
  id: DevStudioMapAssetId;
  label: string;
  section: DevStudioMapAssetSection;
  category: string;
  description: string;
}

export const DEV_STUDIO_MAP_ASSETS: readonly DevStudioMapAssetEntry[] = [
  {
    id: 'survival_map',
    label: 'Survival Map (80m)',
    section: 'maps',
    category: 'map',
    description:
      'Full 80m × 80m (40 × 40 tiles) curated Survival Map with plaza, cardinal roads, resource groves, and cliff border.',
  },
  {
    id: 'arena_ground',
    label: 'Arena Ground',
    section: 'maps',
    category: 'terrain',
    description: 'Flat grid-aligned playable ground plane with perimeter curbs.',
  },
  {
    id: 'wood_node',
    label: 'Timber Tree Node',
    section: 'resources',
    category: 'resource',
    description: 'Harvestable olive tree node (4.2m H live / 0.6m stump depleted).',
  },
  {
    id: 'stone_node',
    label: 'Stone Boulder Node',
    section: 'resources',
    category: 'resource',
    description: 'Harvestable limestone boulder (1.45m H live / 0.35m rubble depleted).',
  },
  {
    id: 'tile_limestone_plaza',
    label: 'Plaza Tile (2m)',
    section: 'resources',
    category: 'tile',
    description: '2.0m × 2.0m sunbaked limestone courtyard flagstone tile (top flush Y=0).',
  },
  {
    id: 'tile_cobble_path',
    label: 'Cobble Path Tile (2m)',
    section: 'resources',
    category: 'tile',
    description: '2.0m × 2.0m ochre dirt and cobblestone path tile (top flush Y=0).',
  },
  {
    id: 'tile_resource_ground',
    label: 'Clearing Tile (2m)',
    section: 'resources',
    category: 'tile',
    description: '2.0m × 2.0m Mediterranean olive-earth resource pad tile (top flush Y=0).',
  },
  {
    id: 'tile_meadow_grass',
    label: 'Meadow Grass Tile (2m)',
    section: 'resources',
    category: 'tile',
    description: '2.0m × 2.0m Mediterranean olive-green meadow grass ground tile (top flush Y=0).',
  },
  {
    id: 'border_cliff',
    label: 'Border Cliff (4m)',
    section: 'resources',
    category: 'border',
    description: '4.0m × 1.5m × 2.4m perimeter coastal limestone cliff and ruined parapet.',
  },
  {
    id: 'border_cliff_corner',
    label: 'Border Cliff Corner',
    section: 'resources',
    category: 'border',
    description: '1.6m × 1.6m × 2.1m seamless 90° mitered corner cliff sealing perimeter wall joints.',
  },
  {
    id: 'ruin_pillar',
    label: 'Broken Doric Pillar',
    section: 'resources',
    category: 'prop',
    description: '1.1m × 1.1m × 3.0m landmark Doric column (0.55m solid collider).',
  },
  {
    id: 'wall_junction_pillar',
    label: 'Wall Junction Pillar',
    section: 'resources',
    category: 'structure',
    description: '0.55m × 0.55m × 2.15m auto-placed pillar sealing snapped 45°/90° wall corners.',
  },
];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round2(value: number): number {
  return Number(value.toFixed(2));
}

function createInitialProfiles(): Record<string, ThumbnailDisplayProfile> {
  const map: Record<string, ThumbnailDisplayProfile> = {};
  for (const entry of THUMBNAIL_ITEM_ENTRIES) {
    map[entry.key] = getThumbnailDisplayProfile(entry.key);
  }
  return map;
}

function toNpcDraft(def: NpcDefinition): NpcDraft {
  return {
    label: def.label,
    description: def.description,
    targetHeight: def.targetHeight,
    baseHealth: def.baseHealth,
    baseSpeed: def.baseSpeed,
    baseDamage: def.baseDamage,
    attackRange: def.attackRange,
    attackCooldownMs: def.attackCooldownMs,
    radius: def.radius,
  };
}

function createInitialNpcDrafts(): Record<NpcType, NpcDraft> {
  return Object.fromEntries(
    NPC_DEFINITIONS.map((def) => [def.id, toNpcDraft(def)])
  ) as Record<NpcType, NpcDraft>;
}

function toObjectDraft(def: BuildableDefinition): ObjectDraft {
  return {
    label: def.label,
    description: def.description,
    woodCost: def.cost?.wood ?? 0,
    stoneCost: def.cost?.stone ?? 0,
    maxHealth: def.maxHealth,
    width: def.footprint.width,
    depth: def.footprint.depth,
    height: def.footprint.height,
    blocksMovement: def.collision.blocksMovement,
    blocksProjectiles: def.collision.blocksProjectiles,
  };
}

function createInitialObjectDrafts(): Record<string, ObjectDraft> {
  return Object.fromEntries(
    BUILDABLE_DEFINITIONS.map((def) => [def.id, toObjectDraft(def)])
  );
}

export function formatNpcConfigSnippet(def: NpcDefinition, draft: NpcDraft): string {
  return `{
  id: '${def.id}',
  label: '${draft.label.replace(/'/g, "\\'")}',
  description: '${draft.description.replace(/'/g, "\\'")}',
  role: '${def.role}',
  targetHeight: ${round2(draft.targetHeight)},
  modelUrl: '${def.modelUrl}',
  baseHealth: ${Math.round(draft.baseHealth)},
  baseSpeed: ${round2(draft.baseSpeed)},
  baseDamage: ${Math.round(draft.baseDamage)},
  attackRange: ${round2(draft.attackRange)},
  attackCooldownMs: ${Math.round(draft.attackCooldownMs)},
  radius: ${round2(draft.radius)},
},`;
}

export function formatObjectConfigSnippet(
  def: BuildableDefinition,
  draft: ObjectDraft
): string {
  const costEntries: string[] = [];
  if (draft.woodCost > 0) costEntries.push(`wood: ${Math.round(draft.woodCost)}`);
  if (draft.stoneCost > 0) costEntries.push(`stone: ${Math.round(draft.stoneCost)}`);
  const costLine = costEntries.length > 0 ? `{ ${costEntries.join(', ')} }` : '{}';
  const modelLine = def.modelUrl ? `\n  modelUrl: '${def.modelUrl}',` : '';

  return `{
  id: '${def.id}',
  label: '${draft.label.replace(/'/g, "\\'")}',
  category: '${def.category}',
  description: '${draft.description.replace(/'/g, "\\'")}',${modelLine}
  footprint: { width: ${round2(draft.width)}, depth: ${round2(draft.depth)}, height: ${round2(draft.height)} },
  collision: { blocksMovement: ${draft.blocksMovement}, blocksProjectiles: ${draft.blocksProjectiles} },
  cost: ${costLine},
  maxHealth: ${Math.round(draft.maxHealth)},
},`;
}

export interface UseDevStudioResult {
  activeCategory: DevStudioCategory;
  setActiveCategory: (category: DevStudioCategory) => void;

  // Items category
  selectedKey: string;
  profiles: Record<string, ThumbnailDisplayProfile>;
  activeProfile: ThumbnailDisplayProfile;
  exportMode: ItemStudioExportMode;
  exportSnippet: string;
  selectItem: (key: string) => void;
  updateRotation: (axis: 0 | 1 | 2, radians: number) => void;
  updateZoom: (zoom: number) => void;
  nudgeRotation: (dxRad: number, dyRad: number) => void;
  resetSelected: () => void;
  resetAll: () => void;
  setExportMode: (mode: ItemStudioExportMode) => void;
  isModified: (key: string) => boolean;

  // Player category
  selectedPlayerRigId: DevStudioPlayerRigId;
  selectedPlayerAction: PlayerAction;
  playerWeapon: WeaponType;
  playerEquipment: EquipmentLoadout;
  selectPlayerRig: (id: DevStudioPlayerRigId) => void;
  setSelectedPlayerAction: (action: PlayerAction) => void;
  setPlayerWeapon: (weapon: WeaponType) => void;
  togglePlayerEquipment: (slot: EquipmentSlot) => void;
  applyPlayerPreset: (preset: 'base' | 'starter' | 'full') => void;

  // NPC category
  selectedNpcId: NpcType;
  activeNpcDef: NpcDefinition;
  activeNpcDraft: NpcDraft;
  selectedNpcAction: NpcAction;
  activeNpcAvailableActions: readonly NpcAction[];
  npcExportSnippet: string;
  selectNpc: (id: NpcType) => void;
  setSelectedNpcAction: (action: NpcAction) => void;
  registerNpcAnimations: (npcId: NpcType, actions: readonly NpcAction[]) => void;
  updateNpcDraft: <K extends keyof NpcDraft>(field: K, value: NpcDraft[K]) => void;
  resetNpcDraft: () => void;

  // Object category
  selectedObjectId: string;
  activeObjectDef: BuildableDefinition;
  activeObjectDraft: ObjectDraft;
  previewObjectDef: BuildableDefinition;
  objectRenderMode: BuildableRenderMode;
  objectExportSnippet: string;
  selectObject: (id: string) => void;
  setObjectRenderMode: (mode: BuildableRenderMode) => void;
  updateObjectDraft: <K extends keyof ObjectDraft>(field: K, value: ObjectDraft[K]) => void;
  resetObjectDraft: () => void;

  // Map category
  selectedMapAsset: DevStudioMapAssetId;
  mapArenaSize: number;
  resourceDepleted: boolean;
  showScaleRuler: boolean;
  transformFxSeq: number;
  selectMapAsset: (id: DevStudioMapAssetId) => void;
  setMapArenaSize: (size: number) => void;
  setResourceDepleted: (depleted: boolean) => void;
  setShowScaleRuler: (show: boolean) => void;
  triggerTransformFx: () => void;
}

export function useDevStudio(): UseDevStudioResult {
  const [activeCategory, setActiveCategory] = useState<DevStudioCategory>('items');

  // Items state
  const [selectedKey, setSelectedKey] = useState<string>(
    THUMBNAIL_ITEM_ENTRIES[0]?.key ?? 'sword'
  );
  const [profiles, setProfiles] = useState<Record<string, ThumbnailDisplayProfile>>(
    createInitialProfiles
  );
  const [exportMode, setExportMode] = useState<ItemStudioExportMode>('selected');

  // Player state
  const [selectedPlayerRigId, setSelectedPlayerRigId] = useState<DevStudioPlayerRigId>(
    ACTIVE_CHARACTER_VARIANT === 'greek_heroic'
      ? 'greek_heroic_base'
      : 'character_bundle'
  );
  const [selectedPlayerAction, setSelectedPlayerAction] = useState<PlayerAction>('idle');
  const [playerWeapon, setPlayerWeapon] = useState<WeaponType>('sword');
  const [playerEquipment, setPlayerEquipment] = useState<EquipmentLoadout>({
    ...DEFAULT_EQUIPMENT_LOADOUT,
    bodyArmor: true,
    legArmor: true,
    quiver: true,
  });

  // NPC state
  const [selectedNpcId, setSelectedNpcId] = useState<NpcType>(
    NPC_DEFINITIONS[0]?.id ?? 'harpy_creep'
  );
  const [selectedNpcAction, setSelectedNpcAction] = useState<NpcAction>('idle');
  const [npcAnimationsByType, setNpcAnimationsByType] = useState<
    Partial<Record<NpcType, readonly NpcAction[]>>
  >({});
  const [npcDrafts, setNpcDrafts] = useState<Record<NpcType, NpcDraft>>(
    createInitialNpcDrafts
  );

  // Object state
  const [selectedObjectId, setSelectedObjectId] = useState<string>(
    BUILDABLE_DEFINITIONS[0]?.id ?? 'wood_fence'
  );
  const [objectRenderMode, setObjectRenderMode] = useState<BuildableRenderMode>('solid');
  const [objectDrafts, setObjectDrafts] = useState<Record<string, ObjectDraft>>(
    createInitialObjectDrafts
  );

  // Map state
  const [selectedMapAsset, setSelectedMapAsset] =
    useState<DevStudioMapAssetId>('survival_map');
  const [mapArenaSize, setMapArenaSize] = useState<number>(20);
  const [resourceDepleted, setResourceDepleted] = useState<boolean>(false);
  const [showScaleRuler, setShowScaleRuler] = useState<boolean>(true);
  const [transformFxSeq, setTransformFxSeq] = useState<number>(0);

  const triggerTransformFx = useCallback((): void => {
    setResourceDepleted(true);
    setTransformFxSeq((prev) => prev + 1);
  }, []);

  const activeProfile =
    profiles[selectedKey] ?? getThumbnailDisplayProfile(selectedKey);

  const updateRotation = useCallback(
    (axis: 0 | 1 | 2, radians: number): void => {
      const clamped = clamp(radians, -Math.PI, Math.PI);
      setProfiles((prev) => {
        const current = prev[selectedKey] ?? getThumbnailDisplayProfile(selectedKey);
        const nextRot: [number, number, number] = [
          current.rotation[0],
          current.rotation[1],
          current.rotation[2],
        ];
        nextRot[axis] = round2(clamped);
        return {
          ...prev,
          [selectedKey]: { ...current, rotation: nextRot },
        };
      });
    },
    [selectedKey]
  );

  const nudgeRotation = useCallback(
    (dxRad: number, dyRad: number): void => {
      setProfiles((prev) => {
        const current = prev[selectedKey] ?? getThumbnailDisplayProfile(selectedKey);
        const wrap = (v: number): number => {
          let next = v;
          while (next > Math.PI) next -= Math.PI * 2;
          while (next < -Math.PI) next += Math.PI * 2;
          return round2(next);
        };
        return {
          ...prev,
          [selectedKey]: {
            ...current,
            rotation: [
              wrap(current.rotation[0] + dxRad),
              wrap(current.rotation[1] + dyRad),
              current.rotation[2],
            ],
          },
        };
      });
    },
    [selectedKey]
  );

  const updateZoom = useCallback(
    (zoom: number): void => {
      const clamped = round2(clamp(zoom, 0.4, 2.5));
      setProfiles((prev) => {
        const current = prev[selectedKey] ?? getThumbnailDisplayProfile(selectedKey);
        return {
          ...prev,
          [selectedKey]: { ...current, zoom: clamped },
        };
      });
    },
    [selectedKey]
  );

  const resetSelected = useCallback((): void => {
    setProfiles((prev) => ({
      ...prev,
      [selectedKey]: getThumbnailDisplayProfile(selectedKey),
    }));
  }, [selectedKey]);

  const resetAll = useCallback((): void => {
    setProfiles(createInitialProfiles());
  }, []);

  const isModified = useCallback(
    (key: string): boolean => {
      const current = profiles[key];
      const base = getThumbnailDisplayProfile(key);
      if (!current) return false;
      return (
        round2(current.zoom) !== round2(base.zoom) ||
        round2(current.rotation[0]) !== round2(base.rotation[0]) ||
        round2(current.rotation[1]) !== round2(base.rotation[1]) ||
        round2(current.rotation[2]) !== round2(base.rotation[2])
      );
    },
    [profiles]
  );

  const exportSnippet = useMemo(
    () =>
      exportMode === 'selected'
        ? formatSingleProfileExport(selectedKey, activeProfile)
        : formatAllProfilesExport(profiles),
    [exportMode, selectedKey, activeProfile, profiles]
  );

  const togglePlayerEquipment = useCallback((slot: EquipmentSlot): void => {
    setPlayerEquipment((prev) => ({ ...prev, [slot]: !prev[slot] }));
  }, []);

  const applyPlayerPreset = useCallback((preset: 'base' | 'starter' | 'full'): void => {
    if (preset === 'base') {
      setPlayerWeapon('unarmed');
      setPlayerEquipment(createEmptyLoadout());
      return;
    }
    if (preset === 'starter') {
      setPlayerWeapon('sword');
      setPlayerEquipment({ ...DEFAULT_EQUIPMENT_LOADOUT });
      return;
    }
    setPlayerWeapon('bow');
    setPlayerEquipment({
      quiver: true,
      helm: true,
      cape: true,
      bodyArmor: true,
      legArmor: true,
      shirt: true,
      pants: true,
      shoes: true,
      belt: true,
    });
  }, []);

  const activeNpcDef =
    NPC_DEFINITIONS.find((def) => def.id === selectedNpcId) ?? NPC_DEFINITIONS[0];
  const activeNpcDraft = npcDrafts[activeNpcDef.id] ?? toNpcDraft(activeNpcDef);
  const activeNpcAvailableActions = useMemo<readonly NpcAction[]>(
    () => npcAnimationsByType[activeNpcDef.id] ?? [],
    [npcAnimationsByType, activeNpcDef.id]
  );

  const selectNpc = useCallback(
    (id: NpcType): void => {
      setSelectedNpcId(id);
      const nextActions = npcAnimationsByType[id] ?? [];
      if (nextActions.length === 0 || nextActions.includes('idle')) {
        setSelectedNpcAction('idle');
      } else {
        setSelectedNpcAction(nextActions[0]);
      }
    },
    [npcAnimationsByType]
  );

  const registerNpcAnimations = useCallback(
    (npcId: NpcType, actions: readonly NpcAction[]): void => {
      setNpcAnimationsByType((prev) => {
        const existing = prev[npcId];
        if (
          existing &&
          existing.length === actions.length &&
          existing.every((act, i) => act === actions[i])
        ) {
          return prev;
        }
        return { ...prev, [npcId]: [...actions] };
      });
      if (npcId === selectedNpcId) {
        setSelectedNpcAction((current) => {
          if (actions.length === 0) return 'idle';
          if (actions.includes(current)) return current;
          return actions.includes('idle') ? 'idle' : actions[0];
        });
      }
    },
    [selectedNpcId]
  );

  const updateNpcDraft = useCallback(
    <K extends keyof NpcDraft>(field: K, value: NpcDraft[K]): void => {
      setNpcDrafts((prev) => {
        const current = prev[selectedNpcId] ?? toNpcDraft(activeNpcDef);
        return {
          ...prev,
          [selectedNpcId]: { ...current, [field]: value },
        };
      });
    },
    [selectedNpcId, activeNpcDef]
  );

  const resetNpcDraft = useCallback((): void => {
    setNpcDrafts((prev) => ({
      ...prev,
      [activeNpcDef.id]: toNpcDraft(activeNpcDef),
    }));
  }, [activeNpcDef]);

  const npcExportSnippet = useMemo(
    () => formatNpcConfigSnippet(activeNpcDef, activeNpcDraft),
    [activeNpcDef, activeNpcDraft]
  );

  const activeObjectDef =
    BUILDABLE_DEFINITIONS.find((def) => def.id === selectedObjectId) ??
    BUILDABLE_DEFINITIONS[0];
  const activeObjectDraft =
    objectDrafts[activeObjectDef.id] ?? toObjectDraft(activeObjectDef);

  const updateObjectDraft = useCallback(
    <K extends keyof ObjectDraft>(field: K, value: ObjectDraft[K]): void => {
      setObjectDrafts((prev) => {
        const current = prev[selectedObjectId] ?? toObjectDraft(activeObjectDef);
        return {
          ...prev,
          [selectedObjectId]: { ...current, [field]: value },
        };
      });
    },
    [selectedObjectId, activeObjectDef]
  );

  const resetObjectDraft = useCallback((): void => {
    setObjectDrafts((prev) => ({
      ...prev,
      [activeObjectDef.id]: toObjectDraft(activeObjectDef),
    }));
  }, [activeObjectDef]);

  const previewObjectDef = useMemo<BuildableDefinition>(
    () => ({
      ...activeObjectDef,
      label: activeObjectDraft.label,
      description: activeObjectDraft.description,
      maxHealth: activeObjectDraft.maxHealth,
      cost: {
        wood: activeObjectDraft.woodCost || undefined,
        stone: activeObjectDraft.stoneCost || undefined,
      },
      footprint: {
        width: Math.max(0.2, activeObjectDraft.width),
        depth: Math.max(0.2, activeObjectDraft.depth),
        height: Math.max(0.2, activeObjectDraft.height),
      },
      collision: {
        ...activeObjectDef.collision,
        blocksMovement: activeObjectDraft.blocksMovement,
        blocksProjectiles: activeObjectDraft.blocksProjectiles,
      },
    }),
    [activeObjectDef, activeObjectDraft]
  );

  const objectExportSnippet = useMemo(
    () => formatObjectConfigSnippet(activeObjectDef, activeObjectDraft),
    [activeObjectDef, activeObjectDraft]
  );

  return {
    activeCategory,
    setActiveCategory,
    selectedKey,
    profiles,
    activeProfile,
    exportMode,
    exportSnippet,
    selectItem: setSelectedKey,
    updateRotation,
    updateZoom,
    nudgeRotation,
    resetSelected,
    resetAll,
    setExportMode,
    isModified,
    selectedPlayerRigId,
    selectedPlayerAction,
    playerWeapon,
    playerEquipment,
    selectPlayerRig: setSelectedPlayerRigId,
    setSelectedPlayerAction,
    setPlayerWeapon,
    togglePlayerEquipment,
    applyPlayerPreset,
    selectedNpcId,
    activeNpcDef,
    activeNpcDraft,
    selectedNpcAction,
    activeNpcAvailableActions,
    npcExportSnippet,
    selectNpc,
    setSelectedNpcAction,
    registerNpcAnimations,
    updateNpcDraft,
    resetNpcDraft,
    selectedObjectId,
    activeObjectDef,
    activeObjectDraft,
    previewObjectDef,
    objectRenderMode,
    objectExportSnippet,
    selectObject: setSelectedObjectId,
    setObjectRenderMode,
    updateObjectDraft,
    resetObjectDraft,
    selectedMapAsset,
    mapArenaSize,
    resourceDepleted,
    showScaleRuler,
    transformFxSeq,
    selectMapAsset: setSelectedMapAsset,
    setMapArenaSize,
    setResourceDepleted,
    setShowScaleRuler,
    triggerTransformFx,
  };
}
