import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { system } from '../../../theme/system';
import { FriendsPanel } from './FriendsPanel';

describe('FriendsPanel', () => {
  it('renders dummy online/offline friends and explicit backend TODO label', () => {
    render(
      <ChakraProvider value={system}>
        <FriendsPanel />
      </ChakraProvider>
    );

    expect(
      screen.getByText('TO DO: connect to backend data source')
    ).toBeInTheDocument();
    expect(screen.getByText('Archon_Alex')).toBeInTheDocument();
    expect(screen.getByText('Achilles_99')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Actions for Archon_Alex' }));
    fireEvent.click(screen.getByRole('button', { name: 'Join Game' }));

    expect(screen.getByRole('status')).toHaveTextContent(
      'Join Archon_Alex — TO DO: connect to backend data source'
    );
  });
});
