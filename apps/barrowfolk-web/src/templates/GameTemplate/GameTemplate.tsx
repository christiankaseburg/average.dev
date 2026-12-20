import { Box } from '@chakra-ui/react';
import { Outlet } from 'react-router-dom';

export function GameTemplate() {
  return (
    <Box
      w="100vw"
      h="100vh"
      overflow="hidden"
      position="relative"
      bg="linear-gradient(160deg, #0b0e14 0%, #111622 55%, #161b28 100%)"
    >
      <Outlet />
    </Box>
  );
}
