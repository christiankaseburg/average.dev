import { Box, Heading, Spinner, Text, VStack } from '@chakra-ui/react';
import type { ReactNode } from 'react';
import { SnowBackdrop } from './SnowBackdrop';

export interface FullScreenMessageProps {
  title: string;
  description?: string;
  loading?: boolean;
  children?: ReactNode;
}

/** Centered message on the snowy background (connecting, errors, etc). */
export function FullScreenMessage({ title, description, loading = false, children }: FullScreenMessageProps) {
  return (
    <Box position="relative" h="100dvh" display="grid" placeItems="center" p="6">
      <SnowBackdrop count={20} />
      <VStack position="relative" zIndex={1} gap="4" textAlign="center">
        {loading ? <Spinner size="xl" color="cranberry.500" borderWidth="4px" /> : null}
        <Heading size="2xl" color="cranberry.600">
          {title}
        </Heading>
        {description ? (
          <Text fontSize="lg" color="pine.800" maxW="sm">
            {description}
          </Text>
        ) : null}
        {children}
      </VStack>
    </Box>
  );
}
