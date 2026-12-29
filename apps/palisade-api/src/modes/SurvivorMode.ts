import {
  DEFAULT_INITIAL_PREP_SECONDS,
  DEFAULT_SURVIVOR_WAVES,
  getStructureDefinition,
  getWaveDefinition,
  snapWorldToGrid,
} from '@average.dev/palisade-shared';
import type { StructureSchema } from '../rooms/schema/PalisadeState';
import type { GameModeContext, GameModeHandler } from './GameModeHandler';
import { NpcAiSystem } from './NpcAiSystem';
import { WaveDirector } from './WaveDirector';

/**
 * Authoritative Survivor Wave Defense mode handler.
 * Spawns the Medieval Keep centerpiece snapped to the `3×3` build grid near map center,
 * manages prep countdown timers + leader Quick Start Wave triggers, runs `WaveDirector` +
 * `NpcAiSystem` (dual-pass maze vs gate/wall breach pathfinding, player aggro, tower archers,
 * boss shader specials), and tracks Keep HP / Victory / Defeat outcomes.
 */
export class SurvivorMode implements GameModeHandler {
  readonly modeId = 'survivor' as const;
  private readonly waveDirector = new WaveDirector();
  private readonly aiSystem = new NpcAiSystem();
  private keepStructureId: string | null = null;

  getPlayerSpawnMinRadius(): number {
    return 3.2;
  }

  onRoomCreate(ctx: GameModeContext): void {
    ctx.syncMapResources();
    ctx.state.waveNumber = 0;
    ctx.state.wavePhase = 'idle';
    ctx.state.waveTimerSeconds = 0;
    ctx.state.enemiesRemaining = 0;
    ctx.state.baseHp = 0;
    ctx.state.baseMaxHp = 0;
  }

  onMatchStart(ctx: GameModeContext): void {
    this.initializeMatch(ctx);
  }

  onMatchReset(ctx: GameModeContext): void {
    this.initializeMatch(ctx);
  }

  onStructurePlaced(ctx: GameModeContext, structure: StructureSchema): void {
    this.aiSystem.markFlowDirty();
    this.aiSystem.onTowerPlaced(ctx, structure);
    if (getStructureDefinition(structure.structureId)?.isCenterBase) {
      this.keepStructureId = structure.id;
      ctx.state.baseHp = structure.hp;
      ctx.state.baseMaxHp = structure.maxHp;
    }
  }

  onStructureRemoved(ctx: GameModeContext, structure: StructureSchema): void {
    this.aiSystem.markFlowDirty();
    this.aiSystem.onTowerRemoved(ctx, structure.id);
    if (structure.id === this.keepStructureId) {
      ctx.state.baseHp = 0;
      if (ctx.state.wavePhase !== 'defeat' && ctx.state.wavePhase !== 'idle') {
        ctx.state.wavePhase = 'defeat';
        ctx.state.waveTimerSeconds = 0;
        this.waveDirector.clear();
        ctx.broadcastSystemMessage('The Medieval Keep has fallen! Defeat.');
      }
    }
  }

  onStructureInteracted(_ctx: GameModeContext, _structure: StructureSchema): void {
    this.aiSystem.markFlowDirty(true);
  }

  onEarlyStartWave(ctx: GameModeContext, sessionId: string): void {
    if (sessionId !== ctx.state.hostSessionId) {
      return;
    }
    if (ctx.state.wavePhase !== 'prep' && ctx.state.wavePhase !== 'intermission') {
      return;
    }
    this.beginActiveWave(ctx, Math.max(1, ctx.state.waveNumber));
  }

  step(ctx: GameModeContext, dtSeconds: number, _nowMs: number): void {
    if (ctx.state.wavePhase === 'defeat' || ctx.state.wavePhase === 'victory') {
      return;
    }

    // Keep base HP synced if damaged
    if (this.keepStructureId) {
      const keep = ctx.state.structures.get(this.keepStructureId);
      ctx.state.baseHp = keep ? keep.hp : 0;
      if (!keep && ctx.state.wavePhase !== 'idle') {
        ctx.state.wavePhase = 'defeat';
        ctx.state.waveTimerSeconds = 0;
        this.waveDirector.clear();
        ctx.broadcastSystemMessage('The Medieval Keep has fallen! Defeat.');
        return;
      }
    }

    if (ctx.state.wavePhase === 'prep' || ctx.state.wavePhase === 'intermission') {
      ctx.state.waveTimerSeconds = Math.max(0, ctx.state.waveTimerSeconds - dtSeconds);
      this.aiSystem.step(ctx, dtSeconds);
      if (ctx.state.waveTimerSeconds <= 0) {
        this.beginActiveWave(ctx, Math.max(1, ctx.state.waveNumber));
      }
      return;
    }

    if (ctx.state.wavePhase === 'active') {
      const aliveHostiles = this.aiSystem.countAliveHostiles(ctx);
      this.waveDirector.step(dtSeconds, ctx.map, aliveHostiles, (archetypeId, x, z) => {
        const npc = ctx.spawnNpc({ archetypeId, x, y: 0.5, z });
        if (npc) {
          this.aiSystem.registerNpc(npc.id);
        }
      });

      this.aiSystem.step(ctx, dtSeconds);

      const remaining =
        this.waveDirector.getQueuedCount() + this.aiSystem.countAliveHostiles(ctx);
      ctx.state.enemiesRemaining = remaining;

      if (remaining === 0) {
        if (ctx.state.waveNumber >= DEFAULT_SURVIVOR_WAVES.length) {
          ctx.state.wavePhase = 'victory';
          ctx.state.waveTimerSeconds = 0;
          ctx.broadcastSystemMessage(
            'Victory! You defended the Medieval Keep against all waves!'
          );
          return;
        }

        const nextWaveNumber = ctx.state.waveNumber + 1;
        const nextWave = getWaveDefinition(nextWaveNumber);
        ctx.state.waveNumber = nextWaveNumber;
        ctx.state.wavePhase = 'intermission';
        ctx.state.waveTimerSeconds = nextWave.prepSeconds;
        ctx.broadcastSystemMessage(
          `Wave cleared! Next wave (${nextWave.title}) in ${nextWave.prepSeconds}s.`
        );
      }
    }
  }

  private initializeMatch(ctx: GameModeContext): void {
    ctx.syncMapResources();
    this.waveDirector.clear();
    this.aiSystem.reset();
    ctx.state.npcs.clear();
    ctx.state.structures.clear();

    const keepDef = getStructureDefinition('medieval_keep');
    const snappedKeep = keepDef
      ? snapWorldToGrid(
          keepDef,
          ctx.map.playerSpawnCenter.x,
          ctx.map.playerSpawnCenter.z,
          0,
          ctx.map.playableSize
        )
      : {
          x: ctx.map.playerSpawnCenter.x,
          z: ctx.map.playerSpawnCenter.z,
          rotationY: 0,
        };

    const keep = ctx.spawnStructure({
      structureId: 'medieval_keep',
      x: snappedKeep.x,
      z: snappedKeep.z,
      rotationY: snappedKeep.rotationY,
      ownerSessionId: 'system',
    });

    this.keepStructureId = keep?.id ?? null;
    ctx.state.baseHp = keep?.hp ?? 1000;
    ctx.state.baseMaxHp = keep?.maxHp ?? 1000;
    ctx.state.waveNumber = 1;
    ctx.state.wavePhase = 'prep';
    ctx.state.waveTimerSeconds = DEFAULT_INITIAL_PREP_SECONDS;
    ctx.state.enemiesRemaining = 0;
    this.aiSystem.markFlowDirty();
  }

  private beginActiveWave(ctx: GameModeContext, waveNumber: number): void {
    const wave = this.waveDirector.startWave(waveNumber, ctx.map);
    ctx.state.waveNumber = wave.waveNumber;
    ctx.state.wavePhase = 'active';
    ctx.state.waveTimerSeconds = 0;
    ctx.state.enemiesRemaining =
      this.waveDirector.getQueuedCount() + this.aiSystem.countAliveHostiles(ctx);

    ctx.broadcastSystemMessage(`Wave ${wave.waveNumber}: ${wave.title} has begun!`);
    if (wave.bossAnnouncement) {
      ctx.broadcastSystemMessage(wave.bossAnnouncement);
    }
  }
}
