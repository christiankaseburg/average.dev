import { Badge, Box, Button, HStack, Stack, Text } from '@chakra-ui/react';
import { Flame, FlaskConical, Sparkles } from 'lucide-react';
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
  const attackFx = arch?.attackEffect;
  const spec = arch?.specialAttack;
  const supportAura = arch?.combatTraits?.supportAura;
  const hazardPool = arch?.combatTraits?.areaDenialHazard;
  const hasAnyVfx = Boolean(attackFx || spec || supportAura || hazardPool);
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
      </Stack>

      {hasAnyVfx && (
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
              NPC Shader VFX
            </Text>
            <HStack gap={1} flexWrap="wrap">
              {attackFx && (
                <Badge
                  bg="rgba(249, 115, 22, 0.2)"
                  color="var(--palisade-text)"
                  borderRadius="full"
                  fontSize="2xs"
                >
                  {attackFx.shaderEffectId}
                </Badge>
              )}
              {spec && (
                <Badge
                  bg="rgba(255, 90, 31, 0.22)"
                  color="var(--palisade-text)"
                  borderRadius="full"
                  fontSize="2xs"
                >
                  {spec.shaderEffectId}
                </Badge>
              )}
            </HStack>
          </HStack>

          {spec && (
            <Text fontSize="xs" color="var(--palisade-text)">
              {spec.label} · {spec.radiusMeters.toFixed(1)}m AoE · {spec.damage} dmg ·{' '}
              {spec.windupSeconds.toFixed(2)}s windup
            </Text>
          )}

          {attackFx && (
            <Button
              size="sm"
              bg="#16a34a"
              color="white"
              _hover={{ bg: '#15803d' }}
              disabled={!viewer.effectsEnabled}
              onClick={viewer.triggerRegularAttackPreview}
            >
              <FlaskConical size={15} aria-hidden="true" />
              Trigger Regular Attack VFX
            </Button>
          )}

          {spec && (
            <Button
              size="sm"
              bg="#ea580c"
              color="white"
              _hover={{ bg: '#c2410c' }}
              disabled={!viewer.effectsEnabled}
              onClick={viewer.triggerSpecialAttackPreview}
            >
              <Flame size={15} aria-hidden="true" />
              Trigger Special Attack Shader VFX
            </Button>
          )}

          {(supportAura || hazardPool) && (
            <HStack gap={2} flexWrap="wrap">
              {supportAura && (
                <Button
                  size="xs"
                  bg="rgba(16, 185, 129, 0.22)"
                  borderWidth="1px"
                  borderColor="rgba(16, 185, 129, 0.45)"
                  color="var(--palisade-text)"
                  disabled={!viewer.effectsEnabled}
                  onClick={viewer.triggerSupportAuraPreview}
                >
                  <Sparkles size={13} aria-hidden="true" />
                  Buff Aura
                </Button>
              )}
              {hazardPool && (
                <Button
                  size="xs"
                  bg="rgba(132, 204, 22, 0.2)"
                  borderWidth="1px"
                  borderColor="rgba(132, 204, 22, 0.45)"
                  color="var(--palisade-text)"
                  disabled={!viewer.effectsEnabled}
                  onClick={viewer.triggerHazardPoolPreview}
                >
                  <FlaskConical size={13} aria-hidden="true" />
                  Hazard Pool
                </Button>
              )}
            </HStack>
          )}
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
