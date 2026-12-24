import { fireEvent, screen, within } from '@testing-library/react';
import { renderWithChakra } from '../../../test/testUtils';
import { ModePicker } from './ModePicker';

describe('ModePicker', () => {
  it('expands and collapses the Tournament checklist from the selected-games dropdown', () => {
    const onSelect = vi.fn();
    renderWithChakra(
      <ModePicker
        modeKind="tournament"
        singleMinigameId=""
        tournamentMinigameIds={['frosty_tiles', 'candy_cane_dash']}
        isLeader
        onSelect={onSelect}
      />,
    );
    expect(screen.queryByText(/only the party leader/i)).not.toBeInTheDocument();
    const dropdown = screen.getByTestId('mode-picker-dropdown');
    expect(dropdown).toHaveAttribute('aria-expanded', 'false');
    expect(dropdown).toHaveTextContent('Frosty Tiles');
    expect(dropdown).toHaveTextContent('Candy Cane Dash');
    expect(screen.queryByTestId('tournament-game-checklist')).not.toBeInTheDocument();

    // Clicking the selected games bar opens the checklist.
    fireEvent.click(dropdown);
    expect(dropdown).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('tournament-game-checklist')).toBeInTheDocument();
    expect(screen.getByText(/2 selected/)).toBeInTheDocument();

    // Toggling keeps the checklist open so multiple games can be chosen.
    fireEvent.click(screen.getByRole('checkbox', { name: /Sleigh Race/ }));
    expect(onSelect).toHaveBeenLastCalledWith({
      kind: 'tournament',
      minigameIds: ['frosty_tiles', 'candy_cane_dash', 'sleigh_race'],
    });
    expect(screen.getByTestId('tournament-game-checklist')).toBeInTheDocument();

    // Clicking the dropdown bar again collapses it.
    fireEvent.click(dropdown);
    expect(dropdown).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('tournament-game-checklist')).not.toBeInTheDocument();
  });

  it('prevents unchecking the last remaining tournament game when expanded', () => {
    const onSelect = vi.fn();
    renderWithChakra(
      <ModePicker
        modeKind="tournament"
        singleMinigameId=""
        tournamentMinigameIds={['frosty_tiles']}
        isLeader
        onSelect={onSelect}
      />,
    );
    fireEvent.click(screen.getByTestId('mode-picker-dropdown'));
    const onlyBox = screen.getByRole('checkbox', { name: /Frosty Tiles/ });
    expect(onlyBox).toBeDisabled();
    fireEvent.click(onlyBox);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('opens Single Game dropdown from the selected game and collapses after picking', () => {
    const onSelect = vi.fn();
    renderWithChakra(
      <ModePicker
        modeKind="single"
        singleMinigameId="candy_cane_dash"
        tournamentMinigameIds={['frosty_tiles', 'sleigh_race']}
        isLeader
        onSelect={onSelect}
      />,
    );
    const dropdown = screen.getByTestId('mode-picker-dropdown');
    expect(dropdown).toHaveTextContent('Candy Cane Dash');
    expect(screen.queryByTestId('single-game-list')).not.toBeInTheDocument();

    fireEvent.click(dropdown);
    const list = screen.getByTestId('single-game-list');
    expect(within(list).getByRole('button', { name: /Candy Cane Dash/ })).toHaveAttribute('aria-pressed', 'true');

    // Picking a game selects it and collapses the dropdown.
    fireEvent.click(within(list).getByRole('button', { name: /Frosty Tiles/ }));
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'single', minigameId: 'frosty_tiles' });
    expect(dropdown).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('single-game-list')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Tournament/ }));
    expect(onSelect).toHaveBeenLastCalledWith({
      kind: 'tournament',
      minigameIds: ['frosty_tiles', 'sleigh_race'],
    });
  });

  it('is read-only for members while letting them peek at the dropdown', () => {
    const onSelect = vi.fn();
    renderWithChakra(<ModePicker modeKind="tournament" singleMinigameId="" isLeader={false} onSelect={onSelect} />);
    expect(screen.getByText(/Only the party leader can pick the game/i)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Single Game/ })).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(screen.getByRole('tab', { name: /Single Game/ }));
    expect(onSelect).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('mode-picker-dropdown'));
    expect(screen.getByRole('checkbox', { name: /Frosty Tiles/ })).toBeDisabled();
  });
});
