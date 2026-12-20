import { useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Flex,
  Grid,
  Heading,
  HStack,
  Separator,
  Stack,
  Text,
} from '@chakra-ui/react';
import {
  THUMBNAIL_ITEM_ENTRIES,
  type ThumbnailDisplayProfile,
  type ThumbnailItemEntry,
} from '../../components/arena/character/itemThumbnails';
import { ItemStudioPreviewCanvas } from '../../components/item-studio/ItemStudioPreviewCanvas';
import type { ItemStudioExportMode } from '../../hooks/useItemStudio';
import {
  BADGE_STYLES,
  PRIMARY_BUTTON_STYLES,
  SECONDARY_BUTTON_STYLES,
  UI_BORDER,
  UI_SURFACE,
  UI_TEXT,
} from '../../theme/uiTokens';

function toDegrees(rad: number): string {
  return `${Math.round((rad * 180) / Math.PI)}°`;
}

export interface ItemStudioViewProps {
  selectedKey: string;
  activeProfile: ThumbnailDisplayProfile;
  exportMode: ItemStudioExportMode;
  exportSnippet: string;
  isModified: (key: string) => boolean;
  onSelectItem: (key: string) => void;
  onUpdateRotation: (axis: 0 | 1 | 2, radians: number) => void;
  onUpdateZoom: (zoom: number) => void;
  onNudgeRotation: (dxRad: number, dyRad: number) => void;
  onResetSelected: () => void;
  onResetAll: () => void;
  onExportModeChange: (mode: ItemStudioExportMode) => void;
}

export function ItemStudioView({
  selectedKey,
  activeProfile,
  exportMode,
  exportSnippet,
  isModified,
  onSelectItem,
  onUpdateRotation,
  onUpdateZoom,
  onNudgeRotation,
  onResetSelected,
  onResetAll,
  onExportModeChange,
}: ItemStudioViewProps) {
  const [copied, setCopied] = useState(false);
  const selectedItem: ThumbnailItemEntry =
    THUMBNAIL_ITEM_ENTRIES.find((entry) => entry.key === selectedKey) ??
    THUMBNAIL_ITEM_ENTRIES[0];

  const grouped: Record<ThumbnailItemEntry['category'], ThumbnailItemEntry[]> = {
    weapon: [],
    armor: [],
    clothing: [],
  };
  for (const entry of THUMBNAIL_ITEM_ENTRIES) {
    grouped[entry.category].push(entry);
  }

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(exportSnippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Stack gap={6}>
      <Flex
        direction={{ base: 'column', sm: 'row' }}
        justify="space-between"
        align={{ base: 'flex-start', sm: 'center' }}
        gap={3}
      >
        <Stack gap={1}>
          <Heading
            as="h1"
            fontFamily="var(--font-display)"
            fontSize={{ base: '2xl', md: '3xl' }}
            letterSpacing="0.06em"
            color={UI_TEXT.heading}
          >
            Item Display Studio
          </Heading>
          <Text fontSize="sm" color={UI_TEXT.secondary}>
            Select any weapon or gear piece, tune its zoom and X/Y/Z rotation, and copy the export config straight into the game.
          </Text>
        </Stack>
        <HStack gap={2}>
          <Button size="sm" {...SECONDARY_BUTTON_STYLES} onClick={onResetSelected}>
            Reset Item
          </Button>
          <Button size="sm" {...SECONDARY_BUTTON_STYLES} onClick={onResetAll}>
            Reset All
          </Button>
        </HStack>
      </Flex>

      <Grid
        templateColumns={{ base: '1fr', lg: '240px minmax(340px, 1fr) 360px' }}
        gap={6}
        alignItems="start"
      >
        {/* Left: Item Selector List */}
        <Box
          p={4}
          borderRadius="2xl"
          border="1px solid"
          borderColor={UI_BORDER.subtle}
          bg={UI_SURFACE.panel}
          boxShadow="0 14px 36px rgba(74, 54, 32, 0.14)"
        >
          <Stack gap={4}>
            {(['weapon', 'armor', 'clothing'] as const).map((category) => (
              <Box key={category}>
                <Text
                  fontSize="2xs"
                  fontWeight="700"
                  letterSpacing="0.08em"
                  textTransform="uppercase"
                  color={UI_TEXT.secondary}
                  mb={1.5}
                >
                  {category === 'weapon'
                    ? 'Weapons'
                    : category === 'armor'
                      ? 'Armor'
                      : 'Base Outfit'}
                </Text>
                <Stack gap={1.5}>
                  {grouped[category].map((entry) => {
                    const isSelected = entry.key === selectedKey;
                    const modified = isModified(entry.key);
                    return (
                      <Button
                        key={entry.key}
                        size="sm"
                        justifyContent="space-between"
                        {...(isSelected
                          ? PRIMARY_BUTTON_STYLES
                          : SECONDARY_BUTTON_STYLES)}
                        data-testid={`studio-item-${entry.key}`}
                        onClick={() => onSelectItem(entry.key)}
                      >
                        <Text as="span">{entry.label}</Text>
                        {modified && (
                          <Box
                            w="7px"
                            h="7px"
                            borderRadius="full"
                            bg={isSelected ? '#ffe0ab' : '#2f5d3a'}
                          />
                        )}
                      </Button>
                    );
                  })}
                </Stack>
              </Box>
            ))}
          </Stack>
        </Box>

        {/* Center: Live Orthographic Preview Well */}
        <Box
          p={6}
          borderRadius="2xl"
          border="1px solid"
          borderColor={UI_BORDER.subtle}
          bg={UI_SURFACE.panel}
          boxShadow="0 14px 36px rgba(74, 54, 32, 0.16)"
          display="flex"
          flexDirection="column"
          alignItems="center"
          gap={4}
        >
          <HStack justify="space-between" w="full" flexWrap="wrap" gap={2}>
            <Heading
              as="h2"
              size="md"
              fontFamily="var(--font-display)"
              color={UI_TEXT.heading}
            >
              {selectedItem.label}
            </Heading>
            <Badge {...BADGE_STYLES.amber} borderWidth="1px" borderRadius="full" px={2.5}>
              128×128 Preview Framing
            </Badge>
          </HStack>

          <Box
            w={{ base: '280px', sm: '340px' }}
            h={{ base: '280px', sm: '340px' }}
            borderRadius="xl"
            border="2px solid"
            borderColor="rgba(92, 68, 42, 0.38)"
            bg={UI_SURFACE.thumbnailWell}
            boxShadow="inset 0 2px 14px rgba(74, 54, 32, 0.12)"
            overflow="hidden"
          >
            <ItemStudioPreviewCanvas
              item={selectedItem}
              profile={activeProfile}
              onNudgeRotation={onNudgeRotation}
              onZoomChange={onUpdateZoom}
            />
          </Box>

          <HStack gap={2} flexWrap="wrap" justify="center">
            <Badge {...BADGE_STYLES.neutral} borderWidth="1px" fontFamily="monospace">
              zoom: {activeProfile.zoom.toFixed(2)}
            </Badge>
            <Badge {...BADGE_STYLES.neutral} borderWidth="1px" fontFamily="monospace">
              x: {activeProfile.rotation[0].toFixed(2)}
            </Badge>
            <Badge {...BADGE_STYLES.neutral} borderWidth="1px" fontFamily="monospace">
              y: {activeProfile.rotation[1].toFixed(2)}
            </Badge>
            <Badge {...BADGE_STYLES.neutral} borderWidth="1px" fontFamily="monospace">
              z: {activeProfile.rotation[2].toFixed(2)}
            </Badge>
          </HStack>

          <Text fontSize="xs" color={UI_TEXT.secondary}>
            Drag inside the box to rotate · Scroll to zoom
          </Text>
        </Box>

        {/* Right: Transform Sliders & Export Snippet */}
        <Box
          p={5}
          borderRadius="2xl"
          border="1px solid"
          borderColor={UI_BORDER.subtle}
          bg={UI_SURFACE.panel}
          boxShadow="0 14px 36px rgba(74, 54, 32, 0.14)"
        >
          <Stack gap={4}>
            <Heading
              as="h2"
              size="sm"
              fontFamily="var(--font-display)"
              letterSpacing="0.06em"
              color={UI_TEXT.heading}
            >
              View Controls
            </Heading>

            <SliderControl
              label="Zoom"
              value={activeProfile.zoom}
              valueLabel={`${activeProfile.zoom.toFixed(2)}×`}
              min={0.4}
              max={2.5}
              step={0.02}
              ariaLabel="Zoom"
              onChange={onUpdateZoom}
            />

            <SliderControl
              label="Rotation X"
              value={activeProfile.rotation[0]}
              valueLabel={`${activeProfile.rotation[0].toFixed(2)} (${toDegrees(activeProfile.rotation[0])})`}
              min={-3.14}
              max={3.14}
              step={0.01}
              ariaLabel="Rotation X"
              onChange={(val) => onUpdateRotation(0, val)}
            />

            <SliderControl
              label="Rotation Y"
              value={activeProfile.rotation[1]}
              valueLabel={`${activeProfile.rotation[1].toFixed(2)} (${toDegrees(activeProfile.rotation[1])})`}
              min={-3.14}
              max={3.14}
              step={0.01}
              ariaLabel="Rotation Y"
              onChange={(val) => onUpdateRotation(1, val)}
            />

            <SliderControl
              label="Rotation Z"
              value={activeProfile.rotation[2]}
              valueLabel={`${activeProfile.rotation[2].toFixed(2)} (${toDegrees(activeProfile.rotation[2])})`}
              min={-3.14}
              max={3.14}
              step={0.01}
              ariaLabel="Rotation Z"
              onChange={(val) => onUpdateRotation(2, val)}
            />

            <Separator borderColor={UI_BORDER.subtle} />

            <Stack gap={2.5}>
              <Flex justify="space-between" align="center" gap={2} flexWrap="wrap">
                <Text
                  fontSize="xs"
                  fontWeight="700"
                  letterSpacing="0.06em"
                  textTransform="uppercase"
                  color={UI_TEXT.accent}
                >
                  Export Config
                </Text>
                <HStack gap={1.5}>
                  <Button
                    size="xs"
                    {...(exportMode === 'selected'
                      ? PRIMARY_BUTTON_STYLES
                      : SECONDARY_BUTTON_STYLES)}
                    onClick={() => onExportModeChange('selected')}
                  >
                    Selected
                  </Button>
                  <Button
                    size="xs"
                    {...(exportMode === 'all'
                      ? PRIMARY_BUTTON_STYLES
                      : SECONDARY_BUTTON_STYLES)}
                    onClick={() => onExportModeChange('all')}
                  >
                    All Items
                  </Button>
                </HStack>
              </Flex>

              <Box
                as="pre"
                p={3}
                borderRadius="lg"
                border="1px solid"
                borderColor={UI_BORDER.strong}
                bg={UI_SURFACE.input}
                color={UI_TEXT.primary}
                fontSize="2xs"
                fontFamily="monospace"
                overflowX="auto"
                maxH="200px"
                overflowY="auto"
                data-testid="studio-export-output"
              >
                {exportSnippet}
              </Box>

              <Button
                size="sm"
                {...PRIMARY_BUTTON_STYLES}
                onClick={() => {
                  void handleCopy();
                }}
              >
                {copied ? 'Copied!' : 'Copy Snippet'}
              </Button>
              <Text fontSize="2xs" color={UI_TEXT.muted}>
                Paste into <code>THUMBNAIL_DISPLAY_PROFILES</code> in{' '}
                <code>itemThumbnails.ts</code>.
              </Text>
            </Stack>
          </Stack>
        </Box>
      </Grid>
    </Stack>
  );
}

interface SliderControlProps {
  label: string;
  value: number;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  ariaLabel: string;
  onChange: (value: number) => void;
}

function SliderControl({
  label,
  value,
  valueLabel,
  min,
  max,
  step,
  ariaLabel,
  onChange,
}: SliderControlProps) {
  return (
    <Box>
      <Flex justify="space-between" align="center" mb={1}>
        <Text
          fontSize="xs"
          fontWeight="700"
          textTransform="uppercase"
          letterSpacing="0.05em"
          color={UI_TEXT.secondary}
        >
          {label}
        </Text>
        <Text fontSize="xs" fontFamily="monospace" fontWeight="600" color={UI_TEXT.primary}>
          {valueLabel}
        </Text>
      </Flex>
      <input
        type="range"
        aria-label={ariaLabel}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(parseFloat(event.target.value))}
        style={{
          width: '100%',
          accentColor: '#2f5d3a',
          cursor: 'pointer',
        }}
      />
    </Box>
  );
}
