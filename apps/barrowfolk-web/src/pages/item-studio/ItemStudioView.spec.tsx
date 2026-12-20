import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ItemStudioPreviewCanvasProps } from '../../components/item-studio/ItemStudioPreviewCanvas';
import { ItemStudioPage } from './ItemStudioPage';

vi.mock('../../components/item-studio/ItemStudioPreviewCanvas', () => ({
  ItemStudioPreviewCanvas: ({ item, profile }: ItemStudioPreviewCanvasProps) => (
    <div data-testid="mock-studio-preview">
      {item.key}|{profile.zoom}|{profile.rotation.join(',')}
    </div>
  ),
}));

describe('ItemStudioPage', () => {
  afterEach(() => {
    cleanup();
  });

  it('lists all 12 items, tunes zoom and X/Y/Z rotation, exports config, and resets', () => {
    render(
      <ChakraProvider value={defaultSystem}>
        <ItemStudioPage />
      </ChakraProvider>
    );

    expect(screen.getByTestId('studio-item-sword')).toBeTruthy();
    expect(screen.getByTestId('studio-item-bow')).toBeTruthy();
    expect(screen.getByTestId('studio-item-hood')).toBeTruthy();
    expect(screen.getByTestId('studio-item-shoes')).toBeTruthy();

    // Select Bow and tweak zoom + rotation sliders
    fireEvent.click(screen.getByTestId('studio-item-bow'));
    expect(screen.getByTestId('mock-studio-preview').textContent).toContain('bow|');

    fireEvent.change(screen.getByLabelText('Zoom'), { target: { value: '1.5' } });
    fireEvent.change(screen.getByLabelText('Rotation X'), { target: { value: '0.5' } });
    fireEvent.change(screen.getByLabelText('Rotation Y'), { target: { value: '1.2' } });
    fireEvent.change(screen.getByLabelText('Rotation Z'), { target: { value: '-0.4' } });

    const snippet = screen.getByTestId('studio-export-output').textContent ?? '';
    expect(snippet).toBe('bow: { rotation: [0.5, 1.2, -0.4], zoom: 1.5 },');

    // Toggle All Items export mode
    fireEvent.click(screen.getByRole('button', { name: 'All Items' }));
    const allSnippet = screen.getByTestId('studio-export-output').textContent ?? '';
    expect(allSnippet).toContain('sword: {');
    expect(allSnippet).toContain('bow: { rotation: [0.5, 1.2, -0.4], zoom: 1.5 },');

    // Reset selected Bow restores defaults
    fireEvent.click(screen.getByRole('button', { name: 'Reset Item' }));
    expect(screen.getByTestId('studio-export-output').textContent).toContain(
      'bow: { rotation: [1.68, 0.36, 1.32], zoom: 1.2 },'
    );
  });
});
