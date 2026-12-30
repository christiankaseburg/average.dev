import { Box, Flex, HStack, Stack, Text, chakra } from '@chakra-ui/react';
import { Activity, Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { CameraModeId } from '../../engine/camera/CameraMode';
import { SettingsView } from '../settings/SettingsView';
import { useSettings } from '../settings/useSettings';
import {
  MenuSettingsGearIcon,
  OrnateModalFrame,
  Button,
  InfoBox,
  PauseEndGameIcon,
  PauseLeaveIcon,
  PauseResumeIcon,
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
 * Only mounts `useSettings()` when the user actually switches to the Settings sub-view,
 * eliminating settings subscriptions and draft state overhead while paused or playing.
 */
function PauseSettingsPane({ onBack }: { onBack: () => void }) {
  const settings = useSettings();
  return (
    <Box
      borderRadius="2xl"
      maxW="1040px"
      my="auto"
      px={{ base: 2, md: 4 }}
      py={2}
      w="full"
    >
      <SettingsView
        activeTab={settings.activeTab}
        embedded={true}
        settings={settings.draft}
        statusMessage={settings.statusMessage}
        themePreference={settings.draftTheme}
        onApply={() => void settings.handleApply()}
        onBack={onBack}
        onResetDefaults={settings.handleResetDefaults}
        onSettingChange={settings.updateDraft}
        onTabChange={settings.setActiveTab}
        onThemePreferenceChange={settings.setDraftTheme}
      />
    </Box>
  );
}

/**
 * In-game `PAUSED` Escape menu built on `OrnateModalFrame`.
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

  if (subView === 'settings') {
    return (
      <Flex
        align="flex-start"
        aria-label="Game settings"
        aria-modal="true"
        backdropFilter="blur(4px)"
        bg="rgba(10, 12, 16, 0.56)"
        inset={0}
        justify="center"
        overflowY="auto"
        overscrollBehavior="contain"
        pb="max(1.5rem, env(safe-area-inset-bottom, 0px))"
        pl="max(1rem, env(safe-area-inset-left, 0px))"
        position="fixed"
        pr="max(1rem, env(safe-area-inset-right, 0px))"
        pt="max(2.25rem, env(safe-area-inset-top, 0px))"
        role="dialog"
        zIndex={60}
        onPointerDown={(event) => event.stopPropagation()}
        onPointerUp={(event) => event.stopPropagation()}
        onWheel={(event) => event.stopPropagation()}
      >
        <PauseSettingsPane onBack={() => setSubView('menu')} />
      </Flex>
    );
  }

  const sideRails = (
    <>
      <Box
        aria-hidden="true"
        bg="linear-gradient(180deg, #d8c8ad 0%, #8c7858 50%, #d8c8ad 100%)"
        borderColor="#4f402d"
        borderRadius="full"
        borderWidth="1.5px"
        bottom="28px"
        left="-8px"
        pointerEvents="none"
        position="absolute"
        top="28px"
        w="10px"
      />
      <Box
        aria-hidden="true"
        bg="linear-gradient(180deg, #d8c8ad 0%, #8c7858 50%, #d8c8ad 100%)"
        borderColor="#4f402d"
        borderRadius="full"
        borderWidth="1.5px"
        bottom="28px"
        pointerEvents="none"
        position="absolute"
        right="-8px"
        top="28px"
        w="10px"
      />
    </>
  );

  return (
    <OrnateModalFrame
      ariaLabelledBy="palisade-paused-heading"
      backdropBg="rgba(10, 12, 16, 0.56)"
      frameClassName="palisade-pause-frame"
      maxW="364px"
      plaqueAs="h1"
      plaqueId="palisade-paused-heading"
      plaqueTitle="PAUSED"
      sideRails={sideRails}
      zIndex={60}
    >
      <Stack align="center" className="palisade-pause-stack" gap={3.5}>
        <Text
          color="#e3d3b4"
          fontFamily="heading"
          fontSize="xs"
          fontWeight="700"
          letterSpacing="0.24em"
          textTransform="uppercase"
        >
          Palisade
        </Text>

        <Stack className="palisade-pause-stack" gap={2.5} w="full">
          <chakra.button
            ref={resumeBtnRef}
            _active={{ transform: 'translateY(2px)' }}
            _focusVisible={{
              outlineColor: '#ffe082',
              outlineOffset: '2px',
              outlineWidth: '2px',
            }}
            _hover={{ filter: 'brightness(1.06)' }}
            alignItems="center"
            bg="linear-gradient(180deg, #f5be54 0%, #cc861e 100%)"
            borderColor="#804f0a"
            borderRadius="lg"
            borderWidth="2.5px"
            boxShadow="0 0 16px rgba(242, 190, 84, 0.45), 0 4px 0 #5c3605, inset 0 1px 0 rgba(255, 246, 206, 0.85)"
            className="palisade-pause-btn"
            color="#2a1804"
            cursor="pointer"
            display="flex"
            fontFamily="heading"
            fontSize="sm"
            fontWeight="800"
            justifyContent="center"
            letterSpacing="0.09em"
            minH="50px"
            position="relative"
            px="44px"
            textTransform="uppercase"
            type="button"
            w="full"
            onClick={onResume}
          >
            <Flex align="center" aria-hidden="true" left="14px" position="absolute">
              <PauseResumeIcon size={20} />
            </Flex>
            <span>Resume Game</span>
          </chakra.button>

          <chakra.button
            _active={{ transform: 'translateY(2px)' }}
            _hover={{ borderColor: '#f2be54', filter: 'brightness(1.04)' }}
            alignItems="center"
            bg="linear-gradient(180deg, #eee4d1 0%, #d2c0a1 100%)"
            borderColor="#7c6647"
            borderRadius="lg"
            borderWidth="2px"
            boxShadow="0 4px 0 #5c4932, inset 0 1px 0 rgba(255, 252, 244, 0.82)"
            className="palisade-pause-btn"
            color="#2a2015"
            cursor="pointer"
            display="flex"
            fontFamily="heading"
            fontSize="sm"
            fontWeight="800"
            justifyContent="center"
            letterSpacing="0.09em"
            minH="48px"
            position="relative"
            px="44px"
            textTransform="uppercase"
            type="button"
            w="full"
            onClick={() => setSubView('settings')}
          >
            <Flex align="center" aria-hidden="true" left="13px" position="absolute">
              <MenuSettingsGearIcon size={22} />
            </Flex>
            <span>Settings</span>
          </chakra.button>

          <chakra.button
            _active={{ transform: 'translateY(2px)' }}
            _hover={{ borderColor: '#f2be54', filter: 'brightness(1.04)' }}
            alignItems="center"
            bg="linear-gradient(180deg, #eee4d1 0%, #d2c0a1 100%)"
            borderColor="#7c6647"
            borderRadius="lg"
            borderWidth="2px"
            boxShadow="0 4px 0 #5c4932, inset 0 1px 0 rgba(255, 252, 244, 0.82)"
            className="palisade-pause-btn"
            color="#2a2015"
            cursor="pointer"
            display="flex"
            fontFamily="heading"
            fontSize="sm"
            fontWeight="800"
            justifyContent="center"
            letterSpacing="0.09em"
            minH="48px"
            position="relative"
            px="44px"
            textTransform="uppercase"
            type="button"
            w="full"
            onClick={onLeaveGame}
          >
            <Flex align="center" aria-hidden="true" left="14px" position="absolute">
              <PauseLeaveIcon size={20} />
            </Flex>
            <span>Leave Game</span>
          </chakra.button>

          {onEndGame && (
            <InfoBox
              content="Only the party leader can end the match for everyone."
              enabled={!isLeader}
              placement="top"
            >
              <chakra.button
                _active={isLeader ? { transform: 'translateY(2px)' } : undefined}
                _hover={isLeader ? { filter: 'brightness(1.07)' } : undefined}
                alignItems="center"
                bg="linear-gradient(180deg, #d65448 0%, #9b2920 100%)"
                borderColor="#5f1610"
                borderRadius="lg"
                borderWidth="2px"
                boxShadow="0 4px 0 #4d120e, inset 0 1px 0 rgba(255, 200, 194, 0.4)"
                className="palisade-pause-btn"
                color="#fff5f3"
                cursor={isLeader ? 'pointer' : 'not-allowed'}
                disabled={!isLeader}
                display="flex"
                fontFamily="heading"
                fontSize="sm"
                fontWeight="800"
                justifyContent="center"
                letterSpacing="0.09em"
                minH="48px"
                opacity={isLeader ? 1 : 0.65}
                position="relative"
                px="44px"
                textTransform="uppercase"
                type="button"
                w="full"
                onClick={onEndGame}
              >
                <Flex align="center" aria-hidden="true" left="13px" position="absolute">
                  <PauseEndGameIcon size={22} />
                </Flex>
                <span>End Game</span>
              </chakra.button>
            </InfoBox>
          )}
        </Stack>

        <Stack
          align="center"
          borderColor="rgba(217, 173, 102, 0.28)"
          borderTopWidth="1px"
          className="palisade-pause-footer"
          gap={2}
          mt={0.5}
          pt={3}
          w="full"
        >
          <CameraModeToggle
            activeMode={cameraMode}
            onChangeMode={onChangeCameraMode}
          />

          <Flex
            align="center"
            bg="rgba(18, 14, 10, 0.45)"
            borderColor="rgba(185, 147, 89, 0.35)"
            borderRadius="md"
            borderWidth="1px"
            gap={2}
            justify="space-between"
            px={2.5}
            py={1.5}
            w="full"
          >
            <Stack gap={0} minW="0">
              <Text color="#f5e9d0" fontSize="11px" fontWeight="700" truncate>
                {gameName} · {playerCount} online
              </Text>
              <Text color="#c9baa0" fontSize="10px">
                Code: <code>{roomId}</code>
              </Text>
            </Stack>

            <HStack flexShrink={0} gap={1.5}>
              <Button
                minH="30px"
                px={2}
                size="xs"
                type="button"
                variant={copied ? 'emerald' : 'stone'}
                onClick={onCopyShareLink}
              >
                {copied ? (
                  <Check aria-hidden="true" size={12} />
                ) : (
                  <Copy aria-hidden="true" size={12} />
                )}
                {copied ? 'Copied' : 'Copy'}
              </Button>
              {onTogglePerfDebug && (
                <Button
                  aria-label="Toggle performance debug"
                  aria-pressed={isPerfDebugOpen}
                  minH="30px"
                  minW="30px"
                  px={1.5}
                  size="xs"
                  type="button"
                  variant={isPerfDebugOpen ? 'gold' : 'stone'}
                  onClick={onTogglePerfDebug}
                >
                  <Activity aria-hidden="true" size={12} />
                </Button>
              )}
            </HStack>
          </Flex>

          <Text color="#d9ccb3" fontSize="11px" fontWeight="600">
            {isTouchLayout ? 'Tap Resume or ≡ to continue' : 'ESC to resume'}
          </Text>
        </Stack>
      </Stack>
    </OrnateModalFrame>
  );
}
