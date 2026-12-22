import { fireEvent, screen } from '@testing-library/react';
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

  it('renders all four characters with taken / own / available states', () => {
    renderWithChakra(<CharacterPicker players={players} selfSessionId="me" onSelect={() => undefined} />);
    expect(screen.getAllByRole('button')).toHaveLength(4);
    const taken = screen.getByRole('button', { name: /Frosty Pal, taken by Bob/i });
    expect(taken).toBeDisabled();
    expect(screen.getByText('Taken by Bob')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Santa' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Ginger' })).toBeEnabled();
  });

  it('selects an available character on click', () => {
    const onSelect = vi.fn();
    renderWithChakra(<CharacterPicker players={players} selfSessionId="me" onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: 'The Grinch' }));
    expect(onSelect).toHaveBeenCalledWith('grumpy');
  });

  it('ignores clicks on taken and own characters', () => {
    const onSelect = vi.fn();
    renderWithChakra(<CharacterPicker players={players} selfSessionId="me" onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: /taken by Bob/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Santa' }));
    expect(onSelect).not.toHaveBeenCalled();
  });
});
