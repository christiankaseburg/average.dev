import { ChakraProvider } from '@chakra-ui/react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { system } from '../../theme/system';
import { PlayerHealthHud } from './PlayerHealthHud';

function renderHud(ui: React.ReactElement) {
  return render(<ChakraProvider value={system}>{ui}</ChakraProvider>);
}

describe('PlayerHealthHud', () => {
  it('renders formatted HP bar and player name', () => {
    renderHud(
      <PlayerHealthHud
        hp={72}
        maxHp={100}
        buildType="mage"
        playerName="Alex_The_Great"
        alive
      />
    );
    expect(screen.getByText('HP: 72 / 100')).toBeTruthy();
    expect(screen.getByText('Alex_The_Great')).toBeTruthy();
    expect(screen.getByTitle('Mage')).toBeTruthy();
  });

  it('shows DOWNED label when not alive and falls back to build label when playerName is omitted', () => {
    renderHud(<PlayerHealthHud hp={0} maxHp={100} buildType="regular" alive={false} />);
    expect(screen.getByText('DOWNED')).toBeTruthy();
    expect(screen.getByText('Regular')).toBeTruthy();
  });
});
