import { Badge, Box, Button, HStack, Stack, Text } from '@chakra-ui/react';
import { Crosshair, Sword, Swords } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BOW_SHOT_CHAIN,
  CHARACTER_ASSETS,
  DEFAULT_CHARACTER_ASSET_KEY,
  SWORD_COMBO,
  UNARMED_PUNCH_COMBO,
  getAssetDefinition,
  getItemsByEquipmentSlot,
  type CustomizableMaterialDefinition,
  type EquipmentSlotId,
} from '@average.dev/palisade-shared';
import {
  CharacterEquipmentPreviewPlugin,
  type CharacterLoadoutState,
} from '../../../engine/preview/CharacterEquipmentPreviewPlugin';
import { MaterialOverridesPreviewPlugin } from '../../../engine/preview/MaterialOverridesPreviewPlugin';
import { ModelPreviewEngine } from '../../../engine/preview/ModelPreviewEngine';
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
import { ModelViewerPanel } from './model-viewer/ModelViewerPanel';
import { useModelViewer } from './model-viewer/useModelViewer';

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

interface MaterialSlotControlProps {
  slot: CustomizableMaterialDefinition;
  value: string;
  note?: string;
  onChange: (hex: string) => void;
  onReset: () => void;
}

function MaterialSlotControl({
  slot,
  value,
  note,
  onChange,
  onReset,
}: MaterialSlotControlProps) {
  const isDefault = value.toUpperCase() === slot.defaultColor.toUpperCase();

  return (
    <Stack gap={2}>
      <HStack justify="space-between" align="center" flexWrap="wrap" gap={2}>
        <HStack gap={2} align="center">
          <Text
            fontSize="xs"
            fontWeight="700"
            letterSpacing="0.12em"
            textTransform="uppercase"
            color="stone.300"
          >
            {slot.label}
          </Text>
          {note && (
            <Badge
              variant="plain"
              fontSize="10px"
              bg="rgba(214, 158, 46, 0.16)"
              color="banner.400"
              px={1.5}
              py={0.5}
              borderRadius="sm"
            >
              {note}
            </Badge>
          )}
        </HStack>
        <Text fontSize="xs" fontFamily="mono" color="stone.200">
          {value.toUpperCase()}
        </Text>
      </HStack>

      <HStack gap={2} flexWrap="wrap">
        {slot.presets.map((preset) => {
          const isSelected = value.toUpperCase() === preset.hex.toUpperCase();
          return (
            <Button
              key={preset.id}
              size="xs"
              minW="32px"
              minH="32px"
              p={0}
              borderRadius="full"
              bg={preset.hex}
              borderWidth="2px"
              borderColor={isSelected ? 'banner.400' : 'whiteAlpha.300'}
              boxShadow={isSelected ? '0 0 0 2px rgba(234, 179, 8, 0.35)' : 'none'}
              title={preset.label}
              aria-label={`${slot.label} ${preset.label}`}
              aria-pressed={isSelected}
              _hover={{ transform: 'scale(1.06)', borderColor: 'stone.50' }}
              onClick={() => onChange(preset.hex)}
            />
          );
        })}
      </HStack>

      <HStack gap={3} align="center" flexWrap="wrap">
        <Box
          as="label"
          display="inline-flex"
          alignItems="center"
          gap={2}
          fontSize="xs"
          color="stone.200"
          cursor="pointer"
        >
          <input
            type="color"
            aria-label={`Custom ${slot.label.toLowerCase()}`}
            value={value}
            style={{
              width: '28px',
              height: '28px',
              padding: 0,
              border: '1px solid rgba(255, 255, 255, 0.25)',
              borderRadius: '6px',
              background: 'transparent',
              cursor: 'pointer',
            }}
            onChange={(event) => onChange(event.target.value)}
          />
          Custom
        </Box>

        <Button
          size="xs"
          minH="32px"
          variant="outline"
          borderColor="whiteAlpha.300"
          color="stone.100"
          disabled={isDefault}
          onClick={onReset}
        >
          Reset {slot.label}
        </Button>
      </HStack>
    </Stack>
  );
}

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

    engineRef.current = engine;
    overridePluginRef.current = overridePlugin;
    equipmentPluginRef.current = equipmentPlugin;
    socketPluginRef.current = socketPlugin;

    engine.setPreviewPlugins([overridePlugin, equipmentPlugin, socketPlugin]);
    attachEngineRef.current(engine);
    engine.start();

    return () => {
      engineRef.current = null;
      overridePluginRef.current = null;
      equipmentPluginRef.current = null;
      socketPluginRef.current = null;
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
    <Button
      size="xs"
      minH="36px"
      px={2.5}
      variant="outline"
      bg={showSockets ? 'rgba(214, 158, 46, 0.28)' : 'rgba(18, 19, 21, 0.82)'}
      borderColor={showSockets ? 'banner.400' : 'whiteAlpha.300'}
      color={showSockets ? 'banner.400' : 'stone.50'}
      aria-pressed={showSockets}
      onClick={() => setShowSockets((prev) => !prev)}
    >
      <Crosshair size={14} aria-hidden="true" />
      {showSockets ? 'Hide Sockets' : 'Show Sockets'}
    </Button>
  );

  const extraControlsSlot = activeAsset ? (
    <Stack gap={5}>
      {/* Combat Animation Tests */}
      <Stack gap={2}>
        <Text
          fontSize="xs"
          fontWeight="700"
          letterSpacing="0.12em"
          textTransform="uppercase"
          color="stone.300"
        >
          Combat Tests
        </Text>
        <Button
          w="full"
          size="sm"
          bg="rgba(214, 158, 46, 0.2)"
          borderWidth="1px"
          borderColor="banner.400"
          color="stone.50"
          _hover={{ bg: 'rgba(214, 158, 46, 0.3)' }}
          onClick={playPunchCombo}
        >
          <Swords size={15} aria-hidden="true" />
          Test Punch Combo (1 → 2)
        </Button>
        <HStack gap={2}>
          <Button
            flex="1"
            size="sm"
            bg="rgba(160, 174, 192, 0.16)"
            borderWidth="1px"
            borderColor="whiteAlpha.300"
            color="stone.50"
            _hover={{ bg: 'rgba(160, 174, 192, 0.28)' }}
            onClick={playSwordCombo}
          >
            <Sword size={15} aria-hidden="true" />
            Test Sword Combo (1 → 2)
          </Button>
          <Button
            flex="1"
            size="sm"
            bg="rgba(72, 187, 120, 0.16)"
            borderWidth="1px"
            borderColor="meadow.400"
            color="stone.50"
            _hover={{ bg: 'rgba(72, 187, 120, 0.28)' }}
            onClick={playBowShot}
          >
            <Crosshair size={15} aria-hidden="true" />
            Test Bow Shot
          </Button>
        </HStack>
      </Stack>

      {/* Hair & Facial Hair */}
      <Stack gap={2.5}>
        <Text
          fontSize="xs"
          fontWeight="700"
          letterSpacing="0.12em"
          textTransform="uppercase"
          color="stone.300"
        >
          Hair Style
        </Text>
        <HStack gap={2} flexWrap="wrap">
          <Button
            size="xs"
            minH="32px"
            bg={preferences.hairAssetKey === null ? 'banner.500' : 'whiteAlpha.100'}
            color={preferences.hairAssetKey === null ? 'stone.900' : 'stone.100'}
            aria-pressed={preferences.hairAssetKey === null}
            onClick={() => setSavedHairAssetKey(null)}
          >
            Bald
          </Button>
          {hairOptions.map((item) => {
            const isSelected = preferences.hairAssetKey === item.key;
            return (
              <Button
                key={item.key}
                size="xs"
                minH="32px"
                bg={isSelected ? 'banner.500' : 'whiteAlpha.100'}
                color={isSelected ? 'stone.900' : 'stone.100'}
                aria-pressed={isSelected}
                onClick={() => setSavedHairAssetKey(item.key)}
              >
                {item.label}
              </Button>
            );
          })}
        </HStack>

        <Text
          fontSize="xs"
          fontWeight="700"
          letterSpacing="0.12em"
          textTransform="uppercase"
          color="stone.300"
          mt={1}
        >
          Facial Hair
        </Text>
        <HStack gap={2} flexWrap="wrap">
          <Button
            size="xs"
            minH="32px"
            bg={preferences.facialHairAssetKey === null ? 'banner.500' : 'whiteAlpha.100'}
            color={preferences.facialHairAssetKey === null ? 'stone.900' : 'stone.100'}
            aria-pressed={preferences.facialHairAssetKey === null}
            onClick={() => setSavedFacialHairAssetKey(null)}
          >
            None
          </Button>
          {facialHairOptions.map((item) => {
            const isSelected = preferences.facialHairAssetKey === item.key;
            return (
              <Button
                key={item.key}
                size="xs"
                minH="32px"
                bg={isSelected ? 'banner.500' : 'whiteAlpha.100'}
                color={isSelected ? 'stone.900' : 'stone.100'}
                aria-pressed={isSelected}
                onClick={() => setSavedFacialHairAssetKey(item.key)}
              >
                {item.label}
              </Button>
            );
          })}
        </HStack>
      </Stack>

      {/* Equipment & Socket Tester */}
      <Stack gap={2.5}>
        <HStack justify="space-between" align="center" flexWrap="wrap" gap={2}>
          <Text
            fontSize="xs"
            fontWeight="700"
            letterSpacing="0.12em"
            textTransform="uppercase"
            color="stone.300"
          >
            Equipment & Socket Tester ({equippedCount}/{TEST_GEAR_SLOTS.length})
          </Text>
          <HStack gap={2}>
            <Button
              size="xs"
              minH="28px"
              bg="whiteAlpha.150"
              color="stone.50"
              onClick={equipFullGearSet}
            >
              Equip Full Set
            </Button>
            <Button
              size="xs"
              minH="28px"
              variant="outline"
              borderColor="whiteAlpha.300"
              color="stone.200"
              disabled={equippedCount === 0}
              onClick={unequipAllGear}
            >
              Unequip All
            </Button>
          </HStack>
        </HStack>

        <HStack gap={2} flexWrap="wrap">
          {TEST_GEAR_SLOTS.map(({ slot, label, defaultKey, note }) => {
            const isEquipped = equippedGear[slot] === defaultKey;
            const itemDef = getAssetDefinition(defaultKey);
            return (
              <Button
                key={slot}
                size="xs"
                minH="32px"
                title={note ? `${itemDef?.label ?? label} — ${note}` : itemDef?.label}
                aria-pressed={isEquipped}
                borderWidth="1px"
                borderColor={isEquipped ? 'meadow.400' : 'whiteAlpha.200'}
                bg={isEquipped ? 'rgba(72, 187, 120, 0.22)' : 'stone.900'}
                color={isEquipped ? 'stone.50' : 'stone.200'}
                onClick={() => toggleGearSlot(slot, defaultKey)}
              >
                {label}
              </Button>
            );
          })}
        </HStack>

        {totalSocketsCount > 0 && (
          <HStack gap={2} align="center" flexWrap="wrap">
            <Badge
              variant="plain"
              fontSize="10px"
              bg={
                socketReport.length > 0 && foundSocketsCount === totalSocketsCount
                  ? 'rgba(72, 187, 120, 0.18)'
                  : 'rgba(255, 255, 255, 0.08)'
              }
              color="stone.100"
              px={2}
              py={0.5}
              borderRadius="full"
            >
              Sockets: {socketReport.length > 0 ? foundSocketsCount : totalSocketsCount}/
              {totalSocketsCount}
            </Badge>
            <Text fontSize="11px" color="stone.400">
              Legs replaces default subligaculum · Helm hides hair
            </Text>
          </HStack>
        )}
      </Stack>

      {/* Material Colors (Skin, Subligaculum, Hair) */}
      <Stack gap={4}>
        {customizableSlots.map((slot) => {
          const currentHex =
            activeColors[slot.materialNames[0]] ?? slot.defaultColor;
          const note =
            slot.slotId === 'subligaculum' && hasLegsEquipped
              ? 'Hidden by Legs'
              : slot.slotId === 'hair'
                ? 'Syncs Hair + Moustache'
                : undefined;
          return (
            <MaterialSlotControl
              key={slot.slotId}
              slot={slot}
              value={currentHex}
              note={note}
              onChange={(hex) => setSavedMaterialSlotColor(slot.materialNames, hex)}
              onReset={() =>
                setSavedMaterialSlotColor(slot.materialNames, slot.defaultColor)
              }
            />
          );
        })}

        <HStack justify="space-between" align="center" flexWrap="wrap" gap={2}>
          <Text fontSize="xs" color="stone.300">
            Appearance preferences save automatically.
          </Text>
          <Button
            size="xs"
            minH="32px"
            variant="outline"
            borderColor="whiteAlpha.300"
            color="stone.100"
            disabled={!hasSavedOverrides}
            onClick={resetSavedCharacterPreferences}
          >
            Reset Appearance
          </Button>
        </HStack>
      </Stack>
    </Stack>
  ) : undefined;

  return (
    <ModelViewerPanel
      title="Character Viewer"
      description="Inspect the base character rig, test the 2-hit punch combo, preview hair & gear sockets, and customize colors."
      assets={viewer.assets}
      selectedAssetKey={viewer.selectedAssetKey}
      status={viewer.status}
      error={viewer.error}
      availableClips={viewer.availableClips}
      selectedClip={viewer.selectedClip}
      modelMetadata={viewer.modelMetadata}
      viewport={
        <Box
          ref={containerRef}
          role="img"
          aria-label="Character model 3D preview"
          w="100%"
          h="100%"
          css={{ touchAction: 'none' }}
        />
      }
      extraViewportActions={extraViewportActions}
      extraControlsSlot={extraControlsSlot}
      isPlaying={viewer.isPlaying}
      isLooping={viewer.isLooping}
      onSelectAsset={viewer.selectAsset}
      onSelectClip={viewer.selectClip}
      onPlay={viewer.play}
      onStop={viewer.stop}
      onToggleLoop={viewer.toggleLoop}
      onResetCamera={viewer.resetCamera}
      onRetry={viewer.retry}
    />
  );
}
