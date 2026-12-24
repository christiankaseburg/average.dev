import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, screen, within } from '@testing-library/react';
import { renderWithChakra } from '../../../test/testUtils';
import { system } from '../../../theme';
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

  it('shows Frosty Tiles fall speed settings below the selected game and hides for games without settings', () => {
    const onSetGameSetting = vi.fn();
    const { rerender } = renderWithChakra(
      <ModePicker
        modeKind="single"
        singleMinigameId="frosty_tiles"
        gameSettings={{ 'frosty_tiles:dropSpeed': 'normal' }}
        isLeader
        onSelect={vi.fn()}
        onSetGameSetting={onSetGameSetting}
      />,
    );
    const panel = screen.getByTestId('game-settings-panel');
    expect(within(panel).getByText('Tile fall speed')).toBeInTheDocument();
    expect(within(panel).getByRole('radio', { name: 'Normal' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(within(panel).getByRole('radio', { name: 'Fast' }));
    expect(onSetGameSetting).toHaveBeenCalledWith({
      minigameId: 'frosty_tiles',
      key: 'dropSpeed',
      value: 'fast',
    });

    // Games without custom settings keep the card clean.
    rerender(
      <ChakraProvider value={system}>
        <ModePicker
          modeKind="single"
          singleMinigameId="candy_cane_dash"
          gameSettings={{}}
          isLeader
          onSelect={vi.fn()}
          onSetGameSetting={onSetGameSetting}
        />
      </ChakraProvider>,
    );
    expect(screen.queryByTestId('game-settings-panel')).not.toBeInTheDocument();
  });

  it('shows Frosty Tiles settings in Tournament mode only while included, and keeps them read-only for members', () => {
    const onSetGameSetting = vi.fn();
    const { rerender } = renderWithChakra(
      <ModePicker
        modeKind="tournament"
        singleMinigameId=""
        tournamentMinigameIds={['frosty_tiles', 'sleigh_race']}
        gameSettings={{ 'frosty_tiles:dropSpeed': 'chaos' }}
        isLeader={false}
        onSelect={vi.fn()}
        onSetGameSetting={onSetGameSetting}
      />,
    );
    const panel = screen.getByTestId('game-settings-panel');
    expect(within(panel).getByText('Frosty Tiles')).toBeInTheDocument();
    expect(within(panel).getByRole('radio', { name: 'Chaos' })).toHaveAttribute('aria-checked', 'true');
    expect(within(panel).getByRole('radio', { name: 'Slow' })).toBeDisabled();
    fireEvent.click(within(panel).getByRole('radio', { name: 'Slow' }));
    expect(onSetGameSetting).not.toHaveBeenCalled();

    rerender(
      <ChakraProvider value={system}>
        <ModePicker
          modeKind="tournament"
          singleMinigameId=""
          tournamentMinigameIds={['candy_cane_dash', 'sleigh_race']}
          gameSettings={{}}
          isLeader
          onSelect={vi.fn()}
          onSetGameSetting={onSetGameSetting}
        />
      </ChakraProvider>,
    );
    expect(screen.queryByTestId('game-settings-panel')).not.toBeInTheDocument();
  });
});
