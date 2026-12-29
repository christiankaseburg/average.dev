import { Box, Container } from '@chakra-ui/react';
import { Outlet, useLocation } from 'react-router-dom';
import { PalisadeBackdrop, PalisadeThemeToggle } from '../../../../components/ui';

export function MenuTemplate() {
  const location = useLocation();
  const isHome = location.pathname === '/';

  return (
    <PalisadeBackdrop showSideFlames={true} scrimOpacity={isHome ? 0.14 : 0.26}>
      {/* Far top-right corner theme toggle shared by Home, Find Games, and Settings */}
      <Box
        position="fixed"
        top="max(0.85rem, env(safe-area-inset-top, 0px))"
        right="max(1rem, env(safe-area-inset-right, 0px))"
        zIndex={45}
      >
        <PalisadeThemeToggle />
      </Box>

      <Container
        as="main"
        maxW={isHome ? '4xl' : '7xl'}
        px={{ base: 3, sm: 4, md: 6 }}
        pt={
          isHome
            ? 'max(1rem, env(safe-area-inset-top, 0px))'
            : 'max(0.5rem, env(safe-area-inset-top, 0px))'
        }
        pb="max(1.5rem, env(safe-area-inset-bottom, 0px))"
        pl="max(0.75rem, env(safe-area-inset-left, 0px))"
        pr="max(0.75rem, env(safe-area-inset-right, 0px))"
        display="flex"
        flexDirection="column"
        justifyContent={isHome ? 'center' : 'flex-start'}
        minH="100dvh"
      >
        <Outlet />
      </Container>
    </PalisadeBackdrop>
  );
}
