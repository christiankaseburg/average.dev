import { Badge, Box, Button, HStack, Stack, Text } from '@chakra-ui/react';
import { Flame } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { computeHeroHeightRatio } from '@average.dev/palisade-shared';
import { ModelPreviewEngine } from '../../../engine/preview/ModelPreviewEngine';
import { ModelViewerPanel } from '../../../components/preview/ModelViewerPanel';
import { NPC_SCALE_REFERENCE_OPTIONS, useNpcViewer } from './useNpcViewer';

interface DetailTileProps {
  label: string;
  value: string;
}

function DetailTile({ label, value }: DetailTileProps) {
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
 * Developer Studio NPC Viewer (`/dev-studio/npc-viewer`).
 * Reuses ModelViewerPanel to inspect Tower Archers, wave monsters, Boss animations,
 * archetype stats, hero scale comparison, and live GLSL Boss Special Attack shaders.
 */
export function NpcViewerTool() {
  const viewer = useNpcViewer();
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

  const arch = viewer.selectedArchetype;
  const spec = arch?.specialAttack;
  const statusBadgeText = arch
    ? `${arch.role.toUpperCase()} · ${arch.maxHp} HP`
    : undefined;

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
          {NPC_SCALE_REFERENCE_OPTIONS.map((option) => {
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
      </Stack>

      {spec && (
        <Stack
          gap={2}
          p={3}
          borderRadius="xl"
          bg="rgba(255, 90, 31, 0.08)"
          borderWidth="1px"
          borderColor="rgba(255, 90, 31, 0.35)"
        >
          <HStack justify="space-between" flexWrap="wrap" gap={2}>
            <Text
              fontSize="xs"
              fontWeight="700"
              letterSpacing="0.1em"
              textTransform="uppercase"
              color="var(--palisade-heading-accent)"
            >
              Boss Shader VFX
            </Text>
            <Badge
              bg="rgba(255, 90, 31, 0.22)"
              color="var(--palisade-text)"
              borderRadius="full"
              fontSize="2xs"
            >
              {spec.shaderEffectId}
            </Badge>
          </HStack>
          <Text fontSize="xs" color="var(--palisade-text)">
            {spec.label} · {spec.radiusMeters.toFixed(1)}m AoE · {spec.damage} dmg ·{' '}
            {spec.windupSeconds.toFixed(2)}s windup
          </Text>
          <Button
            size="sm"
            bg="#ea580c"
            color="white"
            _hover={{ bg: '#c2410c' }}
            onClick={viewer.triggerSpecialAttackPreview}
          >
            <Flame size={15} aria-hidden="true" />
            Trigger Special Attack Shader VFX
          </Button>
        </Stack>
      )}

      {arch && (
        <Stack gap={2.5}>
          <Text
            fontSize="xs"
            fontWeight="700"
            letterSpacing="0.12em"
            textTransform="uppercase"
            color="var(--palisade-text-muted)"
          >
            NPC Archetype Stats
          </Text>
          <Text fontSize="sm" color="var(--palisade-text-muted)">
            {arch.description}
          </Text>
          <Box
            display="grid"
            gridTemplateColumns={{ base: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }}
            gap={2.5}
          >
            <DetailTile label="Role" value={arch.role} />
            <DetailTile label="Max HP" value={`${arch.maxHp}`} />
            <DetailTile label="Move Speed" value={`${arch.moveSpeed.toFixed(1)} m/s`} />
            <DetailTile
              label="Attack Damage"
              value={`${arch.attackDamage} (×${arch.structureDamageMultiplier.toFixed(2)} struct)`}
            />
            <DetailTile label="Aggro Radius" value={`${arch.aggroRadiusMeters.toFixed(1)} m`} />
            <DetailTile label="Attack Range" value={`${arch.attackRangeMeters.toFixed(1)} m`} />
            <DetailTile
              label="Scale vs. Hero"
              value={`${computeHeroHeightRatio(viewer.measuredDimensions?.height ?? arch.hitHeight).toFixed(2)}× hero (1.70m)`}
            />
            <DetailTile
              label="Projectile"
              value={arch.projectileId ?? 'Melee'}
            />
          </Box>
        </Stack>
      )}
    </>
  );

  return (
    <ModelViewerPanel
      title="NPC Viewer"
      description="Inspect garrisoned tower archers, wave attackers, bosses, animations, and shader special effects."
      assets={viewer.assets}
      selectedAssetKey={viewer.selectedAssetKey}
      status={viewer.status}
      error={viewer.error}
      availableClips={viewer.availableClips}
      selectedClip={viewer.selectedClip}
      modelMetadata={viewer.modelMetadata}
      assetSectionLabel="NPC"
      statusBadgeText={statusBadgeText}
      viewportCaption="Drag to orbit · Scroll to zoom · Green arrow shows +Z forward"
      viewport={
        <Box
          ref={containerRef}
          role="img"
          aria-label="NPC 3D preview"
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
