import { Badge, Box, Button, Flex, HStack, Stack, Text } from '@chakra-ui/react';
import { Hammer, RotateCw, Trash2, X } from 'lucide-react';
import type {
  StructureDefinition,
  StructurePrimitiveKind,
} from '@average.dev/palisade-shared';

function StructureIcon({ kind }: { kind: StructurePrimitiveKind }) {
  switch (kind) {
    case 'wall_box':
      return (
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="6" width="18" height="12" rx="1.5" />
          <path d="M3 10h18M3 14h18M9 6v4M15 6v4M12 10v4M8 14v4M16 14v4" />
        </svg>
      );
    case 'gate_frame':
      return (
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 20V5h3v15M18 20V5h3v15M3 7h18" />
          <path d="M6 20V11a6 6 0 0 1 12 0v9M12 5v15" />
          <circle cx="10" cy="14" r="0.6" fill="currentColor" />
          <circle cx="14" cy="14" r="0.6" fill="currentColor" />
        </svg>
      );
    case 'keep_citadel':
      return (
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 20h16M5 20V9l7-5 7 5v11" />
          <path d="M10 20v-5a2 2 0 0 1 4 0v5M8 10h2M14 10h2" />
        </svg>
      );
    case 'tower_block':
    default:
      return (
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 20l1-10h10l1 10M4 20h16" />
          <path d="M5 10V5h3v2h2.5V5h3v2H16V5h3v5z" />
        </svg>
      );
  }
}

export interface BuildPaletteProps {
  catalog: readonly StructureDefinition[];
  selectedStructureId: string | null;
  selectedPlacedStructureId?: string | null;
  rotationDeg: number;
  placedCount: number;
  isBuildMode: boolean;
  canDeleteSelectedStructure?: boolean;
  onToggleBuildMode: () => void;
  onSelectStructure: (id: string | null) => void;
  onRotate: () => void;
  onDeleteSelectedStructure?: () => void;
  onClearAll?: () => void;
}

/**
 * Reusable, catalog-driven build mode toolbar.
 * Game rooms pass `CORE_STRUCTURES`, while Developer Studio Playground passes
 * `PLAYGROUND_STRUCTURES` (or any custom catalog) with optional `onClearAll`.
 */
export function BuildPalette({
  catalog,
  selectedStructureId,
  selectedPlacedStructureId = null,
  rotationDeg,
  placedCount,
  isBuildMode,
  canDeleteSelectedStructure = true,
  onToggleBuildMode,
  onSelectStructure,
  onRotate,
  onDeleteSelectedStructure,
  onClearAll,
}: BuildPaletteProps) {
  if (!isBuildMode) {
    return (
      <Box
        pointerEvents="auto"
        onPointerDown={(event) => event.stopPropagation()}
        onPointerUp={(event) => event.stopPropagation()}
      >
        <Button
          type="button"
          size="sm"
          minH="44px"
          px={4}
          bg="rgba(18, 19, 21, 0.88)"
          borderWidth="1px"
          borderColor="rgba(59, 130, 246, 0.55)"
          backdropFilter="blur(10px)"
          color="stone.50"
          _hover={{
            bg: 'rgba(37, 99, 235, 0.25)',
            borderColor: '#60a5fa',
          }}
          aria-pressed={false}
          onClick={onToggleBuildMode}
        >
          <Hammer size={16} aria-hidden="true" />
          Build [B]
        </Button>
      </Box>
    );
  }

  const showDeleteButton = Boolean(selectedPlacedStructureId);
  const isDeleteDisabled = !canDeleteSelectedStructure || !onDeleteSelectedStructure;
  const selectedDefinition = selectedStructureId
    ? catalog.find((item) => item.id === selectedStructureId) ?? null
    : null;
  let paletteHint =
    'Click structure to select · Right-click structure to delete · Right-click ground or Esc to exit';
  if (selectedDefinition) {
    paletteHint =
      selectedDefinition.placementMode === 'line'
        ? 'Click or drag for L-wall · Shift+drag for box · R rotate · Right-click or Esc to exit'
        : 'Click to place · R rotate · Right-click or Esc to exit';
  }

  return (
    <Box
      role="toolbar"
      aria-label="Build palette"
      pointerEvents="auto"
      maxW="min(94vw, 780px)"
      p={3}
      borderRadius="2xl"
      bg="rgba(18, 19, 21, 0.92)"
      borderWidth="1px"
      borderColor="rgba(59, 130, 246, 0.5)"
      boxShadow="0 16px 40px rgba(0, 0, 0, 0.55)"
      backdropFilter="blur(12px)"
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
    >
      <Stack gap={2.5}>
        <Flex justify="space-between" align="center" gap={2} flexWrap="wrap">
          <HStack gap={2} flexWrap="wrap">
            <Badge
              bg="rgba(59, 130, 246, 0.22)"
              color="#93c5fd"
              borderWidth="1px"
              borderColor="rgba(96, 165, 250, 0.45)"
              px={2}
              py={0.5}
              borderRadius="full"
            >
              Build Mode
            </Badge>
            <Text fontSize="xs" color="stone.200">
              {placedCount} built · {rotationDeg}°
            </Text>
          </HStack>

          <HStack gap={1.5} role="group" aria-label="Build actions">
            {showDeleteButton && (
              <Button
                type="button"
                size="xs"
                minH="36px"
                px={2.5}
                variant="outline"
                borderColor="rgba(239, 68, 68, 0.6)"
                color="#fca5a5"
                _hover={{ bg: 'rgba(239, 68, 68, 0.2)' }}
                disabled={isDeleteDisabled}
                aria-label={
                  canDeleteSelectedStructure
                    ? 'Delete selected structure'
                    : 'Only the creator can delete this structure'
                }
                onClick={onDeleteSelectedStructure}
              >
                <Trash2 size={14} aria-hidden="true" />
                {canDeleteSelectedStructure ? 'Delete [Del]' : 'Not Owner'}
              </Button>
            )}

            <Button
              type="button"
              size="xs"
              minH="36px"
              px={2.5}
              variant="outline"
              borderColor="whiteAlpha.300"
              color="stone.50"
              _hover={{ bg: 'whiteAlpha.150' }}
              aria-label="Rotate structure 90 degrees"
              onClick={onRotate}
            >
              <RotateCw size={14} aria-hidden="true" />
              Rotate [R]
            </Button>

            {onClearAll && (
              <Button
                type="button"
                size="xs"
                minH="36px"
                px={2.5}
                variant="outline"
                borderColor="rgba(239, 68, 68, 0.45)"
                color="#fca5a5"
                _hover={{ bg: 'rgba(239, 68, 68, 0.18)' }}
                disabled={placedCount === 0}
                onClick={onClearAll}
              >
                <Trash2 size={14} aria-hidden="true" />
                Clear
              </Button>
            )}

            <Button
              type="button"
              size="xs"
              minH="36px"
              px={2.5}
              bg="rgba(59, 130, 246, 0.24)"
              borderWidth="1px"
              borderColor="rgba(96, 165, 250, 0.55)"
              color="stone.50"
              _hover={{ bg: 'rgba(59, 130, 246, 0.36)' }}
              aria-label="Exit build mode"
              aria-pressed={true}
              onClick={onToggleBuildMode}
            >
              <X size={14} aria-hidden="true" />
              Exit [B]
            </Button>
          </HStack>
        </Flex>

        <HStack
          role="group"
          aria-label="Structures"
          gap={2}
          overflowX="auto"
          pb={0.5}
        >
          {catalog.map((item) => {
            const isSelected = selectedStructureId === item.id;
            return (
              <Button
                key={item.id}
                type="button"
                minH="72px"
                minW="104px"
                px={3}
                py={2}
                flexShrink={0}
                flexDirection="column"
                alignItems="center"
                justifyContent="center"
                gap={1}
                borderRadius="xl"
                borderWidth={isSelected ? '2px' : '1px'}
                borderColor={isSelected ? '#60a5fa' : 'whiteAlpha.200'}
                bg={isSelected ? 'rgba(37, 99, 235, 0.26)' : 'rgba(255, 255, 255, 0.04)'}
                color={isSelected ? 'white' : 'stone.100'}
                _hover={{
                  borderColor: '#60a5fa',
                  bg: isSelected
                    ? 'rgba(37, 99, 235, 0.32)'
                    : 'rgba(59, 130, 246, 0.14)',
                }}
                aria-pressed={isSelected}
                onClick={() => onSelectStructure(isSelected ? null : item.id)}
              >
                <StructureIcon kind={item.primitive.kind} />
                <Text fontSize="xs" fontWeight="600" lineHeight="1.1">
                  {item.name}
                </Text>
                <HStack gap={1}>
                  <Badge
                    fontSize="10px"
                    px={1.5}
                    py={0}
                    borderRadius="sm"
                    bg="blackAlpha.500"
                    color="stone.200"
                  >
                    {item.gridFootprint.widthCells}×{item.gridFootprint.depthCells}
                  </Badge>
                  <Badge
                    fontSize="10px"
                    px={1.5}
                    py={0}
                    borderRadius="sm"
                    bg={
                      item.placementMode === 'line'
                        ? 'rgba(59, 130, 246, 0.25)'
                        : 'whiteAlpha.150'
                    }
                    color={item.placementMode === 'line' ? '#93c5fd' : 'stone.200'}
                  >
                    {item.placementMode === 'line' ? 'Line' : 'Single'}
                  </Badge>
                </HStack>
              </Button>
            );
          })}
        </HStack>

        <Text fontSize="11px" color="stone.300" textAlign="center">
          {paletteHint}
        </Text>
      </Stack>
    </Box>
  );
}
