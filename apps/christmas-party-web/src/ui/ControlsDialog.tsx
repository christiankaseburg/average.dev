import { Button } from '@chakra-ui/react';
import { AppDialog } from './AppDialog';
import type { ControlScheme } from '@average.dev/christmas-party-shared';
import { ControlsCheatSheet } from './ControlsCheatSheet';

export interface ControlsDialogProps {
  open: boolean;
  onClose: () => void;
  /** Which controls to show (default: on foot). */
  scheme?: ControlScheme;
}

export function ControlsDialog({ open, onClose, scheme = 'on_foot' }: ControlsDialogProps) {
  return (
    <AppDialog
      open={open}
      onClose={onClose}
      title="🎮 Controls"
      size="lg"
      footer={
        <Button colorPalette="pine" onClick={onClose}>
          Got it
        </Button>
      }
    >
      <ControlsCheatSheet scheme={scheme} />
    </AppDialog>
  );
}
