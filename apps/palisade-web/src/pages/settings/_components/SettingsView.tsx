import { Badge, Box, Button, Heading, Stack, Text } from '@chakra-ui/react';

export interface SettingsViewProps {
  onBack: () => void;
}

export function SettingsView({ onBack }: SettingsViewProps) {
  return (
    <Stack gap={6} maxW="2xl">
      <Stack gap={2}>
        <Heading as="h1" size="2xl" color="stone.50">
          Settings
        </Heading>
        <Text color="stone.200">
          Player preferences and device options will live here.
        </Text>
      </Stack>

      <Box
        role="note"
        aria-label="Settings pending implementation"
        p={{ base: 5, md: 6 }}
        borderRadius="2xl"
        borderWidth="1px"
        borderStyle="dashed"
        borderColor="banner.500"
        bg="rgba(29, 31, 34, 0.78)"
      >
        <Stack gap={3} align="flex-start">
          <Badge bg="banner.500" color="stone.900" px={2.5} py={1} borderRadius="full">
            TODO
          </Badge>
          <Text color="stone.50" fontWeight="600">
            TODO: Settings are not implemented yet.
          </Text>
          <Text color="stone.200" fontSize="sm">
            Planned items include audio volume, graphics quality presets, touch sensitivity, and
            display name defaults.
          </Text>
        </Stack>
      </Box>

      <Box>
        <Button
          variant="outline"
          borderColor="whiteAlpha.300"
          color="stone.50"
          onClick={onBack}
        >
          Back to Menu
        </Button>
      </Box>
    </Stack>
  );
}
