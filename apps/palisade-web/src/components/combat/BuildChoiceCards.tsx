import { Box, Flex, SimpleGrid, Stack, Text, chakra } from '@chakra-ui/react';
import { Check, Sparkles, Sword } from 'lucide-react';
import { useId } from 'react';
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

/**
 * Accessible native radio choice cards matching Palisade's Light ("Limestone & Timber")
 * and Dark ("Starlit Acropolis") themes with unambiguous color + non-color selection states.
 */
export function BuildChoiceCards({
  selectedBuild,
  onSelectBuild,
  disabled = false,
}: BuildChoiceCardsProps) {
  const groupName = useId();

  return (
    <Box role="radiogroup" aria-label="Choose character class" w="full">
      <SimpleGrid columns={{ base: 1, sm: 2 }} gap={3} w="full">
        {CHARACTER_BUILD_TYPES.map((buildType) => {
          const profile = CHARACTER_BUILD_PROFILES[buildType];
          const isSelected = selectedBuild === buildType;
          const isMage = buildType === 'mage';

          return (
            <chakra.label
              key={buildType}
              className="palisade-choice-card"
              data-selected={isSelected ? 'true' : 'false'}
              data-variant={buildType}
              data-disabled={disabled ? 'true' : 'false'}
            >
              <input
                type="radio"
                className="palisade-visually-hidden"
                name={groupName}
                value={buildType}
                checked={isSelected}
                disabled={disabled}
                onChange={() => {
                  if (!disabled) {
                    onSelectBuild(buildType);
                  }
                }}
              />

              <Stack gap={2.5} w="full">
                <Flex align="center" justify="space-between" gap={2} w="full">
                  <Flex align="center" gap={2.5} minW={0}>
                    <Box
                      w="36px"
                      h="36px"
                      flexShrink={0}
                      borderRadius="lg"
                      display="inline-flex"
                      alignItems="center"
                      justifyContent="center"
                      borderWidth="1px"
                      borderColor={
                        isSelected
                          ? isMage
                            ? 'var(--palisade-azure)'
                            : 'var(--palisade-gold-border)'
                          : 'var(--palisade-panel-border)'
                      }
                      bg={
                        isSelected
                          ? isMage
                            ? 'linear-gradient(180deg, #3b82f6, var(--palisade-azure))'
                            : 'linear-gradient(180deg, var(--palisade-gold-top), var(--palisade-gold-bottom))'
                          : 'var(--palisade-panel-bg-strong)'
                      }
                      color={
                        isSelected
                          ? isMage
                            ? '#f8fafc'
                            : 'var(--palisade-gold-text)'
                          : 'var(--palisade-text-muted)'
                      }
                    >
                      {isMage ? (
                        <Sparkles size={17} aria-hidden="true" />
                      ) : (
                        <Sword size={17} aria-hidden="true" />
                      )}
                    </Box>

                    <Text
                      fontFamily="heading"
                      fontWeight="800"
                      fontSize="sm"
                      letterSpacing="0.06em"
                      textTransform="uppercase"
                      color={
                        isSelected
                          ? 'var(--palisade-heading)'
                          : 'var(--palisade-text)'
                      }
                    >
                      {profile.label}
                    </Text>
                  </Flex>

                  {isSelected ? (
                    <Flex
                      align="center"
                      gap={1}
                      flexShrink={0}
                      px={2}
                      py={0.5}
                      borderRadius="full"
                      borderWidth="1px"
                      borderColor="var(--palisade-gold-border)"
                      bg="linear-gradient(180deg, var(--palisade-gold-top), var(--palisade-gold-bottom))"
                      color="var(--palisade-gold-text)"
                      fontSize="10px"
                      fontWeight="800"
                      letterSpacing="0.06em"
                      textTransform="uppercase"
                    >
                      <Check size={12} strokeWidth={3} aria-hidden="true" />
                      <span>Selected</span>
                    </Flex>
                  ) : (
                    <Box
                      aria-hidden="true"
                      flexShrink={0}
                      w="20px"
                      h="20px"
                      borderRadius="full"
                      borderWidth="2px"
                      borderColor="var(--palisade-panel-border)"
                      bg="var(--palisade-input-bg)"
                    />
                  )}
                </Flex>

                <Text
                  color={
                    isSelected
                      ? 'var(--palisade-text)'
                      : 'var(--palisade-text-muted)'
                  }
                  fontSize="xs"
                  lineHeight="1.5"
                >
                  {profile.description}
                </Text>
              </Stack>
            </chakra.label>
          );
        })}
      </SimpleGrid>
    </Box>
  );
}
