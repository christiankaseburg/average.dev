import type {
  StructureDefinitionResolver,
  StructureSnapshot,
} from '../building';
import type { Vec3 } from '../world';
import type {
  InteractableCandidate,
  InteractionDefinition,
  InteractionStateValue,
} from './types';

/**
 * Extensible registry of object/structure interactions.
 * New interactions (doors, drawbridges, chests, levers, forge stations) simply add an entry here.
 */
export const INTERACTION_DEFINITIONS: Readonly<Record<string, InteractionDefinition>> = {
  wooden_gate_toggle: {
    id: 'wooden_gate_toggle',
    kind: 'structure',
    hotkey: 'KeyE',
    maxRangeMeters: 3.4,
    cooldownMs: 250,
    defaultState: 'closed',
    nextState: (current) => (current === 'open' ? 'closed' : 'open'),
    getPromptVerb: (current) => (current === 'open' ? 'Close' : 'Open'),
  },
};

export function getInteractionDefinition(id: string): InteractionDefinition | undefined {
  return Object.prototype.hasOwnProperty.call(INTERACTION_DEFINITIONS, id)
    ? INTERACTION_DEFINITIONS[id]
    : undefined;
}

export function getNextInteractionState(
  interactionId: string,
  currentState?: InteractionStateValue
): InteractionStateValue | null {
  const def = getInteractionDefinition(interactionId);
  if (!def) {
    return null;
  }
  const resolved = currentState && currentState.length > 0 ? currentState : def.defaultState;
  return def.nextState(resolved);
}

/**
 * Returns true if the player position is close enough to trigger the structure's interaction.
 */
export function canInteractWithStructure(
  playerPos: Pick<Vec3, 'x' | 'z'>,
  structure: StructureSnapshot,
  resolveDefinition: StructureDefinitionResolver
): { allowed: true; interaction: InteractionDefinition; currentState: string; distance: number } | { allowed: false } {
  const structDef = resolveDefinition(structure.structureId);
  if (!structDef?.interaction) {
    return { allowed: false };
  }
  const interaction = getInteractionDefinition(structDef.interaction.interactionId);
  if (!interaction) {
    return { allowed: false };
  }
  const distance = Math.hypot(playerPos.x - structure.x, playerPos.z - structure.z);
  if (distance > interaction.maxRangeMeters) {
    return { allowed: false };
  }
  const currentState =
    structure.interactionState && structure.interactionState.length > 0
      ? structure.interactionState
      : structDef.interaction.defaultState;
  return { allowed: true, interaction, currentState, distance };
}

/**
 * Finds the nearest interactable structure within range of the player.
 * Used identically by client floating prompts and local Playground interaction handling.
 */
export function findNearestInteractable(
  playerPos: Pick<Vec3, 'x' | 'z'>,
  structures: readonly StructureSnapshot[],
  resolveDefinition: StructureDefinitionResolver
): InteractableCandidate | null {
  let best: InteractableCandidate | null = null;

  for (const structure of structures) {
    const check = canInteractWithStructure(playerPos, structure, resolveDefinition);
    if (!check.allowed) {
      continue;
    }
    if (best && check.distance >= best.distanceMeters) {
      continue;
    }
    const structDef = resolveDefinition(structure.structureId);
    if (!structDef) {
      continue;
    }
    const verb = check.interaction.getPromptVerb(check.currentState);
    const hotkeyCode = check.interaction.hotkey;
    const hotkey = hotkeyCode.startsWith('Key') ? hotkeyCode.slice(3) : hotkeyCode;
    best = {
      objectId: structure.id,
      kind: check.interaction.kind,
      structureId: structure.structureId,
      label: structDef.name,
      verb,
      hotkeyCode,
      hotkey,
      promptLabel: `${verb} ${structDef.name}`,
      interactionId: check.interaction.id,
      currentState: check.currentState,
      distanceMeters: check.distance,
      x: structure.x,
      y: structure.y,
      z: structure.z,
    };
  }

  return best;
}
