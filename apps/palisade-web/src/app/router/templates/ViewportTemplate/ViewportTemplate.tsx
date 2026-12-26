import { Box } from '@chakra-ui/react';
import { Outlet } from 'react-router-dom';

export function ViewportTemplate() {
  return (
    <Box
      position="relative"
      w="100dvw"
      h="100dvh"
      overflow="hidden"
      bg="#18191b"
      color="stone.50"
    >
      <Outlet />
    </Box>
  );
}
