import { Container } from '@chakra-ui/react';
import { Outlet, useLocation } from 'react-router-dom';
import { PalisadeBackdrop } from '../../../../components/ui';

/**
 * Shared persistent backdrop and fixed-geometry shell for Home, Find Games,
 * Customize Character, and Settings. Keeps container max-width, alignment,
 * and safe-area padding identical across routes to prevent layout shift.
 */
export function MenuTemplate() {
  const location = useLocation();
  const isHome = location.pathname === '/';

  return (
    <PalisadeBackdrop showSideFlames={true} scrimOpacity={isHome ? 0.14 : 0.24}>
      <Container
        as="main"
        maxW="7xl"
        px={{ base: 3, sm: 4, md: 6 }}
        pt="max(0.75rem, env(safe-area-inset-top, 0px))"
        pb="max(1.5rem, env(safe-area-inset-bottom, 0px))"
        pl="max(0.75rem, env(safe-area-inset-left, 0px))"
        pr="max(0.75rem, env(safe-area-inset-right, 0px))"
        display="flex"
        flexDirection="column"
        justifyContent="flex-start"
        minH="100dvh"
      >
        <Outlet />
      </Container>
    </PalisadeBackdrop>
  );
}
