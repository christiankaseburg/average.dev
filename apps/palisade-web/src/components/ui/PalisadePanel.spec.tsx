import { ChakraProvider } from '@chakra-ui/react';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ThemeProvider } from '../../context/ThemeContext';
import { system } from '../../theme/system';
import { PalisadePanel } from './PalisadePanel';

function getCornerVariants(container: HTMLElement): Record<string, string | null> {
  const result: Record<string, string | null> = {};
  for (const el of container.querySelectorAll('svg[data-corner]')) {
    const corner = el.getAttribute('data-corner');
    if (corner) {
      result[corner] = el.getAttribute('data-corner-variant');
    }
  }
  return result;
}

describe('PalisadePanel', () => {
  it('uses matching laurel medallions on all four corners for default stone panels', () => {
    const { container } = render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <PalisadePanel variant="stone">Content</PalisadePanel>
        </ThemeProvider>
      </ChakraProvider>
    );

    expect(getCornerVariants(container)).toEqual({
      tl: 'laurel',
      tr: 'laurel',
      bl: 'laurel',
      br: 'laurel',
    });
  });

  it('uses matching meander medallions on all four corners when cornerStyle is meander', () => {
    const { container } = render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <PalisadePanel cornerStyle="meander" variant="stone">
            Content
          </PalisadePanel>
        </ThemeProvider>
      </ChakraProvider>
    );

    expect(getCornerVariants(container)).toEqual({
      tl: 'meander',
      tr: 'meander',
      bl: 'meander',
      br: 'meander',
    });
  });

  it('uses matching filigree medallions on all four corners for studio panels', () => {
    const { container } = render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <PalisadePanel variant="studio">Content</PalisadePanel>
        </ThemeProvider>
      </ChakraProvider>
    );

    expect(getCornerVariants(container)).toEqual({
      tl: 'filigree',
      tr: 'filigree',
      bl: 'filigree',
      br: 'filigree',
    });
  });

  it('renders no corner medallions when cornerStyle is none', () => {
    const { container } = render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <PalisadePanel cornerStyle="none" variant="stone">
            Content
          </PalisadePanel>
        </ThemeProvider>
      </ChakraProvider>
    );

    expect(getCornerVariants(container)).toEqual({});
  });
});