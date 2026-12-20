import { Badge, Box, Grid, HStack, Separator, Stack, Text } from '@chakra-ui/react';
import {
  BADGE_STYLES,
  UI_BORDER,
  UI_SURFACE,
  UI_TEXT,
} from '../../../theme/uiTokens';

export interface TooltipStat {
  label: string;
  value: string;
}

export interface TooltipItemInfo {
  title: string;
  categoryLabel: string;
  categoryTone: keyof typeof BADGE_STYLES;
  description: string;
  stats: TooltipStat[];
  actionHint: string;
  anchorY: number;
}

export interface ItemTooltipProps {
  info: TooltipItemInfo | null;
  side?: 'left' | 'right';
}

export function ItemTooltip({ info, side = 'right' }: ItemTooltipProps) {
  if (!info) return null;

  const viewportHeight =
    typeof window !== 'undefined' ? window.innerHeight : 800;
  const clampedTop = Math.max(16, Math.min(viewportHeight - 230, info.anchorY));
  const horizontalPos =
    side === 'left'
      ? { left: { base: '16px', sm: '384px' } }
      : { right: { base: '16px', sm: '384px' } };

  return (
    <Box
      role="tooltip"
      position="fixed"
      {...horizontalPos}
      top={`${clampedTop}px`}
      w="260px"
      p={4}
      borderRadius="xl"
      border="1px solid"
      borderColor={UI_BORDER.strong}
      bg={UI_SURFACE.panelSolid}
      boxShadow="0 14px 34px rgba(74, 54, 32, 0.28)"
      pointerEvents="none"
      zIndex={60}
    >
      <Stack gap={2.5}>
        <HStack justify="space-between" align="flex-start" gap={2}>
          <Text fontSize="sm" fontWeight="700" color={UI_TEXT.heading}>
            {info.title}
          </Text>
          <Badge size="xs" borderWidth="1px" {...BADGE_STYLES[info.categoryTone]}>
            {info.categoryLabel}
          </Badge>
        </HStack>

        <Text fontSize="xs" color={UI_TEXT.secondary} lineHeight="1.45">
          {info.description}
        </Text>

        {info.stats.length > 0 && (
          <>
            <Separator borderColor={UI_BORDER.subtle} />
            <Grid templateColumns="repeat(2, 1fr)" gap={2}>
              {info.stats.map((stat) => (
                <Box key={stat.label}>
                  <Text fontSize="2xs" color={UI_TEXT.muted} textTransform="uppercase" letterSpacing="0.04em">
                    {stat.label}
                  </Text>
                  <Text fontSize="xs" fontWeight="700" color={UI_TEXT.primary}>
                    {stat.value}
                  </Text>
                </Box>
              ))}
            </Grid>
          </>
        )}

        <Separator borderColor={UI_BORDER.subtle} />
        <Text fontSize="2xs" fontWeight="600" color={UI_TEXT.accent}>
          {info.actionHint}
        </Text>
      </Stack>
    </Box>
  );
}
