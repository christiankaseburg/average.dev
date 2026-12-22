import { useState } from 'react';
import {
  Badge,
  Box,
  Button,
  Flex,
  Grid,
  Heading,
  HStack,
  Input,
  Separator,
  Stack,
  Text,
  Textarea,
} from '@chakra-ui/react';
import {
  ALL_EQUIPMENT_SLOTS,
  BUILDABLE_DEFINITIONS,
  EQUIPMENT_SLOT_META,
  NPC_DEFINITIONS,
  type BuildableDefinition,
  type EquipmentLoadout,
  type EquipmentSlot,
  type NpcAction,
  type NpcDefinition,
  type NpcType,
  type PlayerAction,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';
import type { BuildableRenderMode } from '../../components/arena/builder/BuildableVisual';
import { isSlotRenderedForVariant } from '../../components/arena/character/characterAssets';
import {
  THUMBNAIL_ITEM_ENTRIES,
  type ThumbnailDisplayProfile,
  type ThumbnailItemEntry,
} from '../../components/arena/character/itemThumbnails';
import { NPC_ACTION_LABELS } from '../../components/arena/npc/npcAssets';
import { DevStudioPreviewCanvas } from '../../components/dev-studio/DevStudioPreviewCanvas';
import {
  DEV_STUDIO_MAP_ASSETS,
  DEV_STUDIO_PLAYER_RIGS,
  type DevStudioCategory,
  type DevStudioMapAssetEntry,
  type DevStudioMapAssetId,
  type DevStudioMapAssetSection,
  type DevStudioPlayerRigId,
  type ItemStudioExportMode,
  type NpcDraft,
  type ObjectDraft,
} from '../../hooks/useDevStudio';
import {
  BADGE_STYLES,
  INPUT_STYLES,
  PRIMARY_BUTTON_STYLES,
  SECONDARY_BUTTON_STYLES,
  UI_BORDER,
  UI_SURFACE,
  UI_TEXT,
} from '../../theme/uiTokens';

const CATEGORY_TABS: readonly {
  id: DevStudioCategory;
  label: string;
  count: number;
}[] = [
  { id: 'items', label: 'Items', count: THUMBNAIL_ITEM_ENTRIES.length },
  { id: 'player', label: 'Player', count: 1 },
  { id: 'npc', label: 'NPC', count: NPC_DEFINITIONS.length },
  { id: 'object', label: 'Object', count: BUILDABLE_DEFINITIONS.length },
  { id: 'map', label: 'Map', count: DEV_STUDIO_MAP_ASSETS.length },
];

const PLAYER_ACTIONS: readonly { id: PlayerAction; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'run', label: 'Run' },
  { id: 'punch', label: 'Punch' },
  { id: 'sword', label: 'Sword' },
  { id: 'chop', label: 'Chop' },
  { id: 'mine', label: 'Mine' },
  { id: 'bow_draw', label: 'Bow Draw' },
  { id: 'bow_release', label: 'Bow Release' },
  { id: 'death', label: 'Death' },
];

const WEAPON_OPTIONS: readonly { id: WeaponType; label: string }[] = [
  { id: 'unarmed', label: 'Unarmed' },
  { id: 'sword', label: 'Sword' },
  { id: 'bow', label: 'Bow' },
  { id: 'hatchet', label: 'Hatchet' },
  { id: 'pickaxe', label: 'Pickaxe' },
];

function toDegrees(rad: number): string {
  return `${Math.round((rad * 180) / Math.PI)}°`;
}

export interface DevStudioViewProps {
  activeCategory: DevStudioCategory;
  onCategoryChange: (category: DevStudioCategory) => void;
  // Items
  selectedKey: string;
  activeProfile: ThumbnailDisplayProfile;
  exportMode: ItemStudioExportMode;
  exportSnippet: string;
  isModified: (key: string) => boolean;
  onSelectItem: (key: string) => void;
  onUpdateRotation: (axis: 0 | 1 | 2, radians: number) => void;
  onUpdateZoom: (zoom: number) => void;
  onNudgeRotation: (dxRad: number, dyRad: number) => void;
  onResetSelected: () => void;
  onResetAll: () => void;
  onExportModeChange: (mode: ItemStudioExportMode) => void;
  // Player
  selectedPlayerRigId: DevStudioPlayerRigId;
  selectedPlayerAction: PlayerAction;
  playerWeapon: WeaponType;
  playerEquipment: EquipmentLoadout;
  onSelectPlayerRig: (id: DevStudioPlayerRigId) => void;
  onPlayerActionChange: (action: PlayerAction) => void;
  onPlayerWeaponChange: (weapon: WeaponType) => void;
  onTogglePlayerEquipment: (slot: EquipmentSlot) => void;
  onApplyPlayerPreset: (preset: 'base' | 'starter' | 'full') => void;
  // NPC
  selectedNpcId: NpcType;
  activeNpcDef: NpcDefinition;
  activeNpcDraft: NpcDraft;
  selectedNpcAction: NpcAction;
  activeNpcAvailableActions: readonly NpcAction[];
  npcExportSnippet: string;
  onSelectNpc: (id: NpcType) => void;
  onNpcActionChange: (action: NpcAction) => void;
  onNpcAnimationsLoaded: (npcId: NpcType, actions: NpcAction[]) => void;
  onUpdateNpcDraft: <K extends keyof NpcDraft>(field: K, value: NpcDraft[K]) => void;
  onResetNpcDraft: () => void;
  // Object
  selectedObjectId: string;
  activeObjectDef: BuildableDefinition;
  activeObjectDraft: ObjectDraft;
  previewObjectDef: BuildableDefinition;
  objectRenderMode: BuildableRenderMode;
  objectExportSnippet: string;
  onSelectObject: (id: string) => void;
  onObjectRenderModeChange: (mode: BuildableRenderMode) => void;
  onUpdateObjectDraft: <K extends keyof ObjectDraft>(field: K, value: ObjectDraft[K]) => void;
  onResetObjectDraft: () => void;
  // Map
  selectedMapAsset: DevStudioMapAssetId;
  mapArenaSize: number;
  resourceDepleted: boolean;
  showScaleRuler: boolean;
  transformFxSeq: number;
  onSelectMapAsset: (id: DevStudioMapAssetId) => void;
  onMapArenaSizeChange: (size: number) => void;
  onResourceDepletedChange: (depleted: boolean) => void;
  onShowScaleRulerChange: (show: boolean) => void;
  onTriggerTransformFx: () => void;
}

export function DevStudioView(props: DevStudioViewProps) {
  const [copied, setCopied] = useState(false);

  const selectedItem: ThumbnailItemEntry =
    THUMBNAIL_ITEM_ENTRIES.find((entry) => entry.key === props.selectedKey) ??
    THUMBNAIL_ITEM_ENTRIES[0];

  const groupedItems: Record<ThumbnailItemEntry['category'], ThumbnailItemEntry[]> = {
    weapon: [],
    quiver: [],
    armor: [],
    clothing: [],
  };
  for (const entry of THUMBNAIL_ITEM_ENTRIES) {
    groupedItems[entry.category].push(entry);
  }

  const groupedMapAssets: Record<DevStudioMapAssetSection, DevStudioMapAssetEntry[]> = {
    maps: [],
    resources: [],
  };
  for (const entry of DEV_STUDIO_MAP_ASSETS) {
    groupedMapAssets[entry.section].push(entry);
  }

  const activeMapEntry =
    DEV_STUDIO_MAP_ASSETS.find((m) => m.id === props.selectedMapAsset) ??
    DEV_STUDIO_MAP_ASSETS[0];

  const activePlayerRig =
    DEV_STUDIO_PLAYER_RIGS.find((rig) => rig.id === props.selectedPlayerRigId) ??
    DEV_STUDIO_PLAYER_RIGS[0];

  const previewTitle =
    props.activeCategory === 'items'
      ? selectedItem.label
      : props.activeCategory === 'player'
        ? activePlayerRig.id === 'character_bundle'
          ? 'Fighter Character Rig'
          : activePlayerRig.label
        : props.activeCategory === 'npc'
          ? props.activeNpcDraft.label
          : props.activeCategory === 'object'
            ? props.activeObjectDraft.label
            : activeMapEntry.label;

  const previewBadge =
    props.activeCategory === 'items'
      ? '128×128 Preview Framing'
      : props.activeCategory === 'player'
        ? activePlayerRig.rigged
          ? '1.77m Reference Rig'
          : '1.77m Static Base Mesh'
        : props.activeCategory === 'npc'
          ? `${props.activeNpcDraft.targetHeight.toFixed(2)}m · +Z Forward`
          : props.activeCategory === 'object'
            ? `${props.activeObjectDraft.width}×${props.activeObjectDraft.depth}×${props.activeObjectDraft.height}m`
            : props.selectedMapAsset === 'survival_map'
              ? '80m × 80m · 40×40 Tiles'
              : props.selectedMapAsset === 'arena_ground'
                ? `${props.mapArenaSize}m × ${props.mapArenaSize}m`
                : props.selectedMapAsset === 'wood_node' ||
                    props.selectedMapAsset === 'stone_node'
                  ? props.resourceDepleted
                    ? 'Depleted State'
                    : 'Live State'
                  : activeMapEntry.category;

  const handleCopy = async (snippet: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const renderResetActions = () => {
    if (props.activeCategory === 'items') {
      return (
        <HStack gap={2}>
          <Button size="sm" {...SECONDARY_BUTTON_STYLES} onClick={props.onResetSelected}>
            Reset Item
          </Button>
          <Button size="sm" {...SECONDARY_BUTTON_STYLES} onClick={props.onResetAll}>
            Reset All
          </Button>
        </HStack>
      );
    }
    if (props.activeCategory === 'npc') {
      return (
        <Button size="sm" {...SECONDARY_BUTTON_STYLES} onClick={props.onResetNpcDraft}>
          Reset NPC
        </Button>
      );
    }
    if (props.activeCategory === 'object') {
      return (
        <Button size="sm" {...SECONDARY_BUTTON_STYLES} onClick={props.onResetObjectDraft}>
          Reset Object
        </Button>
      );
    }
    return null;
  };

  return (
    <Stack gap={6}>
      <Flex
        direction={{ base: 'column', sm: 'row' }}
        justify="space-between"
        align={{ base: 'flex-start', sm: 'center' }}
        gap={3}
      >
        <Stack gap={1}>
          <Heading
            as="h1"
            fontFamily="var(--font-display)"
            fontSize={{ base: '2xl', md: '3xl' }}
            letterSpacing="0.06em"
            color={UI_TEXT.heading}
          >
            Development Studio
          </Heading>
          <Text fontSize="sm" color={UI_TEXT.secondary}>
            Inspect items, player animations, NPCs, buildable objects, and map nodes, and copy tuned configs straight into the game registries.
          </Text>
        </Stack>
        {renderResetActions()}
      </Flex>

      {/* Quick Category Filter Bar */}
      <HStack gap={2} flexWrap="wrap" role="tablist" aria-label="Asset category filters">
        {CATEGORY_TABS.map((tab) => {
          const isActive = props.activeCategory === tab.id;
          return (
            <Button
              key={tab.id}
              size="sm"
              role="tab"
              aria-selected={isActive}
              data-testid={`studio-filter-${tab.id}`}
              {...(isActive ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
              onClick={() => props.onCategoryChange(tab.id)}
            >
              <Text as="span">{tab.label}</Text>
              <Badge
                size="xs"
                ml={1.5}
                borderRadius="full"
                px={1.5}
                {...(isActive ? BADGE_STYLES.amber : BADGE_STYLES.neutral)}
              >
                {tab.count}
              </Badge>
            </Button>
          );
        })}
      </HStack>

      <Grid
        templateColumns={{ base: '1fr', lg: '240px minmax(340px, 1fr) 360px' }}
        gap={6}
        alignItems="start"
      >
        {/* Left: Filtered Asset List */}
        <Box
          p={4}
          borderRadius="2xl"
          border="1px solid"
          borderColor={UI_BORDER.subtle}
          bg={UI_SURFACE.panel}
          boxShadow="0 14px 36px rgba(74, 54, 32, 0.14)"
        >
          {props.activeCategory === 'items' && (
            <Stack gap={4}>
              {(['weapon', 'quiver', 'armor', 'clothing'] as const).map((cat) => (
                <Box key={cat}>
                  <Text
                    fontSize="2xs"
                    fontWeight="700"
                    letterSpacing="0.08em"
                    textTransform="uppercase"
                    color={UI_TEXT.secondary}
                    mb={1.5}
                  >
                    {cat === 'weapon'
                      ? 'Weapons'
                      : cat === 'quiver'
                        ? 'Quiver'
                        : cat === 'armor'
                          ? 'Armor'
                          : 'Base Outfit'}
                  </Text>
                  <Stack gap={1.5}>
                    {groupedItems[cat].map((entry) => {
                      const isSelected = entry.key === props.selectedKey;
                      const modified = props.isModified(entry.key);
                      return (
                        <Button
                          key={entry.key}
                          size="sm"
                          justifyContent="space-between"
                          {...(isSelected
                            ? PRIMARY_BUTTON_STYLES
                            : SECONDARY_BUTTON_STYLES)}
                          data-testid={`studio-item-${entry.key}`}
                          onClick={() => props.onSelectItem(entry.key)}
                        >
                          <Text as="span">{entry.label}</Text>
                          {modified && (
                            <Box
                              w="7px"
                              h="7px"
                              borderRadius="full"
                              bg={isSelected ? '#ffe0ab' : '#2f5d3a'}
                            />
                          )}
                        </Button>
                      );
                    })}
                  </Stack>
                </Box>
              ))}
            </Stack>
          )}

          {props.activeCategory === 'player' && (
            <Stack gap={2}>
              <Text
                fontSize="2xs"
                fontWeight="700"
                letterSpacing="0.08em"
                textTransform="uppercase"
                color={UI_TEXT.secondary}
              >
                Player Rigs
              </Text>
              {DEV_STUDIO_PLAYER_RIGS.map((rig) => {
                const isSelected = rig.id === props.selectedPlayerRigId;
                return (
                  <Button
                    key={rig.id}
                    size="sm"
                    justifyContent="space-between"
                    data-testid={`studio-player-rig-${rig.id}`}
                    {...(isSelected ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
                    onClick={() => props.onSelectPlayerRig(rig.id)}
                  >
                    <Text as="span">{rig.label}</Text>
                    <Badge
                      size="xs"
                      {...(rig.rigged ? BADGE_STYLES.amber : BADGE_STYLES.neutral)}
                    >
                      {rig.badge}
                    </Badge>
                  </Button>
                );
              })}
              <Text fontSize="2xs" color={UI_TEXT.muted} pt={1}>
                Master scale reference for all Barrowfolk NPCs, structures, and map props.
              </Text>
            </Stack>
          )}

          {props.activeCategory === 'npc' && (
            <Stack gap={2}>
              <Text
                fontSize="2xs"
                fontWeight="700"
                letterSpacing="0.08em"
                textTransform="uppercase"
                color={UI_TEXT.secondary}
              >
                NPCs
              </Text>
              {NPC_DEFINITIONS.map((def) => {
                const isSelected = def.id === props.selectedNpcId;
                return (
                  <Button
                    key={def.id}
                    size="sm"
                    justifyContent="space-between"
                    data-testid={`studio-npc-${def.id}`}
                    {...(isSelected ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
                    onClick={() => props.onSelectNpc(def.id)}
                  >
                    <Text as="span">{def.label}</Text>
                    <Badge
                      size="xs"
                      {...(def.role === 'boss' ? BADGE_STYLES.red : BADGE_STYLES.green)}
                    >
                      {def.role}
                    </Badge>
                  </Button>
                );
              })}
            </Stack>
          )}

          {props.activeCategory === 'object' && (
            <Stack gap={2}>
              <Text
                fontSize="2xs"
                fontWeight="700"
                letterSpacing="0.08em"
                textTransform="uppercase"
                color={UI_TEXT.secondary}
              >
                Buildable Objects
              </Text>
              {BUILDABLE_DEFINITIONS.map((def) => {
                const isSelected = def.id === props.selectedObjectId;
                return (
                  <Button
                    key={def.id}
                    size="sm"
                    justifyContent="space-between"
                    data-testid={`studio-object-${def.id}`}
                    {...(isSelected ? PRIMARY_BUTTON_STYLES : SECONDARY_BUTTON_STYLES)}
                    onClick={() => props.onSelectObject(def.id)}
                  >
                    <Text as="span">{def.label}</Text>
                    <Badge size="xs" {...BADGE_STYLES.neutral}>
                      {def.snapping.defaultMode}
                    </Badge>
                  </Button>
                );
              })}
            </Stack>
          )}

          {props.activeCategory === 'map' && (
            <Stack gap={4}>
              <Box data-testid="studio-map-section-maps">
                <Text
                  fontSize="2xs"
                  fontWeight="700"
                  letterSpacing="0.08em"
                  textTransform="uppercase"
                  color={UI_TEXT.secondary}
                  mb={1.5}
                >
                  Maps
                </Text>
                <Stack gap={1.5}>
                  {groupedMapAssets.maps.map((entry) => {
                    const isSelected = entry.id === props.selectedMapAsset;
                    return (
                      <Button
                        key={entry.id}
                        size="sm"
                        justifyContent="space-between"
                        data-testid={`studio-map-${entry.id}`}
                        {...(isSelected
                          ? PRIMARY_BUTTON_STYLES
                          : SECONDARY_BUTTON_STYLES)}
                        onClick={() => props.onSelectMapAsset(entry.id)}
                      >
                        <Text as="span">{entry.label}</Text>
                      </Button>
                    );
                  })}
                </Stack>
              </Box>
              <Separator borderColor={UI_BORDER.subtle} />
              <Box data-testid="studio-map-section-resources">
                <Text
                  fontSize="2xs"
                  fontWeight="700"
                  letterSpacing="0.08em"
                  textTransform="uppercase"
                  color={UI_TEXT.secondary}
                  mb={1.5}
                >
                  Resources
                </Text>
                <Stack gap={1.5}>
                  {groupedMapAssets.resources.map((entry) => {
                    const isSelected = entry.id === props.selectedMapAsset;
                    return (
                      <Button
                        key={entry.id}
                        size="sm"
                        justifyContent="space-between"
                        data-testid={`studio-map-${entry.id}`}
                        {...(isSelected
                          ? PRIMARY_BUTTON_STYLES
                          : SECONDARY_BUTTON_STYLES)}
                        onClick={() => props.onSelectMapAsset(entry.id)}
                      >
                        <Text as="span">{entry.label}</Text>
                      </Button>
                    );
                  })}
                </Stack>
              </Box>
            </Stack>
          )}
        </Box>

        {/* Center: Live 3D Preview Well */}
        <Box
          p={6}
          borderRadius="2xl"
          border="1px solid"
          borderColor={UI_BORDER.subtle}
          bg={UI_SURFACE.panel}
          boxShadow="0 14px 36px rgba(74, 54, 32, 0.16)"
          display="flex"
          flexDirection="column"
          alignItems="center"
          gap={4}
        >
          <HStack justify="space-between" w="full" flexWrap="wrap" gap={2}>
            <Heading
              as="h2"
              size="md"
              fontFamily="var(--font-display)"
              color={UI_TEXT.heading}
            >
              {previewTitle}
            </Heading>
            <Badge {...BADGE_STYLES.amber} borderWidth="1px" borderRadius="full" px={2.5}>
              {previewBadge}
            </Badge>
          </HStack>

          <Box
            w={props.activeCategory === 'items' ? { base: '280px', sm: '340px' } : 'full'}
            h={props.activeCategory === 'items' ? { base: '280px', sm: '340px' } : '380px'}
            borderRadius="xl"
            border="2px solid"
            borderColor="rgba(92, 68, 42, 0.38)"
            bg={UI_SURFACE.thumbnailWell}
            boxShadow="inset 0 2px 14px rgba(74, 54, 32, 0.12)"
            overflow="hidden"
          >
            <DevStudioPreviewCanvas
              category={props.activeCategory}
              item={selectedItem}
              profile={props.activeProfile}
              onNudgeRotation={props.onNudgeRotation}
              onZoomChange={props.onUpdateZoom}
              playerRigId={props.selectedPlayerRigId}
              playerAction={props.selectedPlayerAction}
              playerWeapon={props.playerWeapon}
              playerEquipment={props.playerEquipment}
              npcDef={props.activeNpcDef}
              npcTargetHeight={props.activeNpcDraft.targetHeight}
              npcAction={props.selectedNpcAction}
              onNpcAnimationsLoaded={props.onNpcAnimationsLoaded}
              objectDef={props.previewObjectDef}
              objectRenderMode={props.objectRenderMode}
              mapAsset={props.selectedMapAsset}
              mapArenaSize={props.mapArenaSize}
              resourceDepleted={props.resourceDepleted}
              showScaleRuler={props.showScaleRuler}
              transformFxSeq={props.transformFxSeq}
            />
          </Box>

          {props.activeCategory === 'items' && (
            <>
              <HStack gap={2} flexWrap="wrap" justify="center">
                <Badge {...BADGE_STYLES.neutral} borderWidth="1px" fontFamily="monospace">
                  zoom: {props.activeProfile.zoom.toFixed(2)}
                </Badge>
                <Badge {...BADGE_STYLES.neutral} borderWidth="1px" fontFamily="monospace">
                  x: {props.activeProfile.rotation[0].toFixed(2)}
                </Badge>
                <Badge {...BADGE_STYLES.neutral} borderWidth="1px" fontFamily="monospace">
                  y: {props.activeProfile.rotation[1].toFixed(2)}
                </Badge>
                <Badge {...BADGE_STYLES.neutral} borderWidth="1px" fontFamily="monospace">
                  z: {props.activeProfile.rotation[2].toFixed(2)}
                </Badge>
              </HStack>
              <Text fontSize="xs" color={UI_TEXT.secondary}>
                Drag inside the box to rotate · Scroll to zoom
              </Text>
            </>
          )}

          {props.activeCategory !== 'items' && (
            <Text fontSize="xs" color={UI_TEXT.secondary}>
              Drag to orbit · Scroll to zoom · Green arrow shows +Z forward
            </Text>
          )}
        </Box>

        {/* Right: Category-Contextual Controls & Config Export */}
        <Box
          p={5}
          borderRadius="2xl"
          border="1px solid"
          borderColor={UI_BORDER.subtle}
          bg={UI_SURFACE.panel}
          boxShadow="0 14px 36px rgba(74, 54, 32, 0.14)"
        >
          {props.activeCategory === 'items' && (
            <Stack gap={4}>
              <Heading as="h2" size="sm" fontFamily="var(--font-display)" letterSpacing="0.06em" color={UI_TEXT.heading}>
                View Controls
              </Heading>

              <SliderControl
                label="Zoom"
                value={props.activeProfile.zoom}
                valueLabel={`${props.activeProfile.zoom.toFixed(2)}×`}
                min={0.4}
                max={2.5}
                step={0.02}
                ariaLabel="Zoom"
                onChange={props.onUpdateZoom}
              />
              <SliderControl
                label="Rotation X"
                value={props.activeProfile.rotation[0]}
                valueLabel={`${props.activeProfile.rotation[0].toFixed(2)} (${toDegrees(props.activeProfile.rotation[0])})`}
                min={-3.14}
                max={3.14}
                step={0.01}
                ariaLabel="Rotation X"
                onChange={(val) => props.onUpdateRotation(0, val)}
              />
              <SliderControl
                label="Rotation Y"
                value={props.activeProfile.rotation[1]}
                valueLabel={`${props.activeProfile.rotation[1].toFixed(2)} (${toDegrees(props.activeProfile.rotation[1])})`}
                min={-3.14}
                max={3.14}
                step={0.01}
                ariaLabel="Rotation Y"
                onChange={(val) => props.onUpdateRotation(1, val)}
              />
              <SliderControl
                label="Rotation Z"
                value={props.activeProfile.rotation[2]}
                valueLabel={`${props.activeProfile.rotation[2].toFixed(2)} (${toDegrees(props.activeProfile.rotation[2])})`}
                min={-3.14}
                max={3.14}
                step={0.01}
                ariaLabel="Rotation Z"
                onChange={(val) => props.onUpdateRotation(2, val)}
              />

              <Separator borderColor={UI_BORDER.subtle} />
              <ExportSnippetBlock
                snippet={props.exportSnippet}
                copied={copied}
                onCopy={() => void handleCopy(props.exportSnippet)}
                hint="Paste into THUMBNAIL_DISPLAY_PROFILES in itemThumbnails.ts."
                headerAction={
                  <HStack gap={1.5}>
                    <Button
                      size="xs"
                      {...(props.exportMode === 'selected'
                        ? PRIMARY_BUTTON_STYLES
                        : SECONDARY_BUTTON_STYLES)}
                      onClick={() => props.onExportModeChange('selected')}
                    >
                      Selected
                    </Button>
                    <Button
                      size="xs"
                      {...(props.exportMode === 'all'
                        ? PRIMARY_BUTTON_STYLES
                        : SECONDARY_BUTTON_STYLES)}
                      onClick={() => props.onExportModeChange('all')}
                    >
                      All Items
                    </Button>
                  </HStack>
                }
              />
            </Stack>
          )}

          {props.activeCategory === 'player' &&
            (activePlayerRig.rigged ? (
              <Stack gap={4}>
                <Heading as="h2" size="sm" fontFamily="var(--font-display)" letterSpacing="0.06em" color={UI_TEXT.heading}>
                  Animation &amp; Gear
                </Heading>
              <Box>
                <Text fontSize="2xs" fontWeight="700" textTransform="uppercase" color={UI_TEXT.secondary} mb={1.5}>
                  Animation Clip
                </Text>
                <HStack gap={1.5} flexWrap="wrap">
                  {PLAYER_ACTIONS.map((act) => (
                    <Button
                      key={act.id}
                      size="xs"
                      {...(props.selectedPlayerAction === act.id
                        ? PRIMARY_BUTTON_STYLES
                        : SECONDARY_BUTTON_STYLES)}
                      onClick={() => props.onPlayerActionChange(act.id)}
                    >
                      {act.label}
                    </Button>
                  ))}
                </HStack>
              </Box>
              <Box>
                <Text fontSize="2xs" fontWeight="700" textTransform="uppercase" color={UI_TEXT.secondary} mb={1.5}>
                  Weapon
                </Text>
                <HStack gap={1.5} flexWrap="wrap">
                  {WEAPON_OPTIONS.map((w) => (
                    <Button
                      key={w.id}
                      size="xs"
                      {...(props.playerWeapon === w.id
                        ? PRIMARY_BUTTON_STYLES
                        : SECONDARY_BUTTON_STYLES)}
                      onClick={() => props.onPlayerWeaponChange(w.id)}
                    >
                      {w.label}
                    </Button>
                  ))}
                </HStack>
              </Box>
              <Box>
                <Text fontSize="2xs" fontWeight="700" textTransform="uppercase" color={UI_TEXT.secondary} mb={1.5}>
                  Loadout Presets
                </Text>
                <HStack gap={1.5} flexWrap="wrap">
                  <Button size="xs" {...SECONDARY_BUTTON_STYLES} onClick={() => props.onApplyPlayerPreset('base')}>
                    Base
                  </Button>
                  <Button size="xs" {...SECONDARY_BUTTON_STYLES} onClick={() => props.onApplyPlayerPreset('starter')}>
                    Starter
                  </Button>
                  <Button size="xs" {...SECONDARY_BUTTON_STYLES} onClick={() => props.onApplyPlayerPreset('full')}>
                    Full Gear
                  </Button>
                </HStack>
              </Box>
              <Box>
                <Text fontSize="2xs" fontWeight="700" textTransform="uppercase" color={UI_TEXT.secondary} mb={1.5}>
                  Equipment Slots
                </Text>
                <HStack gap={1.5} flexWrap="wrap">
                  {ALL_EQUIPMENT_SLOTS.map((slot) => {
                    const isLegacyHidden = !isSlotRenderedForVariant(
                      slot,
                      activePlayerRig.variant
                    );
                    return (
                      <Button
                        key={slot}
                        size="xs"
                        opacity={isLegacyHidden ? 0.55 : 1}
                        title={
                          isLegacyHidden
                            ? 'Legacy mesh hidden on Greek Heroic'
                            : undefined
                        }
                        {...(props.playerEquipment[slot]
                          ? PRIMARY_BUTTON_STYLES
                          : SECONDARY_BUTTON_STYLES)}
                        onClick={() => props.onTogglePlayerEquipment(slot)}
                      >
                        {EQUIPMENT_SLOT_META[slot].label}
                      </Button>
                    );
                  })}
                </HStack>
                {activePlayerRig.variant === 'greek_heroic' && (
                  <Text fontSize="2xs" color={UI_TEXT.muted} mt={1.5}>
                    Legacy clothing &amp; armor meshes are hidden on Greek Heroic; weapons, quiver, helm, and cape slots remain active.
                  </Text>
                )}
              </Box>
            </Stack>
            ) : (
              <Stack gap={3} data-testid="studio-player-static-info">
                <Heading
                  as="h2"
                  size="sm"
                  fontFamily="var(--font-display)"
                  letterSpacing="0.06em"
                  color={UI_TEXT.heading}
                >
                  Static Base Mesh
                </Heading>
                <Text fontSize="2xs" fontFamily="monospace" color={UI_TEXT.muted}>
                  {activePlayerRig.modelUrl}
                </Text>
                <Text fontSize="xs" color={UI_TEXT.secondary}>
                  {activePlayerRig.description}
                </Text>
                <Text fontSize="2xs" color={UI_TEXT.muted}>
                  Unrigged preview mesh: animation clips and equipment slots apply only to the rigged Character.glb bundle.
                </Text>
              </Stack>
            ))}

          {props.activeCategory === 'npc' && (
            <Stack gap={3}>
              <Heading as="h2" size="sm" fontFamily="var(--font-display)" letterSpacing="0.06em" color={UI_TEXT.heading}>
                NPC Metadata &amp; Stats
              </Heading>
              <Text fontSize="2xs" fontFamily="monospace" color={UI_TEXT.muted}>
                {props.activeNpcDef.modelUrl}
              </Text>
              {props.activeNpcAvailableActions.length > 0 && (
                <Box data-testid="studio-npc-animations">
                  <Text
                    fontSize="2xs"
                    fontWeight="700"
                    textTransform="uppercase"
                    color={UI_TEXT.secondary}
                    mb={1.5}
                  >
                    Animation Clip
                  </Text>
                  <HStack gap={1.5} flexWrap="wrap">
                    {props.activeNpcAvailableActions.map((act) => (
                      <Button
                        key={act}
                        size="xs"
                        data-testid={`studio-npc-action-${act}`}
                        {...(props.selectedNpcAction === act
                          ? PRIMARY_BUTTON_STYLES
                          : SECONDARY_BUTTON_STYLES)}
                        onClick={() => props.onNpcActionChange(act)}
                      >
                        {NPC_ACTION_LABELS[act]}
                      </Button>
                    ))}
                  </HStack>
                </Box>
              )}
              <FieldInput
                label="Label"
                value={props.activeNpcDraft.label}
                onChange={(val) => props.onUpdateNpcDraft('label', val)}
              />
              <FieldTextarea
                label="Description"
                value={props.activeNpcDraft.description}
                onChange={(val) => props.onUpdateNpcDraft('description', val)}
              />
              <Grid templateColumns="repeat(2, 1fr)" gap={2.5}>
                <NumberField
                  label="Height (m)"
                  value={props.activeNpcDraft.targetHeight}
                  step={0.1}
                  onChange={(val) => props.onUpdateNpcDraft('targetHeight', val)}
                />
                <NumberField
                  label="Radius (m)"
                  value={props.activeNpcDraft.radius}
                  step={0.05}
                  onChange={(val) => props.onUpdateNpcDraft('radius', val)}
                />
                <NumberField
                  label="Base HP"
                  value={props.activeNpcDraft.baseHealth}
                  step={5}
                  onChange={(val) => props.onUpdateNpcDraft('baseHealth', val)}
                />
                <NumberField
                  label="Speed"
                  value={props.activeNpcDraft.baseSpeed}
                  step={0.1}
                  onChange={(val) => props.onUpdateNpcDraft('baseSpeed', val)}
                />
                <NumberField
                  label="Damage"
                  value={props.activeNpcDraft.baseDamage}
                  step={1}
                  onChange={(val) => props.onUpdateNpcDraft('baseDamage', val)}
                />
                <NumberField
                  label="Range (m)"
                  value={props.activeNpcDraft.attackRange}
                  step={0.1}
                  onChange={(val) => props.onUpdateNpcDraft('attackRange', val)}
                />
              </Grid>
              <Separator borderColor={UI_BORDER.subtle} />
              <ExportSnippetBlock
                snippet={props.npcExportSnippet}
                copied={copied}
                onCopy={() => void handleCopy(props.npcExportSnippet)}
                hint="Paste into NPC_DEFINITIONS in libs/barrowfolk-shared/src/npcRegistry.ts."
              />
            </Stack>
          )}

          {props.activeCategory === 'object' && (
            <Stack gap={3}>
              <Heading as="h2" size="sm" fontFamily="var(--font-display)" letterSpacing="0.06em" color={UI_TEXT.heading}>
                Object Config &amp; View
              </Heading>
              <HStack gap={1.5} flexWrap="wrap">
                {(
                  [
                    { id: 'solid', label: 'Solid' },
                    { id: 'wireframe-selected', label: 'Selected Wire' },
                    { id: 'wireframe-ghost', label: 'Ghost Wire' },
                  ] as const
                ).map((mode) => (
                  <Button
                    key={mode.id}
                    size="xs"
                    data-testid={`studio-object-mode-${mode.id}`}
                    {...(props.objectRenderMode === mode.id
                      ? PRIMARY_BUTTON_STYLES
                      : SECONDARY_BUTTON_STYLES)}
                    onClick={() => props.onObjectRenderModeChange(mode.id)}
                  >
                    {mode.label}
                  </Button>
                ))}
              </HStack>
              <FieldInput
                label="Label"
                value={props.activeObjectDraft.label}
                onChange={(val) => props.onUpdateObjectDraft('label', val)}
              />
              <FieldTextarea
                label="Description"
                value={props.activeObjectDraft.description}
                onChange={(val) => props.onUpdateObjectDraft('description', val)}
              />
              <Grid templateColumns="repeat(3, 1fr)" gap={2}>
                <NumberField
                  label="Width (m)"
                  value={props.activeObjectDraft.width}
                  step={0.1}
                  onChange={(val) => props.onUpdateObjectDraft('width', val)}
                />
                <NumberField
                  label="Depth (m)"
                  value={props.activeObjectDraft.depth}
                  step={0.05}
                  onChange={(val) => props.onUpdateObjectDraft('depth', val)}
                />
                <NumberField
                  label="Height (m)"
                  value={props.activeObjectDraft.height}
                  step={0.1}
                  onChange={(val) => props.onUpdateObjectDraft('height', val)}
                />
              </Grid>
              <Grid templateColumns="repeat(3, 1fr)" gap={2}>
                <NumberField
                  label="Wood Cost"
                  value={props.activeObjectDraft.woodCost}
                  step={1}
                  onChange={(val) => props.onUpdateObjectDraft('woodCost', val)}
                />
                <NumberField
                  label="Stone Cost"
                  value={props.activeObjectDraft.stoneCost}
                  step={1}
                  onChange={(val) => props.onUpdateObjectDraft('stoneCost', val)}
                />
                <NumberField
                  label="Max HP"
                  value={props.activeObjectDraft.maxHealth}
                  step={10}
                  onChange={(val) => props.onUpdateObjectDraft('maxHealth', val)}
                />
              </Grid>
              <HStack gap={2}>
                <Button
                  size="xs"
                  {...(props.activeObjectDraft.blocksMovement
                    ? PRIMARY_BUTTON_STYLES
                    : SECONDARY_BUTTON_STYLES)}
                  onClick={() =>
                    props.onUpdateObjectDraft(
                      'blocksMovement',
                      !props.activeObjectDraft.blocksMovement
                    )
                  }
                >
                  Blocks Move: {props.activeObjectDraft.blocksMovement ? 'Yes' : 'No'}
                </Button>
                <Button
                  size="xs"
                  {...(props.activeObjectDraft.blocksProjectiles
                    ? PRIMARY_BUTTON_STYLES
                    : SECONDARY_BUTTON_STYLES)}
                  onClick={() =>
                    props.onUpdateObjectDraft(
                      'blocksProjectiles',
                      !props.activeObjectDraft.blocksProjectiles
                    )
                  }
                >
                  Blocks Arrows: {props.activeObjectDraft.blocksProjectiles ? 'Yes' : 'No'}
                </Button>
              </HStack>
              <Separator borderColor={UI_BORDER.subtle} />
              <ExportSnippetBlock
                snippet={props.objectExportSnippet}
                copied={copied}
                onCopy={() => void handleCopy(props.objectExportSnippet)}
                hint="Paste into BUILDABLE_DEFINITIONS in libs/barrowfolk-shared/src/buildableRegistry.ts."
              />
            </Stack>
          )}

          {props.activeCategory === 'map' && (
            <Stack gap={4}>
              <Heading as="h2" size="sm" fontFamily="var(--font-display)" letterSpacing="0.06em" color={UI_TEXT.heading}>
                Map Preview Controls
              </Heading>
              <Text fontSize="xs" color={UI_TEXT.secondary}>
                {activeMapEntry.description}
              </Text>
              {props.selectedMapAsset === 'arena_ground' ? (
                <SliderControl
                  label="Ground Size (m)"
                  value={props.mapArenaSize}
                  valueLabel={`${props.mapArenaSize}m`}
                  min={10}
                  max={80}
                  step={2}
                  ariaLabel="Ground Size"
                  onChange={props.onMapArenaSizeChange}
                />
              ) : (
                <Stack gap={3}>
                  {(props.selectedMapAsset === 'survival_map' ||
                    props.selectedMapAsset === 'wood_node' ||
                    props.selectedMapAsset === 'stone_node') && (
                    <HStack gap={2}>
                      <Button
                        size="xs"
                        {...(!props.resourceDepleted
                          ? PRIMARY_BUTTON_STYLES
                          : SECONDARY_BUTTON_STYLES)}
                        onClick={() => props.onResourceDepletedChange(false)}
                      >
                        Live
                      </Button>
                      <Button
                        size="xs"
                        {...(props.resourceDepleted
                          ? PRIMARY_BUTTON_STYLES
                          : SECONDARY_BUTTON_STYLES)}
                        onClick={() => props.onResourceDepletedChange(true)}
                      >
                        Depleted
                      </Button>
                      {(props.selectedMapAsset === 'wood_node' ||
                        props.selectedMapAsset === 'stone_node') && (
                        <Button
                          size="xs"
                          data-testid="studio-map-play-transform-fx"
                          {...SECONDARY_BUTTON_STYLES}
                          onClick={props.onTriggerTransformFx}
                        >
                          Play Transform FX
                        </Button>
                      )}
                    </HStack>
                  )}
                  {props.selectedMapAsset !== 'survival_map' && (
                    <Button
                      size="xs"
                      data-testid="studio-map-scale-ruler-toggle"
                      {...(props.showScaleRuler
                        ? PRIMARY_BUTTON_STYLES
                        : SECONDARY_BUTTON_STYLES)}
                      onClick={() => props.onShowScaleRulerChange(!props.showScaleRuler)}
                    >
                      1.77m Hero Scale Ruler: {props.showScaleRuler ? 'On' : 'Off'}
                    </Button>
                  )}
                </Stack>
              )}
              <Separator borderColor={UI_BORDER.subtle} />
              <Text fontSize="2xs" color={UI_TEXT.muted}>
                All map tiles, resource nodes, border cliffs, and junction pillars render via InstancedMesh and swap seamlessly when Meshy.ai GLBs are configured in mapAssets.ts.
              </Text>
            </Stack>
          )}
        </Box>
      </Grid>
    </Stack>
  );
}

function ExportSnippetBlock({
  snippet,
  copied,
  onCopy,
  hint,
  headerAction,
}: {
  snippet: string;
  copied: boolean;
  onCopy: () => void;
  hint: string;
  headerAction?: React.ReactNode;
}) {
  return (
    <Stack gap={2.5}>
      <Flex justify="space-between" align="center" gap={2} flexWrap="wrap">
        <Text
          fontSize="xs"
          fontWeight="700"
          letterSpacing="0.06em"
          textTransform="uppercase"
          color={UI_TEXT.accent}
        >
          Export Config
        </Text>
        {headerAction}
      </Flex>
      <Box
        as="pre"
        p={3}
        borderRadius="lg"
        border="1px solid"
        borderColor={UI_BORDER.strong}
        bg={UI_SURFACE.input}
        color={UI_TEXT.primary}
        fontSize="2xs"
        fontFamily="monospace"
        overflowX="auto"
        maxH="200px"
        overflowY="auto"
        data-testid="studio-export-output"
      >
        {snippet}
      </Box>
      <Button size="sm" {...PRIMARY_BUTTON_STYLES} onClick={onCopy}>
        {copied ? 'Copied!' : 'Copy Snippet'}
      </Button>
      <Text fontSize="2xs" color={UI_TEXT.muted}>
        {hint}
      </Text>
    </Stack>
  );
}

function FieldInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Box>
      <Text fontSize="2xs" fontWeight="700" textTransform="uppercase" color={UI_TEXT.secondary} mb={1}>
        {label}
      </Text>
      <Input
        size="xs"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...INPUT_STYLES}
      />
    </Box>
  );
}

function FieldTextarea({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Box>
      <Text fontSize="2xs" fontWeight="700" textTransform="uppercase" color={UI_TEXT.secondary} mb={1}>
        {label}
      </Text>
      <Textarea
        size="xs"
        rows={2}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...INPUT_STYLES}
      />
    </Box>
  );
}

function NumberField({
  label,
  value,
  step,
  onChange,
}: {
  label: string;
  value: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <Box>
      <Text fontSize="2xs" fontWeight="700" textTransform="uppercase" color={UI_TEXT.secondary} mb={1}>
        {label}
      </Text>
      <Input
        type="number"
        size="xs"
        step={step}
        aria-label={label}
        value={value}
        onChange={(e) => {
          const parsed = parseFloat(e.target.value);
          if (Number.isFinite(parsed)) onChange(parsed);
        }}
        {...INPUT_STYLES}
      />
    </Box>
  );
}

function SliderControl({
  label,
  value,
  valueLabel,
  min,
  max,
  step,
  ariaLabel,
  onChange,
}: {
  label: string;
  value: number;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  ariaLabel: string;
  onChange: (value: number) => void;
}) {
  return (
    <Box>
      <Flex justify="space-between" align="center" mb={1}>
        <Text
          fontSize="xs"
          fontWeight="700"
          textTransform="uppercase"
          letterSpacing="0.05em"
          color={UI_TEXT.secondary}
        >
          {label}
        </Text>
        <Text fontSize="xs" fontFamily="monospace" fontWeight="600" color={UI_TEXT.primary}>
          {valueLabel}
        </Text>
      </Flex>
      <input
        type="range"
        aria-label={ariaLabel}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(parseFloat(event.target.value))}
        style={{
          width: '100%',
          accentColor: '#2f5d3a',
          cursor: 'pointer',
        }}
      />
    </Box>
  );
}
