import { Box, Heading, Spinner, Text, VStack } from '@chakra-ui/react';
import type { ReactNode } from 'react';
import { resolveActiveSeason } from '../season/season';
import { useSettings } from '../settings/settingsStore';
import { SeasonalBackdrop } from './SeasonalBackdrop';

export interface FullScreenMessageProps {
  title: ReactNode;
  description?: string;
  loading?: boolean;
  children?: ReactNode;
}

/** Centered message on the seasonal backdrop (connecting, errors, etc). */
export function FullScreenMessage({ title, description, loading = false, children }: FullScreenMessageProps) {
  const settings = useSettings();
  const season = resolveActiveSeason(settings.seasonPreview);
  return (
    <Box position="relative" h="100dvh" display="grid" placeItems="center" p="6">
      <SeasonalBackdrop season={season} count={20} />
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
