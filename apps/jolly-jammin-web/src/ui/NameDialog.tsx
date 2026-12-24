import { Button, Field, Input, Text } from '@chakra-ui/react';
import { MAX_NAME_LENGTH } from '@average.dev/jolly-jammin-shared';
import { useState, type FormEvent } from 'react';
import { resolveActiveSeason, type SeasonId } from '../season/season';
import { useSettings } from '../settings/settingsStore';
import { AppDialog } from './AppDialog';
import { GameIcon } from './GameIcon';

export interface NameDialogProps {
  open: boolean;
  initialName?: string;
  season?: SeasonId;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}

/** Asks for the player's name the first time it is needed. */
export function NameDialog({ open, initialName = '', season, onSubmit, onCancel }: NameDialogProps) {
  const settings = useSettings();
  const activeSeason = season ?? resolveActiveSeason(settings.seasonPreview);
  const [name, setName] = useState<string>(initialName);
  const trimmed = name.trim();

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (trimmed) onSubmit(trimmed);
  };

  return (
    <AppDialog
      open={open}
      onClose={onCancel}
      season={activeSeason}
      title={
        <>
          <GameIcon name="season_emblem" season={activeSeason} size={22} /> What&apos;s your name?
        </>
      }
      size="sm"
    >
      <form onSubmit={submit}>
        <Field.Root>
          <Text color="pine.800" mb="3">
            Your friends will see this in the party.
          </Text>
          <Input
            autoFocus
            value={name}
            maxLength={MAX_NAME_LENGTH}
            placeholder="Your name"
            aria-label="Player name"
            size="lg"
            borderRadius="full"
            bg="white"
            onChange={(event) => setName(event.target.value)}
          />
        </Field.Root>
        <Button type="submit" colorPalette="cranberry" size="lg" w="full" mt="5" disabled={!trimmed}>
          Let&apos;s go!
          <GameIcon name="rocket" size={20} />
        </Button>
      </form>
    </AppDialog>
  );
}
