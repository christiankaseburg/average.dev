import type { Room } from '@colyseus/sdk';
import {
  CLIENT_COMMANDS,
  resolveWeaponDefinition,
  sanitizeWeaponIdForClass,
  type CharacterBuildType,
  type WeaponId,
  type WeaponStyle,
} from '@average.dev/palisade-shared';
import { useCallback, useState } from 'react';
import {
  useAttackInput,
  type AttackAimInfo,
} from '../../../../../components/combat/useAttackInput';
import type { GameEngine } from '../../../../../engine/core/GameEngine';
import { sendCommand } from '../../../../../network/protocolClient';

export interface UseRoomCombatOptions {
  activeRoom: Room | null;
  engine: GameEngine | null;
  localBuildType: CharacterBuildType;
  canAttack: boolean;
  isBuildMode: boolean;
  isPlaying: boolean;
  isLocalAlive: boolean;
  needsBuildChoice: boolean;
}

/**
 * Manages authoritative equipped weaponId, attack input bridge, and respawn command.
 */
export function useRoomCombat({
  activeRoom,
  engine,
  localBuildType,
  canAttack,
  isBuildMode,
  isPlaying,
  isLocalAlive,
  needsBuildChoice,
}: UseRoomCombatOptions) {
  const [localWeaponId, setLocalWeaponId] = useState<WeaponId>('weapon_unarmed');
  const localWeaponStyle: WeaponStyle = resolveWeaponDefinition(localWeaponId).style;

  const handleSelectWeapon = useCallback(
    (weaponId: WeaponId): void => {
      const sanitized = sanitizeWeaponIdForClass(localBuildType, weaponId);
      setLocalWeaponId(sanitized);
      if (activeRoom) {
        sendCommand(activeRoom, CLIENT_COMMANDS.PLAYER_WEAPON, {
          weaponId: sanitized,
        });
      }
    },
    [activeRoom, localBuildType]
  );

  const handleLocalAttack = useCallback(
    (
      weaponStyle: WeaponStyle,
      aim: AttackAimInfo,
      triggeredStep: 1 | 2,
      _comboDelaySeconds: number,
      weaponId: WeaponId
    ): void => {
      if (!activeRoom || !isPlaying || !isLocalAlive || needsBuildChoice) {
        return;
      }
      sendCommand(activeRoom, CLIENT_COMMANDS.PLAYER_ATTACK, {
        comboStep: triggeredStep,
        weaponId,
        weaponStyle,
        aimYaw: aim.aimYaw,
        aimPitch: aim.aimPitch,
      });
    },
    [activeRoom, isLocalAlive, isPlaying, needsBuildChoice]
  );

  const handleRespawn = useCallback((): void => {
    if (activeRoom) {
      sendCommand(activeRoom, CLIENT_COMMANDS.PLAYER_RESPAWN, {});
    }
  }, [activeRoom]);

  useAttackInput({
    engine,
    localSessionId: activeRoom?.sessionId ?? null,
    weaponId: localWeaponId,
    weaponStyle: localWeaponStyle,
    enabled: canAttack,
    isBuildMode,
    onAttack: handleLocalAttack,
  });

  return {
    localWeaponId,
    localWeaponStyle,
    setLocalWeaponId,
    handleSelectWeapon,
    handleRespawn,
  };
}
