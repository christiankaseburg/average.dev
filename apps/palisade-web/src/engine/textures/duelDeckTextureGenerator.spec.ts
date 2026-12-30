import { describe, expect, it } from 'vitest';
import { createAncientStoneDeckTextures } from './duelDeckTextureGenerator';

describe('createAncientStoneDeckTextures', () => {
  it('produces color and bump CanvasTextures safely in headless environments', () => {
    const textures = createAncientStoneDeckTextures({
      style: 'ancient_stone_tiles',
      radiusMeters: 10.45,
      primaryStoneHex: '#cfc5b2',
      secondaryStoneHex: '#bdb29c',
      accentGoldHex: '#c89e4e',
      mossTintHex: '#677f40',
    });
    expect(textures.colorMap).toBeDefined();
    expect(textures.bumpMap).toBeDefined();
    textures.colorMap.dispose();
    textures.bumpMap.dispose();
  });
});
