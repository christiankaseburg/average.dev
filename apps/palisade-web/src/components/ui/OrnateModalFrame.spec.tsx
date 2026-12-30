import { ChakraProvider } from '@chakra-ui/react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ThemeProvider } from '../../context/ThemeContext';
import { system } from '../../theme/system';
import { OrnateModalFrame } from './OrnateModalFrame';

describe('OrnateModalFrame', () => {
  it('renders an accessible modal dialog with plaque title and body content', () => {
    render(
      <ChakraProvider value={system}>
        <ThemeProvider>
          <OrnateModalFrame ariaLabel="Test modal" plaqueTitle="Paused">
            <p>Modal content</p>
          </OrnateModalFrame>
        </ThemeProvider>
      </ChakraProvider>
    );

    const dialog = screen.getByRole('dialog', { name: 'Test modal' });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveStyle({
      overflowY: 'auto',
      overscrollBehavior: 'contain',
      alignItems: 'flex-start',
    });
    expect(screen.getByText('Paused')).toBeInTheDocument();
    expect(screen.getByText('Modal content')).toBeInTheDocument();
  });
});
