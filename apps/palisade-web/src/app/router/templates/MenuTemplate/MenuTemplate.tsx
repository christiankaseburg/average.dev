import { Box, Container, Flex, HStack, Text } from '@chakra-ui/react';
import { Link, Outlet, useLocation } from 'react-router-dom';

export function MenuTemplate() {
  const location = useLocation();
  const isHome = location.pathname === '/';

  return (
    <Box
      minH="100dvh"
      position="relative"
      bg="radial-gradient(circle at 50% 0%, #26282c 0%, #151618 65%, #0e0f11 100%)"
      color="stone.50"
      pt="env(safe-area-inset-top, 0px)"
      pb="env(safe-area-inset-bottom, 0px)"
      pl="env(safe-area-inset-left, 0px)"
      pr="env(safe-area-inset-right, 0px)"
    >
      {!isHome && (
        <Box
          as="header"
          borderBottomWidth="1px"
          borderColor="whiteAlpha.200"
          bg="rgba(18, 19, 21, 0.9)"
          backdropFilter="blur(10px)"
        >
          <Container maxW="5xl" py={3} px={{ base: 4, md: 6 }}>
            <Flex align="center" justify="space-between" gap={4} flexWrap="wrap">
              <Link to="/" style={{ textDecoration: 'none' }}>
                <HStack gap={2}>
                  <Text
                    fontFamily="heading"
                    fontSize="lg"
                    fontWeight="700"
                    letterSpacing="0.14em"
                    color="banner.400"
                  >
                    PALISADE
                  </Text>
                </HStack>
              </Link>
              <HStack as="nav" aria-label="Primary navigation" gap={4} flexWrap="wrap">
                <Link to="/game" style={{ color: '#e4dac8', fontSize: '0.9rem' }}>
                  Game
                </Link>
                <Link to="/dev-studio" style={{ color: '#e4dac8', fontSize: '0.9rem' }}>
                  Developer Studio
                </Link>
                <Link to="/settings" style={{ color: '#e4dac8', fontSize: '0.9rem' }}>
                  Settings
                </Link>
              </HStack>
            </Flex>
          </Container>
        </Box>
      )}

      <Container
        as="main"
        maxW="5xl"
        px={{ base: 4, md: 6 }}
        py={{ base: isHome ? 8 : 6, md: isHome ? 14 : 10 }}
        display="flex"
        flexDirection="column"
        justifyContent={isHome ? 'center' : 'flex-start'}
        minH={isHome ? '100dvh' : 'auto'}
      >
        <Outlet />
      </Container>
    </Box>
  );
}
