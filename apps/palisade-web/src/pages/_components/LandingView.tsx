import { Box, Button, Heading, SimpleGrid, Stack, Text } from '@chakra-ui/react';
import { Gamepad2, Settings, Wrench } from 'lucide-react';

export interface LandingViewProps {
  onOpenGame: () => void;
  onOpenDevStudio: () => void;
  onOpenSettings: () => void;
}

interface MenuCardItem {
  id: 'game' | 'studio' | 'settings';
  title: string;
  description: string;
  actionLabel: string;
  accent: string;
  onClick: () => void;
}

export function LandingView({
  onOpenGame,
  onOpenDevStudio,
  onOpenSettings,
}: LandingViewProps) {
  const items: MenuCardItem[] = [
    {
      id: 'game',
      title: 'Game',
      description: 'Create a shareable game room or join friends on the UV editor map.',
      actionLabel: 'Enter Lobby',
      accent: 'meadow.500',
      onClick: onOpenGame,
    },
    {
      id: 'studio',
      title: 'Developer Studio',
      description: 'Client-side tools starting with the Blender UV Playground.',
      actionLabel: 'Open Studio',
      accent: 'banner.500',
      onClick: onOpenDevStudio,
    },
    {
      id: 'settings',
      title: 'Settings',
      description: 'Configure display, audio, and controls (coming soon).',
      actionLabel: 'Open Settings',
      accent: 'stone.300',
      onClick: onOpenSettings,
    },
  ];

  const renderIcon = (id: MenuCardItem['id']) => {
    switch (id) {
      case 'game':
        return <Gamepad2 size={26} aria-hidden="true" />;
      case 'studio':
        return <Wrench size={26} aria-hidden="true" />;
      case 'settings':
        return <Settings size={26} aria-hidden="true" />;
    }
  };

  return (
    <Stack gap={{ base: 8, md: 10 }} align="center" w="full">
      <Stack gap={3} textAlign="center" maxW="xl">
        <Text
          fontSize="xs"
          letterSpacing="0.24em"
          textTransform="uppercase"
          color="banner.400"
          fontWeight="600"
        >
          Low-Poly Medieval Survival
        </Text>
        <Heading
          as="h1"
          fontSize="clamp(2.5rem, 1.5rem + 4.5vw, 4.5rem)"
          lineHeight="1.05"
          letterSpacing="0.12em"
          color="stone.50"
        >
          PALISADE
        </Heading>
        <Text color="stone.200" fontSize={{ base: 'md', md: 'lg' }}>
          Choose a mode to begin exploring the realm or inspecting tools locally.
        </Text>
      </Stack>

      <SimpleGrid columns={{ base: 1, md: 3 }} gap={{ base: 4, md: 6 }} w="full">
        {items.map((item) => (
          <Stack
            key={item.id}
            justify="space-between"
            gap={6}
            p={{ base: 5, md: 6 }}
            borderRadius="2xl"
            bg="rgba(29, 31, 34, 0.88)"
            borderWidth="1px"
            borderColor="whiteAlpha.200"
            boxShadow="0 20px 40px -24px rgba(0, 0, 0, 0.7)"
            transitionProperty="transform, border-color"
            transitionDuration="0.18s"
            _hover={{ transform: 'translateY(-3px)', borderColor: item.accent }}
          >
            <Stack gap={3}>
              <Box
                w="48px"
                h="48px"
                borderRadius="xl"
                display="inline-flex"
                alignItems="center"
                justifyContent="center"
                bg="whiteAlpha.100"
                color={item.accent}
              >
                {renderIcon(item.id)}
              </Box>
              <Heading as="h2" size="lg" color="stone.50">
                {item.title}
              </Heading>
              <Text color="stone.200" fontSize="sm" lineHeight="1.55">
                {item.description}
              </Text>
            </Stack>

            <Button
              w="full"
              size="lg"
              bg={item.accent}
              color={item.id === 'game' ? 'white' : 'stone.900'}
              _hover={{ opacity: 0.92 }}
              onClick={item.onClick}
            >
              {item.actionLabel}
            </Button>
          </Stack>
        ))}
      </SimpleGrid>
    </Stack>
  );
}
