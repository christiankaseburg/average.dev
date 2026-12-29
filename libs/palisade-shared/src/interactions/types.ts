export type InteractableKind = 'structure' | 'world_object';

export type InteractionStateValue = string;

/**
 * Extensible descriptor for any interactable structure or world object
 * (e.g. openable gates, levers, chests, traps, shrines).
 */
export interface InteractionDefinition {
  readonly id: string;
  readonly kind: InteractableKind;
  readonly hotkey: string;
  readonly maxRangeMeters: number;
  readonly cooldownMs: number;
  readonly defaultState: InteractionStateValue;
  readonly nextState: (currentState: InteractionStateValue) => InteractionStateValue;
  readonly getPromptVerb: (currentState: InteractionStateValue) => string;
}

export interface InteractableCandidate {
  readonly objectId: string;
  readonly kind: InteractableKind;
  readonly structureId: string;
  readonly label: string;
  readonly verb: string;
  readonly hotkeyCode: string;
  readonly hotkey: string;
  readonly promptLabel: string;
  readonly interactionId: string;
  readonly currentState: InteractionStateValue;
  readonly distanceMeters: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}
