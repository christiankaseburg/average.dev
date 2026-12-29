import { Badge, Box, Button, Flex, HStack, Stack, Text } from '@chakra-ui/react';
import { Activity, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MAP_GAME_LIMITS } from '@average.dev/palisade-shared';
import type { EngineDebugStats } from '../../engine/core/EngineActions';
import type { GameEngine } from '../../engine/core/GameEngine';

const POLL_INTERVAL_MS = 250;

export interface PerformanceDebugOverlayProps {
  isOpen: boolean;
  engine?: GameEngine | null;
  stats?: EngineDebugStats | null;
  pingMs?: number | null;
  inline?: boolean;
  showBuildGrid: boolean;
  showCollisionDebug: boolean;
  onToggleBuildGrid: () => void;
  onToggleCollisionDebug: () => void;
  onClose: () => void;
}

function getFrameBudgetColor(frameMs: number): string {
  if (frameMs <= MAP_GAME_LIMITS.targetFrameTimeMs + 1.5) {
    return '#4ade80';
  }
  if (frameMs <= 25) {
    return '#facc15';
  }
  return '#f87171';
}

function getDrawCallBudgetColor(calls: number): string {
  if (calls <= MAP_GAME_LIMITS.targetDrawCalls * 0.75) {
    return '#4ade80';
  }
  if (calls <= MAP_GAME_LIMITS.targetDrawCalls) {
    return '#facc15';
  }
  return '#f87171';
}

function formatNum(value: number): string {
  return value.toLocaleString('en-US');
}

interface StatRowProps {
  label: string;
  value: string;
  valueColor?: string;
}

function StatRow({ label, value, valueColor = '#f5ead4' }: StatRowProps) {
  return (
    <Flex justify="space-between" align="center" gap={4}>
      <Text fontSize="11px" color="#cbbda2">
        {label}
      </Text>
      <Text fontSize="11px" fontWeight="600" fontFamily="mono" color={valueColor}>
        {value}
      </Text>
    </Flex>
  );
}

/**
 * Compact toggleable performance & scene debug window (F3 / Shift+Alt+D / HUD button).
 * Hidden by default and polls only when visible so normal gameplay stays zero-overhead.
 */
export function PerformanceDebugOverlay({
  isOpen,
  engine = null,
  stats: statsOverride,
  pingMs = null,
  inline = false,
  showBuildGrid,
  showCollisionDebug,
  onToggleBuildGrid,
  onToggleCollisionDebug,
  onClose,
}: PerformanceDebugOverlayProps) {
  const [polledStats, setPolledStats] = useState<EngineDebugStats | null>(null);

  useEffect(() => {
    if (statsOverride !== undefined || !isOpen || !engine || typeof window === 'undefined') {
      setPolledStats(null);
      return;
    }
    const sample = (): void => {
      setPolledStats(engine.getDebugStats());
    };
    sample();
    const id = window.setInterval(sample, POLL_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [engine, isOpen, statsOverride]);

  if (!isOpen) {
    return null;
  }

  const stats = statsOverride !== undefined ? statsOverride : polledStats;

  const drawRatio = stats
    ? Math.min(100, Math.round((stats.drawCalls / MAP_GAME_LIMITS.targetDrawCalls) * 100))
    : 0;
  const frameColor = stats ? getFrameBudgetColor(stats.frameTimeMs) : 'stone.200';
  const drawColor = stats ? getDrawCallBudgetColor(stats.drawCalls) : 'stone.200';

  return (
    <Box
      role="region"
      aria-label="Performance debug window"
      position={inline ? 'relative' : 'absolute'}
      top={inline ? undefined : 'max(4.5rem, env(safe-area-inset-top, 0px))'}
      right={inline ? undefined : 'max(0.75rem, env(safe-area-inset-right, 0px))'}
      w="268px"
      maxW="calc(100vw - 1.5rem)"
      p={3}
      borderRadius="xl"
      bg="rgba(26, 21, 16, 0.92)"
      borderWidth="2px"
      borderColor="#9f8154"
      backdropFilter="blur(10px)"
      boxShadow="0 16px 40px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255, 228, 178, 0.16)"
      pointerEvents="auto"
      flexShrink={0}
      zIndex={25}
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <Stack gap={2.5}>
        <Flex justify="space-between" align="center" gap={2}>
          <HStack gap={1.5}>
            <Activity size={13} color="#f6e05e" aria-hidden="true" />
            <Text
              fontSize="11px"
              fontWeight="700"
              letterSpacing="0.08em"
              textTransform="uppercase"
              color="#f5ead4"
            >
              Perf Debug
            </Text>
            <Badge
              size="xs"
              bg="rgba(185, 147, 89, 0.24)"
              color="#f2d28a"
              px={1.5}
              borderRadius="sm"
            >
              F3
            </Badge>
          </HStack>
          <Button
            type="button"
            size="2xs"
            variant="ghost"
            color="#d9cbb3"
            aria-label="Close performance debug"
            onClick={onClose}
          >
            <X size={13} aria-hidden="true" />
          </Button>
        </Flex>

        {!stats ? (
          <Text fontSize="xs" color="#cbbda2">
            Waiting for WebGL frame stats…
          </Text>
        ) : (
          <>
            <Stack gap={1} pb={2} borderBottomWidth="1px" borderColor="rgba(185, 147, 89, 0.3)">
              <StatRow
                label="FPS / Avg / Max"
                value={`${stats.fps} · ${stats.frameTimeMs.toFixed(1)}ms · ${stats.maxFrameTimeMs.toFixed(1)}ms`}
                valueColor={frameColor}
              />
              <StatRow
                label={`Draw Calls (/${MAP_GAME_LIMITS.targetDrawCalls})`}
                value={formatNum(stats.drawCalls)}
                valueColor={drawColor}
              />
              <Box w="100%" h="4px" borderRadius="full" bg="whiteAlpha.150" overflow="hidden">
                <Box h="full" w={`${drawRatio}%`} bg={drawColor} transition="width 180ms ease" />
              </Box>
              <StatRow
                label={`Triangles (/${Math.round(MAP_GAME_LIMITS.targetTriangles / 1000)}k)`}
                value={formatNum(stats.triangles)}
              />
              <StatRow
                label="Lines / Points"
                value={`${formatNum(stats.lines)} / ${formatNum(stats.points)}`}
              />
            </Stack>

            <Stack gap={1} pb={2} borderBottomWidth="1px" borderColor="rgba(185, 147, 89, 0.3)">
              <StatRow
                label="GPU Geo / Tex / Prog"
                value={`${stats.geometries} / ${stats.textures} / ${stats.programs}`}
              />
              <StatRow
                label="Map"
                value={`${stats.mapId} (${stats.mapSize}m)`}
              />
              <StatRow
                label="Props / Res / Batches"
                value={`${stats.mapPropCount} / ${stats.resourceCount} / ${stats.instancedBatchCount}`}
              />
              <StatRow
                label="Players / Struct / NPC / Proj"
                value={`${stats.playerCount} / ${stats.structureCount} / ${stats.npcCount} / ${stats.projectileCount}`}
              />
              {pingMs !== null && pingMs !== undefined && (
                <StatRow label="Network Ping" value={`${Math.round(pingMs)} ms`} />
              )}
            </Stack>
          </>
        )}

        <HStack gap={1.5}>
          <Button
            type="button"
            flex="1"
            size="2xs"
            borderWidth="1px"
            borderColor={showBuildGrid ? '#60a5fa' : 'whiteAlpha.250'}
            bg={showBuildGrid ? 'rgba(59, 130, 246, 0.25)' : 'transparent'}
            color={showBuildGrid ? '#93c5fd' : 'stone.200'}
            aria-pressed={showBuildGrid}
            onClick={onToggleBuildGrid}
          >
            Grid
          </Button>
          <Button
            type="button"
            flex="1"
            size="2xs"
            borderWidth="1px"
            borderColor={showCollisionDebug ? '#22d3ee' : 'whiteAlpha.250'}
            bg={showCollisionDebug ? 'rgba(34, 211, 238, 0.2)' : 'transparent'}
            color={showCollisionDebug ? '#67e8f9' : 'stone.200'}
            aria-pressed={showCollisionDebug}
            onClick={onToggleCollisionDebug}
          >
            Colliders
          </Button>
        </HStack>
      </Stack>
    </Box>
  );
}
