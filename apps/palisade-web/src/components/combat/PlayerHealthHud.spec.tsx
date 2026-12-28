import { ChakraProvider } from '@chakra-ui/react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { system } from '../../theme/system';
import { PlayerHealthHud } from './PlayerHealthHud';

function renderHud(ui: React.ReactElement) {
  return render(<ChakraProvider value={system}>{ui}</ChakraProvider>);
}

describe('PlayerHealthHud', () => {
  it('renders current HP and build badge', () => {
    renderHud(<PlayerHealthHud hp={72} maxHp={100} buildType="mage" alive />);
    expect(screen.getByText('72 / 100 HP')).toBeTruthy();
    expect(screen.getByText('Mage')).toBeTruthy();
  });

  it('shows DOWNED label when not alive', () => {
    renderHud(<PlayerHealthHud hp={0} maxHp={100} buildType="regular" alive={false} />);
    expect(screen.getByText('DOWNED')).toBeTruthy();
  });
});
