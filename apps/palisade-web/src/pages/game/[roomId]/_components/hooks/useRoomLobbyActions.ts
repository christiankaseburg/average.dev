import type { Room } from '@colyseus/sdk';
import {
  CLIENT_COMMANDS,
  type CharacterBuildType,
  type LobbyUpdateSettingsPayload,
  type PlayerBuildPayload,
} from '@average.dev/palisade-shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { sendCommand } from '../../../../../network/protocolClient';
import { copyTextToClipboard } from '../../../../../utils/dom';

export interface UseRoomLobbyActionsOptions {
  activeRoom: Room | null;
  shareUrl: string;
  leaveActiveRoom: () => Promise<void>;
  setActiveRoomRef: (room: Room | null) => void;
  setIsPauseOpen: (open: boolean) => void;
  intentionalLeaveRef: { current: boolean };
}

/**
 * Encapsulates lobby/match administration commands and share-link copy feedback.
 */
export function useRoomLobbyActions({
  activeRoom,
  shareUrl,
  leaveActiveRoom,
  setActiveRoomRef,
  setIsPauseOpen,
  intentionalLeaveRef,
}: UseRoomLobbyActionsOptions) {
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const handleLobbyReady = useCallback(
    (
      buildType: CharacterBuildType,
      ready: boolean,
      build?: PlayerBuildPayload
    ): void => {
      if (activeRoom) {
        sendCommand(activeRoom, CLIENT_COMMANDS.LOBBY_READY, {
          buildType,
          ready,
          ...(build ? { build } : {}),
        });
      }
    },
    [activeRoom]
  );

  const handleLobbyStart = useCallback((): void => {
    if (activeRoom) {
      sendCommand(activeRoom, CLIENT_COMMANDS.LOBBY_START, {});
    }
  }, [activeRoom]);

  const handleTransferLeader = useCallback(
    (targetSessionId: string): void => {
      if (activeRoom) {
        sendCommand(activeRoom, CLIENT_COMMANDS.LOBBY_TRANSFER_LEADER, {
          targetSessionId,
        });
      }
    },
    [activeRoom]
  );

  const handleKickPlayer = useCallback(
    (targetSessionId: string): void => {
      if (activeRoom) {
        sendCommand(activeRoom, CLIENT_COMMANDS.LOBBY_KICK, { targetSessionId });
      }
    },
    [activeRoom]
  );

  const handleUpdateLobbySettings = useCallback(
    (settings: LobbyUpdateSettingsPayload): void => {
      if (activeRoom) {
        sendCommand(activeRoom, CLIENT_COMMANDS.LOBBY_UPDATE_SETTINGS, settings);
      }
    },
    [activeRoom]
  );

  const handleDisbandLobby = useCallback((): void => {
    if (activeRoom) {
      sendCommand(activeRoom, CLIENT_COMMANDS.LOBBY_DISBAND, {});
    }
  }, [activeRoom]);

  const handleEndGame = useCallback((): void => {
    setIsPauseOpen(false);
    if (activeRoom) {
      sendCommand(activeRoom, CLIENT_COMMANDS.LOBBY_END_GAME, {});
    }
  }, [activeRoom, setIsPauseOpen]);

  const handleResetRound = useCallback((): void => {
    if (activeRoom) {
      sendCommand(activeRoom, CLIENT_COMMANDS.LOBBY_RESET_ROUND, {});
    }
  }, [activeRoom]);

  const handleEarlyStartWave = useCallback((): void => {
    if (activeRoom) {
      sendCommand(activeRoom, CLIENT_COMMANDS.WAVE_START_EARLY, {});
    }
  }, [activeRoom]);

  const handleCopyShareLink = useCallback(async (): Promise<void> => {
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      setCopied(true);
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        copiedTimerRef.current = null;
        setCopied(false);
      }, 2000);
    }
  }, [shareUrl]);

  const handleLeaveGame = useCallback(async (): Promise<void> => {
    intentionalLeaveRef.current = true;
    await leaveActiveRoom();
    setActiveRoomRef(null);
    navigate('/game');
  }, [intentionalLeaveRef, leaveActiveRoom, navigate, setActiveRoomRef]);

  return {
    copied,
    handleLobbyReady,
    handleLobbyStart,
    handleTransferLeader,
    handleKickPlayer,
    handleUpdateLobbySettings,
    handleDisbandLobby,
    handleEndGame,
    handleResetRound,
    handleEarlyStartWave,
    handleCopyShareLink,
    handleLeaveGame,
  };
}
