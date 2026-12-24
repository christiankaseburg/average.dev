import { Box, Flex, Text } from '@chakra-ui/react';
import { ITEM_IDS, ITEM_REGISTRY, type ItemIconKey, type ItemId } from '@average.dev/goofy-goofer-shared';
import { useEffect, useState } from 'react';
import { GameIcon } from '../../../ui/GameIcon';

const ROLL_INTERVAL_MS = 90;

export function isItemId(value: string): value is ItemId {
  return (ITEM_IDS as readonly string[]).includes(value);
}

/** Icon cycling while the present roulette spins. */
function useRouletteIcon(active: boolean): ItemIconKey {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setIndex((i) => (i + 1) % ITEM_IDS.length), ROLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [active]);
  return ITEM_REGISTRY[ITEM_IDS[index]].iconKey;
}

export interface ItemSlotProps {
  /** '' | ItemId | 'rolling' */
  item: string;
  charges: number;
}

/** The held-present box: slot-machine roulette, then the item with its charge count. */
export function ItemSlot({ item, charges }: ItemSlotProps) {
  const rolling = item === 'rolling';
  const rollIcon = useRouletteIcon(rolling);
  const def = isItemId(item) ? ITEM_REGISTRY[item] : null;
  const label = rolling ? 'Picking a present…' : def ? `${def.name}: ${def.blurb}` : 'No present';
  return (
    <Flex direction="column" align="center" gap="1" data-testid="item-slot" aria-label={label}>
      <Box
        position="relative"
        w={{ base: '64px', md: '84px' }}
        h={{ base: '64px', md: '84px' }}
        borderRadius="2xl"
        bg="rgba(255,255,255,0.92)"
        borderWidth="4px"
        borderColor={def ? 'gold.400' : 'snow.300'}
        boxShadow="card"
        display="flex"
        alignItems="center"
        justifyContent="center"
        opacity={def || rolling ? 1 : 0.7}
      >
        <GameIcon name={rolling ? rollIcon : def ? def.iconKey : 'gift'} size={42} />
        {def && charges > 1 ? (
          <Box
            position="absolute"
            right="-6px"
            bottom="-6px"
            bg="cranberry.600"
            color="white"
            borderRadius="full"
            px="2"
            fontSize="sm"
            fontWeight="800"
          >
            ×{charges}
          </Box>
        ) : null}
        <Box
          position="absolute"
          left="-6px"
          top="-6px"
          bg="pine.700"
          color="white"
          borderRadius="md"
          px="1.5"
          fontSize="xs"
          fontWeight="800"
          display={{ base: 'none', md: 'block' }}
        >
          E
        </Box>
      </Box>
      {def ? (
        <Text fontSize="xs" fontWeight="700" color="pine.900" bg="rgba(255,255,255,0.85)" borderRadius="full" px="2">
          {def.name}
        </Text>
      ) : null}
    </Flex>
  );
}
