import {
  Badge,
  Box,
  Button,
  Flex,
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
    ? 'meadow.400'
    : statusBadgeText
      ? 'stone.100'
      : 'stone.200';
  const showAnimations = !hideAnimationsWhenEmpty || availableClips.length > 0;

  return (
    <Box
      w="100%"
      h="100%"
      overflowY="auto"
      bg="radial-gradient(circle at 30% 0%, #24262b 0%, #151619 72%)"
      px={{ base: 4, md: 8 }}
      py={{ base: 16, md: 8 }}
    >
      <Stack maxW="1040px" mx="auto" gap={6}>
        {/* Header */}
        <Flex justify="space-between" align="flex-end" gap={4} flexWrap="wrap">
          <Stack gap={1}>
            <Text
              fontSize="xs"
              fontWeight="700"
              letterSpacing="0.16em"
              textTransform="uppercase"
              color="banner.400"
            >
              Developer Studio
            </Text>
            <Heading as="h1" size="xl" color="stone.50">
              {title}
            </Heading>
            <Text fontSize="sm" color="stone.200">
              {description}
            </Text>
          </Stack>
          {activeAsset && (
            <Badge
              variant="plain"
              bg="rgba(29, 31, 34, 0.92)"
              color="stone.100"
              borderWidth="1px"
              borderColor="whiteAlpha.200"
              px={3}
              py={1}
              borderRadius="full"
            >
              {activeAsset.label} · {activeAsset.targetHeightMeters.toFixed(2)}m
            </Badge>
          )}
        </Flex>

        {/* Square Preview + Controls */}
        <Flex
          direction={{ base: 'column', lg: 'row' }}
          align={{ base: 'center', lg: 'flex-start' }}
          gap={6}
        >
          {/* Square 3D Viewport */}
          <Stack gap={3} align="center" flexShrink={0}>
            <Box
              w={{ base: 'min(92vw, 380px)', md: '440px', xl: '480px' }}
              aspectRatio="1"
              position="relative"
              borderRadius="2xl"
              borderWidth="1px"
              borderColor="whiteAlpha.250"
              bg="#18191b"
              overflow="hidden"
              boxShadow="0 24px 60px -24px rgba(0, 0, 0, 0.8)"
            >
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
                  <Text fontSize="sm" color="stone.200">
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
                    color="stone.50"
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
                    color="stone.400"
                    mb={0.5}
                  >
                    Model Metadata
                  </Text>
                  <Stack gap={0} fontSize="11px" lineHeight="1.35" fontFamily="mono">
                    <HStack justify="space-between" gap={3}>
                      <Text color="stone.400">Tris</Text>
                      <Text color="stone.100" fontWeight="600">
                        {formatCount(modelMetadata.triangles)}
                      </Text>
                    </HStack>
                    <HStack justify="space-between" gap={3}>
                      <Text color="stone.400">Verts</Text>
                      <Text color="stone.100" fontWeight="600">
                        {formatCount(modelMetadata.vertices)}
                      </Text>
                    </HStack>
                    <HStack justify="space-between" gap={3}>
                      <Text color="stone.400">Size</Text>
                      <Text color="stone.100" fontWeight="600">
                        {formatDimensions(modelMetadata.dimensions)}
                      </Text>
                    </HStack>
                    <HStack justify="space-between" gap={3}>
                      <Text color="stone.400">File</Text>
                      <Text color="stone.100" fontWeight="600">
                        {formatFileSize(modelMetadata.fileBytes)}
                      </Text>
                    </HStack>
                  </Stack>
                </Box>
              )}
            </Box>

            <Text fontSize="xs" color="stone.300" textAlign="center">
              {viewportCaption}
            </Text>
          </Stack>

          {/* Controls Panel */}
          <Stack
            flex="1"
            w="full"
            minW="0"
            maxW={{ base: 'min(92vw, 480px)', lg: 'none' }}
            gap={5}
            p={{ base: 5, md: 6 }}
            borderRadius="2xl"
            bg="rgba(29, 31, 34, 0.9)"
            borderWidth="1px"
            borderColor="whiteAlpha.200"
          >
            {assets.length > 1 && (
              <Stack gap={2}>
                <Text
                  fontSize="xs"
                  fontWeight="700"
                  letterSpacing="0.12em"
                  textTransform="uppercase"
                  color="stone.300"
                >
                  {assetSectionLabel}
                </Text>
                <HStack gap={2} flexWrap="wrap">
                  {assets.map((asset) => {
                    const isActive = asset.key === selectedAssetKey;
                    return (
                      <Button
                        key={asset.key}
                        size="sm"
                        bg={isActive ? 'banner.500' : 'whiteAlpha.100'}
                        color={isActive ? 'stone.900' : 'stone.100'}
                        aria-pressed={isActive}
                        onClick={() => onSelectAsset(asset.key)}
                      >
                        {asset.label}
                      </Button>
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
                    color="stone.300"
                  >
                    Available Animations ({availableClips.length})
                  </Text>
                  {availableClips.length === 0 ? (
                    <Text fontSize="sm" color="stone.300">
                      {status === 'loading'
                        ? 'Inspecting model clips…'
                        : 'No animation clips found on this model.'}
                    </Text>
                  ) : (
                    <Stack gap={2}>
                      {availableClips.map((clip) => {
                        const isSelected = clip.name === selectedClip;
                        return (
                          <Button
                            key={clip.name}
                            w="full"
                            justifyContent="space-between"
                            px={4}
                            borderWidth="1px"
                            borderColor={isSelected ? 'banner.400' : 'whiteAlpha.200'}
                            bg={isSelected ? 'rgba(214, 158, 46, 0.18)' : 'stone.900'}
                            color={isSelected ? 'stone.50' : 'stone.200'}
                            _hover={{
                              bg: isSelected ? 'rgba(214, 158, 46, 0.25)' : 'whiteAlpha.100',
                            }}
                            aria-pressed={isSelected}
                            onClick={() => onSelectClip(clip.name)}
                          >
                            <Text as="span" fontWeight="600">
                              {clip.name}
                            </Text>
                            <Text as="span" fontSize="xs" color="stone.300">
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
                    color="stone.300"
                  >
                    Playback Controls
                  </Text>
                  <HStack gap={2.5} flexWrap="wrap">
                    <Button
                      flex="1"
                      minW="110px"
                      bg="meadow.500"
                      color="white"
                      _hover={{ bg: 'meadow.600' }}
                      disabled={availableClips.length === 0}
                      onClick={onPlay}
                    >
                      <Play size={16} aria-hidden="true" />
                      Start
                    </Button>
                    <Button
                      flex="1"
                      minW="110px"
                      variant="outline"
                      borderColor="whiteAlpha.300"
                      color="stone.100"
                      _hover={{ bg: 'whiteAlpha.100' }}
                      disabled={availableClips.length === 0}
                      onClick={onStop}
                    >
                      <Square size={15} aria-hidden="true" />
                      Stop
                    </Button>
                    <Button
                      flex="1"
                      minW="110px"
                      borderWidth="1px"
                      borderColor={isLooping ? 'banner.400' : 'whiteAlpha.300'}
                      bg={isLooping ? 'rgba(214, 158, 46, 0.22)' : 'transparent'}
                      color={isLooping ? 'banner.400' : 'stone.200'}
                      aria-pressed={isLooping}
                      onClick={onToggleLoop}
                    >
                      <Repeat size={15} aria-hidden="true" />
                      Loop: {isLooping ? 'On' : 'Off'}
                    </Button>
                  </HStack>
                </Stack>
              </>
            )}

            {extraControlsSlot}
          </Stack>
        </Flex>
      </Stack>
    </Box>
  );
}
