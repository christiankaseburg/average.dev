import { describe, expect, it } from 'vitest';
import {
  NPC_DEFINITIONS,
  NPC_REGISTRY,
  NPC_TYPES,
  getNpcDefinition,
  isValidNpcType,
} from './npcRegistry';

describe('npcRegistry', () => {
  it('registers harpy_creep, minotaur_boss, and gorlock_boss with canonical heights and model URLs', () => {
    expect(NPC_TYPES).toEqual(['harpy_creep', 'minotaur_boss', 'gorlock_boss']);
    expect(NPC_DEFINITIONS.length).toBe(3);

    expect(NPC_REGISTRY.harpy_creep.role).toBe('creep');
    expect(NPC_REGISTRY.harpy_creep.targetHeight).toBeCloseTo(1.8, 2);
    expect(NPC_REGISTRY.harpy_creep.modelUrl).toBe('/assets/models/npcs/HarpyCreep.glb');

    expect(NPC_REGISTRY.minotaur_boss.role).toBe('boss');
    expect(NPC_REGISTRY.minotaur_boss.targetHeight).toBeGreaterThan(
      NPC_REGISTRY.harpy_creep.targetHeight
    );
    expect(NPC_REGISTRY.minotaur_boss.modelUrl).toBe('/assets/models/npcs/MinotaurBoss.glb');

    expect(NPC_REGISTRY.gorlock_boss.role).toBe('boss');
    expect(NPC_REGISTRY.gorlock_boss.targetHeight).toBeCloseTo(2.6, 2);
    expect(NPC_REGISTRY.gorlock_boss.modelUrl).toBe('/assets/models/npcs/GorlockBoss.glb');
  });

  it('validates NPC types and falls back safely', () => {
    expect(isValidNpcType('harpy_creep')).toBe(true);
    expect(isValidNpcType('minotaur_boss')).toBe(true);
    expect(isValidNpcType('gorlock_boss')).toBe(true);
    expect(isValidNpcType('zombie_walker')).toBe(false);
    expect(isValidNpcType(null)).toBe(false);
    expect(getNpcDefinition('minotaur_boss').label).toBe('Minotaur Boss');
    expect(getNpcDefinition('gorlock_boss').label).toBe('Gorlock');
  });
});
