import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BUILD_GEAR_SLOT_IDS,
  CHARACTER_ASSETS,
  DEFAULT_BUILD_APPEARANCE,
  DEFAULT_CHARACTER_ASSET_KEY,
  getAllowedWeaponIdsForClass,
  getItemsByEquipmentSlot,
  getSkillsForClass,
  getWeaponDefinition,
  sanitizeBuildWeaponIds,
  sanitizeSkillIdForClass,
  type BuildGearSlotId,
  type CharacterBuildType,
  type ModelInstanceOverrides,
  type PlayerBuild,
  type SkillId,
  type WeaponId,
} from '@average.dev/palisade-shared';
import { useTransitionNavigate } from '../../../app/router/useTransitionNavigate';
import { useModelViewer } from '../../../components/preview/useModelViewer';
import { useGameSession } from '../../../context/GameSessionContext';
import {
  CharacterEquipmentPreviewPlugin,
  type CharacterLoadoutState,
} from '../../../engine/preview/CharacterEquipmentPreviewPlugin';
import { MaterialOverridesPreviewPlugin } from '../../../engine/preview/MaterialOverridesPreviewPlugin';
import { ModelPreviewEngine } from '../../../engine/preview/ModelPreviewEngine';
import { ShaderVfxPreviewPlugin } from '../../../engine/preview/ShaderVfxPreviewPlugin';
import {
  createNewBuild,
  deleteBuild,
  duplicateBuild,
  getDefaultBuild,
  saveBuild,
  setDefaultBuildId,
  useAccountBuilds,
} from '../../../preferences/buildsStore';

export type CustomizeBuildTab = 'appearance' | 'gear' | 'skills';

function buildsEqual(a: PlayerBuild, b: PlayerBuild): boolean {
  return (
    a.id === b.id &&
    a.name === b.name &&
    a.classType === b.classType &&
    a.specialSkillId === b.specialSkillId &&
    JSON.stringify(a.appearance) === JSON.stringify(b.appearance) &&
    JSON.stringify(a.gear) === JSON.stringify(b.gear) &&
    a.weaponIds.join(',') === b.weaponIds.join(',')
  );
}

function buildToOverrides(build: PlayerBuild): ModelInstanceOverrides {
  return {
    materialColors: {
      Character_Skin: build.appearance.skinTone,
      Character_Cloth: build.appearance.clothColor,
      Character_Hair: build.appearance.hairColor,
    },
  };
}

/**
 * Multi-build customization controller with explicit draft editing + Save Build
 * workflow, shared inventory support, live 3D gear/weapon preview, and Mage
 * special skill slotting.
 */
export function useCustomizeBuild() {
  const navigate = useTransitionNavigate();
  const { playerName, setPlayerName } = useGameSession();
  const account = useAccountBuilds();

  const [selectedBuildId, setSelectedBuildId] = useState<string>(
    () => getDefaultBuild().id
  );
  const savedBuild = useMemo(
    () =>
      account.builds.find((b) => b.id === selectedBuildId) ??
      account.builds.find((b) => b.id === account.defaultBuildId) ??
      account.builds[0],
    [account.builds, account.defaultBuildId, selectedBuildId]
  );

  const [draft, setDraft] = useState<PlayerBuild>(() => savedBuild);
  const [activeTab, setActiveTab] = useState<CustomizeBuildTab>('appearance');
  const [previewWeaponId, setPreviewWeaponId] = useState<WeaponId>(() =>
    savedBuild.weaponIds.includes('weapon_sword_iron')
      ? 'weapon_sword_iron'
      : savedBuild.weaponIds[0]
  );
  const [saveFeedback, setSaveFeedback] = useState(false);
  const saveFeedbackTimerRef = useRef<number | null>(null);

  const draftRef = useRef(draft);
  draftRef.current = draft;
  const previewWeaponIdRef = useRef(previewWeaponId);
  previewWeaponIdRef.current = previewWeaponId;

  useEffect(() => {
    return () => {
      if (saveFeedbackTimerRef.current !== null) {
        window.clearTimeout(saveFeedbackTimerRef.current);
      }
    };
  }, []);

  const isDirty = useMemo(() => !buildsEqual(draft, savedBuild), [draft, savedBuild]);
  const isDefaultBuild = draft.id === account.defaultBuildId;

  const resolveAssetOverrides = useCallback(
    () => buildToOverrides(draftRef.current),
    []
  );

  const viewer = useModelViewer({
    assets: CHARACTER_ASSETS,
    initialAssetKey: DEFAULT_CHARACTER_ASSET_KEY,
    autoPlayClip: 'Idle',
    getAssetOverrides: resolveAssetOverrides,
  });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const attachEngineRef = useRef(viewer.attachEngine);
  const engineRef = useRef<ModelPreviewEngine | null>(null);
  const overridePluginRef = useRef<MaterialOverridesPreviewPlugin | null>(null);
  const equipmentPluginRef = useRef<CharacterEquipmentPreviewPlugin | null>(null);
  const vfxPluginRef = useRef<ShaderVfxPreviewPlugin | null>(null);
  attachEngineRef.current = viewer.attachEngine;

  const hairOptions = useMemo(() => getItemsByEquipmentSlot('hair'), []);
  const facialHairOptions = useMemo(() => getItemsByEquipmentSlot('facialHair'), []);

  const previewLoadout = useMemo<CharacterLoadoutState>(() => {
    const weaponDef = getWeaponDefinition(previewWeaponId);
    const allowedInDraft = draft.weaponIds.includes(previewWeaponId) ? weaponDef : undefined;
    const loadout: Partial<Record<keyof CharacterLoadoutState, string | null>> = {
      hair: draft.appearance.hairAssetKey,
      facialHair: draft.appearance.facialHairAssetKey,
      mainHand: allowedInDraft?.mainHandAssetKey ?? null,
      offHand: allowedInDraft?.offHandAssetKey ?? null,
    };
    for (const slot of BUILD_GEAR_SLOT_IDS) {
      loadout[slot] = draft.gear[slot];
    }
    return loadout;
  }, [draft.appearance.facialHairAssetKey, draft.appearance.hairAssetKey, draft.gear, draft.weaponIds, previewWeaponId]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const engine = new ModelPreviewEngine({ container });
    const overridePlugin = new MaterialOverridesPreviewPlugin(resolveAssetOverrides);
    const equipmentPlugin = new CharacterEquipmentPreviewPlugin({
      getOverrides: resolveAssetOverrides,
    });
    const vfxPlugin = new ShaderVfxPreviewPlugin();

    engineRef.current = engine;
    overridePluginRef.current = overridePlugin;
    equipmentPluginRef.current = equipmentPlugin;
    vfxPluginRef.current = vfxPlugin;

    engine.setPreviewPlugins([overridePlugin, equipmentPlugin, vfxPlugin]);
    attachEngineRef.current(engine);
    engine.start();

    return () => {
      engineRef.current = null;
      overridePluginRef.current = null;
      equipmentPluginRef.current = null;
      vfxPluginRef.current = null;
      attachEngineRef.current(null);
      engine.dispose();
    };
  }, [resolveAssetOverrides]);

  useEffect(() => {
    overridePluginRef.current?.refresh();
    equipmentPluginRef.current?.refreshOverrides();
  }, [draft.appearance.skinTone, draft.appearance.clothColor, draft.appearance.hairColor]);

  useEffect(() => {
    equipmentPluginRef.current?.setLoadout(previewLoadout);
  }, [previewLoadout]);

  const activeColors = useMemo(
    () => ({
      Character_Skin: draft.appearance.skinTone,
      Character_Cloth: draft.appearance.clothColor,
      Character_Hair: draft.appearance.hairColor,
    }),
    [draft.appearance]
  );

  const customizableSlots = viewer.selectedAsset?.customizableMaterials ?? [];

  const handleSelectBuild = useCallback(
    (buildId: string): void => {
      const target = account.builds.find((entry) => entry.id === buildId);
      if (!target) {
        return;
      }
      setSelectedBuildId(target.id);
      setDraft(target);
      setSaveFeedback(false);
      setPreviewWeaponId(
        target.weaponIds.includes('weapon_sword_iron')
          ? 'weapon_sword_iron'
          : target.weaponIds[0]
      );
    },
    [account.builds]
  );

  const handleCreateBuild = useCallback((): void => {
    const created = createNewBuild(undefined, draft.classType);
    setSelectedBuildId(created.id);
    setDraft(created);
    setSaveFeedback(false);
    setPreviewWeaponId(created.weaponIds[0]);
  }, [draft.classType]);

  const handleDuplicateBuild = useCallback((): void => {
    const copy = duplicateBuild(draft.id);
    if (!copy) {
      return;
    }
    setSelectedBuildId(copy.id);
    setDraft(copy);
    setSaveFeedback(false);
  }, [draft.id]);

  const handleDeleteBuild = useCallback((): void => {
    const remaining = account.builds.filter((entry) => entry.id !== draft.id);
    if (!deleteBuild(draft.id) || remaining.length === 0) {
      return;
    }
    const next = remaining[0];
    setSelectedBuildId(next.id);
    setDraft(next);
    setSaveFeedback(false);
    setPreviewWeaponId(next.weaponIds[0]);
  }, [account.builds, draft.id]);

  const handleSetAsDefault = useCallback((): void => {
    setDefaultBuildId(draft.id);
  }, [draft.id]);

  const handleBuildNameChange = useCallback((name: string): void => {
    setDraft((prev) => ({ ...prev, name }));
  }, []);

  const handleClassChange = useCallback((classType: CharacterBuildType): void => {
    setDraft((prev) => {
      const nextWeapons = sanitizeBuildWeaponIds(
        classType,
        classType === 'mage'
          ? ['weapon_mage_hands']
          : ['weapon_unarmed', 'weapon_sword_iron', 'weapon_bow_wood']
      );
      const nextSkill = sanitizeSkillIdForClass(
        classType,
        classType === 'mage' ? (prev.specialSkillId ?? 'skill_inferno_ascension') : null
      );
      return {
        ...prev,
        classType,
        weaponIds: nextWeapons,
        specialSkillId: nextSkill,
      };
    });
    setPreviewWeaponId(classType === 'mage' ? 'weapon_mage_hands' : 'weapon_sword_iron');
  }, []);

  const handleSelectMaterialColor = useCallback(
    (materialNames: readonly string[], hex: string): void => {
      const upper = hex.toUpperCase();
      setDraft((prev) => {
        const nextAppearance = { ...prev.appearance };
        if (materialNames.includes('Character_Skin')) {
          nextAppearance.skinTone = upper;
        }
        if (materialNames.includes('Character_Cloth')) {
          nextAppearance.clothColor = upper;
        }
        if (materialNames.includes('Character_Hair')) {
          nextAppearance.hairColor = upper;
        }
        return { ...prev, appearance: nextAppearance };
      });
    },
    []
  );

  const handleSelectHair = useCallback((hairAssetKey: string | null): void => {
    setDraft((prev) => ({
      ...prev,
      appearance: { ...prev.appearance, hairAssetKey },
    }));
  }, []);

  const handleSelectFacialHair = useCallback((facialHairAssetKey: string | null): void => {
    setDraft((prev) => ({
      ...prev,
      appearance: { ...prev.appearance, facialHairAssetKey },
    }));
  }, []);

  const handleResetAppearance = useCallback((): void => {
    setDraft((prev) => ({
      ...prev,
      appearance: { ...DEFAULT_BUILD_APPEARANCE },
    }));
  }, []);

  const handleToggleWeapon = useCallback(
    (weaponId: WeaponId): void => {
      setDraft((prev) => {
        const allowed = getAllowedWeaponIdsForClass(prev.classType);
        const baseWeapon = allowed[0];
        if (weaponId === baseWeapon || !allowed.includes(weaponId)) {
          return prev;
        }
        const exists = prev.weaponIds.includes(weaponId);
        const nextIds = exists
          ? prev.weaponIds.filter((id) => id !== weaponId)
          : [...prev.weaponIds, weaponId];
        if (!exists) {
          setPreviewWeaponId(weaponId);
        } else if (previewWeaponIdRef.current === weaponId) {
          setPreviewWeaponId(nextIds[0] ?? baseWeapon);
        }
        return { ...prev, weaponIds: nextIds };
      });
    },
    []
  );

  const handleSelectGearSlot = useCallback(
    (slot: BuildGearSlotId, assetKey: string | null): void => {
      setDraft((prev) => ({
        ...prev,
        gear: { ...prev.gear, [slot]: assetKey },
      }));
    },
    []
  );

  const handleSelectSpecialSkill = useCallback((skillId: SkillId | null): void => {
    setDraft((prev) => ({
      ...prev,
      specialSkillId: sanitizeSkillIdForClass(prev.classType, skillId),
    }));
  }, []);

  const handleSaveBuild = useCallback((): void => {
    const persisted = saveBuild(draft);
    setDraft(persisted);
    setPlayerName(playerName.trim());
    setSaveFeedback(true);
    if (saveFeedbackTimerRef.current !== null) {
      window.clearTimeout(saveFeedbackTimerRef.current);
    }
    saveFeedbackTimerRef.current = window.setTimeout(() => {
      saveFeedbackTimerRef.current = null;
      setSaveFeedback(false);
    }, 1800);
  }, [draft, playerName, setPlayerName]);

  const handleDiscardChanges = useCallback((): void => {
    setDraft(savedBuild);
    setSaveFeedback(false);
  }, [savedBuild]);

  const handlePreviewSkill = useCallback((): void => {
    if (!draft.specialSkillId) {
      return;
    }
    vfxPluginRef.current?.triggerEffect({
      effectId: 'boss_seismic_slam',
      x: 0,
      y: 0.04,
      z: 0,
      radiusMeters: 2.8,
      windupSeconds: 0.55,
      durationSeconds: 2.1,
      colorPrimary: '#ff5a1f',
      colorSecondary: '#ffd166',
    });
    engineRef.current?.playSequence([{ clipName: 'Attack_Mage_1' }], 'Idle');
  }, [draft.specialSkillId]);

  const handleBack = useCallback((): void => {
    navigate('/');
  }, [navigate]);

  const hasAppearanceOverrides =
    draft.appearance.skinTone !== DEFAULT_BUILD_APPEARANCE.skinTone ||
    draft.appearance.clothColor !== DEFAULT_BUILD_APPEARANCE.clothColor ||
    draft.appearance.hairColor !== DEFAULT_BUILD_APPEARANCE.hairColor ||
    draft.appearance.hairAssetKey !== null ||
    draft.appearance.facialHairAssetKey !== null;

  const classSkills = useMemo(() => getSkillsForClass(draft.classType), [draft.classType]);

  return {
    activeColors,
    activeTab,
    builds: account.builds,
    canDeleteBuild: account.builds.length > 1,
    classSkills,
    containerRef,
    customizableSlots,
    defaultBuildId: account.defaultBuildId,
    draft,
    facialHairOptions,
    hairOptions,
    hasAppearanceOverrides,
    inventoryIds: account.inventoryIds,
    isDefaultBuild,
    isDirty,
    playerName,
    previewWeaponId,
    saveFeedback,
    viewerError: viewer.error,
    viewerStatus: viewer.status,
    setActiveTab,
    setPreviewWeaponId,
    handleBack,
    handleBuildNameChange,
    handleClassChange,
    handleCreateBuild,
    handleDeleteBuild,
    handleDiscardChanges,
    handleDuplicateBuild,
    handlePlayerNameChange: setPlayerName,
    handlePreviewSkill,
    handleResetAppearance,
    handleResetCamera: viewer.resetCamera,
    handleRetry: viewer.retry,
    handleSaveBuild,
    handleSelectBuild,
    handleSelectFacialHair,
    handleSelectGearSlot,
    handleSelectHair,
    handleSelectMaterialColor,
    handleSelectSpecialSkill,
    handleSetAsDefault,
    handleToggleWeapon,
  };
}
