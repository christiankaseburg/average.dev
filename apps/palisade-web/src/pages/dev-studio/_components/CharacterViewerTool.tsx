import { Badge, Box, Button as ChakraButton, HStack, Stack, Text } from '@chakra-ui/react';
import { Crosshair, Flame, Sword, Swords } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BOW_SHOT_CHAIN,
  CHARACTER_ASSETS,
  DEFAULT_CHARACTER_ASSET_KEY,
  SKILL_CATALOG,
  SWORD_COMBO,
  UNARMED_PUNCH_COMBO,
  getAssetDefinition,
  getItemsByEquipmentSlot,
  type EquipmentSlotId,
} from '@average.dev/palisade-shared';
import { CharacterAppearanceControls } from '../../../components/character/CharacterAppearanceControls';
import { Button } from '../../../components/ui';
import {
  CharacterEquipmentPreviewPlugin,
  type CharacterLoadoutState,
} from '../../../engine/preview/CharacterEquipmentPreviewPlugin';
import { MaterialOverridesPreviewPlugin } from '../../../engine/preview/MaterialOverridesPreviewPlugin';
import { ModelPreviewEngine } from '../../../engine/preview/ModelPreviewEngine';
import { ShaderVfxPreviewPlugin } from '../../../engine/preview/ShaderVfxPreviewPlugin';
import {
  SocketGizmoPreviewPlugin,
  type SocketInspectionEntry,
} from '../../../engine/preview/SocketGizmoPreviewPlugin';
import {
  getSavedCharacterMaterialColors,
  getSavedCharacterOverrides,
  resetSavedCharacterPreferences,
  setSavedFacialHairAssetKey,
  setSavedHairAssetKey,
  setSavedMaterialSlotColor,
  useCharacterPreferences,
} from '../../../preferences/characterPreferencesStore';
import { ModelViewerPanel } from '../../../components/preview/ModelViewerPanel';
import { useModelViewer } from '../../../components/preview/useModelViewer';

const TEST_GEAR_SLOTS: ReadonlyArray<{
  slot: EquipmentSlotId;
  label: string;
  defaultKey: string;
  note?: string;
}> = [
  { slot: 'helm', label: 'Helm', defaultKey: 'gear_helm_iron', note: 'Hides hair' },
  { slot: 'body', label: 'Body', defaultKey: 'gear_body_tunic' },
  {
    slot: 'legs',
    label: 'Legs',
    defaultKey: 'gear_legs_trousers',
    note: 'Replaces subligaculum',
  },
  { slot: 'boots', label: 'Boots', defaultKey: 'gear_boots_leather' },
  { slot: 'cape', label: 'Cape', defaultKey: 'gear_cape_cloak' },
  { slot: 'gloves', label: 'Gloves', defaultKey: 'gear_gloves_leather' },
  { slot: 'belt', label: 'Belt', defaultKey: 'gear_belt_leather' },
  { slot: 'mainHand', label: 'Main Hand', defaultKey: 'weapon_sword_iron' },
  { slot: 'offHand', label: 'Off Hand', defaultKey: 'weapon_bow_wood' },
];

/**
 * Character Viewer powered by ModelViewerPanel, ModelPreviewEngine, and three
 * composable plugins:
 *   1. MaterialOverridesPreviewPlugin (skin, subligaculum, hair colors)
 *   2. CharacterEquipmentPreviewPlugin (hair, moustache, 9 rigid/skinned gear slots)
 *   3. SocketGizmoPreviewPlugin (live RGB axis triads & inspection report)
 */
export function CharacterViewerTool() {
  const preferences = useCharacterPreferences();
  const [equippedGear, setEquippedGear] = useState<CharacterLoadoutState>({});
  const [showSockets, setShowSockets] = useState(false);
  const [socketReport, setSocketReport] = useState<readonly SocketInspectionEntry[]>([]);

  const resolveAssetOverrides = useCallback(() => getSavedCharacterOverrides(), []);

  const viewer = useModelViewer({
    assets: CHARACTER_ASSETS,
    initialAssetKey: DEFAULT_CHARACTER_ASSET_KEY,
    autoPlayClip: 'Idle',
    getAssetOverrides: resolveAssetOverrides,
  });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ModelPreviewEngine | null>(null);
  const attachEngineRef = useRef(viewer.attachEngine);
  const overridePluginRef = useRef<MaterialOverridesPreviewPlugin | null>(null);
  const equipmentPluginRef = useRef<CharacterEquipmentPreviewPlugin | null>(null);
  const socketPluginRef = useRef<SocketGizmoPreviewPlugin | null>(null);
  const vfxPluginRef = useRef<ShaderVfxPreviewPlugin | null>(null);
  attachEngineRef.current = viewer.attachEngine;

  const hairOptions = useMemo(() => getItemsByEquipmentSlot('hair'), []);
  const facialHairOptions = useMemo(() => getItemsByEquipmentSlot('facialHair'), []);

  const combinedLoadout = useMemo<CharacterLoadoutState>(
    () => ({
      ...equippedGear,
      hair: preferences.hairAssetKey,
      facialHair: preferences.facialHairAssetKey,
    }),
    [equippedGear, preferences.facialHairAssetKey, preferences.hairAssetKey]
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const baseAsset = getAssetDefinition(DEFAULT_CHARACTER_ASSET_KEY);
    const engine = new ModelPreviewEngine({ container });
    const overridePlugin = new MaterialOverridesPreviewPlugin(resolveAssetOverrides);
    const equipmentPlugin = new CharacterEquipmentPreviewPlugin({
      getOverrides: resolveAssetOverrides,
    });
    const socketPlugin = new SocketGizmoPreviewPlugin(baseAsset?.sockets ?? [], false);
    const vfxPlugin = new ShaderVfxPreviewPlugin();

    engineRef.current = engine;
    overridePluginRef.current = overridePlugin;
    equipmentPluginRef.current = equipmentPlugin;
    socketPluginRef.current = socketPlugin;
    vfxPluginRef.current = vfxPlugin;

    engine.setPreviewPlugins([overridePlugin, equipmentPlugin, socketPlugin, vfxPlugin]);
    attachEngineRef.current(engine);
    engine.start();

    return () => {
      engineRef.current = null;
      overridePluginRef.current = null;
      equipmentPluginRef.current = null;
      socketPluginRef.current = null;
      vfxPluginRef.current = null;
      attachEngineRef.current(null);
      engine.dispose();
    };
  }, [resolveAssetOverrides]);

  useEffect(() => {
    overridePluginRef.current?.refresh();
    equipmentPluginRef.current?.refreshOverrides();
  }, [preferences.materialColors]);

  useEffect(() => {
    equipmentPluginRef.current?.setLoadout(combinedLoadout);
  }, [combinedLoadout]);

  useEffect(() => {
    socketPluginRef.current?.setVisible(showSockets);
  }, [showSockets]);

  useEffect(() => {
    if (viewer.status === 'ready') {
      setSocketReport(socketPluginRef.current?.getReport() ?? []);
    }
  }, [viewer.status, viewer.selectedAssetKey]);

  const toggleGearSlot = useCallback((slot: EquipmentSlotId, assetKey: string) => {
    setEquippedGear((prev) => ({
      ...prev,
      [slot]: prev[slot] === assetKey ? null : assetKey,
    }));
  }, []);

  const equipFullGearSet = useCallback(() => {
    const full: Record<string, string> = {};
    for (const entry of TEST_GEAR_SLOTS) {
      full[entry.slot] = entry.defaultKey;
    }
    setEquippedGear(full);
  }, []);

  const unequipAllGear = useCallback(() => {
    setEquippedGear({});
  }, []);

  const playPunchCombo = useCallback(() => {
    const steps = UNARMED_PUNCH_COMBO.map((step) => ({
      clipName: step.clipName,
      triggerNextAtProgress: step.comboCancelProgress,
      fadeSeconds: step.crossFadeSeconds,
      timeScale: 1.15,
    }));
    engineRef.current?.playSequence(steps, 'Idle');
  }, []);

  const playSwordCombo = useCallback(() => {
    setEquippedGear((prev) => ({
      ...prev,
      mainHand: 'weapon_sword_iron',
      offHand: null,
    }));
    const steps = SWORD_COMBO.map((step) => ({
      clipName: step.clipName,
      triggerNextAtProgress: step.comboCancelProgress,
      fadeSeconds: step.crossFadeSeconds,
      timeScale: 1.15,
    }));
    engineRef.current?.playSequence(steps, 'Idle');
  }, []);

  const playBowShot = useCallback(() => {
    setEquippedGear((prev) => ({
      ...prev,
      mainHand: null,
      offHand: 'weapon_bow_wood',
    }));
    const steps = BOW_SHOT_CHAIN.map((step) => ({
      clipName: step.clipName,
      triggerNextAtProgress: step.comboCancelProgress,
      fadeSeconds: step.crossFadeSeconds,
      timeScale: 1.15,
    }));
    engineRef.current?.playSequence(steps, 'Idle');
  }, []);

  const playInfernoAscension = useCallback(() => {
    const skill = SKILL_CATALOG.skill_inferno_ascension;
    setEquippedGear((prev) => ({ ...prev, mainHand: null, offHand: null }));
    engineRef.current?.playSequence(
      [{ clipName: skill.clipName, fadeSeconds: 0.14, timeScale: 1 }],
      'Idle'
    );
    vfxPluginRef.current?.triggerEffect({
      effectId: skill.vfxEffectId,
      x: 0,
      y: 0,
      z: 0,
      targetX: 0,
      targetY: 0.05,
      targetZ: 8,
      aimYaw: 0,
      launchOffsetSeconds: skill.launchOffsetSeconds,
      radiusMeters: skill.impactRadiusMeters,
      windupSeconds: skill.launchOffsetSeconds,
      durationSeconds: skill.castDurationSeconds,
      colorPrimary: skill.colorPrimary,
      colorSecondary: skill.colorSecondary,
    });
  }, []);

  const activeAsset = viewer.selectedAsset;
  const customizableSlots = activeAsset?.customizableMaterials ?? [];
  const activeColors = getSavedCharacterMaterialColors();
  const hasSavedOverrides =
    Object.keys(preferences.materialColors).length > 0 ||
    preferences.hairAssetKey !== null ||
    preferences.facialHairAssetKey !== null;
  const equippedCount = Object.values(equippedGear).filter(Boolean).length;
  const hasLegsEquipped = Boolean(equippedGear.legs);
  const foundSocketsCount = socketReport.filter((s) => s.found).length;
  const totalSocketsCount = activeAsset?.sockets?.length ?? 0;

  const extraViewportActions = (
    <ChakraButton
      aria-pressed={showSockets}
      bg={showSockets ? 'rgba(214, 158, 46, 0.28)' : 'rgba(18, 19, 21, 0.82)'}
      borderColor={showSockets ? 'banner.400' : 'whiteAlpha.300'}
      color={showSockets ? '#f0c45c' : '#f7f4ec'}
      minH="36px"
      px={2.5}
      size="xs"
      variant="outline"
      onClick={() => setShowSockets((prev) => !prev)}
    >
      <Crosshair aria-hidden="true" size={14} />
      {showSockets ? 'Hide Sockets' : 'Show Sockets'}
    </ChakraButton>
  );

  const extraControlsSlot = activeAsset ? (
    <Stack gap={5}>
      {/* Combat Animation Tests */}
      <Stack gap={2}>
        <Text
          color="var(--palisade-text-muted)"
          fontSize="xs"
          fontWeight="700"
          letterSpacing="0.12em"
          textTransform="uppercase"
        >
          Combat Tests
        </Text>
        <Button minH="38px" size="sm" variant="gold" w="full" onClick={playPunchCombo}>
          <Swords aria-hidden="true" size={15} />
          Test Punch Combo (1 → 2)
        </Button>
        <HStack gap={2}>
          <Button
            flex="1.45"
            fontSize="11px"
            letterSpacing="0.02em"
            minH="34px"
            minW="0"
            px={2.5}
            size="xs"
            variant="stone"
            onClick={playSwordCombo}
          >
            <Sword aria-hidden="true" size={13} />
            Test Sword Combo (1 → 2)
          </Button>
          <Button
            flex="0.95"
            fontSize="11px"
            letterSpacing="0.02em"
            minH="34px"
            minW="0"
            px={2.5}
            size="xs"
            variant="stone"
            onClick={playBowShot}
          >
            <Crosshair aria-hidden="true" size={13} />
            Test Bow Shot
          </Button>
        </HStack>
        <Button
          minH="36px"
          size="sm"
          variant="crimson"
          w="full"
          onClick={playInfernoAscension}
        >
          <Flame aria-hidden="true" size={15} />
          Test Inferno Ascension
        </Button>
      </Stack>

      {/* Equipment & Socket Tester */}
      <Stack gap={2.5}>
        <HStack align="center" flexWrap="wrap" gap={2} justify="space-between">
          <Text
            color="var(--palisade-text-muted)"
            fontSize="xs"
            fontWeight="700"
            letterSpacing="0.12em"
            textTransform="uppercase"
          >
            Equipment & Socket Tester ({equippedCount}/{TEST_GEAR_SLOTS.length})
          </Text>
          <HStack gap={2}>
            <Button minH="28px" size="xs" variant="stone" onClick={equipFullGearSet}>
              Equip Full Set
            </Button>
            <Button
              disabled={equippedCount === 0}
              minH="28px"
              size="xs"
              variant="stone"
              onClick={unequipAllGear}
            >
              Unequip All
            </Button>
          </HStack>
        </HStack>

        <HStack flexWrap="wrap" gap={2}>
          {TEST_GEAR_SLOTS.map(({ slot, label, defaultKey, note }) => {
            const isEquipped = equippedGear[slot] === defaultKey;
            const itemDef = getAssetDefinition(defaultKey);
            return (
              <Button
                key={slot}
                aria-pressed={isEquipped}
                minH="32px"
                size="xs"
                title={note ? `${itemDef?.label ?? label} — ${note}` : itemDef?.label}
                variant={isEquipped ? 'emerald' : 'stone'}
                onClick={() => toggleGearSlot(slot, defaultKey)}
              >
                {label}
              </Button>
            );
          })}
        </HStack>

        {totalSocketsCount > 0 && (
          <HStack align="center" flexWrap="wrap" gap={2}>
            <Badge
              bg="var(--palisade-panel-recessed)"
              borderColor="var(--palisade-panel-border)"
              borderRadius="full"
              borderWidth="1px"
              color="var(--palisade-text)"
              fontSize="10px"
              px={2}
              py={0.5}
              variant="plain"
            >
              Sockets: {socketReport.length > 0 ? foundSocketsCount : totalSocketsCount}/
              {totalSocketsCount}
            </Badge>
            <Text color="var(--palisade-text-muted)" fontSize="11px">
              Legs replaces default subligaculum · Helm hides hair
            </Text>
          </HStack>
        )}
      </Stack>

      {/* Shared Hair, Facial Hair & Material Color Controls */}
      <CharacterAppearanceControls
        activeColors={activeColors}
        customizableSlots={customizableSlots}
        facialHairAssetKey={preferences.facialHairAssetKey}
        facialHairOptions={facialHairOptions}
        hairAssetKey={preferences.hairAssetKey}
        hairOptions={hairOptions}
        hasLegsEquipped={hasLegsEquipped}
        hasSavedOverrides={hasSavedOverrides}
        onResetAppearance={resetSavedCharacterPreferences}
        onSelectFacialHair={setSavedFacialHairAssetKey}
        onSelectHair={setSavedHairAssetKey}
        onSelectMaterialColor={setSavedMaterialSlotColor}
      />
    </Stack>
  ) : undefined;

  return (
    <ModelViewerPanel
      assets={viewer.assets}
      availableClips={viewer.availableClips}
      description="Inspect the base character rig, test the 2-hit punch combo, preview hair & gear sockets, and customize colors."
      error={viewer.error}
      extraControlsSlot={extraControlsSlot}
      extraViewportActions={extraViewportActions}
      isLooping={viewer.isLooping}
      isPlaying={viewer.isPlaying}
      modelMetadata={viewer.modelMetadata}
      selectedAssetKey={viewer.selectedAssetKey}
      selectedClip={viewer.selectedClip}
      status={viewer.status}
      title="Character Viewer"
      viewport={
        <Box
          ref={containerRef}
          aria-label="Character model 3D preview"
          css={{ touchAction: 'none' }}
          h="100%"
          role="img"
          w="100%"
        />
      }
      onPlay={viewer.play}
      onResetCamera={viewer.resetCamera}
      onRetry={viewer.retry}
      onSelectAsset={viewer.selectAsset}
      onSelectClip={viewer.selectClip}
      onStop={viewer.stop}
      onToggleLoop={viewer.toggleLoop}
    />
  );
}