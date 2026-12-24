import { CloseButton, Dialog, Portal } from '@chakra-ui/react';
import type { ReactNode } from 'react';
import { getSeasonTheme, resolveActiveSeason, type SeasonId } from '../season/season';
import { useSettings } from '../settings/settingsStore';

export interface AppDialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  /** Hide the close button and block dismissing by clicking outside / Esc. */
  persistent?: boolean;
  role?: 'dialog' | 'alertdialog';
  /** Optional season override; defaults to the live active season setting. */
  season?: SeasonId;
}

/** Thin wrapper over Chakra's Dialog with the app's rounded, seasonally themed styling. */
export function AppDialog({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'md',
  persistent = false,
  role = 'dialog',
  season,
}: AppDialogProps) {
  const settings = useSettings();
  const activeSeason = season ?? resolveActiveSeason(settings.seasonPreview);
  const modal = getSeasonTheme(activeSeason).modal;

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
        <Dialog.Backdrop bg={modal.backdrop} backdropFilter="blur(4px)" />
        <Dialog.Positioner p="3">
          <Dialog.Content
            borderRadius="card"
            bg={modal.surfaceBg}
            borderWidth="2px"
            borderColor={modal.borderColor}
            boxShadow="card"
            overflow="hidden"
            data-season={activeSeason}
          >
            <Dialog.Header
              bgImage={modal.headerGradient}
              color={modal.headerText}
              py="4"
            >
              <Dialog.Title fontSize="2xl" fontWeight="700" display="flex" alignItems="center" gap="2">
                {title}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body py="5">{children}</Dialog.Body>
            {footer ? (
              <Dialog.Footer
                gap="3"
                bg={modal.footerBg}
                borderTopWidth="1px"
                borderColor={modal.borderColor}
                py="3"
              >
                {footer}
              </Dialog.Footer>
            ) : null}
            {persistent ? null : (
              <Dialog.CloseTrigger asChild>
                <CloseButton size="md" color={modal.headerText} aria-label="Close" top="3" right="3" />
              </Dialog.CloseTrigger>
            )}
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
