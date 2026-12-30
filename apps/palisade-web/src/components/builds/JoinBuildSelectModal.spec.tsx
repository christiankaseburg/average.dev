import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { createStarterBuilds } from '@average.dev/palisade-shared';
import { ViewportTemplate } from '../../app/router/templates/ViewportTemplate/ViewportTemplate';
import { ThemeProvider } from '../../context/ThemeContext';
import { system } from '../../theme/system';
import { JoinBuildSelectModal } from './JoinBuildSelectModal';

describe('JoinBuildSelectModal', () => {
  it('renders inside ViewportTemplate without clipping vertical scroll and submits selected build', () => {
    const builds = createStarterBuilds(100);
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <MemoryRouter initialEntries={['/game/room-42']}>
            <Routes>
              <Route element={<ViewportTemplate />}>
                <Route
                  path="/game/:roomId"
                  element={
                    <JoinBuildSelectModal
                      builds={builds}
                      defaultBuildId={builds[0].id}
                      initialPlayerName="Athena"
                      roomId="room-42"
                      onCancel={onCancel}
                      onConfirm={onConfirm}
                    />
                  }
                />
              </Route>
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </ChakraProvider>
    );

    const heading = screen.getByRole('heading', { level: 1, name: 'Join Match' });
    let ancestor: HTMLElement | null = heading.parentElement;
    while (ancestor && ancestor !== document.body) {
      const style = window.getComputedStyle(ancestor);
      expect(style.overflowY).not.toBe('hidden');
      ancestor = ancestor.parentElement;
    }

    fireEvent.change(screen.getByLabelText('Display Name'), {
      target: { value: 'Odysseus' },
    });
    fireEvent.click(screen.getByRole('radio', { name: /Arcane Pyromancer/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Join Game' }));

    expect(onConfirm).toHaveBeenCalledWith(
      'Odysseus',
      expect.objectContaining({
        name: 'Arcane Pyromancer',
        classType: 'mage',
      })
    );

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
