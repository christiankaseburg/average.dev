import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  MAP_CATALOG,
  MATCH_PRELOAD_ASSET_KEYS,
  PLAYGROUND_BUILDABLE_STRUCTURES,
  PLAYGROUND_DEFAULT_MAP_ID,
  PLAYER_MAX_HP,
  SKILL_CATALOG,
  applyValidatedPlacements,
  assignPlayerColor,
  buildMapColliders,
  clampMuzzleOriginToStructures,
  computeAimDirectionFromYawPitch,
  computeMapPlayerSpawnPosition,
  createInitialResourceSnapshots,
  createProjectileState,
  getCombatAttackStep,
  getMapDefinition,
  getNextInteractionState,
  getPlaygroundDefaultMapDefinition,
  getProjectileDefinition,
  getRequiredMapAssetKeys,
  getStructureDefinition,
  resolveMeleeAttack,
  resolveWeaponDefinition,
  sanitizeWeaponIdForClass,
  stepProjectileSimulation,
  toProjectileSnapshot,
  type ActiveProjectileState,
  type CharacterBuildType,
  type GridCellRange,
  type MapDefinition,
  type NpcCombatSnapshot,
  type StructurePlacementInput,
  type StructureSnapshot,
  type Vec3,
  type WeaponId,
  type WeaponStyle,
} from '@average.dev/palisade-shared';
import type { StudioToolDefinition, StudioToolId } from './types';
import { assetManager } from '../../../assets/AssetManager';
import { useBuildMode } from '../../../components/builder/useBuildMode';
import { useAttackInput, type AttackAimInfo } from '../../../components/combat/useAttackInput';
import { useObjectInteraction } from '../../../components/interactions/useObjectInteraction';
import { useViewportController } from '../../../context/ViewportContext';
import type { CameraModeId } from '../../../engine/camera/CameraMode';
import type { RenderPlayerCharacter } from '../../../engine/core/SceneLayer';
import {
  KeyboardMovementInput,
  type MovementKeyState,
} from '../../../engine/input/KeyboardMovementInput';

export const STUDIO_TOOLS: readonly StudioToolDefinition[] = [
  {
    id: 'playground',
    name: 'Playground',
    description: 'Client-side Blender UV editor map with local player previews.',
    badge: 'Client-side',
  },
  {
    id: 'character-viewer',
    name: 'Character Viewer',
    description: 'Inspect character models and preview Idle, Move, and Attack animations.',
    badge: 'Models',
  },
  {
    id: 'structure-viewer',
    name: 'Structure Viewer',
    description: 'Inspect all buildable structures, 3D models, and modular wall shapes.',
    badge: 'Structures',
  },
  {
    id: 'npc-viewer',
    name: 'NPC Viewer',
    description: 'Inspect wave monsters, tower archers, boss shaders, and animations.',
    badge: 'NPCs',
  },
];

function createInitialDummies(): NpcCombatSnapshot[] {
  return [
    {
      id: 'dummy-1',
      name: 'Training Dummy A',
      kind: 'training_dummy',
      x: 0,
      y: 0.5,
      z: -5,
      rotationY: 0,
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      alive: true,
    },
    {
      id: 'dummy-2',
      name: 'Training Dummy B',
      kind: 'training_dummy',
      x: 3.5,
      y: 0.5,
      z: -4,
      rotationY: -0.35,
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      alive: true,
    },
  ];
}

interface PendingLocalStrike {
  weaponId: WeaponId;
  weaponStyle: WeaponStyle;
  comboStep: 1 | 2;
  aimYaw: number;
  aimPitch: number;
  resolveAtMs: number;
}

interface DevStudioState {
  activeTool: StudioToolId;
  isNavOpen: boolean;
  structures: StructureSnapshot[];
  nextStructureSeq: number;
}

type DevStudioAction =
  | { type: 'TOOL_SELECTED'; payload: StudioToolId }
  | {
      type: 'STRUCTURES_PLACED';
      payload: StructurePlacementInput[];
      mapSize: number;
      blockedRanges: readonly GridCellRange[];
    }
  | { type: 'STRUCTURE_REMOVED'; payload: string }
  | { type: 'STRUCTURE_INTERACTION_TOGGLED'; payload: string }
  | { type: 'STRUCTURES_CLEARED' }
  | { type: 'NAV_OPENED' }
  | { type: 'NAV_CLOSED' }
  | { type: 'NAV_TOGGLED' };

function applyLocalPlacements(
  state: DevStudioState,
  placements: StructurePlacementInput[],
  mapSize: number,
  blockedRanges: readonly GridCellRange[]
): DevStudioState {
  const { accepted } = applyValidatedPlacements(
    placements,
    state.structures,
    getStructureDefinition,
    mapSize,
    blockedRanges
  );
  if (accepted.length === 0) {
    return state;
  }

  let seq = state.nextStructureSeq;
  const now = Date.now();
  const added: StructureSnapshot[] = accepted.map((item) => {
    seq += 1;
    const def = getStructureDefinition(item.structureId);
    return {
      id: `playground_struct_${seq}`,
      structureId: item.structureId,
      x: item.x,
      y: 0,
      z: item.z,
      rotationY: item.rotationY,
      ownerSessionId: 'playground-0',
      createdAt: now,
      hp: def?.maxHp ?? 180,
      maxHp: def?.maxHp ?? 180,
      interactionState: def?.interaction?.defaultState ?? '',
    };
  });

  return {
    ...state,
    structures: [...state.structures, ...added],
    nextStructureSeq: seq,
  };
}

function devStudioReducer(state: DevStudioState, action: DevStudioAction): DevStudioState {
  switch (action.type) {
    case 'TOOL_SELECTED':
      return { ...state, activeTool: action.payload, isNavOpen: false };
    case 'STRUCTURES_PLACED':
      return applyLocalPlacements(
        state,
        action.payload,
        action.mapSize,
        action.blockedRanges
      );
    case 'STRUCTURE_REMOVED':
      return {
        ...state,
        structures: state.structures.filter((item) => item.id !== action.payload),
      };
    case 'STRUCTURE_INTERACTION_TOGGLED':
      return {
        ...state,
        structures: state.structures.map((item) => {
          if (item.id !== action.payload) {
            return item;
          }
          const def = getStructureDefinition(item.structureId);
          if (!def?.interaction) {
            return item;
          }
          const current = item.interactionState || def.interaction.defaultState;
          const next = getNextInteractionState(def.interaction.interactionId, current);
          return next ? { ...item, interactionState: next } : item;
        }),
      };
    case 'STRUCTURES_CLEARED':
      return { ...state, structures: [] };
    case 'NAV_OPENED':
      return { ...state, isNavOpen: true };
    case 'NAV_CLOSED':
      return { ...state, isNavOpen: false };
    case 'NAV_TOGGLED':
      return { ...state, isNavOpen: !state.isNavOpen };
    default:
      return state;
  }
}

export function useDevStudio(initialTool: StudioToolId = 'playground') {
  const viewport = useViewportController({ localSimulationMode: 'local' });
  const { dispatch: dispatchViewport, engineRef } = viewport;
  const [state, dispatch] = useReducer(devStudioReducer, {
    activeTool: initialTool,
    isNavOpen: false,
    structures: [],
    nextStructureSeq: 0,
  });

  const movementInputRef = useRef<KeyboardMovementInput | null>(null);
  const [activeMapId, setActiveMapId] = useState<string>(PLAYGROUND_DEFAULT_MAP_ID);
  const [isLoadingMap, setIsLoadingMap] = useState(false);
  const [buildType, setBuildTypeState] = useState<CharacterBuildType>('regular');
  const [weaponId, setWeaponIdState] = useState<WeaponId>('weapon_unarmed');
  const weaponDef = resolveWeaponDefinition(weaponId);
  const weaponStyle = weaponDef.style;
  const [localHp, setLocalHp] = useState<number>(PLAYER_MAX_HP);
  const [skillCooldownRemaining, setSkillCooldownRemaining] = useState(0);
  const skillCooldownUntilRef = useRef(0);
  const skillLaunchTimerRef = useRef<number | null>(null);
  const skillImpactTimerRef = useRef<number | null>(null);
  const [dummies, setDummies] = useState<NpcCombatSnapshot[]>(() => createInitialDummies());

  const activeMap = useMemo<MapDefinition>(
    () => getMapDefinition(activeMapId) ?? getPlaygroundDefaultMapDefinition(),
    [activeMapId]
  );
  const mapCollision = useMemo(() => buildMapColliders(activeMap), [activeMap]);

  const structuresRef = useRef<StructureSnapshot[]>(state.structures);
  const dummiesRef = useRef<NpcCombatSnapshot[]>(dummies);
  const activeProjectilesRef = useRef<ActiveProjectileState[]>([]);
  const pendingStrikesRef = useRef<PendingLocalStrike[]>([]);
  const projectileSeqRef = useRef(0);
  const localHpRef = useRef(localHp);

  structuresRef.current = state.structures;
  dummiesRef.current = dummies;
  localHpRef.current = localHp;

  useEffect(() => {
    void assetManager.preload(MATCH_PRELOAD_ASSET_KEYS);
  }, []);

  useEffect(() => {
    dispatch({ type: 'TOOL_SELECTED', payload: initialTool });
  }, [initialTool]);

  useEffect(() => {
    const tracker = new KeyboardMovementInput();
    movementInputRef.current = tracker;
    return () => {
      tracker.dispose();
      movementInputRef.current = null;
    };
  }, []);

  const setBuildType = useCallback((nextBuild: CharacterBuildType): void => {
    setBuildTypeState(nextBuild);
    setWeaponIdState(sanitizeWeaponIdForClass(nextBuild, undefined));
  }, []);

  const setWeaponId = useCallback(
    (requested: WeaponId): void => {
      setWeaponIdState(sanitizeWeaponIdForClass(buildType, requested));
    },
    [buildType]
  );

  const previewPlayers = useMemo<RenderPlayerCharacter[]>(() => {
    const spawn = computeMapPlayerSpawnPosition(activeMap, 0);
    return [
      {
        sessionId: 'playground-0',
        name: 'Local Player',
        color: assignPlayerColor(0),
        x: spawn.x,
        y: spawn.y,
        z: spawn.z,
        rotationY: 0,
        action: localHp <= 0 ? 'downed' : 'idle',
        weaponStyle,
        weaponId,
        buildType,
        hp: localHp,
        maxHp: PLAYER_MAX_HP,
        alive: localHp > 0,
        isLocal: true,
      },
    ];
  }, [activeMap, buildType, localHp, weaponId, weaponStyle]);

  useEffect(() => {
    dispatchViewport({
      type: 'world/mapSynced',
      mapId: activeMap.id,
      resources: createInitialResourceSnapshots(activeMap),
    });
  }, [activeMap, dispatchViewport]);

  const selectMap = useCallback(
    async (nextMapId: string): Promise<void> => {
      const nextMap = getMapDefinition(nextMapId);
      if (!nextMap || nextMap.id === activeMapId) {
        return;
      }
      const requiredKeys = getRequiredMapAssetKeys(nextMap);
      if (requiredKeys.length > 0) {
        setIsLoadingMap(true);
        try {
          await assetManager.preload(requiredKeys);
        } finally {
          setIsLoadingMap(false);
        }
      }
      dispatch({ type: 'STRUCTURES_CLEARED' });
      activeProjectilesRef.current = [];
      dispatchViewport({ type: 'world/projectilesSynced', projectiles: [] });
      setActiveMapId(nextMap.id);
      const freshDummies = createInitialDummies();
      dummiesRef.current = freshDummies;
      setDummies(freshDummies);
    },
    [activeMapId, dispatchViewport]
  );

  useEffect(() => {
    dispatchViewport({ type: 'world/playersSynced', players: previewPlayers });
  }, [dispatchViewport, previewPlayers]);

  useEffect(() => {
    dispatchViewport({ type: 'world/structuresSynced', structures: state.structures });
  }, [dispatchViewport, state.structures]);

  useEffect(() => {
    dispatchViewport({ type: 'world/npcsSynced', npcs: dummies });
  }, [dispatchViewport, dummies]);

  // Local Playground combat sandbox tick (reuses exact shared melee & swept projectile math)
  useEffect(() => {
    if (state.activeTool !== 'playground' || typeof window === 'undefined') {
      return;
    }
    let lastMs = performance.now();
    let rafId = 0;

    const applyDummyDamage = (
      targetId: string,
      damage: number,
      hitPos: Vec3,
      projectileDefinitionId?: string,
      style?: WeaponStyle
    ): void => {
      const currentList = dummiesRef.current;
      const idx = currentList.findIndex((d) => d.id === targetId);
      if (idx === -1 || !currentList[idx].alive) {
        return;
      }
      const prev = currentList[idx];
      const nextHp = Math.max(0, prev.hp - Math.round(damage));
      const nextAlive = nextHp > 0;
      const updated = currentList.map((d) =>
        d.id === targetId ? { ...d, hp: nextHp, alive: nextAlive } : d
      );
      dummiesRef.current = updated;
      setDummies(updated);
      dispatchViewport({
        type: 'event/emitted',
        event: {
          type: 'evt:combat:hit',
          payload: {
            attackerId: 'playground-0',
            targetId,
            targetKind: 'npc',
            damage: Math.round(damage),
            remainingHp: nextHp,
            maxHp: prev.maxHp,
            eliminated: !nextAlive,
            hitX: hitPos.x,
            hitY: hitPos.y,
            hitZ: hitPos.z,
            projectileDefinitionId,
            weaponStyle: style,
          },
        },
      });
    };

    const tick = (nowMs: number): void => {
      const dtSeconds = Math.min(Math.max((nowMs - lastMs) / 1000, 0), 0.05);
      lastMs = nowMs;

      const engine = engineRef.current;
      const localPos: Vec3 =
        engine?.getLocalPlayerPosition?.() ?? { x: 0, y: 0.5, z: 0 };

      const targets = dummiesRef.current.map((d) => ({
        id: d.id,
        kind: 'npc' as const,
        x: d.x,
        y: d.y,
        z: d.z,
        radius: 0.52,
        height: 1.7,
        alive: d.alive,
      }));

      // Resolve due melee/projectile releases synced with animation frame timing
      for (let i = pendingStrikesRef.current.length - 1; i >= 0; i -= 1) {
        const strike = pendingStrikesRef.current[i];
        if (strike.resolveAtMs > nowMs) {
          continue;
        }
        pendingStrikesRef.current.splice(i, 1);
        const liveAim = engine?.computeCurrentAim?.();
        const releaseYaw = liveAim?.aimYaw ?? strike.aimYaw;
        const releasePitch = liveAim?.aimPitch ?? strike.aimPitch;
        engine?.updateLocalAttackAim?.(releaseYaw);

        const step = getCombatAttackStep(strike.weaponStyle, strike.comboStep);
        const envBoxes = engine?.getMapCollision?.().projectileBoxes ?? [];
        if (step.delivery.kind === 'melee') {
          const hits = resolveMeleeAttack(
            {
              id: 'playground-0',
              x: localPos.x,
              y: localPos.y,
              z: localPos.z,
              aimYaw: releaseYaw,
            },
            step.delivery,
            targets,
            structuresRef.current,
            envBoxes
          );
          for (const hit of hits) {
            applyDummyDamage(
              hit.targetId,
              hit.damage,
              hit.hitPosition,
              undefined,
              strike.weaponStyle
            );
          }
          continue;
        }

        const strikeWeaponDef = resolveWeaponDefinition(
          strike.weaponId,
          strike.weaponStyle
        );
        const def =
          (strikeWeaponDef.projectileId
            ? getProjectileDefinition(strikeWeaponDef.projectileId)
            : undefined) ??
          getProjectileDefinition(step.delivery.defaultProjectileId);
        if (!def) {
          continue;
        }
        const socketPos = engine?.getPlayerSocketWorldPosition(
          'playground-0',
          step.delivery.spawnSocket
        );
        const fwdX = Math.sin(releaseYaw);
        const fwdZ = Math.cos(releaseYaw);
        const rawOrigin: Vec3 = socketPos ?? {
          x: localPos.x + fwdX * 0.45,
          y: localPos.y + 0.72,
          z: localPos.z + fwdZ * 0.45,
        };
        const muzzleBoxes = [
          ...(engine?.getStructureColliders?.() ?? []),
          ...envBoxes,
        ];
        const origin = clampMuzzleOriginToStructures(
          { x: localPos.x, y: rawOrigin.y, z: localPos.z },
          rawOrigin,
          muzzleBoxes
        );
        const direction = computeAimDirectionFromYawPitch(releaseYaw, releasePitch);
        projectileSeqRef.current += 1;
        activeProjectilesRef.current.push(
          createProjectileState({
            id: `local_proj_${projectileSeqRef.current}`,
            ownerId: 'playground-0',
            origin,
            direction,
            definition: def,
            createdAtMs: nowMs,
          })
        );
      }

      if (activeProjectilesRef.current.length > 0) {
        const res = stepProjectileSimulation(
          activeProjectilesRef.current,
          structuresRef.current,
          targets,
          dtSeconds,
          engine?.getMapCollision?.().projectileBoxes ?? []
        );
        activeProjectilesRef.current = res.active;
        for (const impact of res.targetImpacts) {
          applyDummyDamage(
            impact.targetId,
            impact.damage,
            impact.hitPosition,
            impact.definitionId
          );
        }
        for (const envImpact of res.environmentImpacts) {
          dispatchViewport({
            type: 'event/emitted',
            event: {
              type: 'evt:projectile:impact',
              payload: {
                projectileId: envImpact.projectileId,
                definitionId: envImpact.definitionId,
                surface: envImpact.surface,
                hitX: envImpact.hitPosition.x,
                hitY: envImpact.hitPosition.y,
                hitZ: envImpact.hitPosition.z,
              },
            },
          });
        }
        dispatchViewport({
          type: 'world/projectilesSynced',
          projectiles: res.active.map(toProjectileSnapshot),
        });
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [dispatchViewport, engineRef, state.activeTool]);

  const handleLocalAttack = useCallback(
    (
      style: WeaponStyle,
      aim: AttackAimInfo,
      triggeredStep: 1 | 2,
      comboDelaySeconds: number,
      attackWeaponId: WeaponId
    ): void => {
      if (localHpRef.current <= 0) {
        return;
      }
      const step = getCombatAttackStep(style, triggeredStep);
      const scale = step.timeScale > 0 ? step.timeScale : 1;
      const delayMs =
        comboDelaySeconds * 1000 + (step.delivery.releaseOffsetSeconds / scale) * 1000;
      pendingStrikesRef.current.push({
        weaponId: attackWeaponId,
        weaponStyle: style,
        comboStep: triggeredStep,
        aimYaw: aim.aimYaw,
        aimPitch: aim.aimPitch,
        resolveAtMs: performance.now() + delayMs,
      });
    },
    []
  );

  const resetDummies = useCallback((): void => {
    const fresh = createInitialDummies();
    dummiesRef.current = fresh;
    activeProjectilesRef.current = [];
    setDummies(fresh);
    dispatchViewport({ type: 'world/projectilesSynced', projectiles: [] });
  }, [dispatchViewport]);

  const applySelfDamageTest = useCallback(
    (amount: number): void => {
      setLocalHp((prev) => {
        const next = Math.max(0, prev - amount);
        const pos = engineRef.current?.getLocalPlayerPosition?.() ?? { x: 0, y: 0.5, z: 0 };
        dispatchViewport({
          type: 'event/emitted',
          event: {
            type: 'evt:combat:hit',
            payload: {
              attackerId: 'dummy-1',
              targetId: 'playground-0',
              targetKind: 'player',
              damage: amount,
              remainingHp: next,
              maxHp: PLAYER_MAX_HP,
              eliminated: next === 0,
              hitX: pos.x,
              hitY: pos.y + 0.7,
              hitZ: pos.z,
            },
          },
        });
        return next;
      });
    },
    [dispatchViewport, engineRef]
  );

  const healLocalPlayer = useCallback((): void => {
    setLocalHp(PLAYER_MAX_HP);
  }, []);

  const getMovementInput = useCallback((): MovementKeyState | null => {
    return movementInputRef.current?.getState() ?? null;
  }, []);

  const selectTool = useCallback((toolId: StudioToolId) => {
    dispatch({ type: 'TOOL_SELECTED', payload: toolId });
  }, []);

  const resetCamera = useCallback(() => {
    dispatchViewport({ type: 'camera/reset' });
  }, [dispatchViewport]);

  const changeCameraMode = useCallback(
    (mode: CameraModeId) => {
      dispatchViewport({ type: 'camera/modeSet', mode });
    },
    [dispatchViewport]
  );

  const handlePlaceStructures = useCallback(
    (placements: StructurePlacementInput[]) => {
      dispatch({
        type: 'STRUCTURES_PLACED',
        payload: placements,
        mapSize: activeMap.playableSize,
        blockedRanges: mapCollision.buildBlockerRanges,
      });
    },
    [activeMap.playableSize, mapCollision.buildBlockerRanges]
  );

  const removeStructure = useCallback((structureId: string) => {
    dispatch({ type: 'STRUCTURE_REMOVED', payload: structureId });
  }, []);

  const clearStructures = useCallback(() => {
    dispatch({ type: 'STRUCTURES_CLEARED' });
  }, []);

  const toggleStructureInteraction = useCallback((structureId: string) => {
    dispatch({ type: 'STRUCTURE_INTERACTION_TOGGLED', payload: structureId });
  }, []);

  const buildMode = useBuildMode({
    catalog: PLAYGROUND_BUILDABLE_STRUCTURES,
    structures: state.structures,
    engine: viewport.engine,
    localSessionId: 'playground-0',
    mapSize: activeMap.playableSize,
    blockedRanges: mapCollision.buildBlockerRanges,
    enabled: state.activeTool === 'playground' && localHp > 0,
    onPlaceStructures: handlePlaceStructures,
    onRemoveStructure: removeStructure,
  });

  const interaction = useObjectInteraction({
    engine: viewport.engine,
    structures: state.structures,
    enabled: state.activeTool === 'playground' && localHp > 0,
    isBuildMode: buildMode.isBuildMode,
    onInteract: toggleStructureInteraction,
  });

  useAttackInput({
    engine: viewport.engine,
    localSessionId: 'playground-0',
    weaponId,
    weaponStyle,
    enabled: state.activeTool === 'playground' && localHp > 0,
    isBuildMode: buildMode.isBuildMode,
    onAttack: handleLocalAttack,
  });

  const openNav = useCallback(() => dispatch({ type: 'NAV_OPENED' }), []);
  const closeNav = useCallback(() => dispatch({ type: 'NAV_CLOSED' }), []);

  useEffect(() => {
    if (skillCooldownRemaining <= 0 || typeof window === 'undefined') {
      return;
    }
    const timer = window.setInterval(() => {
      const rem = Math.max(0, (skillCooldownUntilRef.current - Date.now()) / 1000);
      setSkillCooldownRemaining(rem);
      if (rem <= 0) {
        window.clearInterval(timer);
      }
    }, 150);
    return () => window.clearInterval(timer);
  }, [skillCooldownRemaining > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      if (skillLaunchTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(skillLaunchTimerRef.current);
        skillLaunchTimerRef.current = null;
      }
      if (skillImpactTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(skillImpactTimerRef.current);
        skillImpactTimerRef.current = null;
      }
    },
    []
  );

  const castSpecialSkill = useCallback(() => {
    if (
      state.activeTool !== 'playground' ||
      buildType !== 'mage' ||
      localHpRef.current <= 0 ||
      buildMode.isBuildMode ||
      Date.now() < skillCooldownUntilRef.current
    ) {
      return;
    }
    const engine = engineRef.current;
    if (!engine || engine.isLocalSkillCasting()) {
      return;
    }
    const skill = SKILL_CATALOG.skill_inferno_ascension;
    const localPos = engine.getLocalPlayerPosition() ?? { x: 0, y: 0.5, z: 0 };
    const aim = engine.computeCurrentAim();
    const initialAimYaw = aim.aimYaw;
    const tx = aim.aimPoint?.x ?? localPos.x + Math.sin(initialAimYaw) * 10;
    const tz = aim.aimPoint?.z ?? localPos.z + Math.cos(initialAimYaw) * 10;
    const initDist = Math.hypot(tx - localPos.x, tz - localPos.z);
    const initClamped = Math.min(skill.maxRangeMeters, Math.max(1, initDist));
    const initDirX = initDist > 0.01 ? (tx - localPos.x) / initDist : Math.sin(initialAimYaw);
    const initDirZ = initDist > 0.01 ? (tz - localPos.z) / initDist : Math.cos(initialAimYaw);

    skillCooldownUntilRef.current = Date.now() + skill.cooldownSeconds * 1000;
    setSkillCooldownRemaining(skill.cooldownSeconds);

    dispatchViewport({
      type: 'event/emitted',
      event: {
        type: 'evt:player:skill_cast',
        payload: {
          sessionId: 'playground-0',
          skillId: skill.id,
          clipName: skill.clipName,
          effectId: skill.vfxEffectId,
          originX: localPos.x,
          originY: localPos.y,
          originZ: localPos.z,
          targetX: localPos.x + initDirX * initClamped,
          targetY: 0.05,
          targetZ: localPos.z + initDirZ * initClamped,
          aimYaw: initialAimYaw,
          launchOffsetSeconds: skill.launchOffsetSeconds,
          castDurationSeconds: skill.castDurationSeconds,
          castPolicy: skill.castPolicy,
          impactRadiusMeters: skill.impactRadiusMeters,
          cooldownSeconds: skill.cooldownSeconds,
          colorPrimary: skill.colorPrimary,
          colorSecondary: skill.colorSecondary,
        },
      },
    });

    if (skillLaunchTimerRef.current !== null) {
      window.clearTimeout(skillLaunchTimerRef.current);
    }
    if (skillImpactTimerRef.current !== null) {
      window.clearTimeout(skillImpactTimerRef.current);
    }
    skillLaunchTimerRef.current = window.setTimeout(() => {
      skillLaunchTimerRef.current = null;
      const liveEngine = engineRef.current;
      const livePos = liveEngine?.getLocalPlayerPosition() ?? localPos;
      const liveAim = liveEngine?.computeCurrentAim() ?? aim;
      const liveYaw = liveAim.aimYaw;
      const liveTx = liveAim.aimPoint?.x ?? livePos.x + Math.sin(liveYaw) * 10;
      const liveTz = liveAim.aimPoint?.z ?? livePos.z + Math.cos(liveYaw) * 10;
      const dist = Math.hypot(liveTx - livePos.x, liveTz - livePos.z);
      const clamped = Math.min(skill.maxRangeMeters, Math.max(1, dist));
      const dirX = dist > 0.01 ? (liveTx - livePos.x) / dist : Math.sin(liveYaw);
      const dirZ = dist > 0.01 ? (liveTz - livePos.z) / dist : Math.cos(liveYaw);
      const targetX = livePos.x + dirX * clamped;
      const targetZ = livePos.z + dirZ * clamped;

      dispatchViewport({
        type: 'event/emitted',
        event: {
          type: 'evt:player:skill_launch',
          payload: {
            sessionId: 'playground-0',
            skillId: skill.id,
            originX: livePos.x,
            originY: livePos.y,
            originZ: livePos.z,
            targetX,
            targetY: 0.05,
            targetZ,
            aimYaw: liveYaw,
            speedMetersPerSec: skill.projectileSpeedMetersPerSec,
          },
        },
      });

      const travelMs = (clamped / skill.projectileSpeedMetersPerSec) * 1000;
      skillImpactTimerRef.current = window.setTimeout(() => {
        skillImpactTimerRef.current = null;
        dispatchViewport({
          type: 'event/emitted',
          event: {
            type: 'evt:player:skill_impact',
            payload: {
              sessionId: 'playground-0',
              skillId: skill.id,
              effectId: skill.impactVfxEffectId,
              hitX: targetX,
              hitY: 0.05,
              hitZ: targetZ,
              radiusMeters: skill.impactRadiusMeters,
              colorPrimary: skill.colorPrimary,
              colorSecondary: skill.colorSecondary,
            },
          },
        });
        const updated = dummiesRef.current.map((d) => {
          if (!d.alive) return d;
          const dDist = Math.hypot(d.x - targetX, d.z - targetZ);
          if (dDist > skill.impactRadiusMeters + 0.52) return d;
          const nextHp = Math.max(0, d.hp - skill.damage);
          return { ...d, hp: nextHp, alive: nextHp > 0 };
        });
        dummiesRef.current = updated;
        setDummies(updated);
      }, travelMs);
    }, skill.launchOffsetSeconds * 1000);
  }, [buildMode.isBuildMode, buildType, dispatchViewport, engineRef, state.activeTool]);

  useEffect(() => {
    if (state.activeTool !== 'playground' || buildType !== 'mage' || typeof window === 'undefined') {
      return;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (event.key === 'q' || event.key === 'Q') {
        event.preventDefault();
        castSpecialSkill();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [buildType, castSpecialSkill, state.activeTool]);

  return {
    tools: STUDIO_TOOLS,
    activeTool: state.activeTool,
    availableMaps: MAP_CATALOG,
    activeMapId: activeMap.id,
    isLoadingMap,
    selectMap: (id: string) => void selectMap(id),
    placedCount: state.structures.length,
    buildCatalog: PLAYGROUND_BUILDABLE_STRUCTURES,
    buildMode,
    interaction,
    buildType,
    setBuildType,
    weaponId,
    setWeaponId,
    weaponStyle,
    specialSkillId: buildType === 'mage' ? SKILL_CATALOG.skill_inferno_ascension.id : null,
    skillCooldownRemaining,
    castSpecialSkill,
    localHp,
    localMaxHp: PLAYER_MAX_HP,
    resetDummies,
    applySelfDamageTest,
    healLocalPlayer,
    viewport,
    isNavOpen: state.isNavOpen,
    getMovementInput,
    selectTool,
    resetCamera,
    changeCameraMode,
    removeStructure,
    clearStructures,
    openNav,
    closeNav,
  };
}
