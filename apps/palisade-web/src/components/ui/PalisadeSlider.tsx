import { Flex, HStack, Stack, Text, chakra } from '@chakra-ui/react';
import { useId, type CSSProperties, type ReactNode } from 'react';

export interface PalisadeSliderProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  icon?: ReactNode;
  id?: string;
  onValueChange: (value: number) => void;
}

/**
 * Native accessible range slider styled as an engraved gold-fill bar with
 * octagonal bronze knob matching the Palisade Settings design.
 */
export function PalisadeSlider({
  label,
  value,
  min = 0,
  max = 100,
  step = 1,
  unit = '%',
  icon,
  id,
  onValueChange,
}: PalisadeSliderProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  const sliderStyle = {
    '--attr-min': String(min),
    '--attr-max': String(max),
    '--control-value': String(value),
  } as CSSProperties;

  return (
    <Stack gap={1} w="full">
      <Flex justify="space-between" align="center" gap={2}>
        <chakra.label
          htmlFor={inputId}
          fontSize="sm"
          fontWeight="600"
          color="var(--palisade-text)"
        >
          {label}
        </chakra.label>
        <Text
          fontSize="sm"
          fontWeight="700"
          fontVariantNumeric="tabular-nums"
          color="var(--palisade-heading-accent)"
        >
          {value}
          {unit}
        </Text>
      </Flex>
      <HStack gap={2.5} align="center">
        {icon && (
          <Flex
            color="var(--palisade-heading-accent)"
            flexShrink={0}
            w="22px"
            justify="center"
            aria-hidden="true"
          >
            {icon}
          </Flex>
        )}
        <input
          id={inputId}
          type="range"
          className="palisade-slider"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-valuetext={`${value}${unit}`}
          style={sliderStyle}
          onChange={(event) => onValueChange(Number(event.target.value))}
        />
      </HStack>
    </Stack>
  );
}
