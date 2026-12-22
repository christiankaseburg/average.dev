import { Button } from '@chakra-ui/react';
import { AppDialog } from './AppDialog';
import { ControlsCheatSheet } from './ControlsCheatSheet';

export interface ControlsDialogProps {
  open: boolean;
  onClose: () => void;
}

export function ControlsDialog({ open, onClose }: ControlsDialogProps) {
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
      <ControlsCheatSheet />
    </AppDialog>
  );
}
