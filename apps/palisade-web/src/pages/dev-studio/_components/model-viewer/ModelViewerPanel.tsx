import {
  Badge,
  Box,
  Button,
  Flex,
  Grid,
  Heading,
  HStack,
  Spinner,
  Stack,
  Text,
} from '@chakra-ui/react';
import { Play, Repeat, RotateCcw, Square } from 'lucide-react';
import type { ReactNode } from 'react';
import type { AssetDefinition } from '@average.dev/palisade-shared';
import type { AnimationClipSummary } from '../../../../engine/animation/ModelAnimationController';
import type { ModelMetadata } from '../../../../engine/preview/ModelPreviewEngine';
import {
  LaurelBranchSvg,
  PalisadeButton,
  PalisadePanel,
  StoneCornerMedallionSvg,
} from '../../../../components/ui';
import type { ModelViewerStatus } from './useModelViewer';

export interface ModelViewerPanelProps {
  title: string;
  description: string;
  assets: readonly AssetDefinition[];
  selectedAssetKey: string;
  status: ModelViewerStatus;
  error?: string;
  availableClips: readonly AnimationClipSummary[];
  selectedClip: string | null;
  modelMetadata?: ModelMetadata | null;
  assetSectionLabel?: string;
  statusBadgeText?: string;
  viewportCaption?: string;
  hideAnimationsWhenEmpty?: boolean;
  viewport?: ReactNode;
  extraViewportActions?: ReactNode;
  extraControlsSlot?: ReactNode;
  isPlaying: boolean;
  isLooping: boolean;
  onSelectAsset: (key: string) => void;
  onSelectClip: (clipName: string) => void;
  onPlay: () => void;
  onStop: () => void;
  onToggleLoop: () => void;
  onResetCamera: () => void;
  onRetry: () => void;
}

function formatDuration(seconds: number): string {
  return `${seconds.toFixed(1)}s`;
}

function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}

function formatFileSize(bytes: number | null): string {
  if (bytes === null) {
    return 'Procedural';
  }
  if (bytes >= 1_000_000) {
    return `${(bytes / 1_000_000).toFixed(2)} MB`;
  }
  if (bytes < 1000) {
    return `${bytes} B`;
  }
  return `${(bytes / 1000).toFixed(1)} KB`;
}

function formatDimensions(dims: ModelMetadata['dimensions']): string {
  return `${dims.width.toFixed(2)} × ${dims.height.toFixed(2)} × ${dims.depth.toFixed(2)} m`;
}

/**
 * Reusable Developer Studio model viewer shell shared across Character, NPC, Item,
 * and Structure viewers. Pairs a square 3D viewport with clip selection, Start/Stop/Loop
 * playback controls, and extension slots for category-specific tools.
 */
export function ModelViewerPanel({
  title,
  description,
  assets,
  selectedAssetKey,
  status,
  error = '',
  availableClips,
  selectedClip,
  modelMetadata = null,
  assetSectionLabel = 'Model',
  statusBadgeText,
  viewportCaption = 'Drag to orbit · Scroll to zoom · Green arrow shows +Z forward',
  hideAnimationsWhenEmpty = false,
  viewport,
  extraViewportActions,
  extraControlsSlot,
  isPlaying,
  isLooping,
  onSelectAsset,
  onSelectClip,
  onPlay,
  onStop,
  onToggleLoop,
  onResetCamera,
  onRetry,
}: ModelViewerPanelProps) {
  const activeAsset = assets.find((item) => item.key === selectedAssetKey) ?? assets[0] ?? null;
  const playbackLabel = !isPlaying
    ? 'Stopped'
    : isLooping
      ? 'Playing (Loop)'
      : 'Playing (Once)';
  const badgeText =
    statusBadgeText ?? (selectedClip ? `${selectedClip} · ${playbackLabel}` : playbackLabel);
  const badgeColor = isPlaying
    ? '#7ed99b'
    : '#e2dac8';
  const showAnimations = !hideAnimationsWhenEmpty || availableClips.length > 0;

  return (
    <Flex
      bg="var(--palisade-studio-bg)"
      color="var(--palisade-text)"
      direction="column"
      h="100%"
      overflow={{ base: 'auto', lg: 'hidden' }}
      px={{ base: 4, md: 7 }}
      py={{ base: 14, md: 6 }}
      w="100%"
    >
      <Flex
        direction="column"
        flex={{ base: 'none', lg: '1' }}
        gap={4}
        maxW="1800px"
        minH={{ base: 'auto', lg: '0' }}
        mx="auto"
        w="full"
      >
        {/* Header */}
        <Stack flexShrink={0} gap={0.5}>
          <Text
            fontSize="xs"
            fontWeight="700"
            letterSpacing="0.18em"
            textTransform="uppercase"
            color="var(--palisade-heading-accent)"
          >
            Developer Studio
          </Text>
          <HStack gap={2.5} align="center" flexWrap="wrap">
            <Heading
              as="h1"
              size="xl"
              color="var(--palisade-heading)"
              textTransform="uppercase"
              letterSpacing="0.06em"
            >
              {title}
            </Heading>
            <Box color="#c9963f" display="inline-flex">
              <LaurelBranchSvg />
            </Box>
            {activeAsset && (
              <Badge
                variant="plain"
                bg="var(--palisade-panel-bg-strong)"
                color="var(--palisade-text)"
                borderWidth="1.5px"
                borderColor="var(--palisade-panel-border)"
                px={3}
                py={1}
                borderRadius="full"
                fontSize="xs"
                fontWeight="600"
              >
                {activeAsset.label} · {activeAsset.targetHeightMeters.toFixed(2)}m
              </Badge>
            )}
          </HStack>
          <Text fontSize="sm" color="var(--palisade-text-muted)">
            {description}
          </Text>
        </Stack>

        {/* Wide Preview + Independently Scrollable Controls Side Box */}
        <Grid
          alignItems={{ base: 'start', lg: 'stretch' }}
          flex={{ base: 'none', lg: '1' }}
          gap={5}
          minH={{ base: 'auto', lg: '0' }}
          templateColumns={{
            base: '1fr',
            lg: 'minmax(0, 1fr) minmax(380px, 430px)',
            xl: 'minmax(0, 1fr) minmax(420px, 470px)',
          }}
          w="full"
        >
          {/* Wide 3D Viewport with Bronze Filigree Corner Medallions */}
          <Flex
            align="center"
            direction="column"
            gap={2}
            h={{ base: 'auto', lg: '100%' }}
            minH="0"
            minW="0"
            w="full"
          >
            <Box
              bg="#151b24"
              borderColor="var(--palisade-panel-border-strong)"
              borderRadius="lg"
              borderWidth="2px"
              boxShadow="var(--palisade-panel-shadow)"
              flex={{ base: 'none', lg: '1' }}
              h={{ base: '340px', sm: '400px', md: '440px', lg: '100%' }}
              minH={{ base: '320px', lg: '360px' }}
              overflow="hidden"
              position="relative"
              w="full"
            >
              {/* Ornate bronze filigree corner medallions */}
              <Box aria-hidden="true" position="absolute" top="0" left="0" zIndex={3} pointerEvents="none">
                <StoneCornerMedallionSvg corner="tl" variant="filigree" isDark={true} />
              </Box>
              <Box aria-hidden="true" position="absolute" top="0" right="0" zIndex={3} pointerEvents="none">
                <StoneCornerMedallionSvg corner="tr" variant="filigree" isDark={true} />
              </Box>
              <Box aria-hidden="true" position="absolute" bottom="0" left="0" zIndex={3} pointerEvents="none">
                <StoneCornerMedallionSvg corner="bl" variant="filigree" isDark={true} />
              </Box>
              <Box aria-hidden="true" position="absolute" bottom="0" right="0" zIndex={3} pointerEvents="none">
                <StoneCornerMedallionSvg corner="br" variant="filigree" isDark={true} />
              </Box>
              {viewport}

              {status === 'loading' && (
                <Flex
                  position="absolute"
                  inset={0}
                  bg="rgba(18, 19, 21, 0.88)"
                  align="center"
                  justify="center"
                  direction="column"
                  gap={3}
                >
                  <Spinner size="lg" color="banner.400" />
                  <Text fontSize="sm" color="#d8d1c2">
                    Loading model…
                  </Text>
                </Flex>
              )}

              {status === 'error' && (
                <Flex
                  position="absolute"
                  inset={0}
                  bg="rgba(18, 19, 21, 0.94)"
                  align="center"
                  justify="center"
                  direction="column"
                  gap={3}
                  p={6}
                  textAlign="center"
                >
                  <Text fontSize="sm" fontWeight="600" color="#feb2b2">
                    {error || 'Failed to load model.'}
                  </Text>
                  <Button
                    size="sm"
                    bg="banner.500"
                    color="stone.900"
                    onClick={onRetry}
                  >
                    Retry
                  </Button>
                </Flex>
              )}

              <HStack
                position="absolute"
                top={3}
                left={3}
                right={3}
                justify="space-between"
                pointerEvents="none"
              >
                <Badge
                  variant="plain"
                  bg="rgba(18, 19, 21, 0.82)"
                  color={badgeColor}
                  borderWidth="1px"
                  borderColor="whiteAlpha.200"
                  px={2.5}
                  py={1}
                  borderRadius="full"
                >
                  {badgeText}
                </Badge>

                <HStack gap={2} pointerEvents="auto">
                  {extraViewportActions}
                  <Button
                    size="xs"
                    minH="36px"
                    minW="36px"
                    variant="outline"
                    bg="rgba(18, 19, 21, 0.82)"
                    borderColor="whiteAlpha.300"
                    color="#f7f4ec"
                    aria-label="Reset camera"
                    onClick={onResetCamera}
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                  </Button>
                </HStack>
              </HStack>

              {status === 'ready' && modelMetadata && (
                <Box
                  aria-label="Model Metadata"
                  position="absolute"
                  bottom={3}
                  left={3}
                  pointerEvents="none"
                  bg="rgba(18, 19, 21, 0.84)"
                  borderWidth="1px"
                  borderColor="whiteAlpha.200"
                  borderRadius="lg"
                  px={2.5}
                  py={1.5}
                  backdropFilter="blur(6px)"
                  maxW="calc(100% - 24px)"
                >
                  <Text
                    fontSize="9px"
                    fontWeight="700"
                    letterSpacing="0.1em"
                    textTransform="uppercase"
                    color="#c9c2b2"
                    mb={0.5}
                  >
                    Model Metadata
                  </Text>
                  <Stack gap={0} fontSize="11px" lineHeight="1.35" fontFamily="mono">
                    <HStack justify="space-between" gap={3}>
                      <Text color="#c9c2b2">Tris</Text>
                      <Text color="#f7f4ec" fontWeight="600">
                        {formatCount(modelMetadata.triangles)}
                      </Text>
                    </HStack>
                    <HStack justify="space-between" gap={3}>
                      <Text color="#c9c2b2">Verts</Text>
                      <Text color="#f7f4ec" fontWeight="600">
                        {formatCount(modelMetadata.vertices)}
                      </Text>
                    </HStack>
                    <HStack justify="space-between" gap={3}>
                      <Text color="#c9c2b2">Size</Text>
                      <Text color="#f7f4ec" fontWeight="600">
                        {formatDimensions(modelMetadata.dimensions)}
                      </Text>
                    </HStack>
                    <HStack justify="space-between" gap={3}>
                      <Text color="#c9c2b2">File</Text>
                      <Text color="#f7f4ec" fontWeight="600">
                        {formatFileSize(modelMetadata.fileBytes)}
                      </Text>
                    </HStack>
                  </Stack>
                </Box>
              )}
            </Box>

            <Text color="var(--palisade-text-muted)" flexShrink={0} fontSize="xs" textAlign="center">
              {viewportCaption}
            </Text>
          </Flex>

          {/* Controls Side Box (scrolls independently on desktop, bounded height on mobile) */}
          <PalisadePanel
            display="flex"
            flexDirection="column"
            h={{ base: 'auto', lg: '100%' }}
            minH="0"
            minW="0"
            p={{ base: 4, md: 5 }}
            showRivets={true}
            variant="studio"
            w="full"
          >
            <Box
              flex="1"
              maxH={{ base: '420px', sm: '460px', lg: 'none' }}
              minH="0"
              overflowY="auto"
              pr={1.5}
            >
              <Stack gap={4}>
            {assets.length > 1 && (
              <Stack gap={2}>
                <Text
                  fontSize="xs"
                  fontWeight="700"
                  letterSpacing="0.12em"
                  textTransform="uppercase"
                  color="var(--palisade-text-muted)"
                >
                  {assetSectionLabel}
                </Text>
                <HStack gap={2} flexWrap="wrap">
                  {assets.map((asset) => {
                    const isActive = asset.key === selectedAssetKey;
                    return (
                      <PalisadeButton
                        key={asset.key}
                        size="xs"
                        minH="34px"
                        variant={isActive ? 'gold' : 'stone'}
                        aria-pressed={isActive}
                        onClick={() => onSelectAsset(asset.key)}
                      >
                        {asset.label}
                      </PalisadeButton>
                    );
                  })}
                </HStack>
              </Stack>
            )}

            {showAnimations && (
              <>
                {/* Available Animations */}
                <Stack gap={2}>
                  <Text
                    fontSize="xs"
                    fontWeight="700"
                    letterSpacing="0.12em"
                    textTransform="uppercase"
                    color="var(--palisade-text-muted)"
                  >
                    Available Animations ({availableClips.length})
                  </Text>
                  {availableClips.length === 0 ? (
                    <Text fontSize="sm" color="var(--palisade-text-muted)">
                      {status === 'loading'
                        ? 'Inspecting model clips…'
                        : 'No animation clips found on this model.'}
                    </Text>
                  ) : (
                    <Stack gap={1.5}>
                      {availableClips.map((clip) => {
                        const isSelected = clip.name === selectedClip;
                        return (
                          <Button
                            key={clip.name}
                            w="full"
                            h="auto"
                            minH="34px"
                            py={1.5}
                            justifyContent="space-between"
                            px={3.5}
                            borderRadius="md"
                            borderWidth={isSelected ? '2px' : '1px'}
                            borderColor={
                              isSelected
                                ? 'var(--palisade-gold-top)'
                                : 'var(--palisade-panel-border)'
                            }
                            bg={
                              isSelected
                                ? 'linear-gradient(180deg, rgba(217, 147, 38, 0.24), rgba(168, 104, 20, 0.14))'
                                : 'var(--palisade-panel-recessed)'
                            }
                            color="var(--palisade-text)"
                            _hover={{
                              borderColor: 'var(--palisade-gold-top)',
                              bg: 'var(--palisade-row-hover)',
                            }}
                            aria-pressed={isSelected}
                            onClick={() => onSelectClip(clip.name)}
                          >
                            <Text as="span" fontSize="xs" fontWeight="600">
                              {clip.name}
                            </Text>
                            <Text as="span" fontSize="xs" color="var(--palisade-text-muted)">
                              {formatDuration(clip.duration)}
                            </Text>
                          </Button>
                        );
                      })}
                    </Stack>
                  )}
                </Stack>

                {/* Playback Transport */}
                <Stack gap={2}>
                  <Text
                    fontSize="xs"
                    fontWeight="700"
                    letterSpacing="0.12em"
                    textTransform="uppercase"
                    color="var(--palisade-text-muted)"
                  >
                    Playback Controls
                  </Text>
                  <HStack gap={2.5} flexWrap="wrap">
                    <PalisadeButton
                      flex="1"
                      minW="110px"
                      size="sm"
                      variant="emerald"
                      disabled={availableClips.length === 0}
                      onClick={onPlay}
                    >
                      <Play size={16} aria-hidden="true" />
                      Start
                    </PalisadeButton>
                    <PalisadeButton
                      flex="1"
                      minW="110px"
                      size="sm"
                      variant="crimson"
                      disabled={availableClips.length === 0}
                      onClick={onStop}
                    >
                      <Square size={15} aria-hidden="true" />
                      Stop
                    </PalisadeButton>
                    <PalisadeButton
                      flex="1"
                      minW="110px"
                      size="sm"
                      variant={isLooping ? 'gold' : 'stone'}
                      aria-pressed={isLooping}
                      onClick={onToggleLoop}
                    >
                      <Repeat size={15} aria-hidden="true" />
                      Loop: {isLooping ? 'On' : 'Off'}
                    </PalisadeButton>
                  </HStack>
                </Stack>
              </>
            )}

            {extraControlsSlot}
              </Stack>
            </Box>
          </PalisadePanel>
        </Grid>
      </Flex>
    </Flex>
  );
}
