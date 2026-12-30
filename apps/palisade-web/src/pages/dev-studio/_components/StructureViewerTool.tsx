import { Badge, Box, Button, HStack, Stack, Text } from '@chakra-ui/react';
import { useEffect, useRef } from 'react';
import {
  computeHeroHeightRatio,
  isCoreStructureId,
  type StructureDefinition,
  type WallShapeKind,
} from '@average.dev/palisade-shared';
import { ModelPreviewEngine } from '../../../engine/preview/ModelPreviewEngine';
import { ModelViewerPanel } from '../../../components/preview/ModelViewerPanel';
import {
  SCALE_REFERENCE_OPTIONS,
  WALL_SHAPE_OPTIONS,
  getStructureAssetKeys,
  useStructureViewer,
} from './useStructureViewer';

function getRenderSourceLabel(def: StructureDefinition): string {
  if (def.wallAssetKeys) {
    return 'GLB Kit';
  }
  if (def.assetKey) {
    return 'GLB Model';
  }
  return 'Procedural';
}

function getRenderSourceDetail(def: StructureDefinition): string {
  if (def.wallAssetKeys) {
    const count = getStructureAssetKeys(def).length;
    return `GLB Kit (${count} pieces)`;
  }
  if (def.assetKey) {
    return `GLB Model (${def.assetKey})`;
  }
  return `Procedural (${def.primitive.kind})`;
}

function formatWallConnectionSummary(def: StructureDefinition): string {
  const config = def.wallConnection;
  if (!config || config.enabled === false) {
    return 'Disabled';
  }
  if (config.actsAsWall) {
    return 'Auto-tiling (All sides)';
  }
  const insetSuffix =
    config.edgeInsetMeters > 0 ? ` · ${config.edgeInsetMeters.toFixed(2)}m inset` : '';
  if (config.sides === 'non_front') {
    return `Non-front (+Z open)${insetSuffix}`;
  }
  if (config.sides === 'x_ends') {
    return `X ends${insetSuffix}`;
  }
  return `All sides${insetSuffix}`;
}

function formatStatusBadgeText(
  def: StructureDefinition | null,
  isAutoTilingWall: boolean,
  wallShape: WallShapeKind,
  clipCount: number
): string | undefined {
  if (!def || clipCount > 0) {
    return undefined;
  }
  const sourceLabel = getRenderSourceLabel(def);
  if (isAutoTilingWall) {
    const shapeLabel =
      WALL_SHAPE_OPTIONS.find((opt) => opt.shape === wallShape)?.label ?? wallShape;
    return `${sourceLabel} · ${shapeLabel}`;
  }
  return `${sourceLabel} · ${def.gridFootprint.widthCells}×${def.gridFootprint.depthCells}`;
}

interface StructureDetailTileProps {
  label: string;
  value: string;
}

function StructureDetailTile({ label, value }: StructureDetailTileProps) {
  return (
    <Box
      bg="var(--palisade-panel-recessed)"
      borderWidth="1px"
      borderColor="var(--palisade-panel-border)"
      borderRadius="lg"
      px={3}
      py={2}
    >
      <Text
        fontSize="2xs"
        fontWeight="700"
        letterSpacing="0.1em"
        textTransform="uppercase"
        color="var(--palisade-text-muted)"
      >
        {label}
      </Text>
      <Text fontSize="xs" fontWeight="600" color="var(--palisade-text)" mt={0.5}>
        {value}
      </Text>
    </Box>
  );
}

/**
 * Structure Viewer tool powered by the shared extensible ModelViewerPanel shell.
 * Displays all buildable structures (GLB kits, single GLB models, and procedural
 * primitives), footprint/connection metadata, and modular wall shape previews.
 */
export function StructureViewerTool() {
  const viewer = useStructureViewer();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const attachEngineRef = useRef(viewer.attachEngine);
  attachEngineRef.current = viewer.attachEngine;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const engine = new ModelPreviewEngine({ container });
    attachEngineRef.current(engine);
    engine.start();

    return () => {
      attachEngineRef.current(null);
      engine.dispose();
    };
  }, []);

  const def = viewer.selectedStructure;
  const statusBadgeText = formatStatusBadgeText(
    def,
    viewer.isAutoTilingWall,
    viewer.wallShape,
    viewer.availableClips.length
  );
  const viewportCaption =
    viewer.previewConfig?.showFacingArrow === false
      ? 'Drag to orbit · Scroll to zoom'
      : 'Drag to orbit · Scroll to zoom · Green arrow shows +Z forward';

  const extraControlsSlot = (
    <>
      <Stack gap={2}>
        <Text
          fontSize="xs"
          fontWeight="700"
          letterSpacing="0.12em"
          textTransform="uppercase"
          color="var(--palisade-text-muted)"
        >
          Scale Reference
        </Text>
        <HStack gap={2} flexWrap="wrap">
          {SCALE_REFERENCE_OPTIONS.map((option) => {
            const isSelected = option.mode === viewer.scaleReferenceMode;
            return (
              <Button
                key={option.mode}
                size="sm"
                borderWidth="1px"
                borderColor={isSelected ? 'var(--palisade-gold-top)' : 'var(--palisade-panel-border)'}
                bg={isSelected ? 'rgba(214, 158, 46, 0.22)' : 'var(--palisade-row-bg)'}
                color={isSelected ? 'var(--palisade-heading-accent)' : 'var(--palisade-text)'}
                aria-pressed={isSelected}
                onClick={() => viewer.selectScaleReferenceMode(option.mode)}
              >
                {option.label}
              </Button>
            );
          })}
        </HStack>
        <Text fontSize="xs" color="var(--palisade-text-muted)">
          Compare structures side by side with the 1.70m Hero, 1.90m Wood Fence, 1m grid
          footprint, labeled W/H/D calipers, and graduated height ruler.
        </Text>
      </Stack>

      <Stack gap={2}>
        <Text
          fontSize="xs"
          fontWeight="700"
          letterSpacing="0.12em"
          textTransform="uppercase"
          color="var(--palisade-text-muted)"
        >
          Object Effects
        </Text>
        <HStack gap={2} flexWrap="wrap">
          <Button
            size="sm"
            borderWidth="1px"
            borderColor={
              viewer.effectsEnabled ? 'var(--palisade-gold-top)' : 'var(--palisade-panel-border)'
            }
            bg={viewer.effectsEnabled ? 'rgba(214, 158, 46, 0.22)' : 'var(--palisade-row-bg)'}
            color={
              viewer.effectsEnabled ? 'var(--palisade-heading-accent)' : 'var(--palisade-text)'
            }
            aria-pressed={viewer.effectsEnabled}
            onClick={() => viewer.setEffectsEnabled(true)}
          >
            Effects On
          </Button>
          <Button
            size="sm"
            borderWidth="1px"
            borderColor={
              !viewer.effectsEnabled ? 'var(--palisade-gold-top)' : 'var(--palisade-panel-border)'
            }
            bg={!viewer.effectsEnabled ? 'rgba(214, 158, 46, 0.22)' : 'var(--palisade-row-bg)'}
            color={
              !viewer.effectsEnabled ? 'var(--palisade-heading-accent)' : 'var(--palisade-text)'
            }
            aria-pressed={!viewer.effectsEnabled}
            onClick={() => viewer.setEffectsEnabled(false)}
          >
            Effects Off
          </Button>
        </HStack>
        {viewer.supportedEffectLabels.length > 0 ? (
          <HStack gap={1.5} flexWrap="wrap">
            {viewer.supportedEffectLabels.map((label) => (
              <Badge
                key={label}
                bg={
                  viewer.effectsEnabled
                    ? 'rgba(56, 189, 248, 0.16)'
                    : 'var(--palisade-panel-recessed)'
                }
                color={
                  viewer.effectsEnabled ? 'var(--palisade-text)' : 'var(--palisade-text-muted)'
                }
                borderWidth="1px"
                borderColor={
                  viewer.effectsEnabled
                    ? 'rgba(56, 189, 248, 0.4)'
                    : 'var(--palisade-panel-border)'
                }
                borderRadius="full"
                fontSize="2xs"
                px={2}
                py={0.5}
              >
                {label}
              </Badge>
            ))}
          </HStack>
        ) : (
          <Text fontSize="xs" color="var(--palisade-text-muted)">
            No shader effects on this structure.
          </Text>
        )}

        {viewer.hasInteractiveGate && (
          <HStack gap={2} flexWrap="wrap" pt={1}>
            <Text
              fontSize="2xs"
              fontWeight="700"
              letterSpacing="0.1em"
              textTransform="uppercase"
              color="var(--palisade-text-muted)"
            >
              Gate State
            </Text>
            <Button
              size="xs"
              borderWidth="1px"
              borderColor={
                !viewer.gateOpen ? 'var(--palisade-gold-top)' : 'var(--palisade-panel-border)'
              }
              bg={!viewer.gateOpen ? 'rgba(214, 158, 46, 0.22)' : 'var(--palisade-row-bg)'}
              color={!viewer.gateOpen ? 'var(--palisade-heading-accent)' : 'var(--palisade-text)'}
              aria-pressed={!viewer.gateOpen}
              onClick={() => viewer.setGateOpen(false)}
            >
              Closed
            </Button>
            <Button
              size="xs"
              borderWidth="1px"
              borderColor={
                viewer.gateOpen ? 'var(--palisade-gold-top)' : 'var(--palisade-panel-border)'
              }
              bg={viewer.gateOpen ? 'rgba(214, 158, 46, 0.22)' : 'var(--palisade-row-bg)'}
              color={viewer.gateOpen ? 'var(--palisade-heading-accent)' : 'var(--palisade-text)'}
              aria-pressed={viewer.gateOpen}
              onClick={() => viewer.setGateOpen(true)}
            >
              Open
            </Button>
          </HStack>
        )}
      </Stack>

      {viewer.isAutoTilingWall && (
        <Stack gap={2}>
          <Text
            fontSize="xs"
            fontWeight="700"
            letterSpacing="0.12em"
            textTransform="uppercase"
            color="var(--palisade-text-muted)"
          >
            Wall Shape
          </Text>
          <HStack gap={2} flexWrap="wrap">
            {WALL_SHAPE_OPTIONS.map((option) => {
              const isSelected = option.shape === viewer.wallShape;
              return (
                <Button
                  key={option.shape}
                  size="sm"
                  borderWidth="1px"
                  borderColor={isSelected ? 'var(--palisade-gold-top)' : 'var(--palisade-panel-border)'}
                  bg={isSelected ? 'rgba(214, 158, 46, 0.22)' : 'var(--palisade-row-bg)'}
                  color={isSelected ? 'var(--palisade-heading-accent)' : 'var(--palisade-text)'}
                  aria-pressed={isSelected}
                  onClick={() => viewer.selectWallShape(option.shape)}
                >
                  {option.label}
                </Button>
              );
            })}
          </HStack>
          <Text fontSize="xs" color="var(--palisade-text-muted)">
            Preview canonical auto-tiling wall variants used when adjacent segments connect.
          </Text>
        </Stack>
      )}

      {def && (
        <Stack gap={2.5}>
          <Text
            fontSize="xs"
            fontWeight="700"
            letterSpacing="0.12em"
            textTransform="uppercase"
            color="var(--palisade-text-muted)"
          >
            Structure Details
          </Text>
          <Text fontSize="sm" color="var(--palisade-text-muted)">
            {def.description}
          </Text>
          <Box
            display="grid"
            gridTemplateColumns={{ base: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }}
            gap={2.5}
          >
            <StructureDetailTile
              label="Catalog"
              value={isCoreStructureId(def.id) ? 'Core (Multiplayer)' : 'Sandbox (Playground)'}
            />
            <StructureDetailTile
              label="Footprint"
              value={`${def.gridFootprint.widthCells}×${def.gridFootprint.depthCells} cells`}
            />
            <StructureDetailTile
              label="Spec Dimensions"
              value={`${def.dimensions.width.toFixed(2)} × ${def.dimensions.height.toFixed(2)} × ${def.dimensions.depth.toFixed(2)} m`}
            />
            <StructureDetailTile
              label="Scale vs. Hero"
              value={`${computeHeroHeightRatio(viewer.measuredDimensions?.height ?? def.dimensions.height).toFixed(2)}× hero (1.70m)`}
            />
            <StructureDetailTile
              label="Placement"
              value={def.placementMode === 'line' ? 'Line Drag' : 'Single Cell'}
            />
            <StructureDetailTile
              label="Render Source"
              value={getRenderSourceDetail(def)}
            />
            <StructureDetailTile
              label="Wall Connections"
              value={formatWallConnectionSummary(def)}
            />
          </Box>
        </Stack>
      )}
    </>
  );

  return (
    <ModelViewerPanel
      title="Structure Viewer"
      description="Inspect all buildable structures, 3D models, footprints, and modular wall shapes."
      assets={viewer.assets}
      selectedAssetKey={viewer.selectedStructureId}
      status={viewer.status}
      error={viewer.error}
      availableClips={viewer.availableClips}
      selectedClip={viewer.selectedClip}
      modelMetadata={viewer.modelMetadata}
      assetSectionLabel="Structure"
      statusBadgeText={statusBadgeText}
      viewportCaption={viewportCaption}
      hideAnimationsWhenEmpty={true}
      viewport={
        <Box
          ref={containerRef}
          role="img"
          aria-label="Structure 3D preview"
          w="100%"
          h="100%"
          css={{ touchAction: 'none' }}
        />
      }
      extraControlsSlot={extraControlsSlot}
      isPlaying={viewer.isPlaying}
      isLooping={viewer.isLooping}
      onSelectAsset={viewer.selectStructure}
      onSelectClip={viewer.selectClip}
      onPlay={viewer.play}
      onStop={viewer.stop}
      onToggleLoop={viewer.toggleLoop}
      onResetCamera={viewer.resetCamera}
      onRetry={viewer.retry}
    />
  );
}
