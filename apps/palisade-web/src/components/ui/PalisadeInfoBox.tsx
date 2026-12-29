import { Box, Portal, Tooltip } from '@chakra-ui/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface PalisadeInfoBoxProps {
  content: ReactNode;
  children: ReactNode;
  enabled?: boolean;
  triggerOnClick?: boolean;
  placement?: 'top' | 'bottom' | 'left' | 'right';
}

/**
 * Themed info tooltip built on Chakra UI v3 Tooltip. Opens on hover and focus.
 * When `triggerOnClick` is true (default), also pins open on click via a
 * click-catcher overlay so tooltips work over disabled buttons. Set
 * `triggerOnClick={false}` when wrapping enabled interactive buttons so clicks
 * pass directly to the child control.
 */
export function PalisadeInfoBox({
  content,
  children,
  enabled = true,
  triggerOnClick = true,
  placement = 'top',
}: PalisadeInfoBoxProps) {
  const [open, setOpen] = useState(false);
  const pinnedByClickRef = useRef(false);
  const wrapperRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!enabled && open) {
      pinnedByClickRef.current = false;
      setOpen(false);
    }
  }, [enabled, open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleOutsideClick = (event: MouseEvent): void => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        pinnedByClickRef.current = false;
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        pinnedByClickRef.current = false;
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  if (!enabled) {
    return children;
  }

  return (
    <Tooltip.Root
      open={open}
      openDelay={0}
      closeDelay={0}
      closeOnClick={false}
      closeOnPointerDown={false}
      positioning={{ placement, gutter: 10 }}
    >
      <Tooltip.Trigger asChild>
        <Box
          ref={wrapperRef}
          as="span"
          position="relative"
          display="inline-flex"
          alignItems="stretch"
          tabIndex={triggerOnClick ? 0 : undefined}
          cursor={triggerOnClick ? 'help' : undefined}
          borderRadius="lg"
          _focusVisible={
            triggerOnClick
              ? {
                  outlineColor: 'banner.400',
                  outlineWidth: '2px',
                  outlineOffset: '2px',
                }
              : undefined
          }
          onMouseEnter={() => setOpen(true)}
          onMouseLeave={() => {
            if (!pinnedByClickRef.current) {
              setOpen(false);
            }
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            if (!pinnedByClickRef.current) {
              setOpen(false);
            }
          }}
          onClick={(event) => {
            if (!triggerOnClick) {
              pinnedByClickRef.current = false;
              setOpen(false);
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            const nextOpen = !pinnedByClickRef.current;
            pinnedByClickRef.current = nextOpen;
            setOpen(nextOpen);
          }}
        >
          {children}
          {/* Ensures clicks hit the wrapper even when the wrapped button is disabled */}
          {triggerOnClick && (
            <Box aria-hidden="true" position="absolute" inset={0} zIndex={1} />
          )}
        </Box>
      </Tooltip.Trigger>
      <Portal>
        <Tooltip.Positioner zIndex={120}>
          <Tooltip.Content
            role="tooltip"
            bg="var(--palisade-panel-bg-strong)"
            color="var(--palisade-text)"
            borderWidth="2px"
            borderColor="var(--palisade-gold-bottom)"
            borderRadius="lg"
            px={3.5}
            py={2}
            fontSize="xs"
            fontWeight="700"
            letterSpacing="0.02em"
            maxW="260px"
            textAlign="center"
            boxShadow="0 12px 28px rgba(0, 0, 0, 0.48), 0 0 12px rgba(242, 190, 84, 0.22)"
            css={{
              '--tooltip-bg': 'var(--palisade-panel-bg-strong)',
            }}
          >
            <Tooltip.Arrow>
              <Tooltip.ArrowTip
                borderTopWidth="2px"
                borderLeftWidth="2px"
                borderColor="var(--palisade-gold-bottom)"
              />
            </Tooltip.Arrow>
            {content}
          </Tooltip.Content>
        </Tooltip.Positioner>
      </Portal>
    </Tooltip.Root>
  );
}
