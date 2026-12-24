import { Flex } from '@chakra-ui/react';
import { CHARACTER_REGISTRY, isCharacterId, type CharacterId } from '@average.dev/jolly-jammin-shared';
import { useState } from 'react';
import { getAssetUrl } from '../assets/assetManifest';
import { useAssetManifest } from '../assets/useAssetManifest';
import { GameIcon } from './GameIcon';

export interface CharacterAvatarProps {
  characterId: CharacterId | '';
  /** CSS size (number = px). */
  size?: number | string;
  muted?: boolean;
}

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

/**
 * Baked character thumbnail when available, otherwise a cheerful colored crest with initials
 * (or a mystery icon when no character is selected). Zero Unicode emojis.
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
        <img
          src={thumbUrl}
          alt={definition?.displayName ?? ''}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          onError={() => setFailedKey(thumbUrl)}
        />
      ) : definition ? (
        <Flex
          w="100%"
          h="100%"
          align="center"
          justify="center"
          color="white"
          fontWeight="800"
          fontSize={`calc(${dimension} * 0.36)`}
          letterSpacing="0.02em"
          textShadow="0 2px 4px rgba(0,0,0,0.28)"
          aria-label={definition.displayName}
        >
          {getInitials(definition.displayName)}
        </Flex>
      ) : (
        <GameIcon name="mystery" size={`calc(${dimension} * 0.65)`} />
      )}
    </Flex>
  );
}
