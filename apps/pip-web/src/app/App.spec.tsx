import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createTestPipClient } from '../testing/createTestPipClient';
import { App } from './App';

describe('App', () => {
  it('renders the PeekBox dashboard', async () => {
    render(<App client={createTestPipClient()} />);

    await waitFor(() => {
      expect(screen.getByText('PeekBox')).toBeTruthy();
    });
  });
});
