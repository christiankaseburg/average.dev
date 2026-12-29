import { Box, Flex, HStack, Stack, Text, chakra } from '@chakra-ui/react';
import { LocateFixed, Map as MapIcon, Menu } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ConnectionQuality } from '@average.dev/palisade-shared';
import type { PalisadeEngine } from '../../engine/core/PalisadeEngine';
import { MinimapRenderer } from '../../engine/minimap/MinimapRenderer';
import { PalisadeInfoBox } from '../ui';

const DEFAULT_MINIMAP_SIZE_PX = 140;
const POLL_INTERVAL_MS = 100;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

const QUALITY_BARS: Readonly<Record<ConnectionQuality, { color: string; bars: number }>> = {
  good: { color: '#4ade80', bars: 4 },
  fair: { color: '#f5b041', bars: 2 },
  poor: { color: '#f87171', bars: 1 },
};

export interface MinimapHudProps {
  engine: PalisadeEngine | null;
  size?: number;
  defaultExpanded?: boolean;
  pingMs?: number | null;
  connectionQuality?: ConnectionQuality;
  onOpenPauseMenu?: () => void;
  onResetCamera?: () => void;
}

/**
 * Top-right circular bronze-framed 2D Minimap radar (`M` hotkey to collapse/expand)
 * matching Desktop and Mobile Landscape gameplay HUD mockups. Includes a compact
 * signal-bar ping readout above the rim plus perimeter Menu (`≡`) and Reset Camera
 * buttons anchored directly onto the bronze ring.
 */
export function MinimapHud({
  engine,
  size = DEFAULT_MINIMAP_SIZE_PX,
  defaultExpanded = true,
  pingMs = null,
  connectionQuality = 'good',
  onOpenPauseMenu,
  onResetCamera,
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
      renderer.render(canvas, snapshot, size, { circularMask: true });
    };
    draw();
    const id = window.setInterval(draw, POLL_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [engine, isExpanded, size]);

  const qualityMeta = QUALITY_BARS[connectionQuality] ?? QUALITY_BARS.good;
  const hasPing = typeof pingMs === 'number' && Number.isFinite(pingMs) && pingMs > 0;

  return (
    <Stack
      role="region"
      aria-label="Minimap"
      align="flex-end"
      gap={1}
      pointerEvents="auto"
      flexShrink={0}
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      {/* Compact latency indicator sitting cleanly above the minimap rim */}
      {hasPing && (
        <HStack
          gap={1.5}
          px={2}
          py="2px"
          borderRadius="full"
          bg="rgba(18, 16, 14, 0.72)"
          borderWidth="1px"
          borderColor="rgba(185, 147, 89, 0.35)"
          aria-label={`Ping ${Math.round(pingMs)} ms`}
        >
          <Flex align="flex-end" gap="1.5px" h="11px" aria-hidden="true">
            {[1, 2, 3, 4].map((level) => (
              <Box
                key={level}
                w="2.5px"
                h={`${level * 2 + 2}px`}
                borderRadius="1px"
                bg={level <= qualityMeta.bars ? qualityMeta.color : 'rgba(255,255,255,0.22)'}
              />
            ))}
          </Flex>
          <Text
            fontSize="11px"
            fontWeight="700"
            fontVariantNumeric="tabular-nums"
            color="#f5ecd8"
            lineHeight="1"
          >
            {Math.round(pingMs)} ms
          </Text>
        </HStack>
      )}

      {/* Circular bronze radar + perimeter rim buttons */}
      {isExpanded ? (
        <Box position="relative" title={mapLabel}>
          <Box
            className="palisade-minimap-circle"
            w={{ base: '112px', md: `${size}px` }}
            h={{ base: '112px', md: `${size}px` }}
            borderRadius="full"
            overflow="hidden"
            bg="#1c1914"
            borderWidth="4px"
            borderColor="#7c6240"
            boxShadow="0 10px 26px rgba(0, 0, 0, 0.52), inset 0 0 0 2px #c89f55, inset 0 0 18px rgba(0, 0, 0, 0.55)"
          >
            <canvas
              ref={canvasRef}
              aria-label="Map radar"
              style={{
                display: 'block',
                width: '100%',
                height: '100%',
                borderRadius: '9999px',
              }}
            />
          </Box>

          {/* Upper-right rim button: Game Menu (ESC / Pause) */}
          {onOpenPauseMenu && (
            <Box position="absolute" right="0px" top="4px" zIndex={2}>
              <PalisadeInfoBox
                content="Game Menu (ESC)"
                placement="left"
                triggerOnClick={false}
              >
                <chakra.button
                  _focusVisible={{ outlineColor: 'banner.400', outlineOffset: '2px', outlineWidth: '2px' }}
                  _hover={{ borderColor: '#f2be54', color: '#ffdf8c' }}
                  alignItems="center"
                  aria-label="Open game menu"
                  bg="linear-gradient(180deg, #4b3d2d 0%, #2b2219 100%)"
                  borderColor="#b99359"
                  borderRadius="full"
                  borderWidth="2px"
                  boxShadow="0 4px 10px rgba(0, 0, 0, 0.5)"
                  color="#f6e9ce"
                  cursor="pointer"
                  display="flex"
                  h="34px"
                  justifyContent="center"
                  type="button"
                  w="34px"
                  onClick={onOpenPauseMenu}
                >
                  <Menu aria-hidden="true" size={16} />
                </chakra.button>
              </PalisadeInfoBox>
            </Box>
          )}

          {/* Lower-right rim button: Recenter / Reset Camera */}
          {onResetCamera ? (
            <Box bottom="4px" position="absolute" right="0px" zIndex={2}>
              <PalisadeInfoBox
                content="Reset Camera"
                placement="left"
                triggerOnClick={false}
              >
                <chakra.button
                  _focusVisible={{ outlineColor: 'banner.400', outlineOffset: '2px', outlineWidth: '2px' }}
                  _hover={{ borderColor: '#f2be54', color: '#ffdf8c' }}
                  alignItems="center"
                  aria-label="Reset camera"
                  bg="linear-gradient(180deg, #4b3d2d 0%, #2b2219 100%)"
                  borderColor="#b99359"
                  borderRadius="full"
                  borderWidth="2px"
                  boxShadow="0 4px 10px rgba(0, 0, 0, 0.5)"
                  color="#f6e9ce"
                  cursor="pointer"
                  display="flex"
                  h="32px"
                  justifyContent="center"
                  type="button"
                  w="32px"
                  onClick={onResetCamera}
                >
                  <LocateFixed aria-hidden="true" size={15} />
                </chakra.button>
              </PalisadeInfoBox>
            </Box>
          ) : null}

          {/* Lower-left rim button: Collapse minimap */}
          <Box bottom="4px" left="2px" position="absolute" zIndex={2}>
            <PalisadeInfoBox
              content="Hide Minimap (M)"
              placement="left"
              triggerOnClick={false}
            >
              <chakra.button
                _hover={{ borderColor: '#f2be54' }}
                alignItems="center"
                aria-expanded={true}
                aria-label="Collapse minimap"
                bg="rgba(34, 28, 22, 0.9)"
                borderColor="#8d7048"
                borderRadius="full"
                borderWidth="1.5px"
                boxShadow="0 3px 8px rgba(0, 0, 0, 0.45)"
                color="#e7dcc6"
                cursor="pointer"
                display="flex"
                h="28px"
                justifyContent="center"
                type="button"
                w="28px"
                onClick={() => setIsExpanded(false)}
              >
                <MapIcon aria-hidden="true" size={13} />
              </chakra.button>
            </PalisadeInfoBox>
          </Box>
        </Box>
      ) : (
        <HStack gap={1.5}>
          <PalisadeInfoBox
            content="Show Minimap (M)"
            placement="left"
            triggerOnClick={false}
          >
            <chakra.button
              _hover={{ borderColor: '#f2be54' }}
              alignItems="center"
              aria-expanded={false}
              aria-label="Expand minimap"
              bg="linear-gradient(180deg, #4b3d2d 0%, #2b2219 100%)"
              borderColor="#b99359"
              borderRadius="full"
              borderWidth="2px"
              boxShadow="0 4px 12px rgba(0, 0, 0, 0.45)"
              color="#f6e9ce"
              cursor="pointer"
              display="inline-flex"
              fontSize="xs"
              fontWeight="700"
              gap={1.5}
              h="36px"
              px={3}
              type="button"
              onClick={() => setIsExpanded(true)}
            >
              <MapIcon aria-hidden="true" size={14} />
              <span>{mapLabel}</span>
            </chakra.button>
          </PalisadeInfoBox>

          {onOpenPauseMenu && (
            <PalisadeInfoBox
              content="Game Menu (ESC)"
              placement="left"
              triggerOnClick={false}
            >
              <chakra.button
                _hover={{ borderColor: '#f2be54' }}
                alignItems="center"
                aria-label="Open game menu"
                bg="linear-gradient(180deg, #4b3d2d 0%, #2b2219 100%)"
                borderColor="#b99359"
                borderRadius="full"
                borderWidth="2px"
                boxShadow="0 4px 12px rgba(0, 0, 0, 0.45)"
                color="#f6e9ce"
                cursor="pointer"
                display="flex"
                h="36px"
                justifyContent="center"
                type="button"
                w="36px"
                onClick={onOpenPauseMenu}
              >
                <Menu aria-hidden="true" size={16} />
              </chakra.button>
            </PalisadeInfoBox>
          )}
        </HStack>
      )}
    </Stack>
  );
}
