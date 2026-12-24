import { Button } from '@chakra-ui/react';
import { settingsStore, useSettings } from '../settings/settingsStore';
import { AppDialog } from './AppDialog';
import { GameIcon } from './GameIcon';
import { SettingsPanel } from './SettingsPanel';

export interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
  /** Hide the player-name field (used in-game, where the name cannot change). */
  showName?: boolean;
}

/** Container: binds the settings form to the global settings store. */
export function SettingsDialog({ open, onClose, showName = true }: SettingsDialogProps) {
  const settings = useSettings();
  return (
    <AppDialog
      open={open}
      onClose={onClose}
      title={
        <>
          <GameIcon name="settings" size={22} /> Settings
        </>
      }
      footer={
        <Button colorPalette="pine" onClick={onClose}>
          Done
        </Button>
      }
    >
      <SettingsPanel
        settings={settings}
        showName={showName}
        onChange={(patch) => settingsStore.update(patch)}
      />
    </AppDialog>
  );
}
