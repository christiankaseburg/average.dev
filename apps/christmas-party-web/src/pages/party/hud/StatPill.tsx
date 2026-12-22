import { Flex, Text } from '@chakra-ui/react';
import type { ReactNode } from 'react';

/** Small rounded HUD pill (timer, players left…). */
export function StatPill({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <Flex
      align="center"
      gap="2"
      bg="rgba(255,255,255,0.92)"
      color="pine.900"
      borderRadius="full"
      px="4"
      py="1.5"
      boxShadow="card"
      fontWeight="700"
      fontSize={{ base: 'md', md: 'xl' }}
      aria-label={label}
    >
      <Text as="span">{children}</Text>
    </Flex>
  );
}
