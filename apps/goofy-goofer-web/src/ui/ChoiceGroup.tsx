import { Box, Button, Flex, Text } from '@chakra-ui/react';
import type { PaletteName } from '../theme/palette';

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

export interface ChoiceGroupProps<T extends string> {
  label: string;
  value: T;
  options: readonly ChoiceOption<T>[];
  onChange: (value: T) => void;
  selectedPalette?: PaletteName;
  disabled?: boolean;
  /** Optional helper text shown beside the label (e.g. description of the active option). */
  selectedHint?: string;
}

/** Big, touch-friendly segmented radio group that wraps cleanly on narrow screens. */
export function ChoiceGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  selectedPalette = 'cranberry',
  disabled = false,
  selectedHint,
}: ChoiceGroupProps<T>) {
  return (
    <Box>
      <Flex align="baseline" justify="space-between" gap="2" mb="2" wrap="wrap">
        <Text fontWeight="600" color="pine.800" fontSize="sm" id={`choice-${label}`}>
          {label}
        </Text>
        {selectedHint ? (
          <Text fontSize="xs" color="text.muted" fontWeight="500">
            {selectedHint}
          </Text>
        ) : null}
      </Flex>
      <Flex role="radiogroup" aria-labelledby={`choice-${label}`} gap="2" wrap="wrap">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Button
              key={option.value}
              role="radio"
              aria-checked={selected}
              disabled={disabled}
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
