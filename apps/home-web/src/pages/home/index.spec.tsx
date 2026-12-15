import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import HomePage from './index';
import { StartHelloWorldJobDocument } from '../../graphql/generated/graphql';

vi.mock('../../context/Auth', () => ({
  useAuth: () => ({
    user: {
      id: '1',
      name: 'Chris',
      email: 'chris@example.com',
      role: 'ADMIN',
    },
    loading: false,
    isAuthenticated: true,
    login: vi.fn(),
    logout: vi.fn(),
  }),
}));

describe('HomePage', () => {
  it('starts the hello world job when clicking the button', async () => {
    const mocks = [
      {
        request: {
          query: StartHelloWorldJobDocument,
          variables: { name: 'Chris' },
        },
        result: {
          data: {
            startHelloWorldJob: {
              workflowId: 'hello-world-123',
              runId: 'run-456',
            },
          },
        },
      },
    ];

    render(
      <ChakraProvider value={defaultSystem}>
        <MockedProvider mocks={mocks}>
          <HomePage />
        </MockedProvider>
      </ChakraProvider>
    );

    const button = screen.getByRole('button', { name: /run hello world job/i });
    fireEvent.click(button);

    expect(
      await screen.findByText(/started workflow: hello-world-123/i)
    ).toBeTruthy();
    expect(screen.getByText(/run id: run-456/i)).toBeTruthy();
  });
});
