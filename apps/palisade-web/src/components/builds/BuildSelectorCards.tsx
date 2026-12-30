import { Badge, Flex, HStack, SimpleGrid, Stack, Text, chakra } from '@chakra-ui/react';
import { Flame, Shield, Sparkles, Star } from 'lucide-react';
import {
  BUILD_GEAR_SLOT_IDS,
  CLASS_PROFILES,
  DEFAULT_FALLBACK_REGULAR_BUILD,
  getSkillDefinition,
  getWeaponDefinition,
  type PlayerBuild,
} from '@average.dev/palisade-shared';

export interface BuildSelectorCardsProps {
  builds: readonly PlayerBuild[];
  defaultBuildId?: string;
  selectedBuildId: string;
  disabled?: boolean;
  onSelectBuild: (build: PlayerBuild) => void;
}

/**
 * Themed build selection radio cards backed by saved account builds
 * (always falling back to Default Warrior if none exist).
 */
export function BuildSelectorCards({
  builds,
  defaultBuildId,
  selectedBuildId,
  disabled = false,
  onSelectBuild,
}: BuildSelectorCardsProps) {
  const effectiveBuilds =
    builds.length > 0 ? builds : [DEFAULT_FALLBACK_REGULAR_BUILD];

  return (
    <SimpleGrid
      aria-label="Select character build"
      columns={{ base: 1, sm: effectiveBuilds.length > 1 ? 2 : 1 }}
      gap={3}
      role="radiogroup"
      w="full"
    >
      {effectiveBuilds.map((build) => {
        const isSelected = build.id === selectedBuildId;
        const isDefault = build.id === defaultBuildId;
        const isMage = build.classType === 'mage';
        const skillDef = build.specialSkillId
          ? getSkillDefinition(build.specialSkillId)
          : undefined;
        const gearCount = BUILD_GEAR_SLOT_IDS.filter((slot) => Boolean(build.gear[slot])).length;
        const weaponSummary = build.weaponIds
          .map((id) => getWeaponDefinition(id)?.shortLabel ?? id)
          .join(' · ');

        return (
          <chakra.button
            key={build.id}
            aria-checked={isSelected}
            className="palisade-choice-card"
            data-disabled={disabled ? 'true' : undefined}
            data-selected={isSelected ? 'true' : undefined}
            data-variant={isMage ? 'mage' : undefined}
            disabled={disabled}
            role="radio"
            type="button"
            w="full"
            onClick={() => onSelectBuild(build)}
          >
            <Stack align="stretch" gap={1.5} w="full">
              <Flex align="center" justify="space-between" gap={2}>
                <HStack gap={1.5}>
                  {isMage ? (
                    <Sparkles aria-hidden="true" color="#38bdf8" size={16} />
                  ) : (
                    <Shield aria-hidden="true" color="#d69e2e" size={16} />
                  )}
                  <Text
                    color="var(--palisade-text)"
                    fontFamily="heading"
                    fontSize="sm"
                    fontWeight="800"
                    truncate
                  >
                    {build.name}
                  </Text>
                </HStack>
                {isDefault && (
                  <Star
                    aria-label="Default build"
                    color="#d69e2e"
                    fill="#d69e2e"
                    size={13}
                  />
                )}
              </Flex>

              <HStack flexWrap="wrap" gap={1.5}>
                <Badge colorPalette={isMage ? 'blue' : 'yellow'} size="xs">
                  {CLASS_PROFILES[build.classType].label}
                </Badge>
                {gearCount > 0 && (
                  <Badge colorPalette="gray" size="xs">
                    {gearCount} gear
                  </Badge>
                )}
                {skillDef && (
                  <Badge colorPalette="orange" size="xs">
                    <Flame aria-hidden="true" size={10} />
                    {skillDef.shortLabel}
                  </Badge>
                )}
              </HStack>

              <Text color="var(--palisade-text-muted)" fontSize="11px" textAlign="left">
                {weaponSummary}
              </Text>
            </Stack>
          </chakra.button>
        );
      })}
    </SimpleGrid>
  );
}
