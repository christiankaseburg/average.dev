import { Box, Flex, Heading, Kbd, SimpleGrid, Stack, Text } from '@chakra-ui/react';
import type { ControlScheme } from '@average.dev/goofy-goofer-shared';
import type { ReactNode } from 'react';
import { GameIcon, type GameIconName } from './GameIcon';

interface ControlRow {
  action: string;
  keys: ReactNode;
}

const DESKTOP_ROWS: readonly ControlRow[] = [
  {
    action: 'Move',
    keys: (
      <>
        <Kbd>W</Kbd> <Kbd>A</Kbd> <Kbd>S</Kbd> <Kbd>D</Kbd> or arrows
      </>
    ),
  },
  { action: 'Jump', keys: <Kbd>Space</Kbd> },
  {
    action: 'Push',
    keys: (
      <>
        <Kbd>Shift</Kbd> or <Kbd>J</Kbd>
      </>
    ),
  },
  { action: 'Pause', keys: <Kbd>Esc</Kbd> },
];

const MOBILE_ROWS: readonly ControlRow[] = [
  { action: 'Move', keys: 'Drag the left joystick' },
  { action: 'Jump', keys: 'Tap the green Jump button' },
  { action: 'Push', keys: 'Tap the red Push button' },
  { action: 'Pause', keys: 'Tap Pause at the top' },
];

function ControlColumn({
  icon,
  title,
  rows,
}: {
  icon: GameIconName;
  title: string;
  rows: readonly ControlRow[];
}) {
  return (
    <Box bg="white" borderRadius="xl" p="4" borderWidth="2px" borderColor="snow.300">
      <Heading size="md" mb="3" color="cranberry.600" display="flex" alignItems="center" gap="2">
        <GameIcon name={icon} size={20} />
        {title}
      </Heading>
      <Stack gap="2">
        {rows.map((row) => (
          <Flex key={row.action} justify="space-between" gap="3" align="center">
            <Text fontWeight="600" color="pine.800">
              {row.action}
            </Text>
            <Text color="text.muted" textAlign="right">
              {row.keys}
            </Text>
          </Flex>
        ))}
      </Stack>
    </Box>
  );
}

const SLEIGH_DESKTOP_ROWS: readonly ControlRow[] = [
  {
    action: 'Go / Brake',
    keys: (
      <>
        <Kbd>W</Kbd> / <Kbd>S</Kbd> or Up / Down
      </>
    ),
  },
  {
    action: 'Steer',
    keys: (
      <>
        <Kbd>A</Kbd> <Kbd>D</Kbd> or Left / Right
      </>
    ),
  },
  { action: 'Drift (hold in a turn)', keys: <Kbd>Space</Kbd> },
  { action: 'Use present', keys: <Kbd>E</Kbd> },
  { action: 'Pause', keys: <Kbd>Esc</Kbd> },
];

const SLEIGH_MOBILE_ROWS: readonly ControlRow[] = [
  { action: 'Steer', keys: 'Drag the left joystick' },
  { action: 'Go', keys: 'Hold the green Go! button' },
  { action: 'Drift', keys: 'Hold the red Drift button in a turn' },
  { action: 'Use present', keys: 'Tap the red Item button' },
  { action: 'Pause', keys: 'Tap Pause at the top' },
];

const DOWNHILL_DESKTOP_ROWS: readonly ControlRow[] = [
  {
    action: 'Tuck / Brake',
    keys: (
      <>
        <Kbd>W</Kbd> / <Kbd>S</Kbd> or Up / Down
      </>
    ),
  },
  {
    action: 'Steer',
    keys: (
      <>
        <Kbd>A</Kbd> <Kbd>D</Kbd> or Left / Right
      </>
    ),
  },
  { action: 'Jump / Hop', keys: <Kbd>Space</Kbd> },
  { action: 'Use power-up', keys: <Kbd>E</Kbd> },
  { action: 'Pause', keys: <Kbd>Esc</Kbd> },
];

const DOWNHILL_MOBILE_ROWS: readonly ControlRow[] = [
  { action: 'Steer', keys: 'Drag the left joystick' },
  { action: 'Jump', keys: 'Tap the green Jump button' },
  { action: 'Tuck faster', keys: 'Hold the green Tuck button' },
  { action: 'Use power-up', keys: 'Tap the red Item button' },
  { action: 'Pause', keys: 'Tap Pause at the top' },
];

const FEAST_DESKTOP_ROWS: readonly ControlRow[] = [
  {
    action: 'Move',
    keys: (
      <>
        <Kbd>W</Kbd> <Kbd>A</Kbd> <Kbd>S</Kbd> <Kbd>D</Kbd> or arrows
      </>
    ),
  },
  { action: 'Jump', keys: <Kbd>Space</Kbd> },
  {
    action: 'Sugar Dash',
    keys: (
      <>
        <Kbd>Shift</Kbd>, <Kbd>J</Kbd>, or <Kbd>E</Kbd>
      </>
    ),
  },
  { action: 'Pause', keys: <Kbd>Esc</Kbd> },
];

const FEAST_MOBILE_ROWS: readonly ControlRow[] = [
  { action: 'Move', keys: 'Drag the left joystick' },
  { action: 'Jump', keys: 'Tap the green Jump button' },
  { action: 'Sugar Dash', keys: 'Tap the red Dash button' },
  { action: 'Pause', keys: 'Tap Pause at the top' },
];

export function ControlsCheatSheet({ scheme = 'on_foot' }: { scheme?: ControlScheme }) {
  const desktop =
    scheme === 'downhill_sleigh'
      ? DOWNHILL_DESKTOP_ROWS
      : scheme === 'sleigh'
        ? SLEIGH_DESKTOP_ROWS
        : scheme === 'feast_square'
          ? FEAST_DESKTOP_ROWS
          : DESKTOP_ROWS;
  const mobile =
    scheme === 'downhill_sleigh'
      ? DOWNHILL_MOBILE_ROWS
      : scheme === 'sleigh'
        ? SLEIGH_MOBILE_ROWS
        : scheme === 'feast_square'
          ? FEAST_MOBILE_ROWS
          : MOBILE_ROWS;
  return (
    <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">
      <ControlColumn icon="desktop" title="Desktop" rows={desktop} />
      <ControlColumn icon="mobile" title="Mobile" rows={mobile} />
    </SimpleGrid>
  );
}
