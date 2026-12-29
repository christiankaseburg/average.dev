import { describe, expect, it } from 'vitest';
import { getStructureDefinition, type StructureSnapshot } from '../building';
import { buildDualPassFlowField } from './gridPathfinding';

function makeStruct(
  id: string,
  structureId: string,
  x: number,
  z: number,
  rotationY = 0,
  interactionState?: string
): StructureSnapshot {
  return {
    id,
    structureId,
    x,
    y: 0,
    z,
    rotationY,
    ownerSessionId: 'p1',
    createdAt: 1,
    ...(interactionState ? { interactionState } : {}),
  };
}

function buildRingBox(includeGate: boolean, gateState = 'closed'): StructureSnapshot[] {
  const structures: StructureSnapshot[] = [makeStruct('keep', 'medieval_keep', 0, 0)];
  // 7x7 ring around (0,0): cells -4..+2 (centers -3.5..+2.5 -> wait, symmetric -3.5..+3.5 is 8 cells)
  // North edge z = -3.5, South edge z = +3.5, West edge x = -3.5, East edge x = +3.5
  for (let x = -3.5; x <= 3.5; x += 1) {
    structures.push(makeStruct(`n_${x}`, 'wood_wall', x, -3.5));
    structures.push(makeStruct(`w_${x}`, 'wood_wall', -3.5, x));
    structures.push(makeStruct(`e_${x}`, 'wood_wall', 3.5, x));
    // South edge: optionally place a 2x1 wood_gate centered at x = 0, z = 3.5 (covers cells -1 and 0)
    if (includeGate && (x === -0.5 || x === 0.5)) {
      continue;
    }
    structures.push(makeStruct(`s_${x}`, 'wood_wall', x, 3.5));
  }
  if (includeGate) {
    structures.push(makeStruct('gate_south', 'wood_gate', 0, 3.5, 0, gateState));
  }
  return structures;
}

describe('buildDualPassFlowField', () => {
  it('routes unobstructed NPCs directly toward the center Keep', () => {
    const field = buildDualPassFlowField({
      mapSize: 32,
      structures: [makeStruct('keep', 'medieval_keep', 0, 0)],
      resolveDefinition: getStructureDefinition,
    });

    const guidance = field.sampleGuidance(0.5, 10.5);
    expect(guidance.mode).toBe('maze');
    expect(guidance.blockingStructureId).toBeNull();
    expect(guidance.dirZ).toBeLessThan(-0.5);
  });

  it('navigates around a U-shaped wall maze instead of breaching when an open path exists', () => {
    const structures: StructureSnapshot[] = [makeStruct('keep', 'medieval_keep', 0, 0)];
    // Wall blocking direct south approach from x = -4.5 .. +4.5 at z = 3.5
    for (let x = -4.5; x <= 4.5; x += 1) {
      structures.push(makeStruct(`wall_${x}`, 'wood_wall', x, 3.5));
    }

    const field = buildDualPassFlowField({
      mapSize: 32,
      structures,
      resolveDefinition: getStructureDefinition,
    });

    const guidance = field.sampleGuidance(0.5, 6.5);
    expect(guidance.mode).toBe('maze');
    expect(guidance.blockingStructureId).toBeNull();
    expect(Math.abs(guidance.dirX)).toBeGreaterThan(0.5);
  });

  it('switches to breach mode and prioritizes attacking a closed gate in a sealed base', () => {
    const sealedWithGate = buildRingBox(true, 'closed');
    const field = buildDualPassFlowField({
      mapSize: 32,
      structures: sealedWithGate,
      resolveDefinition: getStructureDefinition,
    });

    const guidance = field.sampleGuidance(0.5, 8.5);
    expect(guidance.mode).toBe('breach');
    expect(guidance.blockingStructureId).toBe('gate_south');
  });

  it('routes straight through the gate as a maze path once the gate is opened', () => {
    const openGateBase = buildRingBox(true, 'open');
    const field = buildDualPassFlowField({
      mapSize: 32,
      structures: openGateBase,
      resolveDefinition: getStructureDefinition,
    });

    const guidance = field.sampleGuidance(0.5, 8.5);
    expect(guidance.mode).toBe('maze');
    expect(guidance.blockingStructureId).toBeNull();
    expect(guidance.dirZ).toBeLessThan(-0.5);
  });

  it('breaches walls when a base is completely sealed with no gate', () => {
    const sealedWalls = buildRingBox(false);
    const field = buildDualPassFlowField({
      mapSize: 32,
      structures: sealedWalls,
      resolveDefinition: getStructureDefinition,
    });

    const guidance = field.sampleGuidance(0.5, 8.5);
    expect(guidance.mode).toBe('breach');
    expect(guidance.blockingStructureId).toMatch(/^s_/);
  });
});
