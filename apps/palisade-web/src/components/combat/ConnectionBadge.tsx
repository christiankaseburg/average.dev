import { Box, Flex, Text } from '@chakra-ui/react';
import type { ConnectionQuality } from '@average.dev/palisade-shared';

export interface ConnectionBadgeProps {
  quality: ConnectionQuality;
  pingMs?: number;
}

const QUALITY_META: Readonly<
  Record<ConnectionQuality, { color: string; label: string; bars: number }>
> = {
  good: { color: '#2ea043', label: 'Good', bars: 4 },
  fair: { color: '#d99326', label: 'Fair', bars: 2 },
  poor: { color: '#d64541', label: 'Poor', bars: 1 },
};

/**
 * Stepped signal-strength bar indicator paired with RTT ms readout,
 * matching the Game Lobby Network Ping column design.
 */
export function ConnectionBadge({ quality, pingMs }: ConnectionBadgeProps) {
  const meta = QUALITY_META[quality] ?? QUALITY_META.good;
  const rttLabel =
    typeof pingMs === 'number' && Number.isFinite(pingMs) && pingMs > 0
      ? `${Math.round(pingMs)} ms`
      : meta.label;

  return (
    <Flex
      role="status"
      aria-label={`Connection ${meta.label}${typeof pingMs === 'number' && pingMs > 0 ? ` (${Math.round(pingMs)} ms)` : ''}`}
      align="center"
      gap={2}
      title={`Connection: ${meta.label}`}
      display="inline-flex"
    >
      <Flex align="flex-end" gap="2px" h="14px" aria-hidden="true">
        {[1, 2, 3, 4].map((level) => {
          const active = level <= meta.bars;
          return (
            <Box
              key={level}
              w="3.5px"
              h={`${level * 3 + 2}px`}
              borderRadius="1px"
              bg={active ? meta.color : 'rgba(130, 120, 105, 0.35)'}
            />
          );
        })}
      </Flex>
      <Text
        fontSize="xs"
        fontWeight="700"
        fontVariantNumeric="tabular-nums"
        color="var(--palisade-text)"
      >
        {rttLabel}
      </Text>
    </Flex>
  );
}
