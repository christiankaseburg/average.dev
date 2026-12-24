import { Flex, Text } from '@chakra-ui/react';
import type { ReactNode } from 'react';

/** Small rounded HUD pill (timer, players left…). */
export function StatPill({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <Flex
      align="center"
      gap="1.5"
      bg="rgba(255,255,255,0.92)"
      color="pine.900"
      borderRadius="full"
      px={{ base: '3', md: '4' }}
      py={{ base: '1', md: '1.5' }}
      boxShadow="card"
      fontWeight="700"
      fontSize={{ base: 'sm', md: 'xl' }}
      whiteSpace="nowrap"
      aria-label={label}
    >
      <Text as="span" display="inline-flex" alignItems="center" gap="1.5">
        {children}
      </Text>
    </Flex>
  );
}
