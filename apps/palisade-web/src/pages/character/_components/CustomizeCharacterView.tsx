import {
  Badge,
  Box,
  Flex,
  Grid,
  Input,
  Spinner,
  Stack,
  Text,
  chakra,
} from '@chakra-ui/react';
import { RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import type {
  AssetDefinition,
  CustomizableMaterialDefinition,
} from '@average.dev/palisade-shared';
import { CharacterAppearanceControls } from '../../../components/character/CharacterAppearanceControls';
import {
  PalisadeButton,
  PalisadeHeaderBar,
  PalisadeInfoBox,
  PalisadePanel,
  StoneCornerMedallionSvg,
} from '../../../components/ui';
import type { ModelViewerStatus } from '../../dev-studio/_components/model-viewer/useModelViewer';

export interface CustomizeCharacterViewProps {
  playerName: string;
  viewerStatus: ModelViewerStatus;
  viewerError?: string;
  viewport?: ReactNode;
  hairOptions: readonly AssetDefinition[];
  facialHairOptions: readonly AssetDefinition[];
  customizableSlots: readonly CustomizableMaterialDefinition[];
  activeColors: Readonly<Record<string, string>>;
  hairAssetKey: string | null;
  facialHairAssetKey: string | null;
  hasSavedOverrides: boolean;
  onPlayerNameChange: (name: string) => void;
  onSelectHair: (key: string | null) => void;
  onSelectFacialHair: (key: string | null) => void;
  onSelectMaterialColor: (materialNames: readonly string[], hex: string) => void;
  onResetAppearance: () => void;
  onResetCamera: () => void;
  onRetry: () => void;
  onSaveAndBack: () => void;
  onBack: () => void;
}

/**
 * Player-facing Customize Character screen styled to match the carved stone,
 * olive laurel, and Greek-key meander aesthetic across Light and Dark modes.
 */
export function CustomizeCharacterView({
  playerName,
  viewerStatus,
  viewerError = '',
  viewport,
  hairOptions,
  facialHairOptions,
  customizableSlots,
  activeColors,
  hairAssetKey,
  facialHairAssetKey,
  hasSavedOverrides,
  onPlayerNameChange,
  onSelectHair,
  onSelectFacialHair,
  onSelectMaterialColor,
  onResetAppearance,
  onResetCamera,
  onRetry,
  onSaveAndBack,
  onBack,
}: CustomizeCharacterViewProps) {
  const displayNamePreview = playerName.trim() || 'Settler';

  return (
    <Stack gap={{ base: 4, md: 5 }} maxW="1160px" mx="auto" py={{ base: 1, md: 3 }} w="full">
      <PalisadeHeaderBar
        showBanners={true}
        title="Customize Character"
        onBack={onBack}
      />

      <Grid
        alignItems="stretch"
        gap={5}
        mt={1}
        templateColumns={{ base: '1fr', lg: 'minmax(0, 1.08fr) minmax(360px, 460px)' }}
        w="full"
      >
        {/* Left: Live 3D Base Character Preview Card */}
        <PalisadePanel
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
            h={{ base: '340px', sm: '400px', lg: '520px' }}
            minH="320px"
            overflow="hidden"
            position="relative"
            w="full"
          >
            {/* Bronze filigree viewport corners */}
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
                  Loading warrior…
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
                <PalisadeButton size="sm" variant="gold" onClick={onRetry}>
                  Retry
                </PalisadeButton>
              </Flex>
            )}

            {/* Floating top bar inside 3D frame: Name crest pill + Reset Camera */}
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
                {displayNamePreview}
              </Badge>

              <Box pointerEvents="auto">
                <PalisadeInfoBox
                  content="Reset Camera"
                  placement="left"
                  triggerOnClick={false}
                >
                  <PalisadeButton
                    aria-label="Reset camera"
                    minH="34px"
                    minW="34px"
                    px={2}
                    size="xs"
                    variant="stone"
                    onClick={onResetCamera}
                  >
                    <RotateCcw aria-hidden="true" size={14} />
                  </PalisadeButton>
                </PalisadeInfoBox>
              </Box>
            </Flex>
          </Box>

          <Text color="var(--palisade-text-muted)" fontSize="xs" textAlign="center">
            Drag to orbit · Scroll to zoom
          </Text>
        </PalisadePanel>

        {/* Right: Scrollable Display Name + Base Character Appearance Controls */}
        <PalisadePanel
          cornerStyle="meander"
          display="flex"
          flexDirection="column"
          gap={4}
          p={{ base: 4, md: 5 }}
          showLaurels={true}
          title="Warrior Identity"
          variant="stone"
          w="full"
        >
          <Box
            flex="1"
            maxH={{ base: '440px', lg: '500px' }}
            minH="0"
            overflowY="auto"
            pr={1.5}
          >
            <Stack gap={5}>
              {/* Display Name input */}
              <Box
                bg="var(--palisade-panel-recessed)"
                borderColor="var(--palisade-panel-border)"
                borderRadius="lg"
                borderWidth="1.5px"
                p={3.5}
              >
                <chakra.label
                  color="var(--palisade-text)"
                  display="block"
                  fontSize="xs"
                  fontWeight="700"
                  htmlFor="character-display-name"
                  letterSpacing="0.12em"
                  mb={1.5}
                  textTransform="uppercase"
                >
                  Display Name
                </chakra.label>
                <Input
                  bg="var(--palisade-input-bg)"
                  borderColor="var(--palisade-input-border)"
                  borderWidth="1.5px"
                  color="var(--palisade-text)"
                  id="character-display-name"
                  maxLength={24}
                  minH="44px"
                  placeholder="Settler"
                  value={playerName}
                  onChange={(event) => onPlayerNameChange(event.target.value)}
                />
                <Text color="var(--palisade-text-muted)" fontSize="xs" mt={1.5}>
                  Displayed above your warrior in lobbies and matches.
                </Text>
              </Box>

              {/* Base Character Appearance Controls (NO equipment or socket tools) */}
              <CharacterAppearanceControls
                activeColors={activeColors}
                customizableSlots={customizableSlots}
                facialHairAssetKey={facialHairAssetKey}
                facialHairOptions={facialHairOptions}
                hairAssetKey={hairAssetKey}
                hairOptions={hairOptions}
                hasSavedOverrides={hasSavedOverrides}
                onResetAppearance={onResetAppearance}
                onSelectFacialHair={onSelectFacialHair}
                onSelectHair={onSelectHair}
                onSelectMaterialColor={onSelectMaterialColor}
              />
            </Stack>
          </Box>

          <Box
            borderColor="var(--palisade-panel-border)"
            borderTopWidth="1.5px"
            pt={3}
          >
            <PalisadeButton
              size="md"
              type="button"
              variant="gold"
              w="full"
              onClick={onSaveAndBack}
            >
              Save & Return to Menu
            </PalisadeButton>
          </Box>
        </PalisadePanel>
      </Grid>
    </Stack>
  );
}