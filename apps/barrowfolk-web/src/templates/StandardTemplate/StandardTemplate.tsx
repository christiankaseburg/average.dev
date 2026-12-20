import { Badge, Box, Container, Flex, HStack, Text } from '@chakra-ui/react';
import { Outlet } from 'react-router-dom';
import { useServerHealth } from '../../hooks/useServerHealth';

export function StandardTemplate() {
  const { status } = useServerHealth();
  const badgeColor =
    status === 'online' ? 'green' : status === 'loading' ? 'yellow' : 'red';
  const badgeLabel =
    status === 'online'
      ? 'API Online'
      : status === 'loading'
        ? 'Connecting'
        : 'API Offline';

  return (
    <Box
      minH="100vh"
      bg="linear-gradient(160deg, #0b0e14 0%, #111622 55%, #161b28 100%)"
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
        bg="radial-gradient(ellipse at center, rgba(217, 155, 67, 0.16) 0%, rgba(217, 155, 67, 0) 70%)"
        pointerEvents="none"
      />

      <Box
        as="header"
        position="relative"
        zIndex={1}
        borderBottom="1px solid"
        borderColor="whiteAlpha.100"
        bg="rgba(11, 14, 20, 0.72)"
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
                color="#f3c97b"
              >
                BARROWFOLK
              </Text>
              <Text
                fontSize="xs"
                letterSpacing="0.08em"
                color="whiteAlpha.500"
                textTransform="uppercase"
                display={{ base: 'none', sm: 'block' }}
              >
                Battle Royale · Lobbies
              </Text>
            </HStack>

            <Badge
              colorPalette={badgeColor}
              variant="subtle"
              borderRadius="full"
              px={3}
              py={1}
              fontSize="xs"
            >
              {badgeLabel}
            </Badge>
          </Flex>
        </Container>
      </Box>

      <Container as="main" maxW="6xl" position="relative" zIndex={1} py={{ base: 8, md: 12 }}>
        <Outlet />
      </Container>
    </Box>
  );
}
