import { Box, Button, Flex, HStack, Text } from '@chakra-ui/react';
import { ChevronDown, ChevronUp, Map as MapIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { PalisadeEngine } from '../../engine/core/PalisadeEngine';
import { MinimapRenderer } from '../../engine/minimap/MinimapRenderer';

const DEFAULT_MINIMAP_SIZE_PX = 164;
const POLL_INTERVAL_MS = 50;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export interface MinimapHudProps {
  engine: PalisadeEngine | null;
  size?: number;
  defaultExpanded?: boolean;
}

/**
 * Top-right 2D cached-canvas Minimap overlay (`M` hotkey to collapse/expand).
 * Renders player dots, camera cone, structures, resources, and NPCs at 20Hz directly
 * onto a `<canvas>` ref with zero extra WebGL draw calls and zero per-tick React re-renders.
 */
export function MinimapHud({
  engine,
  size = DEFAULT_MINIMAP_SIZE_PX,
  defaultExpanded = true,
}: MinimapHudProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [mapLabel, setMapLabel] = useState('Map');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<MinimapRenderer | null>(null);
  const lastLabelRef = useRef('Map');

  useEffect(() => {
    const renderer = new MinimapRenderer();
    rendererRef.current = renderer;
    return () => {
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (isEditableTarget(event.target) || event.repeat) {
        return;
      }
      if (event.code === 'KeyM' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        setIsExpanded((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!engine || !isExpanded || typeof window === 'undefined') {
      return;
    }
    const draw = (): void => {
      const canvas = canvasRef.current;
      const renderer = rendererRef.current;
      if (!canvas || !renderer) {
        return;
      }
      const snapshot = engine.getMinimapSnapshot();
      if (snapshot.mapName !== lastLabelRef.current) {
        lastLabelRef.current = snapshot.mapName;
        setMapLabel(snapshot.mapName);
      }
      renderer.render(canvas, snapshot, size);
    };
    draw();
    const id = window.setInterval(draw, POLL_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [engine, isExpanded, size]);

  return (
    <Box
      role="region"
      aria-label="Minimap"
      pointerEvents="auto"
      borderRadius="xl"
      bg="rgba(12, 13, 16, 0.88)"
      borderWidth="1px"
      borderColor="whiteAlpha.250"
      backdropFilter="blur(10px)"
      boxShadow="0 12px 30px rgba(0, 0, 0, 0.45)"
      overflow="hidden"
      flexShrink={0}
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <Flex
        align="center"
        justify="space-between"
        gap={2}
        px={2.5}
        py={1.5}
        borderBottomWidth={isExpanded ? '1px' : '0px'}
        borderColor="whiteAlpha.150"
      >
        <HStack gap={1.5} minW="0">
          <MapIcon size={12} color="#f6e05e" aria-hidden="true" />
          <Text
            fontSize="10px"
            fontWeight="700"
            letterSpacing="0.06em"
            textTransform="uppercase"
            color="stone.100"
            truncate
            maxW={`${Math.max(80, size - 56)}px`}
          >
            {mapLabel}
          </Text>
        </HStack>
        <Button
          type="button"
          size="2xs"
          variant="ghost"
          color="stone.300"
          aria-label={isExpanded ? 'Collapse minimap' : 'Expand minimap'}
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded((prev) => !prev)}
        >
          {isExpanded ? (
            <ChevronUp size={13} aria-hidden="true" />
          ) : (
            <ChevronDown size={13} aria-hidden="true" />
          )}
        </Button>
      </Flex>

      {isExpanded && (
        <Box p={1.5}>
          <Box
            borderRadius="md"
            overflow="hidden"
            borderWidth="1px"
            borderColor="whiteAlpha.200"
            w={{ base: '128px', sm: `${size}px` }}
            h={{ base: '128px', sm: `${size}px` }}
            bg="#18191b"
          >
            <canvas
              ref={canvasRef}
              aria-label="Map radar"
              style={{ display: 'block', width: '100%', height: '100%' }}
            />
          </Box>
        </Box>
      )}
    </Box>
  );
}
