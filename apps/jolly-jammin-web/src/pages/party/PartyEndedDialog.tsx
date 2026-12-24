import { Button, Text } from '@chakra-ui/react';
import { AppDialog } from '../../ui/AppDialog';
import { GameIcon } from '../../ui/GameIcon';

export interface PartyEndedDialogProps {
  open: boolean;
  reason: string;
  onHome: () => void;
}

/** Friendly notice shown when we were kicked, the party was disbanded or we got disconnected. */
export function PartyEndedDialog({ open, reason, onHome }: PartyEndedDialogProps) {
  return (
    <AppDialog
      open={open}
      onClose={onHome}
      persistent
      role="alertdialog"
      size="sm"
      title="The party has ended"
      footer={
        <Button colorPalette="cranberry" size="lg" w="full" onClick={onHome}>
          <GameIcon name="home" size={20} />
          Back to home
        </Button>
      }
    >
      <Text fontSize="lg" color="pine.800">
        {reason}
      </Text>
    </AppDialog>
  );
}
