import { useMemo } from 'react';
import { getNameTagTexture, NAME_TAG_ASPECT } from './nameTagTexture';

export interface NameTagProps {
  name: string;
  accent: string;
  isSelf: boolean;
  /** Height above the feet (metres). */
  height?: number;
}

const TAG_HEIGHT_M = 0.38;

/** Billboard sprite with the player name and a small accent color chip. */
export function NameTag({ name, accent, isSelf, height = 1.85 }: NameTagProps) {
  const texture = useMemo(() => getNameTagTexture(name, accent, isSelf), [name, accent, isSelf]);
  if (!texture) return null;
  return (
    <sprite position={[0, height, 0]} scale={[TAG_HEIGHT_M * NAME_TAG_ASPECT, TAG_HEIGHT_M, 1]} renderOrder={20}>
      <spriteMaterial map={texture} transparent depthWrite={false} depthTest={false} fog={false} />
    </sprite>
  );
}
