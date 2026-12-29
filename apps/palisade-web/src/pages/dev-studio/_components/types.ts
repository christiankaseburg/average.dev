export type StudioToolId =
  | 'playground'
  | 'character-viewer'
  | 'npc-viewer'
  | 'structure-viewer';

export interface StudioToolDefinition {
  id: StudioToolId;
  name: string;
  description: string;
  badge: string;
}
