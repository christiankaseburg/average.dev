import { Button as ChakraButton, type ButtonProps as ChakraButtonProps } from '@chakra-ui/react';
import type { Ref } from 'react';

export type ButtonVariant =
  | 'gold'
  | 'stone'
  | 'emerald'
  | 'crimson'
  | 'timber'
  | 'ghost';

export interface ButtonProps extends Omit<ChakraButtonProps, 'variant'> {
  ref?: Ref<HTMLButtonElement>;
  variant?: ButtonVariant;
}

function getButtonVariantStyles(variant: ButtonVariant) {
  switch (variant) {
    case 'gold':
      return {
        bg: 'linear-gradient(180deg, var(--palisade-gold-top) 0%, var(--palisade-gold-bottom) 100%)',
        color: 'var(--palisade-gold-text)',
        borderWidth: '2px',
        borderColor: 'var(--palisade-gold-border)',
        boxShadow:
          '0 4px 0 rgba(92, 54, 7, 0.55), var(--palisade-gold-glow), inset 0 1px 0 rgba(255, 245, 204, 0.72)',
        _hover: {
          filter: 'brightness(1.06)',
          boxShadow:
            '0 5px 0 rgba(92, 54, 7, 0.6), 0 0 22px rgba(242, 190, 84, 0.55), inset 0 1px 0 rgba(255, 245, 204, 0.85)',
        },
        _disabled: {
          opacity: 0.78,
          filter: 'saturate(0.45)',
          cursor: 'not-allowed',
          boxShadow: '0 2px 0 rgba(70, 50, 18, 0.45)',
        },
        _active: {
          transform: 'translateY(2px)',
          boxShadow: '0 2px 0 rgba(92, 54, 7, 0.55), inset 0 1px 0 rgba(255, 245, 204, 0.6)',
        },
      };
    case 'emerald':
      return {
        bg: 'linear-gradient(180deg, var(--palisade-emerald-top) 0%, var(--palisade-emerald-bottom) 100%)',
        color: '#f7fbf6',
        borderWidth: '2px',
        borderColor: 'var(--palisade-emerald-border)',
        boxShadow:
          '0 3px 0 rgba(20, 56, 28, 0.55), inset 0 1px 0 rgba(200, 245, 204, 0.45)',
        _hover: { filter: 'brightness(1.06)' },
        _active: { transform: 'translateY(2px)' },
      };
    case 'crimson':
      return {
        bg: 'linear-gradient(180deg, var(--palisade-crimson-top) 0%, var(--palisade-crimson-bottom) 100%)',
        color: '#fff5f3',
        borderWidth: '2px',
        borderColor: 'var(--palisade-crimson-border)',
        boxShadow:
          '0 3px 0 rgba(78, 19, 14, 0.55), inset 0 1px 0 rgba(255, 204, 199, 0.4)',
        _hover: { filter: 'brightness(1.06)' },
        _active: { transform: 'translateY(2px)' },
      };
    case 'timber':
      return {
        bg: 'linear-gradient(180deg, var(--palisade-timber-top) 0%, var(--palisade-timber-bottom) 100%)',
        color: '#f8f1e4',
        borderWidth: '2px',
        borderColor: 'var(--palisade-timber-border)',
        boxShadow:
          '0 3px 0 rgba(35, 20, 8, 0.55), inset 0 1px 0 rgba(255, 224, 178, 0.25)',
        _hover: { filter: 'brightness(1.08)' },
        _active: { transform: 'translateY(2px)' },
      };
    case 'ghost':
      return {
        bg: 'transparent',
        color: 'var(--palisade-text)',
        borderWidth: '1px',
        borderColor: 'transparent',
        _hover: {
          bg: 'var(--palisade-row-hover)',
          borderColor: 'var(--palisade-panel-border)',
        },
      };
    case 'stone':
    default:
      return {
        bg: 'linear-gradient(180deg, var(--palisade-stone-btn-top) 0%, var(--palisade-stone-btn-bottom) 100%)',
        color: 'var(--palisade-stone-btn-text)',
        borderWidth: '2px',
        borderColor: 'var(--palisade-stone-btn-border)',
        boxShadow:
          '0 3px 0 rgba(0, 0, 0, 0.24), inset 0 1px 0 var(--palisade-panel-highlight)',
        _hover: {
          borderColor: 'var(--palisade-gold-top)',
          filter: 'brightness(1.04)',
        },
        _active: {
          transform: 'translateY(2px)',
          boxShadow: '0 1px 0 rgba(0, 0, 0, 0.24)',
        },
      };
  }
}

/**
 * Beveled chiseled stone / burnished bronze button primitive shared across Palisade.
 */
export function Button({
  ref,
  variant = 'stone',
  fontFamily = 'heading',
  letterSpacing = '0.06em',
  textTransform = 'uppercase',
  fontWeight = '700',
  borderRadius = 'lg',
  ...rest
}: ButtonProps) {
  return (
    <ChakraButton
      ref={ref}
      fontFamily={fontFamily}
      letterSpacing={letterSpacing}
      textTransform={textTransform}
      fontWeight={fontWeight}
      borderRadius={borderRadius}
      {...getButtonVariantStyles(variant)}
      {...rest}
    />
  );
}
