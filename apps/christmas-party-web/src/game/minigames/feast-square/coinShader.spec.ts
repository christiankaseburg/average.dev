import { describe, expect, it } from 'vitest';
import { ShaderMaterial } from 'three';
import { createPointsPopupMaterial, extractLocalCoinGain } from './coinShader';

describe('points popup shader helpers', () => {
  it('returns point gain only for the local player eating an item or rival', () => {
    expect(
      extractLocalCoinGain(
        {
          type: 'feast_eat_item',
          sessionId: 'me',
          entityId: 'item_1',
          kind: 'peppermint',
          tier: 1,
          points: 2,
          eaterX: 0,
          eaterZ: 0,
        },
        'me',
      ),
    ).toBe(2);

    expect(
      extractLocalCoinGain(
        {
          type: 'feast_eat_item',
          sessionId: 'other',
          entityId: 'item_1',
          kind: 'peppermint',
          tier: 1,
          points: 2,
          eaterX: 0,
          eaterZ: 0,
        },
        'me',
      ),
    ).toBe(0);

    expect(
      extractLocalCoinGain(
        { type: 'feast_eat_player', eaterId: 'me', victimId: 'other', points: 9 },
        'me',
      ),
    ).toBe(9);

    expect(
      extractLocalCoinGain(
        { type: 'feast_eat_player', eaterId: 'other', victimId: 'me', points: 9 },
        'me',
      ),
    ).toBe(0);

    expect(extractLocalCoinGain({ type: 'feast_dash', sessionId: 'me' }, 'me')).toBe(0);
  });

  it('creates a transparent GLSL ShaderMaterial with uMap, uTime, and uAlpha uniforms', () => {
    const mat = createPointsPopupMaterial();
    expect(mat).toBeInstanceOf(ShaderMaterial);
    expect(mat.transparent).toBe(true);
    expect(mat.uniforms.uTime.value).toBe(0);
    expect(mat.uniforms.uAlpha.value).toBe(0);
    expect(mat.uniforms.uMap.value).toBeNull();
    mat.dispose();
  });
});
