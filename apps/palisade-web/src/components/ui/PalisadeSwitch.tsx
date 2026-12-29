import { Box, Flex, Text, chakra } from '@chakra-ui/react';
import { useId } from 'react';

export interface PalisadeSwitchProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  id?: string;
  onCheckedChange: (checked: boolean) => void;
}

/**
 * Accessible carved stone-and-gold ON/OFF switch backed by a native checkbox
 * with role="switch" and the modern HTML switch attribute.
 */
export function PalisadeSwitch({
  label,
  checked,
  disabled = false,
  id,
  onCheckedChange,
}: PalisadeSwitchProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <chakra.label
      htmlFor={inputId}
      display="flex"
      alignItems="center"
      justifyContent="space-between"
      gap={3}
      w="full"
      minH="44px"
      cursor={disabled ? 'not-allowed' : 'pointer'}
      opacity={disabled ? 0.55 : 1}
      userSelect="none"
    >
      <Text fontSize="sm" fontWeight="600" color="var(--palisade-text)">
        {label}
      </Text>

      <Box position="relative" flexShrink={0}>
        <input
          id={inputId}
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          aria-checked={checked}
          {...({ switch: '' } as Record<string, string>)}
          style={{
            position: 'absolute',
            inset: 0,
            opacity: 0,
            margin: 0,
            cursor: disabled ? 'not-allowed' : 'pointer',
            zIndex: 2,
          }}
          onChange={(event) => onCheckedChange(event.target.checked)}
        />
        <Flex
          aria-hidden="true"
          position="relative"
          align="center"
          w="68px"
          h="32px"
          px={2}
          borderRadius="full"
          borderWidth="2px"
          borderColor={
            checked ? 'var(--palisade-gold-border)' : 'var(--palisade-panel-border)'
          }
          bg={
            checked
              ? 'linear-gradient(180deg, rgba(217, 147, 38, 0.35) 0%, rgba(168, 104, 20, 0.35) 100%)'
              : 'var(--palisade-panel-recessed)'
          }
          boxShadow="inset 0 2px 4px rgba(0,0,0,0.35)"
          transition="border-color 150ms ease, background 150ms ease"
        >
          <Text
            fontSize="10px"
            fontWeight="800"
            letterSpacing="0.08em"
            color={checked ? 'var(--palisade-heading-accent)' : 'var(--palisade-text-muted)'}
            w="full"
            textAlign={checked ? 'left' : 'right'}
          >
            {checked ? 'ON' : 'OFF'}
          </Text>
          <Box
            position="absolute"
            top="2px"
            left="2px"
            w="24px"
            h="24px"
            borderRadius="full"
            borderWidth="1.5px"
            borderColor={
              checked ? 'var(--palisade-gold-border)' : 'var(--palisade-panel-border)'
            }
            bg={
              checked
                ? 'linear-gradient(145deg, #ffe285 0%, #c9831c 100%)'
                : 'linear-gradient(145deg, #98a3b3 0%, #5e6a7a 100%)'
            }
            boxShadow={
              checked
                ? '0 0 10px rgba(242, 190, 84, 0.48), 0 2px 4px rgba(0,0,0,0.35)'
                : '0 2px 4px rgba(0,0,0,0.35)'
            }
            transform={checked ? 'translateX(36px)' : 'translateX(0px)'}
            transition="transform 160ms ease"
          />
        </Flex>
      </Box>
    </chakra.label>
  );
}
