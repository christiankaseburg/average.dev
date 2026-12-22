import { fireEvent, screen } from '@testing-library/react';
import { renderWithChakra } from '../../../test/testUtils';
import { ModePicker } from './ModePicker';

describe('ModePicker', () => {
  it('lets the leader pick tournament or a single minigame', () => {
    const onSelect = vi.fn();
    renderWithChakra(<ModePicker modeKind="tournament" singleMinigameId="" isLeader onSelect={onSelect} />);
    expect(screen.queryByText(/only the party leader/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Frosty Tiles/ }));
    expect(onSelect).toHaveBeenCalledWith({ kind: 'single', minigameId: 'frosty_tiles' });
    fireEvent.click(screen.getByRole('button', { name: /Candy Cane Dash/ }));
    expect(onSelect).toHaveBeenCalledWith({ kind: 'single', minigameId: 'candy_cane_dash' });
    fireEvent.click(screen.getByRole('button', { name: /Tournament/ }));
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'tournament' });
  });

  it('marks the selected mode', () => {
    renderWithChakra(
      <ModePicker modeKind="single" singleMinigameId="candy_cane_dash" isLeader onSelect={() => undefined} />,
    );
    expect(screen.getByRole('button', { name: /Candy Cane Dash/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Tournament/ })).toHaveAttribute('aria-pressed', 'false');
  });

  it('is read-only for members and shows a hint', () => {
    const onSelect = vi.fn();
    renderWithChakra(<ModePicker modeKind="tournament" singleMinigameId="" isLeader={false} onSelect={onSelect} />);
    expect(screen.getByText(/Only the party leader can pick the game/i)).toBeInTheDocument();
    const card = screen.getByRole('button', { name: /Frosty Tiles/ });
    expect(card).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(card);
    expect(onSelect).not.toHaveBeenCalled();
  });
});
