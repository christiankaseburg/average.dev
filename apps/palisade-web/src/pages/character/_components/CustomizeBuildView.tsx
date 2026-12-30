import {
  Badge,
  Box,
  Flex,
  Grid,
  HStack,
  Input,
  SimpleGrid,
  Spinner,
  Stack,
  Text,
  chakra,
} from '@chakra-ui/react';
import {
  Check,
  Copy,
  Flame,
  Lock,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import type { ReactNode } from 'react';
import {
  BUILD_GEAR_SLOT_IDS,
  CLASS_PROFILES,
  getAllowedWeaponIdsForClass,
  getInventoryGearForSlot,
  getInventoryItemsByCategory,
  getSkillDefinition,
  getWeaponDefinition,
  type AssetDefinition,
  type BuildGearSlotId,
  type CharacterBuildType,
  type CustomizableMaterialDefinition,
  type PlayerBuild,
  type SkillDefinition,
  type SkillId,
  type WeaponId,
} from '@average.dev/palisade-shared';
import { CharacterAppearanceControls } from '../../../components/character/CharacterAppearanceControls';
import type { ModelViewerStatus } from '../../../components/preview/useModelViewer';
import {
  Button,
  InfoBox,
  PageLayout,
  Panel,
  Select,
  StoneCornerMedallionSvg,
  Tabs,
} from '../../../components/ui';
import type { CustomizeBuildTab } from './useCustomizeBuild';

const GEAR_SLOT_LABELS: Readonly<Record<BuildGearSlotId, string>> = {
  helm: 'Helm',
  body: 'Body Armor',
  legs: 'Leggings',
  boots: 'Boots',
  gloves: 'Gloves',
  belt: 'Belt',
  cape: 'Cape',
};

export interface CustomizeBuildViewProps {
  playerName: string;
  builds: readonly PlayerBuild[];
  defaultBuildId: string;
  draft: PlayerBuild;
  activeTab: CustomizeBuildTab;
  inventoryIds: readonly string[];
  classSkills: readonly SkillDefinition[];
  previewWeaponId: WeaponId;
  isDirty: boolean;
  isDefaultBuild: boolean;
  canDeleteBuild: boolean;
  saveFeedback: boolean;
  viewerStatus: ModelViewerStatus;
  viewerError?: string;
  viewport?: ReactNode;
  hairOptions: readonly AssetDefinition[];
  facialHairOptions: readonly AssetDefinition[];
  customizableSlots: readonly CustomizableMaterialDefinition[];
  activeColors: Readonly<Record<string, string>>;
  hasAppearanceOverrides: boolean;
  onSelectTab: (tab: CustomizeBuildTab) => void;
  onSelectBuild: (buildId: string) => void;
  onCreateBuild: () => void;
  onDuplicateBuild: () => void;
  onDeleteBuild: () => void;
  onSetAsDefault: () => void;
  onPlayerNameChange: (name: string) => void;
  onBuildNameChange: (name: string) => void;
  onClassChange: (classType: CharacterBuildType) => void;
  onSelectHair: (key: string | null) => void;
  onSelectFacialHair: (key: string | null) => void;
  onSelectMaterialColor: (materialNames: readonly string[], hex: string) => void;
  onResetAppearance: () => void;
  onToggleWeapon: (weaponId: WeaponId) => void;
  onSelectGearSlot: (slot: BuildGearSlotId, assetKey: string | null) => void;
  onSelectSpecialSkill: (skillId: SkillId | null) => void;
  onSelectPreviewWeapon: (weaponId: WeaponId) => void;
  onPreviewSkill: () => void;
  onSaveBuild: () => void;
  onDiscardChanges: () => void;
  onResetCamera: () => void;
  onRetry: () => void;
  onBack: () => void;
}

/**
 * Multi-build customization studio replacing the legacy single-character screen.
 * Preserves the carved stone, bronze filigree, olive laurel, and Greek-key theme.
 */
export function CustomizeBuildView({
  playerName,
  builds,
  defaultBuildId,
  draft,
  activeTab,
  inventoryIds,
  classSkills,
  previewWeaponId,
  isDirty,
  isDefaultBuild,
  canDeleteBuild,
  saveFeedback,
  viewerStatus,
  viewerError = '',
  viewport,
  hairOptions,
  facialHairOptions,
  customizableSlots,
  activeColors,
  hasAppearanceOverrides,
  onSelectTab,
  onSelectBuild,
  onCreateBuild,
  onDuplicateBuild,
  onDeleteBuild,
  onSetAsDefault,
  onPlayerNameChange,
  onBuildNameChange,
  onClassChange,
  onSelectHair,
  onSelectFacialHair,
  onSelectMaterialColor,
  onResetAppearance,
  onToggleWeapon,
  onSelectGearSlot,
  onSelectSpecialSkill,
  onSelectPreviewWeapon,
  onPreviewSkill,
  onSaveBuild,
  onDiscardChanges,
  onResetCamera,
  onRetry,
  onBack,
}: CustomizeBuildViewProps) {
  const displayNamePreview = playerName.trim() || 'Settler';
  const buildOptions = builds.map((b) => ({
    value: b.id,
    label: `${b.name} (${CLASS_PROFILES[b.classType].label})${b.id === defaultBuildId ? ' ★' : ''}`,
  }));
  const classWeapons = getAllowedWeaponIdsForClass(draft.classType);
  const weaponInventory = getInventoryItemsByCategory('weapon').filter(
    (item) => !item.requiredClass || item.requiredClass === draft.classType
  );
  const inventorySet = new Set(inventoryIds);

  return (
    <PageLayout
      backLabel="Back to Menu"
      contentMaxW="1220px"
      showThemeToggle={true}
      subtitle="Customize Build"
      onBack={onBack}
    >
      <Grid
        alignItems="stretch"
        gap={5}
        mt={1}
        templateColumns={{ base: '1fr', lg: 'minmax(0, 1.05fr) minmax(380px, 500px)' }}
        w="full"
      >
        {/* Left: Live 3D Build Preview */}
        <Panel
          cornerStyle="laurel"
          display="flex"
          flexDirection="column"
          gap={2.5}
          p={{ base: 3.5, md: 5 }}
          variant="stone"
          w="full"
        >
          <Box
            bg="#151b24"
            borderColor="var(--palisade-panel-border-strong)"
            borderRadius="lg"
            borderWidth="2px"
            boxShadow="inset 0 0 24px rgba(0, 0, 0, 0.45)"
            flex="1"
            h={{ base: '340px', sm: '420px', lg: '540px' }}
            minH="320px"
            overflow="hidden"
            position="relative"
            w="full"
          >
            <Box aria-hidden="true" left="0" pointerEvents="none" position="absolute" top="0" zIndex={3}>
              <StoneCornerMedallionSvg corner="tl" isDark={true} variant="filigree" />
            </Box>
            <Box aria-hidden="true" pointerEvents="none" position="absolute" right="0" top="0" zIndex={3}>
              <StoneCornerMedallionSvg corner="tr" isDark={true} variant="filigree" />
            </Box>
            <Box aria-hidden="true" bottom="0" left="0" pointerEvents="none" position="absolute" zIndex={3}>
              <StoneCornerMedallionSvg corner="bl" isDark={true} variant="filigree" />
            </Box>
            <Box aria-hidden="true" bottom="0" pointerEvents="none" position="absolute" right="0" zIndex={3}>
              <StoneCornerMedallionSvg corner="br" isDark={true} variant="filigree" />
            </Box>

            {viewport}

            {viewerStatus === 'loading' && (
              <Flex
                align="center"
                bg="rgba(18, 19, 21, 0.88)"
                direction="column"
                gap={3}
                inset={0}
                justify="center"
                position="absolute"
              >
                <Spinner color="banner.400" size="lg" />
                <Text color="#d8d1c2" fontSize="sm">
                  Loading build preview…
                </Text>
              </Flex>
            )}

            {viewerStatus === 'error' && (
              <Flex
                align="center"
                bg="rgba(18, 19, 21, 0.94)"
                direction="column"
                gap={3}
                inset={0}
                justify="center"
                p={6}
                position="absolute"
                textAlign="center"
              >
                <Text color="#feb2b2" fontSize="sm" fontWeight="600">
                  {viewerError || 'Failed to load character model.'}
                </Text>
                <Button size="sm" variant="gold" onClick={onRetry}>
                  Retry
                </Button>
              </Flex>
            )}

            {/* Floating top bar inside 3D frame */}
            <Flex
              align="center"
              justify="space-between"
              left={3}
              pointerEvents="none"
              position="absolute"
              right={3}
              top={3}
              zIndex={4}
            >
              <HStack gap={1.5}>
                <Badge
                  bg="rgba(18, 19, 21, 0.84)"
                  borderColor="#c9963f"
                  borderRadius="full"
                  borderWidth="1.5px"
                  color="#f7e8c4"
                  fontFamily="heading"
                  fontSize="xs"
                  fontWeight="700"
                  letterSpacing="0.06em"
                  px={3}
                  py={1}
                  variant="plain"
                >
                  {displayNamePreview} · {draft.name}
                </Badge>
                {isDefaultBuild && (
                  <Badge
                    bg="rgba(180, 125, 22, 0.92)"
                    borderColor="#f5c96a"
                    borderRadius="full"
                    borderWidth="1px"
                    color="#1f1202"
                    fontSize="10px"
                    fontWeight="800"
                    px={2}
                    py={0.5}
                    variant="plain"
                  >
                    Default
                  </Badge>
                )}
              </HStack>

              <Box pointerEvents="auto">
                <InfoBox content="Reset Camera" placement="left" triggerOnClick={false}>
                  <Button
                    aria-label="Reset camera"
                    minH="34px"
                    minW="34px"
                    px={2}
                    size="xs"
                    variant="stone"
                    onClick={onResetCamera}
                  >
                    <RotateCcw aria-hidden="true" size={14} />
                  </Button>
                </InfoBox>
              </Box>
            </Flex>

            {/* Bottom weapon & skill preview bar inside 3D viewport */}
            <Flex
              align="center"
              bottom={3}
              flexWrap="wrap"
              gap={1.5}
              justify="center"
              left={3}
              position="absolute"
              right={3}
              zIndex={4}
            >
              {draft.weaponIds.map((weaponId) => {
                const def = getWeaponDefinition(weaponId);
                const isSelected = previewWeaponId === weaponId;
                return (
                  <Button
                    key={weaponId}
                    minH="30px"
                    px={2.5}
                    size="xs"
                    variant={isSelected ? 'gold' : 'stone'}
                    onClick={() => onSelectPreviewWeapon(weaponId)}
                  >
                    {def?.shortLabel ?? weaponId}
                  </Button>
                );
              })}
              {draft.classType === 'mage' && draft.specialSkillId && (
                <Button
                  minH="30px"
                  px={2.5}
                  size="xs"
                  variant="crimson"
                  onClick={onPreviewSkill}
                >
                  <Flame aria-hidden="true" size={13} />
                  Preview Skill
                </Button>
              )}
            </Flex>
          </Box>

          <Text color="var(--palisade-text-muted)" fontSize="xs" textAlign="center">
            Drag to orbit · Scroll to zoom · Previewing {CLASS_PROFILES[draft.classType].label}
          </Text>
        </Panel>

        {/* Right: Build Management, Tabs & Explicit Save Bar */}
        <Panel
          cornerStyle="meander"
          display="flex"
          flexDirection="column"
          gap={3.5}
          p={{ base: 4, md: 5 }}
          showLaurels={true}
          title="Build Forge"
          variant="stone"
          w="full"
        >
          {/* Build Selector & Actions */}
          <Stack
            bg="var(--palisade-panel-recessed)"
            borderColor="var(--palisade-panel-border)"
            borderRadius="lg"
            borderWidth="1.5px"
            gap={2.5}
            p={3}
          >
            <Select
              ariaLabel="Select build to edit"
              label="Active Build"
              options={buildOptions}
              value={draft.id}
              onValueChange={onSelectBuild}
            />
            <HStack flexWrap="wrap" gap={1.5}>
              <Button
                minH="34px"
                px={2.5}
                size="xs"
                variant="stone"
                onClick={onCreateBuild}
              >
                <Plus aria-hidden="true" size={13} />
                New
              </Button>
              <Button
                minH="34px"
                px={2.5}
                size="xs"
                variant="stone"
                onClick={onDuplicateBuild}
              >
                <Copy aria-hidden="true" size={13} />
                Duplicate
              </Button>
              <Button
                disabled={isDefaultBuild}
                minH="34px"
                px={2.5}
                size="xs"
                variant={isDefaultBuild ? 'gold' : 'stone'}
                onClick={onSetAsDefault}
              >
                <Star aria-hidden="true" size={13} />
                {isDefaultBuild ? 'Default Build' : 'Set Default'}
              </Button>
              <Button
                disabled={!canDeleteBuild}
                minH="34px"
                px={2.5}
                size="xs"
                variant="crimson"
                onClick={onDeleteBuild}
              >
                <Trash2 aria-hidden="true" size={13} />
                Delete
              </Button>
            </HStack>
          </Stack>

          {/* Identity & Class */}
          <SimpleGrid columns={{ base: 1, sm: 2 }} gap={2.5}>
            <Box>
              <chakra.label
                color="var(--palisade-text-muted)"
                display="block"
                fontSize="11px"
                fontWeight="700"
                htmlFor="build-display-name"
                letterSpacing="0.1em"
                mb={1}
                textTransform="uppercase"
              >
                Display Name
              </chakra.label>
              <Input
                bg="var(--palisade-input-bg)"
                borderColor="var(--palisade-input-border)"
                borderWidth="1.5px"
                color="var(--palisade-text)"
                id="build-display-name"
                maxLength={24}
                minH="40px"
                placeholder="Settler"
                value={playerName}
                onChange={(event) => onPlayerNameChange(event.target.value)}
              />
            </Box>
            <Box>
              <chakra.label
                color="var(--palisade-text-muted)"
                display="block"
                fontSize="11px"
                fontWeight="700"
                htmlFor="build-profile-name"
                letterSpacing="0.1em"
                mb={1}
                textTransform="uppercase"
              >
                Build Name
              </chakra.label>
              <Input
                bg="var(--palisade-input-bg)"
                borderColor="var(--palisade-input-border)"
                borderWidth="1.5px"
                color="var(--palisade-text)"
                id="build-profile-name"
                maxLength={28}
                minH="40px"
                placeholder="Iron Vanguard"
                value={draft.name}
                onChange={(event) => onBuildNameChange(event.target.value)}
              />
            </Box>
          </SimpleGrid>

          {/* Class Toggle */}
          <SimpleGrid columns={2} gap={2}>
            {(['regular', 'mage'] as const).map((classType) => {
              const profile = CLASS_PROFILES[classType];
              const active = draft.classType === classType;
              return (
                <Button
                  key={classType}
                  aria-pressed={active}
                  minH="38px"
                  size="sm"
                  variant={active ? 'gold' : 'stone'}
                  onClick={() => onClassChange(classType)}
                >
                  {classType === 'mage' ? (
                    <Sparkles aria-hidden="true" size={14} />
                  ) : (
                    <Shield aria-hidden="true" size={14} />
                  )}
                  {profile.label}
                </Button>
              );
            })}
          </SimpleGrid>

          {/* Editor Tabs */}
          <Tabs<CustomizeBuildTab>
            activeId={activeTab}
            ariaLabel="Build editor sections"
            items={[
              { id: 'appearance', label: 'Appearance' },
              { id: 'gear', label: 'Gear & Weapons' },
              { id: 'skills', label: 'Skills' },
            ]}
            onSelect={onSelectTab}
          />

          {/* Scrollable Tab Body */}
          <Box flex="1" maxH={{ base: '360px', lg: '310px' }} minH="220px" overflowY="auto" pr={1}>
            {activeTab === 'appearance' && (
              <CharacterAppearanceControls
                activeColors={activeColors}
                customizableSlots={customizableSlots}
                facialHairAssetKey={draft.appearance.facialHairAssetKey}
                facialHairOptions={facialHairOptions}
                hairAssetKey={draft.appearance.hairAssetKey}
                hairOptions={hairOptions}
                hasSavedOverrides={hasAppearanceOverrides}
                onResetAppearance={onResetAppearance}
                onSelectFacialHair={onSelectFacialHair}
                onSelectHair={onSelectHair}
                onSelectMaterialColor={onSelectMaterialColor}
              />
            )}

            {activeTab === 'gear' && (
              <Stack gap={4}>
                {/* Weapons */}
                <Stack gap={2}>
                  <Text
                    color="var(--palisade-text-muted)"
                    fontSize="11px"
                    fontWeight="700"
                    letterSpacing="0.12em"
                    textTransform="uppercase"
                  >
                    Equipped Weapons (Shared Inventory)
                  </Text>
                  {draft.classType === 'mage' ? (
                    <Box
                      bg="var(--palisade-panel-recessed)"
                      borderColor="var(--palisade-panel-border)"
                      borderRadius="md"
                      borderWidth="1.5px"
                      p={3}
                    >
                      <Text color="var(--palisade-text)" fontSize="sm" fontWeight="700">
                        Arcane Hands (Always Equipped)
                      </Text>
                      <Text color="var(--palisade-text-muted)" fontSize="xs" mt={0.5}>
                        Channels arcane orbs and empowers your equipped Mage special skill.
                      </Text>
                    </Box>
                  ) : (
                    <Stack gap={2}>
                      <Text color="var(--palisade-text-muted)" fontSize="xs">
                        Unarmed Fist is always available. Toggle weapons from your inventory:
                      </Text>
                      {weaponInventory.map((item) => {
                        const weaponId = item.weaponId;
                        if (!weaponId || !classWeapons.includes(weaponId)) {
                          return null;
                        }
                        const owned = inventorySet.has(item.id);
                        const equipped = draft.weaponIds.includes(weaponId);
                        return (
                          <chakra.button
                            key={item.id}
                            alignItems="center"
                            aria-pressed={equipped}
                            bg={
                              equipped
                                ? 'var(--palisade-row-hover)'
                                : 'var(--palisade-panel-recessed)'
                            }
                            borderColor={
                              equipped
                                ? 'var(--palisade-gold-top)'
                                : 'var(--palisade-panel-border)'
                            }
                            borderRadius="md"
                            borderWidth="1.5px"
                            cursor={owned ? 'pointer' : 'not-allowed'}
                            disabled={!owned}
                            display="flex"
                            justifyContent="space-between"
                            opacity={owned ? 1 : 0.6}
                            p={2.5}
                            textAlign="left"
                            type="button"
                            w="full"
                            onClick={() => onToggleWeapon(weaponId)}
                          >
                            <Stack gap={0.5}>
                              <HStack gap={1.5}>
                                <Text color="var(--palisade-text)" fontSize="sm" fontWeight="700">
                                  {item.label}
                                </Text>
                                {item.rarity === 'special' && (
                                  <Badge colorPalette="orange" size="xs">
                                    Special
                                  </Badge>
                                )}
                              </HStack>
                              <Text color="var(--palisade-text-muted)" fontSize="xs">
                                {item.description}
                              </Text>
                            </Stack>
                            {owned ? (
                              equipped ? (
                                <Check aria-hidden="true" color="#d69e2e" size={16} />
                              ) : (
                                <Text color="var(--palisade-text-muted)" fontSize="xs">
                                  Add
                                </Text>
                              )
                            ) : (
                              <Lock aria-hidden="true" size={14} />
                            )}
                          </chakra.button>
                        );
                      })}
                    </Stack>
                  )}
                </Stack>

                {/* Wearable Armor & Gear Slots */}
                <Stack gap={2}>
                  <Text
                    color="var(--palisade-text-muted)"
                    fontSize="11px"
                    fontWeight="700"
                    letterSpacing="0.12em"
                    textTransform="uppercase"
                  >
                    Armor & Cosmetic Gear
                  </Text>
                  <SimpleGrid columns={{ base: 1, sm: 2 }} gap={2.5}>
                    {BUILD_GEAR_SLOT_IDS.map((slot) => {
                      const items = getInventoryGearForSlot(slot);
                      const options = [
                        { value: '', label: 'None' },
                        ...items.map((item) => ({
                          value: item.assetKey ?? '',
                          label: `${item.label}${inventorySet.has(item.id) ? '' : ' (Locked)'}`,
                        })),
                      ];
                      return (
                        <Select
                          key={slot}
                          ariaLabel={`Select ${GEAR_SLOT_LABELS[slot]}`}
                          label={GEAR_SLOT_LABELS[slot]}
                          options={options}
                          value={draft.gear[slot] ?? ''}
                          onValueChange={(val) => onSelectGearSlot(slot, val || null)}
                        />
                      );
                    })}
                  </SimpleGrid>
                </Stack>
              </Stack>
            )}

            {activeTab === 'skills' && (
              <Stack gap={3}>
                <Text
                  color="var(--palisade-text-muted)"
                  fontSize="11px"
                  fontWeight="700"
                  letterSpacing="0.12em"
                  textTransform="uppercase"
                >
                  Special Skill Slot [Q]
                </Text>

                {classSkills.length === 0 ? (
                  <Box
                    bg="var(--palisade-panel-recessed)"
                    borderColor="var(--palisade-panel-border)"
                    borderRadius="lg"
                    borderWidth="1.5px"
                    p={4}
                  >
                    <Text color="var(--palisade-text)" fontSize="sm" fontWeight="700">
                      No Special Skills for {CLASS_PROFILES[draft.classType].label} Yet
                    </Text>
                    <Text color="var(--palisade-text-muted)" fontSize="xs" mt={1}>
                      Switch to the Mage class to equip the new Inferno Ascension special skill.
                    </Text>
                  </Box>
                ) : (
                  <Stack gap={2.5}>
                    {classSkills.map((skill) => {
                      const owned = inventorySet.has(skill.id);
                      const isEquipped = draft.specialSkillId === skill.id;
                      return (
                        <chakra.button
                          key={skill.id}
                          aria-pressed={isEquipped}
                          bg={
                            isEquipped
                              ? 'var(--palisade-row-hover)'
                              : 'var(--palisade-panel-recessed)'
                          }
                          borderColor={
                            isEquipped
                              ? 'var(--palisade-gold-top)'
                              : 'var(--palisade-panel-border)'
                          }
                          borderRadius="lg"
                          borderWidth="2px"
                          cursor={owned ? 'pointer' : 'not-allowed'}
                          disabled={!owned}
                          opacity={owned ? 1 : 0.6}
                          p={3.5}
                          textAlign="left"
                          type="button"
                          w="full"
                          onClick={() => onSelectSpecialSkill(skill.id)}
                        >
                          <Flex align="center" justify="space-between" mb={1}>
                            <HStack gap={2}>
                              <Flame aria-hidden="true" color="#ff6a26" size={18} />
                              <Text color="var(--palisade-text)" fontSize="sm" fontWeight="800">
                                {skill.name}
                              </Text>
                            </HStack>
                            {owned ? (
                              <Badge colorPalette={isEquipped ? 'yellow' : 'gray'} size="xs">
                                {isEquipped ? 'Equipped [Q]' : 'Select'}
                              </Badge>
                            ) : (
                              <Lock aria-hidden="true" size={14} />
                            )}
                          </Flex>
                          <Text color="var(--palisade-text-muted)" fontSize="xs">
                            {skill.description}
                          </Text>
                          <HStack gap={3} mt={2}>
                            <Text color="var(--palisade-heading-accent)" fontSize="11px" fontWeight="700">
                              DMG {skill.damage}
                            </Text>
                            <Text color="var(--palisade-text-muted)" fontSize="11px" fontWeight="600">
                              CD {skill.cooldownSeconds}s
                            </Text>
                            <Text color="var(--palisade-text-muted)" fontSize="11px" fontWeight="600">
                              Radius {skill.impactRadiusMeters}m
                            </Text>
                          </HStack>
                        </chakra.button>
                      );
                    })}

                    <Button
                      disabled={!draft.specialSkillId}
                      size="xs"
                      variant="stone"
                      onClick={() => onSelectSpecialSkill(null)}
                    >
                      Unequip Special Skill
                    </Button>

                    {draft.specialSkillId && (
                      <Text color="var(--palisade-text-muted)" fontSize="11px">
                        Active slot: <strong>{getSkillDefinition(draft.specialSkillId)?.name}</strong> — cast in game with <code>[Q]</code>.
                      </Text>
                    )}
                  </Stack>
                )}
              </Stack>
            )}
          </Box>

          {/* Explicit Save Bar */}
          <Stack
            borderColor="var(--palisade-panel-border)"
            borderTopWidth="1.5px"
            gap={2}
            pt={3}
          >
            <Flex align="center" justify="space-between" minH="20px">
              {isDirty ? (
                <Badge colorPalette="orange" size="xs">
                  Unsaved Changes
                </Badge>
              ) : saveFeedback ? (
                <Badge colorPalette="green" size="xs">
                  Build Saved
                </Badge>
              ) : (
                <Text color="var(--palisade-text-muted)" fontSize="xs">
                  All changes saved
                </Text>
              )}
              {isDirty && (
                <Button minH="28px" px={2} size="xs" variant="ghost" onClick={onDiscardChanges}>
                  Discard
                </Button>
              )}
            </Flex>
            <HStack gap={2}>
              <Button
                disabled={!isDirty && saveFeedback}
                flex="1"
                size="md"
                type="button"
                variant="gold"
                onClick={onSaveBuild}
              >
                <Check aria-hidden="true" size={16} />
                {saveFeedback ? 'Saved!' : 'Save Build'}
              </Button>
              <Button size="md" type="button" variant="stone" onClick={onBack}>
                Done
              </Button>
            </HStack>
          </Stack>
        </Panel>
      </Grid>
    </PageLayout>
  );
}
