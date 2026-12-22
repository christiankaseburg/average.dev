import { Box, type BoxProps } from '@chakra-ui/react';
import { forwardRef } from 'react';

/** Soft, rounded "snow card" surface used across the app. */
export const GlassCard = forwardRef<HTMLDivElement, BoxProps>(function GlassCard(props, ref) {
  return (
    <Box
      ref={ref}
      bg="surface.card"
      borderRadius="card"
      boxShadow="card"
      borderWidth="2px"
      borderColor="white"
      backdropFilter="blur(10px)"
      p={{ base: '4', md: '5' }}
      {...props}
    />
  );
});
