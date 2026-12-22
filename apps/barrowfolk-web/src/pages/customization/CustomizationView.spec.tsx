import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDefaultCharacterColors } from '@average.dev/barrowfolk-shared';
import type { CharacterPreviewCanvasProps } from '../../components/customization/CharacterPreviewCanvas';
import { CustomizationPage } from './CustomizationPage';

const latestPreviewProps: { current: CharacterPreviewCanvasProps | null } = {
  current: null,
};

vi.mock('../../components/customization/CharacterPreviewCanvas', () => ({
  CharacterPreviewCanvas: (props: CharacterPreviewCanvasProps) => {
    latestPreviewProps.current = props;
    return (
      <div data-testid="mock-character-preview">
        {props.weapon}|{props.action}|{props.playbackMode}|{props.speedMode}|{props.playSeq}
      </div>
    );
  },
}));

describe('CustomizationPage', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    latestPreviewProps.current = null;
  });

  it('starts on the base character and cycles weapon, armor, and outfit slots cleanly', () => {
    render(
      <ChakraProvider value={defaultSystem}>
        <CustomizationPage />
      </ChakraProvider>
    );

    expect(screen.getByTestId('custom-slot-value-weapon').textContent).toBe('Unarmed');
    expect(screen.getByTestId('custom-slot-value-quiver').textContent).toBe('None');
    expect(screen.getByTestId('custom-slot-value-bodyArmor').textContent).toBe('None');
    expect(screen.getByTestId('custom-slot-value-legArmor').textContent).toBe('None');
    expect(screen.getByTestId('custom-slot-value-pants').textContent).toBe('None');

    // Cycle weapon forward: Unarmed -> Sword -> Bow -> Hatchet -> Pickaxe -> Unarmed
    const nextWeapon = screen.getByRole('button', { name: 'Next Weapon' });
    const prevWeapon = screen.getByRole('button', { name: 'Previous Weapon' });

    fireEvent.click(nextWeapon);
    expect(screen.getByTestId('custom-slot-value-weapon').textContent).toBe('Sword');
    fireEvent.click(nextWeapon);
    expect(screen.getByTestId('custom-slot-value-weapon').textContent).toBe('Bow');
    fireEvent.click(nextWeapon);
    expect(screen.getByTestId('custom-slot-value-weapon').textContent).toBe('Hatchet');
    fireEvent.click(nextWeapon);
    expect(screen.getByTestId('custom-slot-value-weapon').textContent).toBe('Pickaxe');
    fireEvent.click(nextWeapon);
    expect(screen.getByTestId('custom-slot-value-weapon').textContent).toBe('Unarmed');

    // Cycle weapon backward: Unarmed -> Pickaxe
    fireEvent.click(prevWeapon);
    expect(screen.getByTestId('custom-slot-value-weapon').textContent).toBe('Pickaxe');

    // Toggle Quiver, Body Armor, and Pants on and off
    fireEvent.click(screen.getByRole('button', { name: 'Next Quiver' }));
    expect(screen.getByTestId('custom-slot-value-quiver').textContent).toBe('Quiver');
    fireEvent.click(screen.getByRole('button', { name: 'Next Quiver' }));
    expect(screen.getByTestId('custom-slot-value-quiver').textContent).toBe('None');

    fireEvent.click(screen.getByRole('button', { name: 'Next Body Armor' }));
    expect(screen.getByTestId('custom-slot-value-bodyArmor').textContent).toBe('Body Armor');
    fireEvent.click(screen.getByRole('button', { name: 'Next Body Armor' }));
    expect(screen.getByTestId('custom-slot-value-bodyArmor').textContent).toBe('None');

    fireEvent.click(screen.getByRole('button', { name: 'Next Pants' }));
    expect(screen.getByTestId('custom-slot-value-pants').textContent).toBe('Pants');
    fireEvent.click(screen.getByRole('button', { name: 'Previous Pants' }));
    expect(screen.getByTestId('custom-slot-value-pants').textContent).toBe('None');
  });

  it('supports loop/once playback modes, speed selection, replay, and presets', () => {
    render(
      <ChakraProvider value={defaultSystem}>
        <CustomizationPage />
      </ChakraProvider>
    );

    expect(latestPreviewProps.current?.playbackMode).toBe('loop');
    expect(latestPreviewProps.current?.action).toBe('idle');

    fireEvent.click(screen.getByRole('button', { name: 'Once' }));
    expect(latestPreviewProps.current?.playbackMode).toBe('once');

    fireEvent.click(screen.getByRole('button', { name: '0.5×' }));
    expect(latestPreviewProps.current?.speedMode).toBe('0.5x');

    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(latestPreviewProps.current?.action).toBe('run');
    const seqAfterRun = latestPreviewProps.current?.playSeq ?? 0;

    fireEvent.click(screen.getByRole('button', { name: 'Sword' }));
    expect(latestPreviewProps.current?.action).toBe('sword');
    const seqAfterSword = latestPreviewProps.current?.playSeq ?? 0;
    expect(seqAfterSword).toBeGreaterThan(seqAfterRun);

    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
    expect(latestPreviewProps.current?.playSeq).toBeGreaterThan(seqAfterSword);

    // Presets
    fireEvent.click(screen.getByRole('button', { name: 'Starter Outfit' }));
    expect(screen.getByTestId('custom-slot-value-shirt').textContent).toBe('Shirt');
    expect(screen.getByTestId('custom-slot-value-bodyArmor').textContent).toBe('None');

    fireEvent.click(screen.getByRole('button', { name: 'Full Gear' }));
    expect(screen.getByTestId('custom-slot-value-quiver').textContent).toBe('Quiver');
    expect(screen.getByTestId('custom-slot-value-bodyArmor').textContent).toBe('Body Armor');
    expect(screen.getByTestId('custom-slot-value-legArmor').textContent).toBe('Leg Armor');
    expect(screen.getByTestId('custom-slot-value-weapon').textContent).toBe('Sword');

    fireEvent.click(screen.getByRole('button', { name: 'Base Character' }));
    expect(screen.getByTestId('custom-slot-value-shirt').textContent).toBe('None');
    expect(screen.getByTestId('custom-slot-value-weapon').textContent).toBe('Unarmed');
  });

  it('places skin tone on top, customizes and resets armor pieces individually, and throttles color slider drags', () => {
    vi.useFakeTimers();
    render(
      <ChakraProvider value={defaultSystem}>
        <CustomizationPage />
      </ChakraProvider>
    );

    // Skin Tone section appears above Equipment Slots in DOM order
    const skinSection = screen.getByTestId('skin-tone-section');
    const weaponSlot = screen.getByTestId('custom-slot-weapon');
    expect(
      skinSection.compareDocumentPosition(weaponSlot) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    // Skin tone swatch + individual reset
    fireEvent.click(screen.getByRole('button', { name: 'Skin color Bronze' }));
    expect(latestPreviewProps.current?.colors.skin).toBe('#a4734d');
    fireEvent.click(screen.getByRole('button', { name: 'Reset Skin color' }));
    expect(latestPreviewProps.current?.colors.skin).toBe('#ffffff');

    // Consolidated armor & clothing colors
    fireEvent.click(screen.getByRole('button', { name: 'Body Armor color Iron' }));
    fireEvent.click(screen.getByRole('button', { name: 'Leg Armor color Bronze' }));
    fireEvent.click(screen.getByRole('button', { name: 'Shirt color Forest' }));

    expect(latestPreviewProps.current?.colors.slots.bodyArmor).toBe('#7c8594');
    expect(latestPreviewProps.current?.colors.slots.legArmor).toBe('#b89463');
    expect(latestPreviewProps.current?.colors.slots.shirt).toBe('#5f7e60');

    // Resetting Body Armor resets only Body Armor
    fireEvent.click(screen.getByRole('button', { name: 'Reset Body Armor color' }));
    expect(latestPreviewProps.current?.colors.slots.bodyArmor).toBe('#ffffff');
    expect(latestPreviewProps.current?.colors.slots.legArmor).toBe('#b89463');

    // Throttled custom color slider commits the leading drag immediately, then coalesces trailing drags
    const bodyPicker = screen.getByLabelText('Custom Body Armor color');
    fireEvent.change(bodyPicker, { target: { value: '#111111' } });
    expect(latestPreviewProps.current?.colors.slots.bodyArmor).toBe('#111111');

    fireEvent.change(bodyPicker, { target: { value: '#222222' } });
    fireEvent.change(bodyPicker, { target: { value: '#334455' } });
    expect(latestPreviewProps.current?.colors.slots.bodyArmor).toBe('#111111');

    act(() => {
      vi.advanceTimersByTime(60);
    });
    expect(latestPreviewProps.current?.colors.slots.bodyArmor).toBe('#334455');

    // Reset All Colors restores defaults across skin + all slots
    fireEvent.click(screen.getByRole('button', { name: 'Reset All Colors' }));
    expect(latestPreviewProps.current?.colors).toEqual(createDefaultCharacterColors());
  });
});
