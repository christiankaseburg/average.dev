import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../theme/system';
import { CombatWeaponBar } from './CombatWeaponBar';

describe('CombatWeaponBar', () => {
  it('renders Fist, Sword, Bow, and Fire Bow slots and handles clicks and 1-4 hotkeys', () => {
    const onSelectWeapon = vi.fn();

    render(
      <ChakraProvider value={system}>
        <CombatWeaponBar activeWeaponId="weapon_unarmed" onSelectWeapon={onSelectWeapon} />
      </ChakraProvider>
    );

    expect(screen.getByRole('button', { name: 'Fist [1]' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(
      screen.getByText('Quick Select: [1] Fist · [2] Sword · [3] Bow · [4] Fire Bow')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sword [2]' }));
    expect(onSelectWeapon).toHaveBeenCalledWith('weapon_sword_iron');

    fireEvent.keyDown(window, { key: '3' });
    expect(onSelectWeapon).toHaveBeenCalledWith('weapon_bow_wood');

    fireEvent.keyDown(window, { key: '4' });
    expect(onSelectWeapon).toHaveBeenCalledWith('weapon_bow_fire');

    fireEvent.keyDown(window, { key: '1' });
    expect(onSelectWeapon).toHaveBeenCalledWith('weapon_unarmed');
  });

  it('ignores hotkeys while disabled or focused inside an input element', () => {
    const onSelectWeapon = vi.fn();
    const { rerender } = render(
      <ChakraProvider value={system}>
        <div>
          <input aria-label="chat" />
          <CombatWeaponBar
            activeWeaponId="weapon_sword_iron"
            onSelectWeapon={onSelectWeapon}
          />
        </div>
      </ChakraProvider>
    );

    fireEvent.keyDown(screen.getByLabelText('chat'), { key: '3' });
    expect(onSelectWeapon).not.toHaveBeenCalled();

    rerender(
      <ChakraProvider value={system}>
        <CombatWeaponBar
          activeWeaponId="weapon_sword_iron"
          disabled={true}
          onSelectWeapon={onSelectWeapon}
        />
      </ChakraProvider>
    );
    fireEvent.keyDown(window, { key: '1' });
    expect(onSelectWeapon).not.toHaveBeenCalled();
  });

  it('renders only Mage Hands for the mage class with no projectile dropdown', () => {
    const onSelectWeapon = vi.fn();
    render(
      <ChakraProvider value={system}>
        <CombatWeaponBar
          activeWeaponId="weapon_mage_hands"
          buildType="mage"
          onSelectWeapon={onSelectWeapon}
        />
      </ChakraProvider>
    );
    expect(screen.getByRole('button', { name: 'Mage [1]' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Projectile preset selector' })).toBeNull();
  });
});
