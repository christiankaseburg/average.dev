import { Box, Flex, Heading, Image, Text } from '@chakra-ui/react';
import { getSeasonTheme, resolvePublicUrl, type SeasonId } from '../../season/season';

export interface LandingHeroProps {
  season: SeasonId;
  heading?: string;
  subtitle?: string;
}

/** Greeting header inside the center card featuring the static seasonal mascot. */
export function LandingHero({
  season,
  heading = 'Ready to Play, Goofers?',
  subtitle = 'Pick silly games, race your friends, and celebrate every win together! Made for kids & up to 4 players!',
}: LandingHeroProps) {
  const theme = getSeasonTheme(season);
  const mascotSrc = resolvePublicUrl(theme.mascotSrc);

  return (
    <Flex
      direction={{ base: 'column', sm: 'row' }}
      align="center"
      gap={{ base: '3', sm: '5' }}
      textAlign={{ base: 'center', sm: 'left' }}
      mb="5"
    >
      <Box flexShrink={0} mt={{ base: '1', sm: '-2.25rem' }}>
        <Image
          src={mascotSrc}
          alt={`Goofy Goofer ${theme.label} mascot`}
          w={{ base: '120px', sm: '148px', md: '164px' }}
          h={{ base: '120px', sm: '148px', md: '164px' }}
          objectFit="contain"
          filter="drop-shadow(0 12px 18px rgba(24, 67, 94, 0.24))"
        />
      </Box>
      <Box>
        <Heading
          as="h1"
          fontSize={{ base: '3xl', md: '4xl' }}
          lineHeight="1.08"
          fontWeight="800"
          color="#16324F"
        >
          {heading}
        </Heading>
        <Text mt="1.5" fontSize={{ base: 'sm', md: 'md' }} color="pine.800" maxW="lg">
          {subtitle}
        </Text>
      </Box>
    </Flex>
  );
}
