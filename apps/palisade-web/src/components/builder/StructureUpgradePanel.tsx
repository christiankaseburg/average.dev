import { Badge, Box, Flex, Grid, HStack, Image, Stack, Text, chakra } from '@chakra-ui/react';
import {
  ArrowRight,
  ArrowUpCircle,
  ChevronsUp,
  Coins,
  Crosshair,
  Heart,
  Shield,
  Sparkles,
  Sword,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  computeStructureSellRefund,
  getNpcArchetype,
  getStructureDefinition,
  getUpgradeDefinition,
  type StructureDefinition,
  type StructureSnapshot,
} from '@average.dev/palisade-shared';
import { useThemePreference } from '../../context/ThemeContext';
import { Button } from '../ui';

export interface StructureUpgradePanelProps {
  selectedStructures: readonly StructureSnapshot[];
  availableGold: number;
  isPrepPhase: boolean;
  onUpgrade: (structureIds: readonly string[]) => void;
  onDelete: (structureIds: readonly string[]) => void;
  onClose?: () => void;
}

interface TowerCombatStats {
  rangeMeters: number;
  cooldownSeconds: number;
  damage: number;
}

function getTierThemeLabel(tier?: number): string {
  if (tier === 2) {
    return 'MARITIME';
  }
  if (tier === 3) {
    return 'ARCANE';
  }
  return 'BYZANTINE';
}

function getTowerCombatStats(def: StructureDefinition): TowerCombatStats | null {
  if (def.turret) {
    return {
      rangeMeters: def.turret.rangeMeters,
      cooldownSeconds: def.turret.cooldownSeconds,
      damage: def.turret.damage,
    };
  }
  if (def.autoGarrison) {
    const arch = getNpcArchetype(def.autoGarrison.archetypeId);
    if (arch) {
      return {
        rangeMeters: arch.attackRangeMeters,
        cooldownSeconds: arch.attackCooldownSeconds,
        damage: arch.attackDamage,
      };
    }
  }
  return null;
}

function getSpecialTraitLabel(def: StructureDefinition): string {
  if (def.shaderEffects?.portalSwirl) {
    return 'Arcane Portal';
  }
  if (def.shaderEffects?.runePulse) {
    return 'Arcane Runes';
  }
  if (def.tier === 2) {
    return 'Reinforced Stone';
  }
  return 'Timber Defense';
}

function LaurelSvg({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="22"
      style={{ transform: flip ? 'scaleX(-1)' : undefined, flexShrink: 0 }}
      viewBox="0 0 24 32"
      width="17"
    >
      <path
        d="M19 29C12 24 7 16 6 5"
        stroke="#c99738"
        strokeLinecap="round"
        strokeWidth="2"
      />
      <ellipse cx="9" cy="8" fill="#e0b24d" rx="4" ry="2.2" transform="rotate(-35 9 8)" />
      <ellipse cx="7" cy="14" fill="#d4a03c" rx="4.2" ry="2.2" transform="rotate(-22 7 14)" />
      <ellipse cx="9" cy="20" fill="#c99330" rx="4.4" ry="2.2" transform="rotate(-8 9 20)" />
      <ellipse cx="14" cy="25" fill="#b88326" rx="4.2" ry="2.1" transform="rotate(14 14 25)" />
    </svg>
  );
}

/**
 * Ornate framed Upgrade Inspector modeled after the medieval Greek ribbon-crest
 * upgrade card and harmonized with Palisade's light/dark theme tokens.
 */
export function StructureUpgradePanel({
  selectedStructures,
  availableGold,
  isPrepPhase,
  onUpgrade,
  onDelete,
  onClose,
}: StructureUpgradePanelProps) {
  const { resolvedTheme } = useThemePreference();
  const isDark = resolvedTheme === 'dark';

  if (selectedStructures.length === 0) {
    return null;
  }

  const allIds = selectedStructures.map((s) => s.id);
  const totalRefund = selectedStructures.reduce((sum, s) => {
    const def = getStructureDefinition(s.structureId);
    return sum + (def ? computeStructureSellRefund(def, isPrepPhase) : 0);
  }, 0);

  const positiveColor = isDark ? '#86efac' : '#15803d';
  const warnColor = isDark ? '#fcd34d' : '#b45309';
  const dangerColor = isDark ? '#fca5a5' : '#b91c1c';
  const plaqueBg = isDark
    ? 'linear-gradient(180deg, #33291e 0%, #201a13 100%)'
    : 'linear-gradient(180deg, #5e4429 0%, #3d2c1b 100%)';

  if (selectedStructures.length > 1) {
    const eligible = selectedStructures.filter((s) =>
      Boolean(getUpgradeDefinition(s.structureId))
    );
    const totalUpgradeCost = eligible.reduce((sum, s) => {
      const def = getStructureDefinition(s.structureId);
      return sum + (def?.upgradeGoldCost ?? 0);
    }, 0);
    const canAffordAll = eligible.length > 0 && availableGold >= totalUpgradeCost;

    return (
      <Box
        aria-label="Batch structure actions"
        backdropFilter="blur(10px)"
        bg="var(--palisade-panel-bg)"
        borderColor="var(--palisade-panel-border-strong)"
        borderRadius="2xl"
        borderWidth="3px"
        boxShadow="var(--palisade-panel-shadow), inset 0 0 0 2px var(--palisade-panel-frame-inner), inset 0 1px 0 var(--palisade-panel-highlight)"
        color="var(--palisade-text)"
        maxW="min(94vw, 460px)"
        p={4}
        pointerEvents="auto"
        position="relative"
        w="full"
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
      >
        <Stack gap={3}>
          <Flex align="center" gap={2} justify="space-between">
            <Badge
              bg="var(--palisade-panel-recessed)"
              borderColor="var(--palisade-gold-border)"
              borderRadius="full"
              borderWidth="1px"
              color="var(--palisade-heading-accent)"
              fontSize="xs"
              fontWeight="800"
              px={3}
              py={1}
            >
              {selectedStructures.length} Structures Selected
            </Badge>
            <HStack gap={2}>
              <Text color="var(--palisade-heading-accent)" fontSize="xs" fontWeight="800">
                Gold: {availableGold}g
              </Text>
              {onClose && (
                <chakra.button
                  aria-label="Close upgrade panel"
                  bg="var(--palisade-row-bg)"
                  borderColor="var(--palisade-panel-border-strong)"
                  borderRadius="md"
                  borderWidth="1.5px"
                  color="var(--palisade-heading)"
                  cursor="pointer"
                  p={1}
                  type="button"
                  onClick={onClose}
                >
                  <X aria-hidden="true" size={14} />
                </chakra.button>
              )}
            </HStack>
          </Flex>
          <HStack gap={2}>
            {eligible.length > 0 && (
              <Button
                disabled={!canAffordAll}
                flex="1.2"
                size="sm"
                type="button"
                variant="gold"
                onClick={() => onUpgrade(eligible.map((s) => s.id))}
              >
                <ArrowUpCircle aria-hidden="true" size={14} />
                Upgrade ({eligible.length}) — {totalUpgradeCost}g
              </Button>
            )}
            <Button
              flex="1"
              size="sm"
              type="button"
              variant="crimson"
              onClick={() => onDelete(allIds)}
            >
              <Trash2 aria-hidden="true" size={14} />
              Delete All (+{totalRefund}g)
            </Button>
          </HStack>
        </Stack>
      </Box>
    );
  }

  const single = selectedStructures[0];
  const curDef = getStructureDefinition(single.structureId);
  if (!curDef) {
    return null;
  }
  const nextDef = getUpgradeDefinition(single.structureId);
  const upgradeCost = curDef.upgradeGoldCost ?? 0;
  const savings =
    nextDef?.goldCost !== undefined ? Math.max(0, nextDef.goldCost - upgradeCost) : 0;
  const canAfford = nextDef ? availableGold >= upgradeCost : false;

  const curTier = curDef.tier ?? 1;
  const nextTier = nextDef?.tier ?? curTier;
  const hpDiff = nextDef ? nextDef.maxHp - curDef.maxHp : 0;
  const curStats = getTowerCombatStats(curDef);
  const nextStats = nextDef ? getTowerCombatStats(nextDef) : null;

  const speedPctDiff =
    curStats && nextStats && curStats.cooldownSeconds > 0
      ? Math.round(
          ((curStats.cooldownSeconds - nextStats.cooldownSeconds) /
            curStats.cooldownSeconds) *
            100
        )
      : 0;

  return (
    <Box
      aria-label={`Upgrade ${curDef.name}`}
      backdropFilter="blur(10px)"
      bg="var(--palisade-panel-bg)"
      borderColor="var(--palisade-panel-border-strong)"
      borderRadius="2xl"
      borderWidth="3px"
      boxShadow="var(--palisade-panel-shadow), inset 0 0 0 2px var(--palisade-panel-frame-inner), inset 0 1px 0 var(--palisade-panel-highlight)"
      color="var(--palisade-text)"
      pointerEvents="auto"
      position="relative"
      pt={5}
      px={4}
      pb={4}
      w="min(94vw, 430px)"
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
    >
      {/* Top crest header bar */}
      <Flex
        align="center"
        justify="space-between"
        left={2}
        position="absolute"
        right={2}
        top="-20px"
        zIndex={2}
      >
        <Box
          alignItems="center"
          bg={plaqueBg}
          borderColor="#c99738"
          borderRadius="md"
          borderWidth="2px"
          boxShadow="0 4px 10px rgba(0, 0, 0, 0.35)"
          color="#f6d57a"
          display="flex"
          h="32px"
          justifyContent="center"
          w="32px"
        >
          <Sparkles aria-hidden="true" size={14} />
        </Box>

        <Flex align="center" gap={0.5} minW={0} mx={1}>
          <LaurelSvg />
          <Box
            background={plaqueBg}
            borderColor="#c99738"
            borderRadius="lg"
            borderWidth="2px"
            boxShadow="0 6px 14px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 232, 168, 0.3)"
            px={3.5}
            py={1}
          >
            <Text
              color="#f8e3ab"
              fontFamily="heading"
              fontSize="xs"
              fontWeight="900"
              letterSpacing="0.06em"
              textShadow="0 1px 2px rgba(0, 0, 0, 0.65)"
              textTransform="uppercase"
              whiteSpace="nowrap"
            >
              UPGRADE: {curDef.name}
            </Text>
          </Box>
          <LaurelSvg flip={true} />
        </Flex>

        <chakra.button
          aria-label="Close upgrade panel"
          alignItems="center"
          bg={plaqueBg}
          borderColor="#c99738"
          borderRadius="md"
          borderWidth="2px"
          boxShadow="0 4px 10px rgba(0, 0, 0, 0.35)"
          color="#f8e3ab"
          cursor="pointer"
          display="flex"
          h="32px"
          justifyContent="center"
          type="button"
          w="32px"
          onClick={onClose}
        >
          <X aria-hidden="true" size={15} />
        </chakra.button>
      </Flex>

      <Stack gap={3}>
        {/* Tier progression subtitle */}
        <Text
          color="var(--palisade-heading)"
          fontFamily="heading"
          fontSize="xs"
          fontWeight="800"
          letterSpacing="0.08em"
          textAlign="center"
          textTransform="uppercase"
        >
          {nextDef
            ? `TIER ${curTier} → TIER ${nextTier} (${getTierThemeLabel(nextTier)})`
            : `TIER ${curTier} • MAX TIER REACHED`}
        </Text>

        {/* Structure artwork comparison */}
        <Flex align="center" justify="center" gap={4} py={0.5}>
          <Stack align="center" gap={1}>
            <Box
              bg="var(--palisade-row-bg)"
              borderColor="var(--palisade-panel-border)"
              borderRadius="xl"
              borderWidth="1.5px"
              boxShadow="inset 0 1px 0 var(--palisade-panel-highlight)"
              p={1.5}
            >
              <Image
                alt={curDef.name}
                h={nextDef ? '84px' : '92px'}
                objectFit="contain"
                src={curDef.thumbnailUrl ?? `/assets/ui/structures/${curDef.id}.webp`}
                w={nextDef ? '84px' : '92px'}
              />
            </Box>
            <Text color="var(--palisade-text-muted)" fontSize="2xs" fontWeight="700">
              {curDef.name}
            </Text>
          </Stack>

          {nextDef ? (
            <>
              <Box
                alignItems="center"
                bg="rgba(217, 155, 43, 0.18)"
                borderColor="var(--palisade-gold-border)"
                borderRadius="full"
                borderWidth="1.5px"
                color="var(--palisade-heading-accent)"
                display="flex"
                p={1.5}
              >
                <ArrowRight aria-hidden="true" size={20} />
              </Box>

              <Stack align="center" gap={1}>
                <Box
                  bg="var(--palisade-row-bg)"
                  borderColor="var(--palisade-gold-border)"
                  borderRadius="xl"
                  borderWidth="2px"
                  boxShadow="0 0 18px rgba(217, 155, 43, 0.25), inset 0 1px 0 var(--palisade-panel-highlight)"
                  p={1.5}
                >
                  <Image
                    alt={nextDef.name}
                    h="88px"
                    objectFit="contain"
                    src={nextDef.thumbnailUrl ?? `/assets/ui/structures/${nextDef.id}.webp`}
                    w="88px"
                  />
                </Box>
                <Text color="var(--palisade-heading-accent)" fontSize="2xs" fontWeight="800">
                  {nextDef.name}
                </Text>
              </Stack>
            </>
          ) : (
            <Badge
              bg="var(--palisade-panel-recessed)"
              borderColor={isDark ? '#34d399' : '#16a34a'}
              borderRadius="full"
              borderWidth="1.5px"
              color={isDark ? '#a7f3d0' : '#166534'}
              fontSize="2xs"
              fontWeight="800"
              px={3}
              py={1}
            >
              Max Tier Reached
            </Badge>
          )}
        </Flex>

        {/* Inset stat comparison table */}
        <Box
          bg="var(--palisade-panel-recessed)"
          borderColor="var(--palisade-panel-border)"
          borderRadius="xl"
          borderWidth="1.5px"
          px={3.5}
          py={2.5}
        >
          <Stack gap={1.5}>
            {/* HP Row */}
            <Grid
              alignItems="center"
              columnGap={2}
              fontSize="xs"
              gridTemplateColumns="1.25fr auto auto 1.35fr"
            >
              <HStack color="var(--palisade-heading)" fontWeight="700" gap={1.5}>
                <Heart aria-hidden="true" color="#d64541" size={13} />
                <span>HP:</span>
              </HStack>
              <Text
                color="var(--palisade-text)"
                fontVariantNumeric="tabular-nums"
                fontWeight="700"
                textAlign="right"
              >
                {curDef.maxHp.toLocaleString()}
              </Text>
              {nextDef ? (
                <>
                  <Text color="var(--palisade-text-muted)" fontSize="xs">
                    →
                  </Text>
                  <Text fontVariantNumeric="tabular-nums" fontWeight="800">
                    {nextDef.maxHp.toLocaleString()}{' '}
                    <chakra.span color={positiveColor}>
                      (+{hpDiff.toLocaleString()})
                    </chakra.span>
                  </Text>
                </>
              ) : (
                <>
                  <Box />
                  <Text color="var(--palisade-text-muted)" fontSize="2xs">
                    ({single.hp ?? curDef.maxHp}/{single.maxHp ?? curDef.maxHp})
                  </Text>
                </>
              )}
            </Grid>

            {curStats ? (
              <>
                {/* Range Row */}
                <Grid
                  alignItems="center"
                  columnGap={2}
                  fontSize="xs"
                  gridTemplateColumns="1.25fr auto auto 1.35fr"
                >
                  <HStack color="var(--palisade-heading)" fontWeight="700" gap={1.5}>
                    <Crosshair aria-hidden="true" color="var(--palisade-heading-accent)" size={13} />
                    <span>Range:</span>
                  </HStack>
                  <Text
                    color="var(--palisade-text)"
                    fontVariantNumeric="tabular-nums"
                    fontWeight="700"
                    textAlign="right"
                  >
                    {curStats.rangeMeters}m
                  </Text>
                  {nextStats ? (
                    <>
                      <Text color="var(--palisade-text-muted)" fontSize="xs">
                        →
                      </Text>
                      <Text fontVariantNumeric="tabular-nums" fontWeight="800">
                        {nextStats.rangeMeters}m{' '}
                        <chakra.span color={positiveColor}>
                          (+{nextStats.rangeMeters - curStats.rangeMeters}m)
                        </chakra.span>
                      </Text>
                    </>
                  ) : (
                    <>
                      <Box />
                      <Box />
                    </>
                  )}
                </Grid>

                {/* Speed Row */}
                <Grid
                  alignItems="center"
                  columnGap={2}
                  fontSize="xs"
                  gridTemplateColumns="1.25fr auto auto 1.35fr"
                >
                  <HStack color="var(--palisade-heading)" fontWeight="700" gap={1.5}>
                    <Zap aria-hidden="true" color="#eab308" size={13} />
                    <span>Speed:</span>
                  </HStack>
                  <Text
                    color="var(--palisade-text)"
                    fontVariantNumeric="tabular-nums"
                    fontWeight="700"
                    textAlign="right"
                  >
                    {curStats.cooldownSeconds.toFixed(2)}s
                  </Text>
                  {nextStats ? (
                    <>
                      <Text color="var(--palisade-text-muted)" fontSize="xs">
                        →
                      </Text>
                      <Text fontVariantNumeric="tabular-nums" fontWeight="800">
                        {nextStats.cooldownSeconds.toFixed(2)}s{' '}
                        {speedPctDiff !== 0 && (
                          <chakra.span color={speedPctDiff > 0 ? positiveColor : warnColor}>
                            ({speedPctDiff > 0 ? `+${speedPctDiff}%` : `${speedPctDiff}%`})
                          </chakra.span>
                        )}
                      </Text>
                    </>
                  ) : (
                    <>
                      <Box />
                      <Box />
                    </>
                  )}
                </Grid>

                {/* Damage Row */}
                <Grid
                  alignItems="center"
                  columnGap={2}
                  fontSize="xs"
                  gridTemplateColumns="1.25fr auto auto 1.35fr"
                >
                  <HStack color="var(--palisade-heading)" fontWeight="700" gap={1.5}>
                    <Sword aria-hidden="true" color="#dc6843" size={13} />
                    <span>Damage:</span>
                  </HStack>
                  <Text
                    color="var(--palisade-text)"
                    fontVariantNumeric="tabular-nums"
                    fontWeight="700"
                    textAlign="right"
                  >
                    {curStats.damage}
                  </Text>
                  {nextStats ? (
                    <>
                      <Text color="var(--palisade-text-muted)" fontSize="xs">
                        →
                      </Text>
                      <Text fontVariantNumeric="tabular-nums" fontWeight="800">
                        {nextStats.damage}{' '}
                        <chakra.span color={positiveColor}>
                          (+{nextStats.damage - curStats.damage})
                        </chakra.span>
                      </Text>
                    </>
                  ) : (
                    <>
                      <Box />
                      <Box />
                    </>
                  )}
                </Grid>
              </>
            ) : (
              <>
                <Grid
                  alignItems="center"
                  columnGap={2}
                  fontSize="xs"
                  gridTemplateColumns="1.25fr auto auto 1.35fr"
                >
                  <HStack color="var(--palisade-heading)" fontWeight="700" gap={1.5}>
                    <Shield aria-hidden="true" color="var(--palisade-heading-accent)" size={13} />
                    <span>Tier:</span>
                  </HStack>
                  <Text fontWeight="700" textAlign="right">
                    Tier {curTier}
                  </Text>
                  {nextDef ? (
                    <>
                      <Text color="var(--palisade-text-muted)" fontSize="xs">
                        →
                      </Text>
                      <Text color={positiveColor} fontWeight="800">
                        Tier {nextTier}
                      </Text>
                    </>
                  ) : (
                    <>
                      <Box />
                      <Box />
                    </>
                  )}
                </Grid>
                <Grid
                  alignItems="center"
                  columnGap={2}
                  fontSize="xs"
                  gridTemplateColumns="1.25fr auto auto 1.35fr"
                >
                  <HStack color="var(--palisade-heading)" fontWeight="700" gap={1.5}>
                    <Sparkles aria-hidden="true" color="#a855f7" size={13} />
                    <span>Trait:</span>
                  </HStack>
                  <Text fontSize="11px" fontWeight="700" textAlign="right">
                    {getSpecialTraitLabel(curDef)}
                  </Text>
                  {nextDef ? (
                    <>
                      <Text color="var(--palisade-text-muted)" fontSize="xs">
                        →
                      </Text>
                      <Text color="var(--palisade-heading-accent)" fontSize="11px" fontWeight="800">
                        {getSpecialTraitLabel(nextDef)}
                      </Text>
                    </>
                  ) : (
                    <>
                      <Box />
                      <Box />
                    </>
                  )}
                </Grid>
              </>
            )}
          </Stack>
        </Box>

        {/* Gold cost ribbon bar */}
        {nextDef && (
          <Flex
            align="center"
            bg="var(--palisade-row-bg)"
            borderColor={canAfford ? 'var(--palisade-panel-border)' : dangerColor}
            borderRadius="lg"
            borderWidth="1.5px"
            gap={2}
            justify="center"
            px={3}
            py={1.5}
          >
            <Coins aria-hidden="true" color={canAfford ? '#eab308' : '#d64541'} size={16} />
            <Text
              color={canAfford ? 'var(--palisade-heading)' : dangerColor}
              fontSize="sm"
              fontVariantNumeric="tabular-nums"
              fontWeight="800"
            >
              {upgradeCost} Gold
            </Text>
            {savings > 0 && (
              <Badge
                bg="rgba(34, 197, 94, 0.16)"
                borderColor="rgba(34, 197, 94, 0.45)"
                borderRadius="full"
                borderWidth="1px"
                color={positiveColor}
                fontSize="2xs"
                fontWeight="800"
                px={2}
                py={0.5}
              >
                Save {savings}g
              </Badge>
            )}
          </Flex>
        )}

        {/* Action buttons */}
        <HStack gap={2}>
          {onClose && (
            <Button
              flex="0.95"
              size="sm"
              type="button"
              variant="stone"
              onClick={onClose}
            >
              Cancel
            </Button>
          )}
          <Button
            flex="1"
            size="sm"
            type="button"
            variant="crimson"
            onClick={() => onDelete([single.id])}
          >
            <Trash2 aria-hidden="true" size={13} />
            Sell (+{totalRefund}g)
          </Button>
          {nextDef && (
            <Button
              disabled={!canAfford}
              flex="1.35"
              size="sm"
              type="button"
              variant="gold"
              onClick={() => onUpgrade([single.id])}
            >
              <ChevronsUp aria-hidden="true" size={15} />
              Upgrade
              <ChevronsUp aria-hidden="true" size={15} />
            </Button>
          )}
        </HStack>
      </Stack>
    </Box>
  );
}
