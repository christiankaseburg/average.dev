import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ChatMessageEventPayload } from '@average.dev/palisade-shared';
import { system } from '../../theme/system';
import { ChatBox } from './ChatBox';

const sampleMessages: ChatMessageEventPayload[] = [
  {
    id: 'm1',
    kind: 'system',
    text: 'Alice joined the realm.',
    timestamp: 1,
  },
  {
    id: 'm2',
    kind: 'player',
    senderName: 'Alice',
    senderColor: '#2F855A',
    text: 'Building a wall here.',
    timestamp: 2,
  },
  {
    id: 'm3',
    kind: 'warning',
    text: 'Only the creator can remove this structure.',
    timestamp: 3,
  },
];

describe('ChatBox', () => {
  it('renders a collapsed button with unread badge and opens when clicked', () => {
    const onToggleOpen = vi.fn();

    render(
      <ChakraProvider value={system}>
        <ChatBox
          messages={sampleMessages}
          localPlayerName="Bob"
          unreadCount={3}
          isOpen={false}
          onToggleOpen={onToggleOpen}
        />
      </ChakraProvider>
    );

    const openBtn = screen.getByRole('button', { name: 'Open chat (3 unread)' });
    expect(openBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('3')).toBeInTheDocument();
    fireEvent.click(openBtn);
    expect(onToggleOpen).toHaveBeenCalledTimes(1);
  });

  it('filters entries, sends messages, blurs on Escape, and collapses via Hide', () => {
    const onToggleOpen = vi.fn();
    const onChangeFilter = vi.fn();
    const onSendMessage = vi.fn();

    const { rerender } = render(
      <ChakraProvider value={system}>
        <ChatBox
          messages={sampleMessages}
          localPlayerName="Bob"
          activeFilter="all"
          isOpen={true}
          onToggleOpen={onToggleOpen}
          onChangeFilter={onChangeFilter}
          onSendMessage={onSendMessage}
        />
      </ChakraProvider>
    );

    expect(screen.getByText('Alice joined the realm.')).toBeInTheDocument();
    expect(screen.getByText('Building a wall here.')).toBeInTheDocument();
    expect(screen.getByText('Only the creator can remove this structure.')).toBeInTheDocument();

    // Send a message and clear the draft
    const input = screen.getByRole('textbox', { name: 'Chat message' });
    fireEvent.change(input, { target: { value: '  On my way!  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(onSendMessage).toHaveBeenCalledWith('On my way!');
    expect(input).toHaveValue('');

    // Pressing Escape blurs the input
    input.focus();
    expect(input).toHaveFocus();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input).not.toHaveFocus();

    // Filter tabs invoke callback and hide button collapses chat
    fireEvent.click(screen.getByRole('button', { name: 'Game' }));
    expect(onChangeFilter).toHaveBeenCalledWith('game');
    expect(onToggleOpen).not.toHaveBeenCalled();

    // Clicking the already-selected filter tab collapses chat like Hide
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(onChangeFilter).toHaveBeenCalledTimes(1);
    expect(onToggleOpen).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Hide chat' }));
    expect(onToggleOpen).toHaveBeenCalledTimes(2);

    // Game filter hides player chat lines
    rerender(
      <ChakraProvider value={system}>
        <ChatBox
          messages={sampleMessages}
          localPlayerName="Bob"
          activeFilter="game"
          isOpen={true}
          onToggleOpen={onToggleOpen}
          onChangeFilter={onChangeFilter}
          onSendMessage={onSendMessage}
        />
      </ChakraProvider>
    );
    expect(screen.getByText('Alice joined the realm.')).toBeInTheDocument();
    expect(screen.getByText('Only the creator can remove this structure.')).toBeInTheDocument();
    expect(screen.queryByText('Building a wall here.')).not.toBeInTheDocument();
  });
});
