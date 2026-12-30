import type { Room } from '@colyseus/sdk';
import {
  CLIENT_COMMANDS,
  SKILL_CATALOG,
  resolveWeaponDefinition,
  sanitizeWeaponIdForClass,
  type CharacterBuildType,
  type SkillId,
  type WeaponId,
  type WeaponStyle,
} from '@average.dev/palisade-shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  useAttackInput,
  type AttackAimInfo,
} from '../../../../../components/combat/useAttackInput';
import type { GameEngine } from '../../../../../engine/core/GameEngine';
import { sendCommand } from '../../../../../network/protocolClient';
import { isEditableTarget } from '../../../../../utils/dom';

export interface UseRoomCombatOptions {
  activeRoom: Room | null;
  engine: GameEngine | null;
  localBuildType: CharacterBuildType;
  specialSkillId?: SkillId | null;
  canAttack: boolean;
  isBuildMode: boolean;
  isPlaying: boolean;
  isLocalAlive: boolean;
  needsBuildChoice: boolean;
}

/**
 * Manages authoritative equipped weaponId, attack input bridge, special skill casting,
 * cooldown timer, and respawn command.
 */
export function useRoomCombat({
  activeRoom,
  engine,
  localBuildType,
  specialSkillId = null,
  canAttack,
  isBuildMode,
  isPlaying,
  isLocalAlive,
  needsBuildChoice,
}: UseRoomCombatOptions) {
  const [localWeaponId, setLocalWeaponId] = useState<WeaponId>('weapon_unarmed');
  const [skillCooldownRemaining, setSkillCooldownRemaining] = useState(0);
  const cooldownUntilRef = useRef(0);
  const localWeaponStyle: WeaponStyle = resolveWeaponDefinition(localWeaponId).style;

  const triggerSkillCooldown = useCallback((seconds: number): void => {
    const safe = Math.max(0, seconds);
    cooldownUntilRef.current = Date.now() + safe * 1000;
    setSkillCooldownRemaining(safe);
  }, []);

  useEffect(() => {
    if (skillCooldownRemaining <= 0 || typeof window === 'undefined') {
      return;
    }
    const timer = window.setInterval(() => {
      const rem = Math.max(0, (cooldownUntilRef.current - Date.now()) / 1000);
      setSkillCooldownRemaining(rem);
      if (rem <= 0) {
        window.clearInterval(timer);
      }
    }, 150);
    return () => window.clearInterval(timer);
  }, [skillCooldownRemaining > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCastSkill = useCallback((): void => {
    if (
      !activeRoom ||
      !specialSkillId ||
      !canAttack ||
      isBuildMode ||
      localBuildType !== 'mage' ||
      engine?.isLocalSkillCasting?.() ||
      Date.now() < cooldownUntilRef.current
    ) {
      return;
    }
    const aim = engine?.computeCurrentAim();
    const policy = SKILL_CATALOG[specialSkillId]?.castPolicy;
    engine?.lockLocalSkillCast?.(0.25, aim?.aimYaw, policy);
    sendCommand(activeRoom, CLIENT_COMMANDS.PLAYER_SKILL, {
      skillId: specialSkillId,
      ...(aim ? { aimYaw: aim.aimYaw, aimPitch: aim.aimPitch } : {}),
      ...(aim?.aimPoint ? { targetX: aim.aimPoint.x, targetZ: aim.aimPoint.z } : {}),
    });
  }, [activeRoom, canAttack, engine, isBuildMode, localBuildType, specialSkillId]);

  useEffect(() => {
    if (!canAttack || isBuildMode || !specialSkillId || typeof window === 'undefined') {
      return;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (
        event.repeat ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isEditableTarget(event.target)
      ) {
        return;
      }
      if (event.key === 'q' || event.key === 'Q') {
        event.preventDefault();
        handleCastSkill();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canAttack, handleCastSkill, isBuildMode, specialSkillId]);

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
    skillCooldownRemaining,
    setLocalWeaponId,
    triggerSkillCooldown,
    handleCastSkill,
    handleSelectWeapon,
    handleRespawn,
  };
}
