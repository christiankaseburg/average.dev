import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../theme/system';
import { CombatWeaponBar } from './CombatWeaponBar';

describe('CombatWeaponBar', () => {
  it('renders Fist, Sword, and Bow slots and handles clicks and 1/2/3 hotkeys', () => {
    const onSelectStyle = vi.fn();

    render(
      <ChakraProvider value={system}>
        <CombatWeaponBar activeStyle="unarmed" onSelectStyle={onSelectStyle} />
      </ChakraProvider>
    );

    expect(screen.getByRole('button', { name: 'Fist [1]' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByText('Quick Select: [1] Fist · [2] Sword · [3] Bow')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sword [2]' }));
    expect(onSelectStyle).toHaveBeenCalledWith('sword');

    fireEvent.keyDown(window, { key: '3' });
    expect(onSelectStyle).toHaveBeenCalledWith('bow');

    fireEvent.keyDown(window, { key: '1' });
    expect(onSelectStyle).toHaveBeenCalledWith('unarmed');
  });

  it('ignores hotkeys while disabled or focused inside an input element', () => {
    const onSelectStyle = vi.fn();
    const { rerender } = render(
      <ChakraProvider value={system}>
        <div>
          <input aria-label="chat" />
          <CombatWeaponBar activeStyle="sword" onSelectStyle={onSelectStyle} />
        </div>
      </ChakraProvider>
    );

    fireEvent.keyDown(screen.getByLabelText('chat'), { key: '3' });
    expect(onSelectStyle).not.toHaveBeenCalled();

    rerender(
      <ChakraProvider value={system}>
        <CombatWeaponBar
          activeStyle="sword"
          disabled={true}
          onSelectStyle={onSelectStyle}
        />
      </ChakraProvider>
    );
    fireEvent.keyDown(window, { key: '1' });
    expect(onSelectStyle).not.toHaveBeenCalled();
  });
});
