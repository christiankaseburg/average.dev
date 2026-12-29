import { Box, Flex, chakra } from '@chakra-ui/react';
import type { ReactNode } from 'react';
import { TabLaurelFrameSvg } from './PalisadeIcons';

export interface PalisadeTabItem<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
}

export interface PalisadeTabsProps<T extends string> {
  items: readonly PalisadeTabItem<T>[];
  activeId: T;
  ariaLabel: string;
  onSelect: (id: T) => void;
}

/**
 * Single-row horizontal tablist styled as carved stone plaques with golden
 * active highlight and non-color-only border indicator.
 */
export function PalisadeTabs<T extends string>({
  items,
  activeId,
  ariaLabel,
  onSelect,
}: PalisadeTabsProps<T>) {
  return (
    <Flex
      role="tablist"
      aria-label={ariaLabel}
      gap={2}
      overflowX="auto"
      pb={1}
      css={{ scrollbarWidth: 'thin' }}
    >
      {items.map((item) => {
        const isActive = item.id === activeId;
        return (
          <chakra.button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            position="relative"
            flexShrink={0}
            display="inline-flex"
            alignItems="center"
            justifyContent="center"
            gap={2}
            minH="44px"
            px={{ base: 4, md: 6 }}
            py={2}
            borderRadius="xl"
            fontFamily="heading"
            fontSize={{ base: 'xs', md: 'sm' }}
            fontWeight="700"
            letterSpacing="0.08em"
            textTransform="uppercase"
            cursor="pointer"
            borderWidth="2px"
            borderColor={
              isActive
                ? 'var(--palisade-gold-top)'
                : 'var(--palisade-panel-border-strong)'
            }
            bg={
              isActive
                ? 'linear-gradient(180deg, var(--palisade-gold-top) 0%, var(--palisade-gold-bottom) 100%)'
                : 'linear-gradient(180deg, var(--palisade-stone-btn-top) 0%, var(--palisade-stone-btn-bottom) 100%)'
            }
            color={
              isActive ? 'var(--palisade-gold-text)' : 'var(--palisade-stone-btn-text)'
            }
            boxShadow={
              isActive
                ? 'var(--palisade-gold-glow), inset 0 0 0 2px rgba(255, 245, 204, 0.45), inset 0 1px 0 rgba(255, 245, 204, 0.78)'
                : '0 3px 8px rgba(0, 0, 0, 0.2), inset 0 0 0 2px var(--palisade-panel-frame-inner), inset 0 1px 0 var(--palisade-panel-highlight)'
            }
            _hover={{
              borderColor: 'var(--palisade-gold-top)',
            }}
            _focusVisible={{
              outlineColor: 'banner.400',
              outlineWidth: '2px',
              outlineOffset: '2px',
            }}
            onClick={() => onSelect(item.id)}
          >
            {isActive && (
              <Box display="inline-flex" aria-hidden="true" mr={-0.5}>
                <TabLaurelFrameSvg side="left" />
              </Box>
            )}
            {item.icon && (
              <Box display="inline-flex" aria-hidden="true">
                {item.icon}
              </Box>
            )}
            <span>{item.label}</span>
            {isActive && (
              <Box display="inline-flex" aria-hidden="true" ml={-0.5}>
                <TabLaurelFrameSvg side="right" />
              </Box>
            )}
          </chakra.button>
        );
      })}
    </Flex>
  );
}
