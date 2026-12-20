import { useEffect } from 'react';
import { generateItemThumbnails } from './itemThumbnails';
import { useCharacterAssets } from './useCharacterAssets';

export function ItemThumbnailBaker() {
  const { browDrawScene, swordScene } = useCharacterAssets();

  useEffect(() => {
    generateItemThumbnails(browDrawScene, swordScene);
  }, [browDrawScene, swordScene]);

  return null;
}
