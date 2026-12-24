import { Button } from '@chakra-ui/react';
import type { ControlScheme } from '@average.dev/jolly-jammin-shared';
import { AppDialog } from './AppDialog';
import { ControlsCheatSheet } from './ControlsCheatSheet';
import { GameIcon } from './GameIcon';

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
      title={
        <>
          <GameIcon name="controls" size={22} /> Controls
        </>
      }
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
