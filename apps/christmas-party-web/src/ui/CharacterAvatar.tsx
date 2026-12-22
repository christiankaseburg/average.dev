import { Box, Flex, Image } from '@chakra-ui/react';
import { CHARACTER_REGISTRY, isCharacterId, type CharacterId } from '@average.dev/christmas-party-shared';
import { useState } from 'react';
import { getAssetUrl } from '../assets/assetManifest';
import { useAssetManifest } from '../assets/useAssetManifest';
import { CHARACTER_EMOJI } from './characterEmoji';

export interface CharacterAvatarProps {
  characterId: CharacterId | '';
  /** CSS size (number = px). */
  size?: number | string;
  muted?: boolean;
}

/**
 * Baked thumbnail when available, otherwise a coloured circle with an emoji,
 * so the lobby works before any asset has been built.
 */
export function CharacterAvatar({ characterId, size = 64, muted = false }: CharacterAvatarProps) {
  useAssetManifest();
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const definition = isCharacterId(characterId) ? CHARACTER_REGISTRY[characterId] : null;
  const thumbUrl = definition ? getAssetUrl(definition.thumbnailKey) : null;
  const showImage = Boolean(thumbUrl) && failedKey !== thumbUrl;
  const accent = definition?.accent ?? '#A9BDCF';
  const dimension = typeof size === 'number' ? `${size}px` : size;

  return (
    <Flex
      w={dimension}
      h={dimension}
      flexShrink={0}
      borderRadius="full"
      align="center"
      justify="center"
      overflow="hidden"
      opacity={muted ? 0.55 : 1}
      filter={muted ? 'grayscale(0.7)' : undefined}
      style={{ background: `radial-gradient(circle at 30% 25%, #ffffffcc, ${accent})` }}
      boxShadow="inset 0 -6px 12px rgba(0,0,0,0.12)"
      data-testid="character-avatar"
    >
      {showImage && thumbUrl ? (
        <Image
          src={thumbUrl}
          alt={definition?.displayName ?? ''}
          w="100%"
          h="100%"
          objectFit="cover"
          onError={() => setFailedKey(thumbUrl)}
        />
      ) : (
        <Box fontSize={`calc(${dimension} * 0.55)`} lineHeight="1" aria-hidden="true">
          {definition ? CHARACTER_EMOJI[definition.id] : '❓'}
        </Box>
      )}
    </Flex>
  );
}
