import { ChakraProvider } from '@chakra-ui/react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { system } from '../../theme/system';
import { ConnectionBadge } from './ConnectionBadge';

describe('ConnectionBadge', () => {
  it('renders accessible labels for all 3 connectivity tiers', () => {
    render(
      <ChakraProvider value={system}>
        <ConnectionBadge quality="good" pingMs={32} />
        <ConnectionBadge quality="fair" pingMs={125} />
        <ConnectionBadge quality="poor" pingMs={260} />
      </ChakraProvider>
    );
    expect(screen.getByLabelText('Connection Good (32 ms)')).toBeTruthy();
    expect(screen.getByLabelText('Connection Fair (125 ms)')).toBeTruthy();
    expect(screen.getByLabelText('Connection Poor (260 ms)')).toBeTruthy();
  });
});
