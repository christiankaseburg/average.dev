import { Box } from '@chakra-ui/react';
import { Outlet } from 'react-router-dom';

export function GameTemplate() {
  return (
    <Box
      w="100vw"
      h="100vh"
      overflow="hidden"
      position="relative"
      bg="#ffe0ab"
    >
      <Outlet />
    </Box>
  );
}
