import { ChakraProvider } from '@chakra-ui/react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { system } from '../../../../theme/system';
import { ViewportTemplate } from './ViewportTemplate';

describe('ViewportTemplate', () => {
  it('allows overflowing route content to scroll instead of locking the shell to overflow hidden', () => {
    render(
      <ChakraProvider value={system}>
        <MemoryRouter initialEntries={['/game/room-1']}>
          <Routes>
            <Route element={<ViewportTemplate />}>
              <Route
                path="/game/:roomId"
                element={<div data-testid="overflow-route">Tall content</div>}
              />
            </Route>
          </Routes>
        </MemoryRouter>
      </ChakraProvider>
    );

    const routeNode = screen.getByTestId('overflow-route');
    const templateShell = routeNode.parentElement;

    expect(templateShell).not.toBeNull();
    expect(templateShell).not.toHaveStyle({ overflow: 'hidden' });
    expect(templateShell).not.toHaveStyle({ overflowY: 'hidden' });
    expect(templateShell).toHaveStyle({ minHeight: '100dvh' });
  });
});
