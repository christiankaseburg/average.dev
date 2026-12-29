import { Box, Flex, HStack, Stack, Text, chakra } from '@chakra-ui/react';
import { Activity, Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { CameraModeId } from '../../engine/camera/CameraMode';
import { useThemePreference } from '../../context/ThemeContext';
import { SettingsView } from '../../pages/settings/_components/SettingsView';
import { useSettings } from '../../pages/settings/_components/useSettings';
import {
  LaurelBranchSvg,
  MenuSettingsGearIcon,
  PalisadeButton,
  PalisadeInfoBox,
  PauseEndGameIcon,
  PauseLeaveIcon,
  PauseResumeIcon,
  StoneCornerMedallionSvg,
} from '../ui';
import { CameraModeToggle } from './CameraModeToggle';

export interface GamePauseMenuProps {
  isOpen: boolean;
  roomId: string;
  gameName: string;
  playerCount: number;
  copied: boolean;
  isLeader: boolean;
  cameraMode: CameraModeId;
  isTouchLayout?: boolean;
  isPerfDebugOpen?: boolean;
  onResume: () => void;
  onLeaveGame: () => void;
  onEndGame?: () => void;
  onCopyShareLink: () => void;
  onChangeCameraMode: (mode: CameraModeId) => void;
  onTogglePerfDebug?: () => void;
}

/**
 * In-game `PAUSED` Escape menu matching the wooden/stone/olive-vine Greek-key
 * meander wireframe. Supports:
 * - Resume Game
 * - Inline Settings (reusing `SettingsView` + `useSettings` without leaving the match)
 * - Leave Game (local disconnect to Find Games)
 * - End Game (host-only: returns all players to the Game Lobby)
 * Plus compact room code/share link, camera perspective toggle, and Perf Debug (F3).
 */
export function GamePauseMenu({
  isOpen,
  roomId,
  gameName,
  playerCount,
  copied,
  isLeader,
  cameraMode,
  isTouchLayout = false,
  isPerfDebugOpen = false,
  onResume,
  onLeaveGame,
  onEndGame,
  onCopyShareLink,
  onChangeCameraMode,
  onTogglePerfDebug,
}: GamePauseMenuProps) {
  const [subView, setSubView] = useState<'menu' | 'settings'>('menu');
  const resumeBtnRef = useRef<HTMLButtonElement | null>(null);
  const { resolvedTheme } = useThemePreference();
  const isDark = resolvedTheme === 'dark';
  const settings = useSettings();

  useEffect(() => {
    if (!isOpen) {
      setSubView('menu');
      return;
    }
    resumeBtnRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') {
      return;
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (subView === 'settings') {
        setSubView('menu');
      } else {
        onResume();
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [isOpen, onResume, subView]);

  if (!isOpen) {
    return null;
  }

  return (
    <Flex
      role="dialog"
      aria-modal="true"
      aria-labelledby={subView === 'settings' ? undefined : 'palisade-paused-heading'}
      aria-label={subView === 'settings' ? 'Game settings' : undefined}
      position="fixed"
      inset={0}
      zIndex={60}
      align="center"
      justify="center"
      p={4}
      py={3}
      bg="rgba(10, 12, 16, 0.56)"
      backdropFilter="blur(4px)"
      overscrollBehavior="contain"
      overflowY="auto"
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      {subView === 'settings' ? (
        <Box
          w="full"
          maxW="1040px"
          maxH="92dvh"
          overflowY="auto"
          borderRadius="2xl"
          px={{ base: 2, md: 4 }}
          py={2}
        >
          <SettingsView
            activeTab={settings.activeTab}
            embedded={true}
            settings={settings.draft}
            statusMessage={settings.statusMessage}
            themePreference={settings.draftTheme}
            onApply={() => void settings.handleApply()}
            onBack={() => setSubView('menu')}
            onResetDefaults={settings.handleResetDefaults}
            onSettingChange={settings.updateDraft}
            onTabChange={settings.setActiveTab}
            onThemePreferenceChange={settings.setDraftTheme}
          />
        </Box>
      ) : (
        <Box position="relative" w="full" maxW="364px" my="auto">
          {/* Top golden arched olive laurel pair above PAUSED crest */}
          <Flex justify="center" mb="-8px" position="relative" zIndex={3} pointerEvents="none">
            <HStack gap={1} color="#e5a93c" filter="drop-shadow(0 2px 4px rgba(0,0,0,0.55))">
              <Box transform="rotate(-12deg)">
                <LaurelBranchSvg />
              </Box>
              <Box transform="rotate(12deg)">
                <LaurelBranchSvg flip />
              </Box>
            </HStack>
          </Flex>

          {/* Outer carved dark timber & stone frame with Greek-key meander corners */}
          <Box
            className="palisade-pause-frame"
            position="relative"
            borderRadius="xl"
            bg={
              isDark
                ? 'linear-gradient(180deg, #332920 0%, #201913 100%)'
                : 'linear-gradient(180deg, #5c4632 0%, #3d2e20 100%)'
            }
            borderWidth="5px"
            borderColor="#7c5b37"
            boxShadow="0 24px 60px rgba(0, 0, 0, 0.7), inset 0 0 0 2px rgba(217, 173, 102, 0.28)"
            pt={7}
            pb={4}
            px={5}
          >
            {/* Meander bronze corner caps */}
            <Box aria-hidden="true" position="absolute" top="-10px" left="-10px" zIndex={4} pointerEvents="none">
              <StoneCornerMedallionSvg corner="tl" variant="meander" isDark={isDark} />
            </Box>
            <Box aria-hidden="true" position="absolute" top="-10px" right="-10px" zIndex={4} pointerEvents="none">
              <StoneCornerMedallionSvg corner="tr" variant="meander" isDark={isDark} />
            </Box>
            <Box aria-hidden="true" position="absolute" bottom="-10px" left="-10px" zIndex={4} pointerEvents="none">
              <StoneCornerMedallionSvg corner="bl" variant="meander" isDark={isDark} />
            </Box>
            <Box aria-hidden="true" position="absolute" bottom="-10px" right="-10px" zIndex={4} pointerEvents="none">
              <StoneCornerMedallionSvg corner="br" variant="meander" isDark={isDark} />
            </Box>

            {/* Decorative carved stone/olive vine side rails */}
            <Box
              aria-hidden="true"
              position="absolute"
              top="28px"
              bottom="28px"
              left="-8px"
              w="10px"
              borderRadius="full"
              bg="linear-gradient(180deg, #d8c8ad 0%, #8c7858 50%, #d8c8ad 100%)"
              borderWidth="1.5px"
              borderColor="#4f402d"
              pointerEvents="none"
            />
            <Box
              aria-hidden="true"
              position="absolute"
              top="28px"
              bottom="28px"
              right="-8px"
              w="10px"
              borderRadius="full"
              bg="linear-gradient(180deg, #d8c8ad 0%, #8c7858 50%, #d8c8ad 100%)"
              borderWidth="1.5px"
              borderColor="#4f402d"
              pointerEvents="none"
            />

            {/* Floating top PAUSED stone plaque */}
            <Flex
              justify="center"
              position="absolute"
              top="-20px"
              left={0}
              right={0}
              zIndex={5}
              pointerEvents="none"
            >
              <Box
                px={7}
                py={1}
                borderRadius="lg"
                bg="linear-gradient(180deg, #f1e6d2 0%, #cbb896 100%)"
                borderWidth="3px"
                borderColor="#7b6140"
                boxShadow="0 6px 16px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 251, 240, 0.9)"
              >
                <Text
                  as="h1"
                  id="palisade-paused-heading"
                  fontFamily="heading"
                  fontSize="xl"
                  fontWeight="900"
                  letterSpacing="0.14em"
                  color="#5c3c12"
                  textShadow="0 1px 0 rgba(255, 245, 214, 0.85)"
                  lineHeight="1.15"
                >
                  PAUSED
                </Text>
              </Box>
            </Flex>

            <Stack className="palisade-pause-stack" gap={3.5} align="center">
              <Text
                fontFamily="heading"
                fontSize="xs"
                fontWeight="700"
                letterSpacing="0.24em"
                color="#e3d3b4"
                textTransform="uppercase"
              >
                Palisade
              </Text>

              {/* Stacked menu buttons matching Image 2 */}
              <Stack className="palisade-pause-stack" gap={2.5} w="full">
                {/* 1. Resume Game (Gold) */}
                <chakra.button
                  ref={resumeBtnRef}
                  className="palisade-pause-btn"
                  type="button"
                  position="relative"
                  display="flex"
                  alignItems="center"
                  justifyContent="center"
                  w="full"
                  minH="50px"
                  px="44px"
                  borderRadius="lg"
                  cursor="pointer"
                  bg="linear-gradient(180deg, #f5be54 0%, #cc861e 100%)"
                  borderWidth="2.5px"
                  borderColor="#804f0a"
                  color="#2a1804"
                  fontFamily="heading"
                  fontSize="sm"
                  fontWeight="800"
                  letterSpacing="0.09em"
                  textTransform="uppercase"
                  boxShadow="0 0 16px rgba(242, 190, 84, 0.45), 0 4px 0 #5c3605, inset 0 1px 0 rgba(255, 246, 206, 0.85)"
                  _hover={{ filter: 'brightness(1.06)' }}
                  _active={{ transform: 'translateY(2px)' }}
                  _focusVisible={{ outlineColor: '#ffe082', outlineWidth: '2px', outlineOffset: '2px' }}
                  onClick={onResume}
                >
                  <Flex position="absolute" left="14px" align="center" aria-hidden="true">
                    <PauseResumeIcon size={20} />
                  </Flex>
                  <span>Resume Game</span>
                </chakra.button>

                {/* 2. Settings (Stone) */}
                <chakra.button
                  className="palisade-pause-btn"
                  type="button"
                  position="relative"
                  display="flex"
                  alignItems="center"
                  justifyContent="center"
                  w="full"
                  minH="48px"
                  px="44px"
                  borderRadius="lg"
                  cursor="pointer"
                  bg="linear-gradient(180deg, #eee4d1 0%, #d2c0a1 100%)"
                  borderWidth="2px"
                  borderColor="#7c6647"
                  color="#2a2015"
                  fontFamily="heading"
                  fontSize="sm"
                  fontWeight="800"
                  letterSpacing="0.09em"
                  textTransform="uppercase"
                  boxShadow="0 4px 0 #5c4932, inset 0 1px 0 rgba(255, 252, 244, 0.82)"
                  _hover={{ borderColor: '#f2be54', filter: 'brightness(1.04)' }}
                  _active={{ transform: 'translateY(2px)' }}
                  onClick={() => setSubView('settings')}
                >
                  <Flex position="absolute" left="13px" align="center" aria-hidden="true">
                    <MenuSettingsGearIcon size={22} />
                  </Flex>
                  <span>Settings</span>
                </chakra.button>

                {/* 3. Leave Game (Stone) */}
                <chakra.button
                  className="palisade-pause-btn"
                  type="button"
                  position="relative"
                  display="flex"
                  alignItems="center"
                  justifyContent="center"
                  w="full"
                  minH="48px"
                  px="44px"
                  borderRadius="lg"
                  cursor="pointer"
                  bg="linear-gradient(180deg, #eee4d1 0%, #d2c0a1 100%)"
                  borderWidth="2px"
                  borderColor="#7c6647"
                  color="#2a2015"
                  fontFamily="heading"
                  fontSize="sm"
                  fontWeight="800"
                  letterSpacing="0.09em"
                  textTransform="uppercase"
                  boxShadow="0 4px 0 #5c4932, inset 0 1px 0 rgba(255, 252, 244, 0.82)"
                  _hover={{ borderColor: '#f2be54', filter: 'brightness(1.04)' }}
                  _active={{ transform: 'translateY(2px)' }}
                  onClick={onLeaveGame}
                >
                  <Flex position="absolute" left="14px" align="center" aria-hidden="true">
                    <PauseLeaveIcon size={20} />
                  </Flex>
                  <span>Leave Game</span>
                </chakra.button>

                {/* 4. End Game (Crimson — Host-only) */}
                {onEndGame && (
                  <PalisadeInfoBox
                    enabled={!isLeader}
                    content="Only the party leader can end the match for everyone."
                    placement="top"
                  >
                    <chakra.button
                      className="palisade-pause-btn"
                      type="button"
                      disabled={!isLeader}
                      position="relative"
                      display="flex"
                      alignItems="center"
                      justifyContent="center"
                      w="full"
                      minH="48px"
                      px="44px"
                      borderRadius="lg"
                      cursor={isLeader ? 'pointer' : 'not-allowed'}
                      opacity={isLeader ? 1 : 0.65}
                      bg="linear-gradient(180deg, #d65448 0%, #9b2920 100%)"
                      borderWidth="2px"
                      borderColor="#5f1610"
                      color="#fff5f3"
                      fontFamily="heading"
                      fontSize="sm"
                      fontWeight="800"
                      letterSpacing="0.09em"
                      textTransform="uppercase"
                      boxShadow="0 4px 0 #4d120e, inset 0 1px 0 rgba(255, 200, 194, 0.4)"
                      _hover={isLeader ? { filter: 'brightness(1.07)' } : undefined}
                      _active={isLeader ? { transform: 'translateY(2px)' } : undefined}
                      onClick={onEndGame}
                    >
                      <Flex position="absolute" left="13px" align="center" aria-hidden="true">
                        <PauseEndGameIcon size={22} />
                      </Flex>
                      <span>End Game</span>
                    </chakra.button>
                  </PalisadeInfoBox>
                )}
              </Stack>

              {/* Utilities drawer tucked neatly at bottom of pause card */}
              <Stack
                className="palisade-pause-footer"
                gap={2}
                w="full"
                pt={3}
                mt={0.5}
                borderTopWidth="1px"
                borderColor="rgba(217, 173, 102, 0.28)"
                align="center"
              >
                <CameraModeToggle
                  activeMode={cameraMode}
                  onChangeMode={onChangeCameraMode}
                />

                <Flex
                  w="full"
                  align="center"
                  justify="space-between"
                  gap={2}
                  px={2.5}
                  py={1.5}
                  borderRadius="md"
                  bg="rgba(18, 14, 10, 0.45)"
                  borderWidth="1px"
                  borderColor="rgba(185, 147, 89, 0.35)"
                >
                  <Stack gap={0} minW="0">
                    <Text fontSize="11px" fontWeight="700" color="#f5e9d0" truncate>
                      {gameName} · {playerCount} online
                    </Text>
                    <Text fontSize="10px" color="#c9baa0">
                      Code: <code>{roomId}</code>
                    </Text>
                  </Stack>

                  <HStack gap={1.5} flexShrink={0}>
                    <PalisadeButton
                      type="button"
                      size="xs"
                      minH="30px"
                      px={2}
                      variant={copied ? 'emerald' : 'stone'}
                      onClick={onCopyShareLink}
                    >
                      {copied ? (
                        <Check size={12} aria-hidden="true" />
                      ) : (
                        <Copy size={12} aria-hidden="true" />
                      )}
                      {copied ? 'Copied' : 'Copy'}
                    </PalisadeButton>
                    {onTogglePerfDebug && (
                      <PalisadeButton
                        type="button"
                        size="xs"
                        minH="30px"
                        minW="30px"
                        px={1.5}
                        variant={isPerfDebugOpen ? 'gold' : 'stone'}
                        aria-label="Toggle performance debug"
                        aria-pressed={isPerfDebugOpen}
                        onClick={onTogglePerfDebug}
                      >
                        <Activity size={12} aria-hidden="true" />
                      </PalisadeButton>
                    )}
                  </HStack>
                </Flex>

                <Text fontSize="11px" fontWeight="600" color="#d9ccb3">
                  {isTouchLayout ? 'Tap Resume or ≡ to continue' : 'ESC to resume'}
                </Text>
              </Stack>
            </Stack>
          </Box>
        </Box>
      )}
    </Flex>
  );
}
