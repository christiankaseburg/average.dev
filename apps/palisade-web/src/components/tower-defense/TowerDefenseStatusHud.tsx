import { Badge, Box, Flex, HStack, Stack, Text } from '@chakra-ui/react';
import { Coins, ListOrdered, Shield, Skull, Users, Zap } from 'lucide-react';
import { useThemePreference } from '../../context/ThemeContext';
import type { TowerDefenseHudSnapshot } from '../../network/RoomBridge';
import type { ScoreboardInputMode } from '../../preferences/userSettingsStore';
import { Button, SwordGladiusIcon, TowerShieldIcon } from '../ui';

export interface TowerDefenseStatusHudProps {
  td: TowerDefenseHudSnapshot;
  localSessionId: string;
  isLeader: boolean;
  scoreboardInputMode?: ScoreboardInputMode;
  onStartWaveEarly: () => void;
  onOpenScoreboard: () => void;
}

/**
 * Top-center compact Tower Defense HUD styled to match `WaveStatusHud` and
 * Palisade's light/dark carved limestone / slate basalt theme tokens.
 */
export function TowerDefenseStatusHud({
  td,
  localSessionId,
  isLeader,
  scoreboardInputMode = 'hold',
  onStartWaveEarly,
  onOpenScoreboard,
}: TowerDefenseStatusHudProps) {
  const { resolvedTheme } = useThemePreference();
  const isDark = resolvedTheme === 'dark';

  const local = td.players.find((p) => p.sessionId === localSessionId);
  const aliveCount = td.players.filter((p) => !p.eliminated).length;
  const totalCount = td.players.length;
  const isPrep = td.wavePhase === 'prep' || td.wavePhase === 'intermission';
  const isActive = td.wavePhase === 'active';
  const hpPct =
    local && local.baseMaxHp > 0
      ? Math.max(0, Math.min(100, (local.baseHp / local.baseMaxHp) * 100))
      : 0;

  return (
    <Box
      aria-live="polite"
      backdropFilter="blur(10px)"
      bg="var(--palisade-hud-bg)"
      borderColor={
        isActive
          ? 'rgba(214, 69, 65, 0.72)'
          : 'var(--palisade-panel-border-strong)'
      }
      borderRadius="xl"
      borderWidth="2px"
      boxShadow="var(--palisade-panel-shadow), inset 0 0 0 2px var(--palisade-panel-frame-inner), inset 0 1px 0 var(--palisade-panel-highlight)"
      color="var(--palisade-text)"
      maxW="min(96vw, 720px)"
      pointerEvents="auto"
      px={3.5}
      py={2}
      role="status"
    >
      <Flex align="center" flexWrap="wrap" gap={2.5} justify="center">
        <HStack
          color={isActive ? '#d64541' : 'var(--palisade-heading-accent)'}
          gap={1.5}
        >
          {isActive ? (
            <SwordGladiusIcon size={15} />
          ) : (
            <TowerShieldIcon size={15} />
          )}
          <Badge
            bg={
              isActive
                ? 'rgba(214, 69, 65, 0.22)'
                : 'rgba(217, 147, 38, 0.22)'
            }
            borderColor={
              isActive
                ? 'rgba(214, 69, 65, 0.45)'
                : 'var(--palisade-panel-border)'
            }
            borderRadius="full"
            borderWidth="1px"
            color={
              isActive
                ? isDark
                  ? '#fca5a5'
                  : '#b91c1c'
                : 'var(--palisade-heading-accent)'
            }
            fontSize="2xs"
            fontWeight="800"
            px={2}
            py={0.5}
          >
            Wave {Math.max(1, td.waveNumber)}
          </Badge>
        </HStack>

        {isPrep ? (
          <Text
            color="var(--palisade-text)"
            fontSize="xs"
            fontWeight="700"
            fontVariantNumeric="tabular-nums"
          >
            Next in {td.waveTimerSeconds}s
          </Text>
        ) : (
          <HStack
            color={isDark ? '#fca5a5' : '#b91c1c'}
            fontSize="xs"
            fontWeight="800"
            gap={1}
          >
            <Skull aria-hidden="true" size={13} />
            <Text fontVariantNumeric="tabular-nums">{td.enemiesRemaining} Left</Text>
          </HStack>
        )}

        {local && (
          <>
            <HStack
              color="var(--palisade-heading-accent)"
              fontSize="xs"
              fontWeight="800"
              gap={1}
            >
              <Coins aria-hidden="true" size={13} />
              <Text fontVariantNumeric="tabular-nums">{local.gold}g</Text>
            </HStack>

            <Stack gap={0.5} minW="98px">
              <HStack
                color="var(--palisade-text-muted)"
                fontSize="2xs"
                fontWeight="700"
                gap={1}
                justify="space-between"
              >
                <HStack gap={0.5}>
                  <Shield aria-hidden="true" color={local.color} size={11} />
                  <span>Citadel</span>
                </HStack>
                <Text
                  as="span"
                  color="var(--palisade-text)"
                  fontVariantNumeric="tabular-nums"
                  fontWeight="700"
                >
                  {Math.round(local.baseHp)}/{local.baseMaxHp}
                </Text>
              </HStack>
              <Box
                bg="var(--palisade-panel-recessed)"
                borderColor="var(--palisade-panel-border)"
                borderRadius="full"
                borderWidth="1px"
                h="6px"
                overflow="hidden"
                w="full"
              >
                <Box
                  bg={local.color}
                  h="full"
                  transition="width 180ms ease"
                  w={`${hpPct}%`}
                />
              </Box>
            </Stack>
          </>
        )}

        <HStack color="var(--palisade-text)" fontSize="xs" fontWeight="700" gap={1}>
          <Users aria-hidden="true" size={13} />
          <Text fontVariantNumeric="tabular-nums">
            {aliveCount}/{totalCount}
          </Text>
        </HStack>

        {isPrep && isLeader && (
          <Button
            minH="30px"
            size="xs"
            type="button"
            variant="gold"
            onClick={onStartWaveEarly}
          >
            <Zap aria-hidden="true" size={12} />
            Start Wave Now
          </Button>
        )}

        <Button
          minH="30px"
          size="xs"
          title={`Scoreboard (${scoreboardInputMode === 'hold' ? 'Hold Tab' : 'Toggle Tab'})`}
          type="button"
          variant="stone"
          onClick={onOpenScoreboard}
        >
          <ListOrdered aria-hidden="true" size={12} />
          Tab
        </Button>
      </Flex>
    </Box>
  );
}
