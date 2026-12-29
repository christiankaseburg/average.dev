import type { Vec3 } from '@average.dev/palisade-shared';

export interface PlayerPoseProvider {
  getVisualPosition(sessionId: string): Vec3 | null;
  getSocketWorldPosition(sessionId: string, socketName: string): Vec3 | null;
}

export interface NpcPoseProvider {
  getVisualPosition(npcId: string): Vec3 | null;
}

/**
 * Typed service registry hosted on `SceneContext` so visual layers can query
 * interpolated actor/socket world poses without cross-layer callbacks or casts.
 */
export interface RenderPoseRegistry {
  registerPlayerPoseProvider(provider: PlayerPoseProvider | null): void;
  registerNpcPoseProvider(provider: NpcPoseProvider | null): void;
  getPlayerVisualPosition(sessionId: string): Vec3 | null;
  getPlayerSocketWorldPosition(sessionId: string, socketName: string): Vec3 | null;
  getNpcVisualPosition(npcId: string): Vec3 | null;
}

export class DefaultRenderPoseRegistry implements RenderPoseRegistry {
  private playerProvider: PlayerPoseProvider | null = null;
  private npcProvider: NpcPoseProvider | null = null;

  registerPlayerPoseProvider(provider: PlayerPoseProvider | null): void {
    this.playerProvider = provider;
  }

  registerNpcPoseProvider(provider: NpcPoseProvider | null): void {
    this.npcProvider = provider;
  }

  getPlayerVisualPosition(sessionId: string): Vec3 | null {
    return this.playerProvider?.getVisualPosition(sessionId) ?? null;
  }

  getPlayerSocketWorldPosition(sessionId: string, socketName: string): Vec3 | null {
    return this.playerProvider?.getSocketWorldPosition(sessionId, socketName) ?? null;
  }

  getNpcVisualPosition(npcId: string): Vec3 | null {
    return this.npcProvider?.getVisualPosition(npcId) ?? null;
  }
}
