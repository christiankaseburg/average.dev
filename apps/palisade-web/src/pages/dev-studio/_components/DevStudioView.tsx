import { Box, Button, Flex, HStack, Text } from '@chakra-ui/react';
import { Menu, RotateCcw } from 'lucide-react';
import type { StudioToolDefinition, StudioToolId } from '@average.dev/palisade-shared';
import type { RenderPlayerBox } from '../../../engine/core/SceneLayer';
import { PalisadeCanvas } from '../../../components/scene/PalisadeCanvas';
import type { EnvironmentLayerOptions } from '../../../engine/layers/EnvironmentLayer';
import { StudioSideNav } from './StudioSideNav';

const PLAYGROUND_ENVIRONMENT: EnvironmentLayerOptions = {
  backgroundColor: '#18191b',
  fogColor: '#18191b',
  groundLightColor: '#2a2c30',
};

export interface DevStudioViewProps {
  tools: readonly StudioToolDefinition[];
  activeTool: StudioToolId;
  players: RenderPlayerBox[];
  resetCameraSeq: number;
  isNavOpen: boolean;
  onSelectTool: (toolId: StudioToolId) => void;
  onResetCamera: () => void;
  onOpenNav: () => void;
  onCloseNav: () => void;
  onBack: () => void;
}

export function DevStudioView({
  tools,
  activeTool,
  players,
  resetCameraSeq,
  isNavOpen,
  onSelectTool,
  onResetCamera,
  onOpenNav,
  onCloseNav,
  onBack,
}: DevStudioViewProps) {
  return (
    <Flex w="100%" h="100%" position="relative" overflow="hidden">
      {/* Desktop Persistent Side Navigation */}
      <Box
        display={{ base: 'none', md: 'flex' }}
        w="260px"
        h="100%"
        flexShrink={0}
        borderRightWidth="1px"
        borderColor="whiteAlpha.200"
        zIndex={10}
      >
        <StudioSideNav
          tools={tools}
          activeTool={activeTool}
          onSelectTool={onSelectTool}
          onBack={onBack}
        />
      </Box>

      {/* Mobile Slide-Over Side Navigation */}
      {isNavOpen && (
        <Box
          display={{ base: 'block', md: 'none' }}
          position="fixed"
          inset={0}
          zIndex={30}
        >
          <Box
            position="absolute"
            inset={0}
            bg="blackAlpha.700"
            onClick={onCloseNav}
            aria-hidden="true"
          />
          <Box
            position="relative"
            w="280px"
            maxW="82vw"
            h="100%"
            borderRightWidth="1px"
            borderColor="whiteAlpha.200"
            boxShadow="0 20px 50px rgba(0, 0, 0, 0.65)"
          >
            <StudioSideNav
              tools={tools}
              activeTool={activeTool}
              onSelectTool={onSelectTool}
              onBack={onBack}
              onClose={onCloseNav}
            />
          </Box>
        </Box>
      )}

      {/* Main Tool Content */}
      <Box flex="1" minW="0" h="100%" position="relative">
        <PalisadeCanvas
          players={players}
          resetCameraSeq={resetCameraSeq}
          environmentOptions={PLAYGROUND_ENVIRONMENT}
          ariaLabel="Developer Studio Playground viewport"
        />

        {/* Top HUD overlay */}
        <Flex
          position="absolute"
          top={0}
          left={0}
          right={0}
          justify="space-between"
          align="flex-start"
          gap={3}
          flexWrap="wrap"
          pointerEvents="none"
          pt="max(0.75rem, env(safe-area-inset-top, 0px))"
          pl="max(0.75rem, env(safe-area-inset-left, 0px))"
          pr="max(0.75rem, env(safe-area-inset-right, 0px))"
        >
          <Box pointerEvents="auto">
            <Button
              display={{ base: 'inline-flex', md: 'none' }}
              size="sm"
              minH="44px"
              px={3}
              bg="rgba(18, 19, 21, 0.88)"
              borderWidth="1px"
              borderColor="whiteAlpha.200"
              backdropFilter="blur(10px)"
              color="stone.50"
              _hover={{ bg: 'rgba(34, 36, 40, 0.95)' }}
              aria-label="Open tools navigation"
              aria-expanded={isNavOpen}
              onClick={onOpenNav}
            >
              <Menu size={18} aria-hidden="true" />
              Tools
            </Button>
          </Box>

          <HStack
            pointerEvents="auto"
            gap={2}
            p={2}
            borderRadius="xl"
            bg="rgba(18, 19, 21, 0.88)"
            borderWidth="1px"
            borderColor="whiteAlpha.200"
            backdropFilter="blur(10px)"
          >
            <Button
              size="sm"
              variant="outline"
              borderColor="whiteAlpha.300"
              color="stone.50"
              onClick={onResetCamera}
              aria-label="Reset camera"
            >
              <RotateCcw size={16} aria-hidden="true" />
            </Button>
          </HStack>
        </Flex>

        {/* Bottom hint */}
        <Box
          position="absolute"
          left={0}
          right={0}
          bottom={0}
          display="flex"
          justifyContent="center"
          pointerEvents="none"
          pb="max(0.75rem, env(safe-area-inset-bottom, 0px))"
          px={4}
        >
          <Text
            fontSize="xs"
            color="stone.200"
            bg="rgba(18, 19, 21, 0.82)"
            borderWidth="1px"
            borderColor="whiteAlpha.200"
            px={3}
            py={1.5}
            borderRadius="full"
          >
            Playground · Drag to orbit, pinch or scroll to zoom
          </Text>
        </Box>
      </Box>
    </Flex>
  );
}
