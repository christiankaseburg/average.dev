import { Box, Flex, Heading, Text } from '@chakra-ui/react';
import { motion } from 'framer-motion';
import { CharacterAvatar } from '../../../ui/CharacterAvatar';
import { GlassCard } from '../../../ui/GlassCard';
import { SnowBackdrop } from '../../../ui/SnowBackdrop';
import type { PlacementRow } from './standings';

export interface RoundResultsProps {
  rows: readonly PlacementRow[];
  selfSessionId: string;
  minigameName: string;
  /** Show running totals (tournament only). */
  showTotals: boolean;
  footer: string;
}

const MEDALS: Readonly<Record<number, string>> = { 1: '🥇', 2: '🥈', 3: '🥉' };

export function placementLabel(placement: number): string {
  return MEDALS[placement] ?? `${placement}th`;
}

export function RoundResults({ rows, selfSessionId, minigameName, showTotals, footer }: RoundResultsProps) {
  return (
    <Box
      position="relative"
      h="100dvh"
      display="grid"
      placeItems="center"
      p="4"
      overflowY="auto"
      bgGradient="to-b"
      gradientFrom="ice.200"
      gradientTo="snow.50"
    >
      <SnowBackdrop count={22} />
      <GlassCard position="relative" zIndex={1} w="full" maxW="560px" aria-label="Round results">
        <Heading size="3xl" textAlign="center" color="cranberry.600">
          🏁 Round over!
        </Heading>
        <Text textAlign="center" color="text.muted" mb="4">
          {minigameName}
        </Text>
        <Flex as="ol" direction="column" gap="2" p="0" m="0">
          {rows.map((row, index) => (
            <motion.li
              key={row.sessionId}
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.12 }}
              style={{ listStyle: 'none' }}
            >
              <Flex
                align="center"
                gap="3"
                p="2"
                pr="4"
                borderRadius="2xl"
                bg={row.placement === 1 ? 'gold.100' : 'white'}
                borderWidth="2px"
                borderColor={row.sessionId === selfSessionId ? 'gold.500' : 'snow.300'}
              >
                <Text w="12" textAlign="center" fontSize="2xl" fontWeight="700" aria-label={`Place ${row.placement}`}>
                  {placementLabel(row.placement)}
                </Text>
                <CharacterAvatar characterId={row.characterId} size={48} />
                <Text flex="1" fontWeight="700" color="pine.900" truncate>
                  {row.name}
                  {row.sessionId === selfSessionId ? ' (you)' : ''}
                </Text>
                <Box textAlign="right">
                  <Text fontWeight="700" color="pine.600" fontSize="lg">
                    +{row.points}
                  </Text>
                  {showTotals ? (
                    <Text fontSize="xs" color="text.muted">
                      Total {row.total}
                    </Text>
                  ) : null}
                </Box>
              </Flex>
            </motion.li>
          ))}
        </Flex>
        <Text mt="4" textAlign="center" color="text.muted" role="status">
          {footer}
        </Text>
      </GlassCard>
    </Box>
  );
}
