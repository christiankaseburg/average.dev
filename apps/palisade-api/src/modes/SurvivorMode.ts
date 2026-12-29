import {
  DEFAULT_INITIAL_PREP_SECONDS,
  DEFAULT_SURVIVOR_WAVES,
  getGameModeCapabilities,
  getStructureDefinition,
  getWaveDefinition,
  snapWorldToGrid,
} from '@average.dev/palisade-shared';
import { logger } from '../observability';
import type { StructureSchema } from '../rooms/schema/GameState';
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
  readonly capabilities = getGameModeCapabilities(this.modeId);
  private readonly waveDirector = new WaveDirector();
  private readonly aiSystem = new NpcAiSystem();
  private keepStructureId: string | null = null;
  private phaseTimerSeconds = 0;

  getPlayerSpawnMinRadius(): number {
    return 3.2;
  }

  onRoomCreate(ctx: GameModeContext): void {
    ctx.syncMapResources();
    this.resetSurvivorState(ctx);
  }

  onMatchStart(ctx: GameModeContext): void {
    this.initializeMatch(ctx);
  }

  onMatchReset(ctx: GameModeContext): void {
    this.initializeMatch(ctx);
  }

  onMatchEnd(ctx: GameModeContext): void {
    this.waveDirector.clear();
    this.aiSystem.reset();
    this.keepStructureId = null;
    this.resetSurvivorState(ctx);
  }

  onStructurePlaced(ctx: GameModeContext, structure: StructureSchema): void {
    this.aiSystem.markFlowDirty(false, 'placed');
    this.aiSystem.onTowerPlaced(ctx, structure);
    if (getStructureDefinition(structure.structureId)?.isCenterBase) {
      this.keepStructureId = structure.id;
      ctx.state.survivor.baseHp = structure.hp;
      ctx.state.survivor.baseMaxHp = structure.maxHp;
    }
  }

  onStructureRemoved(ctx: GameModeContext, structure: StructureSchema): void {
    this.aiSystem.markFlowDirty(false, 'removed');
    this.aiSystem.onTowerRemoved(ctx, structure.id);
    if (structure.id === this.keepStructureId) {
      ctx.state.survivor.baseHp = 0;
      if (ctx.state.survivor.wavePhase !== 'defeat' && ctx.state.survivor.wavePhase !== 'idle') {
        ctx.state.survivor.wavePhase = 'defeat';
        this.setWaveTimer(ctx, 0);
        this.waveDirector.clear();
        logger.info(
          {
            event: 'match.outcome',
            mode: this.modeId,
            outcome: 'defeat',
            waveNumber: ctx.state.survivor.waveNumber,
          },
          'Survivor match ended in defeat'
        );
        ctx.broadcastSystemMessage('The Medieval Keep has fallen! Defeat.');
      }
    }
  }

  onStructureInteracted(_ctx: GameModeContext, _structure: StructureSchema): void {
    this.aiSystem.markFlowDirty(true, 'interacted');
  }

  onEarlyStartWave(ctx: GameModeContext, sessionId: string): void {
    if (sessionId !== ctx.state.hostSessionId) {
      return;
    }
    if (
      ctx.state.survivor.wavePhase !== 'prep' &&
      ctx.state.survivor.wavePhase !== 'intermission'
    ) {
      return;
    }
    this.beginActiveWave(ctx, Math.max(1, ctx.state.survivor.waveNumber));
  }

  step(ctx: GameModeContext, dtSeconds: number, _nowMs: number): void {
    const survivor = ctx.state.survivor;
    if (survivor.wavePhase === 'defeat' || survivor.wavePhase === 'victory') {
      return;
    }

    // Keep base HP synced if damaged
    if (this.keepStructureId) {
      const keep = ctx.state.structures.get(this.keepStructureId);
      survivor.baseHp = keep ? keep.hp : 0;
      if (!keep && survivor.wavePhase !== 'idle') {
        survivor.wavePhase = 'defeat';
        this.setWaveTimer(ctx, 0);
        this.waveDirector.clear();
        logger.info(
          {
            event: 'match.outcome',
            mode: this.modeId,
            outcome: 'defeat',
            waveNumber: survivor.waveNumber,
          },
          'Survivor match ended in defeat'
        );
        ctx.broadcastSystemMessage('The Medieval Keep has fallen! Defeat.');
        return;
      }
    }

    if (survivor.wavePhase === 'prep' || survivor.wavePhase === 'intermission') {
      this.setWaveTimer(ctx, Math.max(0, this.phaseTimerSeconds - dtSeconds));
      this.aiSystem.step(ctx, dtSeconds);
      if (this.phaseTimerSeconds <= 0) {
        this.beginActiveWave(ctx, Math.max(1, survivor.waveNumber));
      }
      return;
    }

    if (survivor.wavePhase === 'active') {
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
      survivor.enemiesRemaining = remaining;

      if (remaining === 0) {
        if (survivor.waveNumber >= DEFAULT_SURVIVOR_WAVES.length) {
          survivor.wavePhase = 'victory';
          this.setWaveTimer(ctx, 0);
          logger.info(
            {
              event: 'match.outcome',
              mode: this.modeId,
              outcome: 'victory',
              waveNumber: survivor.waveNumber,
            },
            'Survivor match ended in victory'
          );
          ctx.broadcastSystemMessage(
            'Victory! You defended the Medieval Keep against all waves!'
          );
          return;
        }

        const nextWaveNumber = survivor.waveNumber + 1;
        const nextWave = getWaveDefinition(nextWaveNumber);
        survivor.waveNumber = nextWaveNumber;
        survivor.wavePhase = 'intermission';
        this.setWaveTimer(ctx, nextWave.prepSeconds);
        ctx.broadcastSystemMessage(
          `Wave cleared! Next wave (${nextWave.title}) in ${nextWave.prepSeconds}s.`
        );
      }
    }
  }

  private setWaveTimer(ctx: GameModeContext, nextSeconds: number): void {
    this.phaseTimerSeconds = nextSeconds;
    const rounded = Math.max(0, Math.ceil(nextSeconds));
    if (ctx.state.survivor.waveTimerSeconds !== rounded) {
      ctx.state.survivor.waveTimerSeconds = rounded;
    }
  }

  private resetSurvivorState(ctx: GameModeContext): void {
    this.phaseTimerSeconds = 0;
    ctx.state.survivor.waveNumber = 0;
    ctx.state.survivor.wavePhase = 'idle';
    ctx.state.survivor.waveTimerSeconds = 0;
    ctx.state.survivor.enemiesRemaining = 0;
    ctx.state.survivor.baseHp = 0;
    ctx.state.survivor.baseMaxHp = 0;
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
    ctx.state.survivor.baseHp = keep?.hp ?? 1000;
    ctx.state.survivor.baseMaxHp = keep?.maxHp ?? 1000;
    ctx.state.survivor.waveNumber = 1;
    ctx.state.survivor.wavePhase = 'prep';
    this.setWaveTimer(ctx, DEFAULT_INITIAL_PREP_SECONDS);
    ctx.state.survivor.enemiesRemaining = 0;
    this.aiSystem.markFlowDirty(false, 'match_start');
  }

  private beginActiveWave(ctx: GameModeContext, waveNumber: number): void {
    const wave = this.waveDirector.startWave(waveNumber, ctx.map);
    ctx.state.survivor.waveNumber = wave.waveNumber;
    ctx.state.survivor.wavePhase = 'active';
    this.setWaveTimer(ctx, 0);
    ctx.state.survivor.enemiesRemaining =
      this.waveDirector.getQueuedCount() + this.aiSystem.countAliveHostiles(ctx);

    logger.info(
      {
        event: 'wave.started',
        mode: this.modeId,
        waveNumber: wave.waveNumber,
        waveTitle: wave.title,
        enemiesRemaining: ctx.state.survivor.enemiesRemaining,
      },
      `Wave ${wave.waveNumber} started`
    );
    ctx.broadcastSystemMessage(`Wave ${wave.waveNumber}: ${wave.title} has begun!`);
    if (wave.bossAnnouncement) {
      ctx.broadcastSystemMessage(wave.bossAnnouncement);
    }
  }
}
