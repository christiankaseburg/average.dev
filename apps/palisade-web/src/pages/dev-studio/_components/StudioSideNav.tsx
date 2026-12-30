import { Box, Button as ChakraButton, Flex, Heading, HStack, Stack, Text } from '@chakra-ui/react';
import { ArrowLeft, Box as BoxIcon, Castle, Menu, User, Wrench } from 'lucide-react';
import type { StudioToolDefinition, StudioToolId } from './types';
import {
  LaurelBranchSvg,
  Button,
  PalisadeCrestLogo,
  ThemeToggle,
  SpartanHelmetIcon,
  StoneCornerMedallionSvg,
} from '../../../components/ui';
import { useThemePreference } from '../../../context/ThemeContext';

export interface StudioSideNavProps {
  tools: readonly StudioToolDefinition[];
  activeTool: StudioToolId;
  onSelectTool: (toolId: StudioToolId) => void;
  onBack: () => void;
  onClose?: () => void;
}

function renderToolIcon(toolId: StudioToolId) {
  switch (toolId) {
    case 'playground':
      return <BoxIcon size={18} aria-hidden="true" />;
    case 'character-viewer':
      return <User size={18} aria-hidden="true" />;
    case 'structure-viewer':
      return <Castle size={18} aria-hidden="true" />;
    case 'npc-viewer':
      return <SpartanHelmetIcon size={18} />;
    default:
      return <Wrench size={18} aria-hidden="true" />;
  }
}

/**
 * Carved stone/slate sidebar navigation matching the Developer Studio wireframe,
 * featuring ornate bronze filigree corner medallions, high-contrast header plaque
 * in both Light and Dark mode, centered mobile collapse menu icon, and the
 * Theme toggle with horizontal label tucked cleanly in the nav bar footer.
 */
export function StudioSideNav({
  tools,
  activeTool,
  onSelectTool,
  onBack,
  onClose,
}: StudioSideNavProps) {
  const { resolvedTheme } = useThemePreference();
  const isDark = resolvedTheme === 'dark';

  return (
    <Flex
      position="relative"
      direction="column"
      justify="space-between"
      w="100%"
      h="100%"
      bg={
        isDark
          ? 'linear-gradient(180deg, #1b2431 0%, #121822 100%)'
          : 'linear-gradient(180deg, #e7dac2 0%, #d4c3a4 100%)'
      }
      color="var(--palisade-text)"
      borderRightWidth="2px"
      borderColor="#b9833b"
      boxShadow={
        isDark
          ? '4px 0 24px rgba(0, 0, 0, 0.45)'
          : '4px 0 20px rgba(42, 33, 23, 0.16)'
      }
      pt="max(1.25rem, env(safe-area-inset-top, 0px))"
      pb="max(1rem, env(safe-area-inset-bottom, 0px))"
      pl="max(0.875rem, env(safe-area-inset-left, 0px))"
      pr="0.875rem"
    >
      <Box aria-hidden="true" position="absolute" top="2px" left="2px" pointerEvents="none" zIndex={2}>
        <StoneCornerMedallionSvg corner="tl" variant="filigree" isDark={isDark} />
      </Box>
      <Box aria-hidden="true" position="absolute" top="2px" right="2px" pointerEvents="none" zIndex={2}>
        <StoneCornerMedallionSvg corner="tr" variant="filigree" isDark={isDark} />
      </Box>
      <Box aria-hidden="true" position="absolute" bottom="2px" left="2px" pointerEvents="none" zIndex={2}>
        <StoneCornerMedallionSvg corner="bl" variant="filigree" isDark={isDark} />
      </Box>
      <Box aria-hidden="true" position="absolute" bottom="2px" right="2px" pointerEvents="none" zIndex={2}>
        <StoneCornerMedallionSvg corner="br" variant="filigree" isDark={isDark} />
      </Box>

      <Stack gap={5} flex="1" minH="0" overflowY="auto" overscrollBehavior="contain">
        {onClose && (
          <Flex justify="flex-start" mb={-2}>
            <ChakraButton
              size="sm"
              w="44px"
              h="44px"
              minH="44px"
              minW="44px"
              p={0}
              borderRadius="lg"
              bg="var(--palisade-panel-bg-strong)"
              borderWidth="2px"
              borderColor="var(--palisade-panel-border-strong)"
              color="var(--palisade-heading)"
              boxShadow="0 4px 12px rgba(0, 0, 0, 0.28), inset 0 1px 0 var(--palisade-panel-highlight)"
              _hover={{ borderColor: 'var(--palisade-gold-top)' }}
              aria-label="Close tools navigation"
              aria-expanded={true}
              onClick={onClose}
            >
              <Menu size={20} aria-hidden="true" />
            </ChakraButton>
          </Flex>
        )}

        {/* High-contrast carved crest plaque — stays centered above all menu items */}
        <Stack
          gap={1.5}
          w="full"
          align="center"
          textAlign="center"
          py={3}
          px={2.5}
          borderRadius="lg"
          bg={
            isDark
              ? 'linear-gradient(180deg, #242f3e 0%, #171e29 100%)'
              : 'linear-gradient(180deg, #4b331d 0%, #312010 100%)'
          }
          borderWidth="1.5px"
          borderColor="#c7933b"
          boxShadow="inset 0 1px 0 rgba(255, 224, 150, 0.2), 0 4px 12px rgba(0,0,0,0.3)"
        >
          <PalisadeCrestLogo asHeading={false} size="sm" />
          <Heading
            as="h1"
            size="xs"
            fontFamily="heading"
            fontWeight="700"
            letterSpacing="0.16em"
            textTransform="uppercase"
            color="#f3e6c6"
          >
            Developer Studio
          </Heading>
        </Stack>

        {/* Tool Navigation */}
        <Box as="nav" aria-label="Developer Studio tools">
          <Flex
            align="center"
            justify="center"
            gap={1.5}
            mb={3}
            color="#c9963f"
          >
            <Box flex="1" h="1px" bg="var(--palisade-panel-border)" />
            <Box transform="scale(0.62)" display="inline-flex">
              <LaurelBranchSvg />
            </Box>
            <Text
              fontFamily="heading"
              fontSize="xs"
              fontWeight="700"
              letterSpacing="0.14em"
              textTransform="uppercase"
              color="var(--palisade-heading)"
            >
              Tools
            </Text>
            <Box transform="scale(0.62)" display="inline-flex">
              <LaurelBranchSvg flip />
            </Box>
            <Box flex="1" h="1px" bg="var(--palisade-panel-border)" />
          </Flex>

          <Stack gap={2}>
            {tools.map((tool) => {
              const isSelected = tool.id === activeTool;
              return (
                <ChakraButton
                  key={tool.id}
                  type="button"
                  w="100%"
                  h="auto"
                  minH="48px"
                  justifyContent="flex-start"
                  textAlign="left"
                  px={3}
                  py={2.5}
                  borderRadius="md"
                  borderWidth={isSelected ? '2px' : '1.5px'}
                  borderColor={
                    isSelected
                      ? '#f2be54'
                      : isDark
                        ? '#46546a'
                        : '#9a8360'
                  }
                  bg={
                    isSelected
                      ? isDark
                        ? 'linear-gradient(180deg, #8a5414 0%, #59330a 100%)'
                        : 'linear-gradient(180deg, #f2be54 0%, #cf8922 100%)'
                      : isDark
                        ? 'linear-gradient(180deg, #2b3545 0%, #1f2734 100%)'
                        : 'linear-gradient(180deg, #f4ebda 0%, #dfd0b4 100%)'
                  }
                  color={
                    isSelected
                      ? isDark
                        ? '#fff5df'
                        : '#2a1804'
                      : 'var(--palisade-text)'
                  }
                  boxShadow={
                    isSelected
                      ? '0 0 16px rgba(242, 190, 84, 0.35), inset 0 1px 0 rgba(255, 232, 165, 0.35)'
                      : '0 2px 6px rgba(0, 0, 0, 0.2), inset 0 1px 0 var(--palisade-panel-highlight)'
                  }
                  _hover={{
                    borderColor: '#f2be54',
                    filter: 'brightness(1.06)',
                  }}
                  aria-current={isSelected ? 'page' : undefined}
                  onClick={() => onSelectTool(tool.id)}
                >
                  <HStack align="center" gap={3} w="100%">
                    <Box
                      color={
                        isSelected
                          ? isDark
                            ? '#ffdf8c'
                            : '#3a2205'
                          : isDark
                            ? '#b9c6d8'
                            : '#6f552b'
                      }
                      flexShrink={0}
                    >
                      {renderToolIcon(tool.id)}
                    </Box>
                    <Text fontSize="sm" fontWeight="700" lineHeight="1.2">
                      {tool.name}
                    </Text>
                  </HStack>
                </ChakraButton>
              );
            })}
          </Stack>
        </Box>
      </Stack>

      {/* Footer: Theme toggle lives inside the Developer Studio nav bar */}
      <Stack
        gap={3}
        pt={4}
        mt={4}
        borderTopWidth="1px"
        borderColor="var(--palisade-panel-border)"
      >
        <ThemeToggle showLabel={true} />
        <Button
          w="100%"
          size="sm"
          variant="stone"
          justifyContent="center"
          aria-label="Back to Menu"
          onClick={onBack}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Back to Menu
        </Button>
      </Stack>
    </Flex>
  );
}
