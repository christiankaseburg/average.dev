import { describe, expect, it } from 'vitest';
import { getStructureDefinition, type StructureSnapshot } from '../building';
import {
  canInteractWithStructure,
  findNearestInteractable,
  getInteractionDefinition,
  getNextInteractionState,
} from './registry';

describe('interactions registry', () => {
  it('registers wooden_gate_toggle and toggles cleanly between closed and open', () => {
    const def = getInteractionDefinition('wooden_gate_toggle');
    expect(def).toBeDefined();
    expect(def?.hotkey).toBe('KeyE');
    expect(def?.getPromptVerb('closed')).toBe('Open');
    expect(def?.getPromptVerb('open')).toBe('Close');
    expect(getNextInteractionState('wooden_gate_toggle', 'closed')).toBe('open');
    expect(getNextInteractionState('wooden_gate_toggle', 'open')).toBe('closed');
    expect(getNextInteractionState('nonexistent', 'closed')).toBeNull();
  });

  it('finds the nearest interactable gate within range and ignores out-of-range gates or walls', () => {
    const structures: StructureSnapshot[] = [
      {
        id: 'wall-1',
        structureId: 'wood_wall',
        x: 0.5,
        y: 0,
        z: 0.5,
        rotationY: 0,
        ownerSessionId: 'p1',
        createdAt: 1,
      },
      {
        id: 'gate-far',
        structureId: 'wood_gate',
        x: 10,
        y: 0,
        z: 0.5,
        rotationY: 0,
        ownerSessionId: 'p1',
        createdAt: 2,
        interactionState: 'closed',
      },
      {
        id: 'gate-near',
        structureId: 'wood_gate',
        x: 2,
        y: 0,
        z: 0.5,
        rotationY: 0,
        ownerSessionId: 'p1',
        createdAt: 3,
        interactionState: 'open',
      },
    ];

    const nearest = findNearestInteractable({ x: 1.5, z: 2.0 }, structures, getStructureDefinition);
    expect(nearest).not.toBeNull();
    expect(nearest?.objectId).toBe('gate-near');
    expect(nearest?.verb).toBe('Close');
    expect(nearest?.hotkeyCode).toBe('KeyE');
    expect(nearest?.hotkey).toBe('E');
    expect(nearest?.promptLabel).toBe('Close Fortified Gate');

    const farCheck = canInteractWithStructure(
      { x: -10, z: -10 },
      structures[2],
      getStructureDefinition
    );
    expect(farCheck.allowed).toBe(false);
  });
});
