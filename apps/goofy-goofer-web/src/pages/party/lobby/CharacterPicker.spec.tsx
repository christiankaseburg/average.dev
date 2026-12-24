import { fireEvent, screen, waitFor } from '@testing-library/react';
import { makePlayer, renderWithChakra } from '../../../test/testUtils';
import { CharacterPicker, getCharacterCardState } from './CharacterPicker';

const players = [
  makePlayer({ sessionId: 'me', name: 'Me', characterId: 'santa' }),
  makePlayer({ sessionId: 'bob', name: 'Bob', characterId: 'snowman' }),
];

describe('CharacterPicker', () => {
  it('computes card states', () => {
    expect(getCharacterCardState('santa', players, 'me').state).toBe('own');
    expect(getCharacterCardState('snowman', players, 'me').state).toBe('taken');
    expect(getCharacterCardState('grumpy', players, 'me').state).toBe('available');
  });

  it('shows the active character with own state and lets the user cycle prev / next', async () => {
    const onSelect = vi.fn();
    renderWithChakra(<CharacterPicker players={players} selfSessionId="me" onSelect={onSelect} />);
    expect(screen.getByRole('heading', { name: 'Character' })).toBeInTheDocument();
    // Starts on self's selected character (Santa, index 2 -> 3 / 5).
    expect(screen.getByText('3 / 5')).toBeInTheDocument();
    expect(screen.getByText('Santa')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Selected/ })).toHaveAttribute('aria-pressed', 'true');

    // Clicking Next advances to The Grinch (available).
    fireEvent.click(screen.getByRole('button', { name: 'Next character' }));
    expect(screen.getByText('4 / 5')).toBeInTheDocument();
    expect(await screen.findByText('The Grinch')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Pick The Grinch' }));
    expect(onSelect).toHaveBeenCalledWith('grumpy');

    // Clicking Prev twice lands on Frosty Pal (taken by Bob).
    fireEvent.click(screen.getByRole('button', { name: 'Previous character' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous character' }));
    expect(screen.getByText('2 / 5')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Taken by Bob')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Unavailable' })).toBeDisabled();
  });

  it('wraps around from first character to last character', async () => {
    renderWithChakra(<CharacterPicker players={[]} selfSessionId="me" onSelect={() => undefined} />);
    expect(screen.getByText('1 / 5')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Previous character' }));
    expect(screen.getByText('5 / 5')).toBeInTheDocument();
    expect(await screen.findByText('The Scrooge')).toBeInTheDocument();
  });
});
