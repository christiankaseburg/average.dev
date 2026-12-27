export type ChatEntryKind = 'player' | 'system' | 'warning';

export interface ChatSendPayload {
  text: string;
}

export interface ChatMessageEventPayload {
  id: string;
  kind: ChatEntryKind;
  senderName?: string;
  senderColor?: string;
  senderSessionId?: string;
  text: string;
  timestamp: number;
}
