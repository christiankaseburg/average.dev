import { PalisadeButton } from '../../../components/ui';

export interface JoinGameButtonProps {
  label?: string;
  disabled?: boolean;
  onJoin: () => void;
}

/**
 * Reusable engraved gold Join Game action button shared by Find Games rows
 * and friends list entries.
 */
export function JoinGameButton({
  label = 'Join',
  disabled = false,
  onJoin,
}: JoinGameButtonProps) {
  return (
    <PalisadeButton
      type="button"
      size="sm"
      variant="gold"
      minH="36px"
      minW="78px"
      px={4}
      fontSize="xs"
      disabled={disabled}
      onClick={onJoin}
    >
      {label}
    </PalisadeButton>
  );
}
