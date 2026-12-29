import { Box, Button, Flex, Heading, HStack, Stack, Text } from '@chakra-ui/react';
import { ArrowLeft, Box as BoxIcon, Castle, Skull, User, Wrench, X } from 'lucide-react';
import type { StudioToolDefinition, StudioToolId } from '@average.dev/palisade-shared';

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
      return <Skull size={18} aria-hidden="true" />;
    default:
      return <Wrench size={18} aria-hidden="true" />;
  }
}

export function StudioSideNav({
  tools,
  activeTool,
  onSelectTool,
  onBack,
  onClose,
}: StudioSideNavProps) {
  return (
    <Flex
      direction="column"
      justify="space-between"
      w="100%"
      h="100%"
      bg="rgba(18, 19, 21, 0.96)"
      color="stone.50"
      pt="max(1rem, env(safe-area-inset-top, 0px))"
      pb="max(1rem, env(safe-area-inset-bottom, 0px))"
      pl="max(0.875rem, env(safe-area-inset-left, 0px))"
      pr="0.875rem"
    >
      <Stack gap={6} flex="1" minH="0" overflowY="auto">
        {/* Studio Header */}
        <Flex align="flex-start" justify="space-between" gap={2}>
          <Stack gap={1.5}>
            <Text
              fontFamily="heading"
              fontWeight="700"
              fontSize="xs"
              letterSpacing="0.16em"
              color="banner.400"
            >
              PALISADE
            </Text>
            <Heading as="h1" size="md" color="stone.50" lineHeight="1.2">
              Developer Studio
            </Heading>
          </Stack>

          {onClose && (
            <Button
              size="sm"
              minH="44px"
              minW="44px"
              variant="ghost"
              color="stone.100"
              aria-label="Close tools navigation"
              onClick={onClose}
            >
              <X size={18} aria-hidden="true" />
            </Button>
          )}
        </Flex>

        {/* Tool Navigation */}
        <Box as="nav" aria-label="Developer Studio tools">
          <Text
            fontSize="xs"
            fontWeight="600"
            letterSpacing="0.12em"
            textTransform="uppercase"
            color="stone.300"
            mb={2}
            px={2}
          >
            Tools
          </Text>
          <Stack gap={1.5}>
            {tools.map((tool) => {
              const isSelected = tool.id === activeTool;
              return (
                <Button
                  key={tool.id}
                  type="button"
                  w="100%"
                  h="auto"
                  minH="48px"
                  justifyContent="flex-start"
                  textAlign="left"
                  px={3}
                  py={2.5}
                  borderRadius="xl"
                  borderWidth="1px"
                  borderColor={isSelected ? 'banner.500' : 'transparent'}
                  bg={isSelected ? 'rgba(214, 158, 46, 0.16)' : 'transparent'}
                  color={isSelected ? 'stone.50' : 'stone.200'}
                  _hover={{
                    bg: isSelected ? 'rgba(214, 158, 46, 0.22)' : 'whiteAlpha.100',
                    color: 'stone.50',
                  }}
                  aria-current={isSelected ? 'page' : undefined}
                  onClick={() => onSelectTool(tool.id)}
                >
                  <HStack align="center" gap={3} w="100%">
                    <Box
                      color={isSelected ? 'banner.400' : 'stone.300'}
                      flexShrink={0}
                    >
                      {renderToolIcon(tool.id)}
                    </Box>
                    <Text fontSize="sm" fontWeight="600" lineHeight="1.2">
                      {tool.name}
                    </Text>
                  </HStack>
                </Button>
              );
            })}
          </Stack>
        </Box>
      </Stack>

      {/* Footer */}
      <Box pt={4} mt={4} borderTopWidth="1px" borderColor="whiteAlpha.200">
        <Button
          w="100%"
          minH="44px"
          variant="outline"
          borderColor="whiteAlpha.300"
          color="stone.100"
          justifyContent="flex-start"
          _hover={{ bg: 'whiteAlpha.100', color: 'stone.50' }}
          aria-label="Back to Menu"
          onClick={onBack}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Back to Menu
        </Button>
      </Box>
    </Flex>
  );
}
