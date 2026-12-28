import { Box, Button, HStack, Stack, Text } from '@chakra-ui/react';
import { useCallback, useEffect, useRef } from 'react';
import {
  CHARACTER_ASSETS,
  DEFAULT_CHARACTER_ASSET_KEY,
  type CustomizableMaterialDefinition,
} from '@average.dev/palisade-shared';
import { MaterialOverridesPreviewPlugin } from '../../../engine/preview/MaterialOverridesPreviewPlugin';
import { ModelPreviewEngine } from '../../../engine/preview/ModelPreviewEngine';
import {
  getSavedCharacterMaterialColors,
  getSavedCharacterOverrides,
  resetSavedCharacterPreferences,
  setSavedMaterialSlotColor,
  useCharacterPreferences,
} from '../../../preferences/characterPreferencesStore';
import { ModelViewerPanel } from './model-viewer/ModelViewerPanel';
import { useModelViewer } from './model-viewer/useModelViewer';

interface MaterialSlotControlProps {
  slot: CustomizableMaterialDefinition;
  value: string;
  onChange: (hex: string) => void;
  onReset: () => void;
}

function MaterialSlotControl({
  slot,
  value,
  onChange,
  onReset,
}: MaterialSlotControlProps) {
  const isDefault = value.toUpperCase() === slot.defaultColor.toUpperCase();

  return (
    <Stack gap={2.5}>
      <HStack justify="space-between" align="center" flexWrap="wrap" gap={2}>
        <Text
          fontSize="xs"
          fontWeight="700"
          letterSpacing="0.12em"
          textTransform="uppercase"
          color="stone.300"
        >
          {slot.label}
        </Text>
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
              minW="36px"
              minH="36px"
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
              width: '32px',
              height: '32px',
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
          minH="36px"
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
 * Character Viewer tool powered by the shared model-agnostic ModelViewerPanel,
 * ModelPreviewEngine, and MaterialOverridesPreviewPlugin.
 * Dynamically renders customization controls from the base character's catalog
 * `customizableMaterials` metadata and persists edits to characterPreferencesStore.
 */
export function CharacterViewerTool() {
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
  attachEngineRef.current = viewer.attachEngine;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const engine = new ModelPreviewEngine({ container });
    const plugin = new MaterialOverridesPreviewPlugin(resolveAssetOverrides);
    overridePluginRef.current = plugin;
    engine.setPreviewPlugin(plugin);
    attachEngineRef.current(engine);
    engine.start();

    return () => {
      overridePluginRef.current = null;
      attachEngineRef.current(null);
      engine.dispose();
    };
  }, [resolveAssetOverrides]);

  useEffect(() => {
    overridePluginRef.current?.refresh();
  }, [preferences]);

  const activeAsset = viewer.selectedAsset;
  const customizableSlots = activeAsset?.customizableMaterials ?? [];
  const activeColors = getSavedCharacterMaterialColors();
  const hasSavedOverrides = Object.keys(preferences.materialColors).length > 0;

  const extraControlsSlot =
    customizableSlots.length > 0 && activeAsset ? (
      <Stack gap={5}>
        {customizableSlots.map((slot) => {
          const currentHex =
            activeColors[slot.materialNames[0]] ?? slot.defaultColor;
          return (
            <MaterialSlotControl
              key={slot.slotId}
              slot={slot}
              value={currentHex}
              onChange={(hex) => setSavedMaterialSlotColor(slot.materialNames, hex)}
              onReset={() =>
                setSavedMaterialSlotColor(slot.materialNames, slot.defaultColor)
              }
            />
          );
        })}

        <HStack justify="space-between" align="center" flexWrap="wrap" gap={2}>
          <Text fontSize="xs" color="stone.300">
            Saved to character preferences and applied when loading the base character.
          </Text>
          <Button
            size="xs"
            minH="36px"
            variant="outline"
            borderColor="whiteAlpha.300"
            color="stone.100"
            disabled={!hasSavedOverrides}
            onClick={resetSavedCharacterPreferences}
          >
            Reset All Colors
          </Button>
        </HStack>
      </Stack>
    ) : undefined;

  return (
    <ModelViewerPanel
      title="Character Viewer"
      description="Inspect the base character model, test animations, and customize saved material colors."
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
