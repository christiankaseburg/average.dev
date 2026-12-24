import { Box, Button, Flex, Text } from '@chakra-ui/react';
import type { PaletteName } from '../theme/palette';

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
}

export interface ChoiceGroupProps<T extends string> {
  label: string;
  value: T;
  options: readonly ChoiceOption<T>[];
  onChange: (value: T) => void;
  selectedPalette?: PaletteName;
}

/** Big, touch-friendly segmented radio group that wraps cleanly on narrow screens. */
export function ChoiceGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  selectedPalette = 'cranberry',
}: ChoiceGroupProps<T>) {
  return (
    <Box>
      <Text fontWeight="600" color="pine.800" mb="2" id={`choice-${label}`}>
        {label}
      </Text>
      <Flex role="radiogroup" aria-labelledby={`choice-${label}`} gap="2" wrap="wrap">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Button
              key={option.value}
              role="radio"
              aria-checked={selected}
              size="sm"
              flex="1 0 auto"
              minW="fit-content"
              px="3.5"
              whiteSpace="nowrap"
              colorPalette={selected ? selectedPalette : 'pine'}
              variant={selected ? 'solid' : 'outline'}
              onClick={() => onChange(option.value)}
            >
              {option.label}
            </Button>
          );
        })}
      </Flex>
    </Box>
  );
}
