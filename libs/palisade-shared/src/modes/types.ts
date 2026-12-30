import type { GameModeId } from '../world';

export interface GameModeCapabilities {
  readonly allowBuilding: boolean;
  readonly allowStructureRemoval: boolean;
  readonly allowPvp: boolean;
  readonly allowPlayerRespawn: boolean;
  readonly hasWaves: boolean;
  readonly hasCenterBase: boolean;
  readonly hasResources: boolean;
  readonly hasGoldEconomy?: boolean;
  readonly hasSectors?: boolean;
  readonly hasScoreboard?: boolean;
  readonly requireClassSelection: boolean;
}

export interface GameModeDescriptor {
  readonly id: GameModeId;
  readonly label: string;
  readonly shortDescription: string;
  readonly minPlayers: number;
  readonly maxPlayersOverride?: number;
  readonly capabilities: GameModeCapabilities;
}
