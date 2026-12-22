import { Badge, Box, Button, Container, Flex, HStack, Text } from '@chakra-ui/react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useServerHealth } from '../../hooks/useServerHealth';
import {
  BADGE_STYLES,
  PRIMARY_BUTTON_STYLES,
  SECONDARY_BUTTON_STYLES,
  UI_BORDER,
  UI_SURFACE,
  UI_TEXT,
} from '../../theme/uiTokens';

export function StandardTemplate() {
  const { status } = useServerHealth();
  const location = useLocation();
  const navigate = useNavigate();
  const isCustomizeRoute = location.pathname.startsWith('/customize');
  const isDevStudioRoute =
    location.pathname.startsWith('/dev-studio') ||
    location.pathname.startsWith('/item-studio');
  const badgeStyle =
    status === 'online'
      ? BADGE_STYLES.green
      : status === 'loading'
        ? BADGE_STYLES.amber
        : BADGE_STYLES.red;
  const badgeLabel =
    status === 'online'
      ? 'API Online'
      : status === 'loading'
        ? 'Connecting'
        : 'API Offline';

  return (
    <Box
      minH="100vh"
      bg={UI_SURFACE.pageBg}
      position="relative"
      overflow="hidden"
    >
      <Box
        position="absolute"
        top="-180px"
        left="50%"
        transform="translateX(-50%)"
        w="900px"
        h="420px"
        bg="radial-gradient(ellipse at center, rgba(255, 250, 235, 0.55) 0%, rgba(255, 250, 235, 0) 70%)"
        pointerEvents="none"
      />

      <Box
        as="header"
        position="relative"
        zIndex={1}
        borderBottom="1px solid"
        borderColor={UI_BORDER.subtle}
        bg={UI_SURFACE.headerBg}
        backdropFilter="blur(12px)"
      >
        <Container maxW="6xl" py={4}>
          <Flex align="center" justify="space-between" gap={4} flexWrap="wrap">
            <HStack gap={3}>
              <Text
                fontFamily="var(--font-display)"
                fontSize="xl"
                fontWeight="700"
                letterSpacing="0.16em"
                color={UI_TEXT.accent}
              >
                BARROWFOLK
              </Text>
              <Text
                fontSize="xs"
                letterSpacing="0.08em"
                color={UI_TEXT.secondary}
                textTransform="uppercase"
                display={{ base: 'none', sm: 'block' }}
              >
                Battle Royale · Lobbies
              </Text>
            </HStack>

            <HStack gap={3} flexWrap="wrap">
              <HStack gap={1.5} as="nav" aria-label="Primary navigation">
                <Button
                  size="xs"
                  {...(!isCustomizeRoute && !isDevStudioRoute
                    ? PRIMARY_BUTTON_STYLES
                    : SECONDARY_BUTTON_STYLES)}
                  onClick={() => navigate('/')}
                >
                  Lobbies
                </Button>
                <Button
                  size="xs"
                  {...(isCustomizeRoute ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
                  onClick={() => navigate('/customize')}
                >
                  Customization
                </Button>
                <Button
                  size="xs"
                  {...(isDevStudioRoute ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
                  onClick={() => navigate('/dev-studio')}
                >
                  Development Studio
                </Button>
              </HStack>

              <Badge
                {...badgeStyle}
                borderWidth="1px"
                borderRadius="full"
                px={3}
                py={1}
                fontSize="xs"
                fontWeight="600"
              >
                {badgeLabel}
              </Badge>
            </HStack>
          </Flex>
        </Container>
      </Box>

      <Container as="main" maxW="6xl" position="relative" zIndex={1} py={{ base: 8, md: 12 }}>
        <Outlet />
      </Container>
    </Box>
  );
}
