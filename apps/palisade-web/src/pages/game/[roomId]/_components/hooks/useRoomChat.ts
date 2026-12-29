import type { Room } from '@colyseus/sdk';
import {
  CLIENT_COMMANDS,
  MAX_CHAT_HISTORY,
  sanitizeChatSendPayload,
  type ChatMessageEventPayload,
} from '@average.dev/palisade-shared';
import { useCallback, useRef, useState } from 'react';
import type { ChatFilter } from '../../../../../components/chat/ChatBox';
import { sendCommand } from '../../../../../network/protocolClient';

function appendChatMessage(
  messages: ChatMessageEventPayload[],
  entry: ChatMessageEventPayload
): ChatMessageEventPayload[] {
  const next = [...messages, entry];
  if (next.length > MAX_CHAT_HISTORY) {
    return next.slice(next.length - MAX_CHAT_HISTORY);
  }
  return next;
}

/**
 * Manages room chat messages, unread badge count, filter, and local warning notices.
 */
export function useRoomChat(activeRoom: Room | null) {
  const [chatMessages, setChatMessages] = useState<ChatMessageEventPayload[]>([]);
  const [chatFilter, setChatFilter] = useState<ChatFilter>('all');
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [notice, setNotice] = useState('');
  const warningSeqRef = useRef(0);
  const noticeTimerRef = useRef<number | null>(null);
  const isChatOpenRef = useRef(isChatOpen);
  isChatOpenRef.current = isChatOpen;

  const resetChat = useCallback((): void => {
    setChatMessages([]);
    setUnreadChatCount(0);
    setNotice('');
  }, []);

  const addChatMessage = useCallback((payload: ChatMessageEventPayload): void => {
    setChatMessages((prev) => appendChatMessage(prev, payload));
    if (!isChatOpenRef.current) {
      setUnreadChatCount((prev) => prev + 1);
    }
  }, []);

  const pushLocalChatWarning = useCallback(
    (text: string): void => {
      warningSeqRef.current += 1;
      addChatMessage({
        id: `warn_${warningSeqRef.current}`,
        kind: 'warning',
        text,
        timestamp: Date.now(),
      });
      setNotice(text);
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
      noticeTimerRef.current = window.setTimeout(() => {
        noticeTimerRef.current = null;
        setNotice('');
      }, 3200);
    },
    [addChatMessage]
  );

  const handleSendChatMessage = useCallback(
    (text: string): void => {
      if (!activeRoom) {
        return;
      }
      const sanitized = sanitizeChatSendPayload({ text });
      if (!sanitized) {
        return;
      }
      sendCommand(activeRoom, CLIENT_COMMANDS.CHAT_SEND, sanitized);
    },
    [activeRoom]
  );

  const handleToggleChat = useCallback((): void => {
    setIsChatOpen((prev) => {
      const next = !prev;
      if (next) {
        setUnreadChatCount(0);
      }
      return next;
    });
  }, []);

  const handleChangeChatFilter = useCallback((filter: ChatFilter): void => {
    setChatFilter(filter);
  }, []);

  return {
    chatMessages,
    chatFilter,
    isChatOpen,
    unreadChatCount,
    notice,
    resetChat,
    addChatMessage,
    pushLocalChatWarning,
    handleSendChatMessage,
    handleToggleChat,
    handleChangeChatFilter,
  };
}
