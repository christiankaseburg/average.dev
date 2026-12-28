import { Box, Flex, Text } from '@chakra-ui/react';
import type { ConnectionQuality } from '@average.dev/palisade-shared';

export interface ConnectionBadgeProps {
  quality: ConnectionQuality;
  pingMs?: number;
}

const QUALITY_META: Readonly<
  Record<ConnectionQuality, { color: string; label: string }>
> = {
  good: { color: '#22c55e', label: 'Good' },
  fair: { color: '#eab308', label: 'Fair' },
  poor: { color: '#ef4444', label: 'Poor' },
};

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
      gap={1.5}
      px={2}
      py={0.5}
      borderRadius="full"
      bg="whiteAlpha.100"
      title={`Connection: ${meta.label}`}
    >
      <Box
        w="8px"
        h="8px"
        borderRadius="full"
        bg={meta.color}
        boxShadow={`0 0 6px ${meta.color}`}
      />
      <Text fontSize="xs" color="stone.200" fontWeight="600">
        {rttLabel}
      </Text>
    </Flex>
  );
}
