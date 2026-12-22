import { CloseButton, Dialog, Portal } from '@chakra-ui/react';
import type { ReactNode } from 'react';

export interface AppDialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  /** Hide the ✕ button and block dismissing by clicking outside / Esc. */
  persistent?: boolean;
  role?: 'dialog' | 'alertdialog';
}

/** Thin wrapper over Chakra's Dialog with the app's rounded, festive styling. */
export function AppDialog({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'md',
  persistent = false,
  role = 'dialog',
}: AppDialogProps) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(details) => {
        if (!details.open) onClose();
      }}
      placement="center"
      size={size}
      role={role}
      lazyMount
      unmountOnExit
      closeOnInteractOutside={!persistent}
      closeOnEscape={!persistent}
      scrollBehavior="inside"
    >
      <Portal>
        <Dialog.Backdrop bg="rgba(15, 51, 32, 0.45)" backdropFilter="blur(4px)" />
        <Dialog.Positioner p="3">
          <Dialog.Content borderRadius="card" bg="snow.50" boxShadow="card" overflow="hidden">
            <Dialog.Header
              bgGradient="to-r"
              gradientFrom="cranberry.500"
              gradientTo="cranberry.600"
              color="white"
              py="4"
            >
              <Dialog.Title fontSize="2xl" fontWeight="700">
                {title}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body py="5">{children}</Dialog.Body>
            {footer ? <Dialog.Footer gap="3">{footer}</Dialog.Footer> : null}
            {persistent ? null : (
              <Dialog.CloseTrigger asChild>
                <CloseButton size="md" color="white" aria-label="Close" top="3" right="3" />
              </Dialog.CloseTrigger>
            )}
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
