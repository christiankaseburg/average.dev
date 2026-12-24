import { Box, Flex, Heading, Image, Text } from '@chakra-ui/react';
import { resolvePublicUrl, type SeasonId } from '../../season/season';

export interface LandingHeroProps {
  season: SeasonId;
  heading?: string;
  subtitle?: string;
  imageSrc?: string;
  imageAlt?: string;
}

const DEFAULT_HERO_IMAGE = '/assets/brand/thumbs_up.webp';
const FALLBACK_BRAND_IMAGE = '/assets/brand/favicon.webp';

/** Greeting header inside the center card featuring Jolly Jammin artwork for the active tab. */
export function LandingHero({
  heading = 'Ready to Play?',
  subtitle = 'Pick silly games, race your friends, and celebrate every win together! Made for kids & up to 4 players!',
  imageSrc = DEFAULT_HERO_IMAGE,
  imageAlt = 'Jolly Jammin controller giving a thumbs up',
}: LandingHeroProps) {
  const resolvedSrc = resolvePublicUrl(imageSrc || FALLBACK_BRAND_IMAGE);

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
          src={resolvedSrc}
          alt={imageAlt}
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
