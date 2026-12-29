import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  CHARACTER_ASSETS,
  DEFAULT_CHARACTER_ASSET_KEY,
  getItemsByEquipmentSlot,
} from '@average.dev/palisade-shared';
import { useTransitionNavigate } from '../../../app/router/useTransitionNavigate';
import { useGameSession } from '../../../context/GameSessionContext';
import {
  CharacterEquipmentPreviewPlugin,
  type CharacterLoadoutState,
} from '../../../engine/preview/CharacterEquipmentPreviewPlugin';
import { MaterialOverridesPreviewPlugin } from '../../../engine/preview/MaterialOverridesPreviewPlugin';
import { ModelPreviewEngine } from '../../../engine/preview/ModelPreviewEngine';
import {
  getSavedCharacterMaterialColors,
  getSavedCharacterOverrides,
  resetSavedCharacterPreferences,
  setSavedFacialHairAssetKey,
  setSavedHairAssetKey,
  setSavedMaterialSlotColor,
  useCharacterPreferences,
} from '../../../preferences/characterPreferencesStore';
import { useModelViewer } from '../../dev-studio/_components/model-viewer/useModelViewer';

/**
 * Player-facing base character customization controller for `/character`.
 * Exposes display name + hair/facial hair/material color customization with
 * live 3D preview and zero developer equipment/socket controls.
 */
export function useCustomizeCharacter() {
  const navigate = useTransitionNavigate();
  const { playerName, setPlayerName } = useGameSession();
  const preferences = useCharacterPreferences();

  const resolveAssetOverrides = useCallback(() => getSavedCharacterOverrides(), []);

  const viewer = useModelViewer({
    assets: CHARACTER_ASSETS,
    initialAssetKey: DEFAULT_CHARACTER_ASSET_KEY,
    autoPlayClip: 'Idle',
    getAssetOverrides: resolveAssetOverrides,
  });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const attachEngineRef = useRef(viewer.attachEngine);
  const overridePluginRef = useRef<MaterialOverridesPreviewPlugin | null>(null);
  const equipmentPluginRef = useRef<CharacterEquipmentPreviewPlugin | null>(null);
  attachEngineRef.current = viewer.attachEngine;

  const hairOptions = useMemo(() => getItemsByEquipmentSlot('hair'), []);
  const facialHairOptions = useMemo(() => getItemsByEquipmentSlot('facialHair'), []);

  const appearanceLoadout = useMemo<CharacterLoadoutState>(
    () => ({
      hair: preferences.hairAssetKey,
      facialHair: preferences.facialHairAssetKey,
    }),
    [preferences.facialHairAssetKey, preferences.hairAssetKey]
  );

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

    overridePluginRef.current = overridePlugin;
    equipmentPluginRef.current = equipmentPlugin;

    engine.setPreviewPlugins([overridePlugin, equipmentPlugin]);
    attachEngineRef.current(engine);
    engine.start();

    return () => {
      overridePluginRef.current = null;
      equipmentPluginRef.current = null;
      attachEngineRef.current(null);
      engine.dispose();
    };
  }, [resolveAssetOverrides]);

  useEffect(() => {
    overridePluginRef.current?.refresh();
    equipmentPluginRef.current?.refreshOverrides();
  }, [preferences.materialColors]);

  useEffect(() => {
    equipmentPluginRef.current?.setLoadout(appearanceLoadout);
  }, [appearanceLoadout]);

  const customizableSlots = viewer.selectedAsset?.customizableMaterials ?? [];
  const activeColors = getSavedCharacterMaterialColors();
  const hasSavedOverrides =
    Object.keys(preferences.materialColors).length > 0 ||
    preferences.hairAssetKey !== null ||
    preferences.facialHairAssetKey !== null;

  const handlePlayerNameChange = useCallback(
    (name: string) => {
      setPlayerName(name);
    },
    [setPlayerName]
  );

  const handleSaveAndBack = useCallback(() => {
    setPlayerName(playerName.trim());
    navigate('/');
  }, [navigate, playerName, setPlayerName]);

  const handleBack = useCallback(() => {
    navigate('/');
  }, [navigate]);

  return {
    activeColors,
    containerRef,
    customizableSlots,
    facialHairAssetKey: preferences.facialHairAssetKey,
    facialHairOptions,
    hairAssetKey: preferences.hairAssetKey,
    hairOptions,
    handleBack,
    handlePlayerNameChange,
    handleResetAppearance: resetSavedCharacterPreferences,
    handleResetCamera: viewer.resetCamera,
    handleRetry: viewer.retry,
    handleSaveAndBack,
    handleSelectFacialHair: setSavedFacialHairAssetKey,
    handleSelectHair: setSavedHairAssetKey,
    handleSelectMaterialColor: setSavedMaterialSlotColor,
    hasSavedOverrides,
    playerName,
    viewerError: viewer.error,
    viewerStatus: viewer.status,
  };
}