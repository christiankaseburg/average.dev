import { Button, Field, Input, Text } from '@chakra-ui/react';
import { MAX_NAME_LENGTH } from '@average.dev/christmas-party-shared';
import { useState, type FormEvent } from 'react';
import { AppDialog } from './AppDialog';

export interface NameDialogProps {
  open: boolean;
  initialName?: string;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}

/** Asks for the player's name the first time it is needed. */
export function NameDialog({ open, initialName = '', onSubmit, onCancel }: NameDialogProps) {
  const [name, setName] = useState<string>(initialName);
  const trimmed = name.trim();

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (trimmed) onSubmit(trimmed);
  };

  return (
    <AppDialog open={open} onClose={onCancel} title="👋 What's your name?" size="sm">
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
          Let&apos;s go! 🎄
        </Button>
      </form>
    </AppDialog>
  );
}
