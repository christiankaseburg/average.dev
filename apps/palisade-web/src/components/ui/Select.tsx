import { Box, chakra } from '@chakra-ui/react';
import { useId } from 'react';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps {
  label?: string;
  ariaLabel?: string;
  value: string;
  options: readonly SelectOption[];
  disabled?: boolean;
  id?: string;
  onValueChange: (value: string) => void;
}

/**
 * Branded carved-stone native select menu using appearance: base-select
 * progressive enhancement with graceful OS dropdown fallback.
 */
export function Select({
  label,
  ariaLabel,
  value,
  options,
  disabled = false,
  id,
  onValueChange,
}: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;

  return (
    <Box display="inline-flex" flexDirection="column" gap={1}>
      {label && (
        <chakra.label
          htmlFor={selectId}
          fontSize="xs"
          fontWeight="700"
          letterSpacing="0.08em"
          textTransform="uppercase"
          color="var(--palisade-text-muted)"
        >
          {label}
        </chakra.label>
      )}
      <select
        id={selectId}
        className="palisade-select"
        aria-label={ariaLabel ?? label}
        value={value}
        disabled={disabled}
        onChange={(event) => onValueChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Box>
  );
}
