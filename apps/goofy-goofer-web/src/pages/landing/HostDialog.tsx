import { Button, Field, Input } from '@chakra-ui/react';
import { MAX_LOBBY_NAME_LENGTH } from '@average.dev/goofy-goofer-shared';
import { useState, type FormEvent } from 'react';
import type { SeasonId } from '../../season/season';
import { resolveActiveSeason } from '../../season/season';
import { useSettings } from '../../settings/settingsStore';
import { AppDialog } from '../../ui/AppDialog';
import { GameIcon } from '../../ui/GameIcon';

export function defaultLobbyName(playerName: string): string {
  const name = playerName.trim() || 'Goofy';
  return `${name}'s Party`.slice(0, MAX_LOBBY_NAME_LENGTH);
}

export interface HostDialogProps {
  open: boolean;
  playerName: string;
  busy?: boolean;
  season?: SeasonId;
  onSubmit: (lobbyName: string) => void;
  onCancel: () => void;
}

function HostForm({
  playerName,
  busy,
  onSubmit,
}: Pick<HostDialogProps, 'playerName' | 'busy' | 'onSubmit'>) {
  const [lobbyName, setLobbyName] = useState<string>(() => defaultLobbyName(playerName));

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    onSubmit(lobbyName.trim() || defaultLobbyName(playerName));
  };

  return (
    <form onSubmit={submit}>
      <Field.Root>
        <Field.Label fontWeight="600" color="pine.800">
          Party name
        </Field.Label>
        <Input
          value={lobbyName}
          maxLength={MAX_LOBBY_NAME_LENGTH}
          size="lg"
          borderRadius="full"
          bg="white"
          onChange={(event) => setLobbyName(event.target.value)}
        />
      </Field.Root>
      <Button type="submit" colorPalette="cranberry" size="lg" w="full" mt="5" loading={busy}>
        <GameIcon name="rocket" size={20} />
        Start the party
      </Button>
    </form>
  );
}

export function HostDialog({ open, playerName, busy, season, onSubmit, onCancel }: HostDialogProps) {
  const settings = useSettings();
  const activeSeason = season ?? resolveActiveSeason(settings.seasonPreview);
  return (
    <AppDialog
      open={open}
      onClose={onCancel}
      season={activeSeason}
      title={
        <>
          <GameIcon name="season_emblem" season={activeSeason} size={22} /> Host a party
        </>
      }
      size="sm"
    >
      <HostForm playerName={playerName} busy={busy} onSubmit={onSubmit} />
    </AppDialog>
  );
}
