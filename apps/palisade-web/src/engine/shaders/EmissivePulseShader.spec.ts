import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { applyEmissivePulseShader, resolveEmissivePulseMode } from './EmissivePulseShader';

describe('EmissivePulseShader', () => {
  it('distinguishes flame and crystal modes with distinct shader cache keys and uTime uniforms', () => {
    expect(resolveEmissivePulseMode('Flame')).toBe('flame');
    expect(resolveEmissivePulseMode('Torch_Tip')).toBe('flame');
    expect(resolveEmissivePulseMode('Crystal_Cluster_Glow')).toBe('crystal');
    expect(resolveEmissivePulseMode('Arcane_Rune')).toBe('crystal');

    const flameMat = new THREE.MeshStandardMaterial({ color: '#ffb845' });
    const crystalMat = new THREE.MeshStandardMaterial({ color: '#38bdf8' });

    const flameHandle = applyEmissivePulseShader(flameMat, {
      materialNameContains: 'Flame',
      baseIntensity: 1.4,
      pulseAmplitude: 0.45,
      speed: 4.5,
    });
    const crystalHandle = applyEmissivePulseShader(crystalMat, {
      materialNameContains: 'Crystal',
      baseIntensity: 1.35,
      pulseAmplitude: 0.45,
      speed: 2.2,
    });

    expect(flameHandle.uTime.value).toBe(0);
    expect(crystalHandle.uTime.value).toBe(0);
    expect(flameMat.onBeforeCompile).toBeTypeOf('function');
    expect(crystalMat.onBeforeCompile).toBeTypeOf('function');
    expect(flameMat.customProgramCacheKey()).not.toBe(
      crystalMat.customProgramCacheKey()
    );

    flameMat.dispose();
    crystalMat.dispose();
  });
});
