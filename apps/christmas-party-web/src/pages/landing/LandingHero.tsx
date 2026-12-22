import { Box, Heading, Text } from '@chakra-ui/react';
import { motion, useReducedMotion } from 'framer-motion';

/** Festive title block. Purely presentational. */
export function LandingHero() {
  const reduce = useReducedMotion();
  return (
    <Box textAlign={{ base: 'center', lg: 'left' }}>
      <motion.div
        animate={reduce ? undefined : { y: [0, -10, 0], rotate: [-3, 3, -3] }}
        transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
        style={{ fontSize: '4.5rem', lineHeight: 1, display: 'inline-block' }}
        aria-hidden="true"
      >
        🎄
      </motion.div>
      <Heading
        as="h1"
        fontSize={{ base: '5xl', md: '7xl' }}
        lineHeight="1"
        fontWeight="700"
        color="cranberry.600"
        textShadow="0 4px 0 #fff, 0 10px 24px rgba(147, 20, 39, 0.25)"
      >
        Christmas
        <br />
        <Box as="span" color="pine.600">
          Party
        </Box>
      </Heading>
      <Text mt="4" fontSize={{ base: 'lg', md: 'xl' }} color="pine.800" maxW="md" mx={{ base: 'auto', lg: '0' }}>
        Race, dodge and push your friends in cozy winter minigames. Up to 4 players!
      </Text>
    </Box>
  );
}
