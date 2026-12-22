import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PerspectiveSwitcher } from './PerspectiveSwitcher';

describe('PerspectiveSwitcher', () => {
  it('marks the active perspective as checked and emits selections on click', () => {
    const onSelectPerspective = vi.fn();

    render(
      <ChakraProvider value={defaultSystem}>
        <PerspectiveSwitcher
          perspective="isometric"
          onSelectPerspective={onSelectPerspective}
        />
      </ChakraProvider>
    );

    const isoBtn = screen.getByTestId('perspective-btn-isometric');
    const arpgBtn = screen.getByTestId('perspective-btn-arpg');
    const otsBtn = screen.getByTestId('perspective-btn-ots');

    expect(isoBtn.getAttribute('aria-checked')).toBe('true');
    expect(arpgBtn.getAttribute('aria-checked')).toBe('false');
    expect(otsBtn.getAttribute('aria-checked')).toBe('false');

    fireEvent.click(arpgBtn);
    expect(onSelectPerspective).toHaveBeenCalledWith('arpg');

    fireEvent.click(otsBtn);
    expect(onSelectPerspective).toHaveBeenCalledWith('ots');
  });
});
