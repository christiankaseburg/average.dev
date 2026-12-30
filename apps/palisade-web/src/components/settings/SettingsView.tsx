import {
  Box,
  Flex,
  Grid,
  HStack,
  SimpleGrid,
  Stack,
  Text,
} from '@chakra-ui/react';
import { ArrowLeft, Music, Volume2 } from 'lucide-react';
import {
  CrossedSpearsIcon,
  LyreIcon,
  Button,
  PageLayout,
  Panel,
  Select,
  Slider,
  Switch,
  Tabs,
  SpartanHelmetIcon,
} from '../ui';
import type { ThemePreference } from '../../context/ThemeContext';
import type { CameraModeId } from '../../engine/camera/CameraMode';
import type {
  FpsLimitOption,
  GraphicsQuality,
  ResolutionScaleOption,
  ScoreboardInputMode,
  UserSettings,
} from '../../preferences/userSettingsStore';
import type { SettingsTabId } from './useSettings';

export interface SettingsViewProps {
  activeTab: SettingsTabId;
  settings: UserSettings;
  themePreference: ThemePreference;
  statusMessage?: string;
  embedded?: boolean;
  onTabChange: (tab: SettingsTabId) => void;
  onSettingChange: <K extends keyof UserSettings>(
    key: K,
    value: UserSettings[K]
  ) => void;
  onThemePreferenceChange: (pref: ThemePreference) => void;
  onApply: () => void;
  onResetDefaults: () => void;
  onBack: () => void;
}

const KEYBIND_REFERENCE: ReadonlyArray<{ key: string; action: string }> = [
  { key: 'WASD', action: 'Move character' },
  { key: 'Space', action: 'Jump' },
  { key: 'Left Click', action: 'Attack / Hold combo' },
  { key: 'Q', action: 'Cast Mage Special Skill' },
  { key: 'Tab', action: 'Duel Scoreboard (Hold / Toggle)' },
  { key: 'Middle / Right Drag', action: 'Orbit 3/4 camera' },
  { key: 'Arrow Keys', action: 'Orbit 3/4 camera' },
  { key: 'B', action: 'Toggle Build Mode' },
  { key: 'R', action: 'Rotate structure 90°' },
  { key: 'E', action: 'Interact with gate/object' },
  { key: 'M', action: 'Expand / collapse minimap' },
  { key: 'ESC', action: 'Pause / Game Menu' },
  { key: 'F3', action: 'Performance debug window' },
];

const QUALITY_OPTIONS: ReadonlyArray<{ value: GraphicsQuality; label: string }> = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

const RESOLUTION_OPTIONS = [
  { value: '100', label: 'Native (100%)' },
  { value: '85', label: 'Balanced (85%)' },
  { value: '70', label: 'Performance (70%)' },
];

const FPS_LIMIT_OPTIONS: ReadonlyArray<{ value: FpsLimitOption; label: string }> = [
  { value: '60', label: '60 FPS (Recommended)' },
  { value: '30', label: '30 FPS (Battery Saver)' },
  { value: 'uncapped', label: 'Display Native (Uncapped)' },
];

const CAMERA_OPTIONS = [
  { value: 'three-quarter', label: '3/4 View' },
  { value: 'third-person', label: '3rd Person' },
  { value: 'free-orbit', label: 'Free Cam' },
];

const SCOREBOARD_MODE_OPTIONS: ReadonlyArray<{ value: ScoreboardInputMode; label: string }> = [
  { value: 'hold', label: 'Hold Tab' },
  { value: 'toggle', label: 'Toggle on Tab' },
];

const THEME_OPTIONS: ReadonlyArray<{ value: ThemePreference; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];

/**
 * Carved stone Settings dialog matching the Palisade reference design across
 * Audio, Graphics, and Controls tabs in both Light and Dark mode. Each tab
 * displays strictly its own category options.
 */
export function SettingsView({
  activeTab,
  settings,
  themePreference,
  statusMessage = '',
  embedded = false,
  onTabChange,
  onSettingChange,
  onThemePreferenceChange,
  onApply,
  onResetDefaults,
  onBack,
}: SettingsViewProps) {
  const tabItems = [
    { id: 'audio' as const, label: 'Audio', icon: <LyreIcon size={16} /> },
    { id: 'graphics' as const, label: 'Graphics', icon: <SpartanHelmetIcon size={16} /> },
    { id: 'controls' as const, label: 'Controls', icon: <CrossedSpearsIcon size={16} /> },
  ];

  const audioPanel = (
    <Box
      bg="var(--palisade-panel-recessed)"
      borderColor="var(--palisade-panel-border)"
      borderRadius="lg"
      borderWidth="1.5px"
      mx="auto"
      p={{ base: 4, md: 5 }}
      w="full"
    >
      <HStack
        borderBottomWidth="1px"
        borderColor="var(--palisade-panel-border)"
        color="var(--palisade-heading-accent)"
        gap={2}
        justify="center"
        mb={4}
        pb={2}
      >
        <LyreIcon size={18} />
        <Text
          color="var(--palisade-heading)"
          fontFamily="heading"
          fontSize="sm"
          fontWeight="700"
          letterSpacing="0.14em"
          textTransform="uppercase"
        >
          Audio
        </Text>
      </HStack>

      <Stack gap={4}>
        <Slider
          icon={<Volume2 size={18} />}
          label="Master Volume"
          value={settings.masterVolume}
          onValueChange={(value) => onSettingChange('masterVolume', value)}
        />
        <Slider
          icon={<Music size={18} />}
          label="Music"
          value={settings.musicVolume}
          onValueChange={(value) => onSettingChange('musicVolume', value)}
        />
        <Slider
          icon={<Volume2 size={18} />}
          label="Sound Effects"
          value={settings.sfxVolume}
          onValueChange={(value) => onSettingChange('sfxVolume', value)}
        />
        <Text color="var(--palisade-text-muted)" fontSize="xs">
          Audio preferences save locally for upcoming sound engine integration.
        </Text>
      </Stack>
    </Box>
  );

  const graphicsPanel = (
    <Box
      bg="var(--palisade-panel-recessed)"
      borderColor="var(--palisade-panel-border)"
      borderRadius="lg"
      borderWidth="1.5px"
      mx="auto"
      p={{ base: 4, md: 5 }}
      w="full"
    >
      <HStack
        borderBottomWidth="1px"
        borderColor="var(--palisade-panel-border)"
        color="var(--palisade-heading-accent)"
        gap={2}
        justify="center"
        mb={4}
        pb={2}
      >
        <SpartanHelmetIcon size={18} />
        <Text
          color="var(--palisade-heading)"
          fontFamily="heading"
          fontSize="sm"
          fontWeight="700"
          letterSpacing="0.14em"
          textTransform="uppercase"
        >
          Graphics
        </Text>
      </HStack>

      <Stack gap={4}>
        <Stack gap={1.5}>
          <Text color="var(--palisade-text)" fontSize="sm" fontWeight="600">
            Graphics Quality
          </Text>
          <SimpleGrid columns={3} gap={2}>
            {QUALITY_OPTIONS.map((option) => {
              const isSelected = settings.graphicsQuality === option.value;
              return (
                <Button
                  key={option.value}
                  aria-pressed={isSelected}
                  fontSize="xs"
                  minH="38px"
                  size="sm"
                  type="button"
                  variant={isSelected ? 'gold' : 'stone'}
                  onClick={() => onSettingChange('graphicsQuality', option.value)}
                >
                  {option.label}
                </Button>
              );
            })}
          </SimpleGrid>
        </Stack>

        <Flex align="center" flexWrap="wrap" gap={3} justify="space-between">
          <Text color="var(--palisade-text)" fontSize="sm" fontWeight="600">
            Resolution Scale
          </Text>
          <Select
            ariaLabel="Resolution Scale"
            options={RESOLUTION_OPTIONS}
            value={settings.resolutionScale}
            onValueChange={(value) =>
              onSettingChange('resolutionScale', value as ResolutionScaleOption)
            }
          />
        </Flex>

        <Flex align="center" flexWrap="wrap" gap={3} justify="space-between">
          <Text color="var(--palisade-text)" fontSize="sm" fontWeight="600">
            Frame Rate Cap
          </Text>
          <Select
            ariaLabel="Frame Rate Cap"
            options={FPS_LIMIT_OPTIONS}
            value={settings.fpsLimit}
            onValueChange={(value) =>
              onSettingChange('fpsLimit', value as FpsLimitOption)
            }
          />
        </Flex>

        <Stack gap={1.5}>
          <Text color="var(--palisade-text)" fontSize="sm" fontWeight="600">
            Theme Preference
          </Text>
          <SimpleGrid columns={3} gap={2}>
            {THEME_OPTIONS.map((option) => {
              const isSelected = themePreference === option.value;
              return (
                <Button
                  key={option.value}
                  aria-pressed={isSelected}
                  fontSize="xs"
                  minH="38px"
                  size="sm"
                  type="button"
                  variant={isSelected ? 'gold' : 'stone'}
                  onClick={() => onThemePreferenceChange(option.value)}
                >
                  {option.label}
                </Button>
              );
            })}
          </SimpleGrid>
        </Stack>

        <Stack gap={1}>
          <Switch
            checked={settings.fullscreen}
            label="Fullscreen"
            onCheckedChange={(checked) => onSettingChange('fullscreen', checked)}
          />
          <Switch
            checked={settings.shadowsEnabled}
            label="Shadows"
            onCheckedChange={(checked) => onSettingChange('shadowsEnabled', checked)}
          />
          <Switch
            checked={settings.bloomEnabled}
            label="Bloom Effects"
            onCheckedChange={(checked) => onSettingChange('bloomEnabled', checked)}
          />
        </Stack>

        <Text color="var(--palisade-text-muted)" fontSize="xs">
          Browser V-Sync is always enabled automatically. Capping to 60 FPS reduces heat
          and battery usage on 120Hz displays.
        </Text>
      </Stack>
    </Box>
  );

  const controlsPanel = (
    <Grid gap={4} templateColumns={{ base: '1fr', md: '1fr 1.15fr' }}>
      <Box
        bg="var(--palisade-panel-recessed)"
        borderColor="var(--palisade-panel-border)"
        borderRadius="lg"
        borderWidth="1.5px"
        p={{ base: 4, md: 5 }}
      >
        <Stack gap={4}>
          <Flex align="center" flexWrap="wrap" gap={3} justify="space-between">
            <Text color="var(--palisade-text)" fontSize="sm" fontWeight="600">
              Default Camera
            </Text>
            <Select
              ariaLabel="Default Camera"
              options={CAMERA_OPTIONS}
              value={settings.defaultCameraMode}
              onValueChange={(value) =>
                onSettingChange('defaultCameraMode', value as CameraModeId)
              }
            />
          </Flex>
          <Flex align="center" flexWrap="wrap" gap={3} justify="space-between">
            <Text color="var(--palisade-text)" fontSize="sm" fontWeight="600">
              Scoreboard Key (Tab)
            </Text>
            <Select
              ariaLabel="Scoreboard Key Mode"
              options={SCOREBOARD_MODE_OPTIONS}
              value={settings.scoreboardInputMode}
              onValueChange={(value) =>
                onSettingChange('scoreboardInputMode', value as ScoreboardInputMode)
              }
            />
          </Flex>
          <Switch
            checked={settings.showControlHints}
            label="Show Control Hints"
            onCheckedChange={(checked) => onSettingChange('showControlHints', checked)}
          />
          <Text color="var(--palisade-text-muted)" fontSize="xs">
            Touch players receive a movement stick plus Jump and Build buttons in
            landscape gameplay. Tap or hold on the screen to attack, and use two fingers
            to zoom or orbit the camera.
          </Text>
        </Stack>
      </Box>

      <Box
        bg="var(--palisade-panel-recessed)"
        borderColor="var(--palisade-panel-border)"
        borderRadius="lg"
        borderWidth="1.5px"
        p={{ base: 4, md: 5 }}
      >
        <Text
          color="var(--palisade-heading-accent)"
          fontFamily="heading"
          fontSize="xs"
          fontWeight="700"
          letterSpacing="0.12em"
          mb={3}
          textTransform="uppercase"
        >
          Keybindings Reference
        </Text>
        <Stack gap={1.5}>
          {KEYBIND_REFERENCE.map((item) => (
            <Flex
              key={item.key}
              align="center"
              borderBottomWidth="1px"
              borderColor="var(--palisade-panel-border)"
              fontSize="xs"
              gap={3}
              justify="space-between"
              pb={1.5}
            >
              <Box
                as="kbd"
                bg="var(--palisade-panel-bg-strong)"
                borderColor="var(--palisade-panel-border-strong)"
                borderRadius="sm"
                borderWidth="1px"
                color="var(--palisade-text)"
                fontWeight="700"
                px={2}
                py={0.5}
              >
                {item.key}
              </Box>
              <Text color="var(--palisade-text-muted)">{item.action}</Text>
            </Flex>
          ))}
        </Stack>
      </Box>
    </Grid>
  );

  const settingsPanel = (
    <Panel
      cornerStyle="meander"
      mt={embedded ? 3 : 1}
      p={{ base: 4, md: 6 }}
      showLaurels={embedded}
      showMeander={true}
      title={embedded ? 'Settings' : undefined}
      variant="stone"
      w="full"
    >
      <Stack gap={5}>
        <Flex justify="center">
          <Tabs<SettingsTabId>
            activeId={activeTab}
            ariaLabel="Settings categories"
            items={tabItems}
            onSelect={onTabChange}
          />
        </Flex>

        {activeTab === 'audio' ? (
          <Box aria-label="Audio settings" maxW="640px" mx="auto" role="tabpanel" w="full">
            {audioPanel}
          </Box>
        ) : activeTab === 'graphics' ? (
          <Box aria-label="Graphics settings" maxW="640px" mx="auto" role="tabpanel" w="full">
            {graphicsPanel}
          </Box>
        ) : (
          <Box aria-label="Controls settings" role="tabpanel">
            {controlsPanel}
          </Box>
        )}

        {statusMessage && (
          <Text
            color="var(--palisade-heading-accent)"
            fontSize="xs"
            fontWeight="700"
            role="status"
            textAlign="center"
          >
            {statusMessage}
          </Text>
        )}

        {/* Bottom Action Bar */}
        <Flex
          align="center"
          borderColor="var(--palisade-panel-border)"
          borderTopWidth="1.5px"
          flexWrap="wrap"
          gap={3}
          justify="space-between"
          pt={3}
        >
          <HStack flexWrap="wrap" gap={2.5}>
            <Button size="sm" type="button" variant="stone" onClick={onResetDefaults}>
              Reset Defaults
            </Button>
            {embedded && (
              <Button size="sm" type="button" variant="stone" onClick={onBack}>
                <ArrowLeft aria-hidden="true" size={15} />
                Back
              </Button>
            )}
          </HStack>

          <Button minW="140px" size="md" type="button" variant="gold" onClick={onApply}>
            Apply
          </Button>
        </Flex>
      </Stack>
    </Panel>
  );

  if (embedded) {
    return (
      <Stack gap={{ base: 3, md: 4 }} maxW="960px" mx="auto" py={{ base: 1, md: 2 }} w="full">
        {settingsPanel}
      </Stack>
    );
  }

  return (
    <PageLayout
      backLabel="Back to Menu"
      contentMaxW="960px"
      showThemeToggle={true}
      subtitle="Settings"
      onBack={onBack}
    >
      {settingsPanel}
    </PageLayout>
  );
}