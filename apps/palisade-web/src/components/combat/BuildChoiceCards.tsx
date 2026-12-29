import { Box, Flex, SimpleGrid, Stack, Text, chakra } from '@chakra-ui/react';
import { Sparkles, Sword } from 'lucide-react';
import {
  CHARACTER_BUILD_PROFILES,
  CHARACTER_BUILD_TYPES,
  type CharacterBuildType,
} from '@average.dev/palisade-shared';

export interface BuildChoiceCardsProps {
  selectedBuild: CharacterBuildType;
  onSelectBuild: (build: CharacterBuildType) => void;
  disabled?: boolean;
}

export function BuildChoiceCards({
  selectedBuild,
  onSelectBuild,
  disabled = false,
}: BuildChoiceCardsProps) {
  return (
    <SimpleGrid columns={{ base: 1, sm: 2 }} gap={3} w="full">
      {CHARACTER_BUILD_TYPES.map((buildType) => {
        const profile = CHARACTER_BUILD_PROFILES[buildType];
        const isSelected = selectedBuild === buildType;
        const isMage = buildType === 'mage';
        const accent = isMage ? '#38bdf8' : '#d69e2e';

        return (
          <chakra.button
            key={buildType}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-disabled={disabled}
            disabled={disabled}
            textAlign="left"
            p={4}
            borderRadius="xl"
            borderWidth="1px"
            borderColor={isSelected ? accent : 'whiteAlpha.200'}
            bg={
              isSelected
                ? isMage
                  ? 'rgba(56, 189, 248, 0.14)'
                  : 'rgba(214, 158, 46, 0.14)'
                : 'rgba(255, 255, 255, 0.04)'
            }
            cursor={disabled ? 'not-allowed' : 'pointer'}
            opacity={disabled && !isSelected ? 0.55 : 1}
            transitionProperty="border-color, background-color, transform"
            transitionDuration="0.15s"
            _hover={disabled ? undefined : { borderColor: accent }}
            onClick={() => {
              if (!disabled) {
                onSelectBuild(buildType);
              }
            }}
          >
            <Stack gap={2}>
              <Flex align="center" gap={2}>
                <Box
                  w="32px"
                  h="32px"
                  borderRadius="lg"
                  display="inline-flex"
                  alignItems="center"
                  justifyContent="center"
                  bg="whiteAlpha.100"
                  color={accent}
                >
                  {isMage ? (
                    <Sparkles size={16} aria-hidden="true" />
                  ) : (
                    <Sword size={16} aria-hidden="true" />
                  )}
                </Box>
                <Text fontWeight="700" color="stone.50" fontSize="md">
                  {profile.label}
                </Text>
              </Flex>
              <Text color="stone.300" fontSize="xs" lineHeight="1.45">
                {profile.description}
              </Text>
            </Stack>
          </chakra.button>
        );
      })}
    </SimpleGrid>
  );
}
