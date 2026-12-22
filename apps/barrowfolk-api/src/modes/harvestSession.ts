import type { Client } from 'colyseus';
import {
  ZOMBIE_DEFENSE_CONSTANTS,
  type HarvestResourcePayload,
  type PlayerAction,
  type ResourceType,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';
import type { PlayerState, ResourceNodeState } from '../rooms/schema/BattleRoyaleState';
import {
  findResourceNodeInRange,
  harvestResourceNode,
} from '../systems/resourceSystem';
import type { GameModeContext } from './GameModeHandler';

interface ActiveHarvestSession {
  nodeId: string;
  resourceType: ResourceType;
  action: 'chop' | 'mine';
  nextHarvestAt: number;
}

const HARVEST_LOCK_GRACE_MS = 140;
const HARVEST_DEPLETION_TAIL_MS = 220;

export class HarvestSessionController {
  private readonly lastHarvestAt = new Map<string, number>();
  private readonly activeSessions = new Map<string, ActiveHarvestSession>();

  clear(): void {
    this.lastHarvestAt.clear();
    this.activeSessions.clear();
  }

  stopSession(
    ctx: GameModeContext,
    sessionId: string,
    clearLock = false
  ): void {
    this.activeSessions.delete(sessionId);
    if (!clearLock) return;
    const player = ctx.state.players.get(sessionId);
    if (player && (player.action === 'chop' || player.action === 'mine')) {
      ctx.clearPlayerActionLock(player);
    }
  }

  handleHarvestMessage(
    ctx: GameModeContext,
    client: Client,
    payload: unknown,
    now: number = Date.now()
  ): void {
    const parsed = parseHarvestPayload(payload);
    if (parsed.phase === 'stop') {
      this.stopSession(ctx, client.sessionId, false);
      return;
    }

    if (ctx.state.phase !== 'playing') return;
    const player = ctx.state.players.get(client.sessionId);
    if (!player || !player.isAlive) return;

    const targetNode = resolveTargetNode(ctx, player, parsed.nodeId);
    if (!targetNode) {
      this.stopSession(ctx, client.sessionId, false);
      return;
    }

    const action: 'chop' | 'mine' =
      targetNode.resourceType === 'wood' ? 'chop' : 'mine';
    player.rotationY = Math.atan2(targetNode.x - player.x, targetNode.z - player.z);

    const last = this.lastHarvestAt.get(player.sessionId) ?? 0;
    if (now - last >= ZOMBIE_DEFENSE_CONSTANTS.HARVEST_COOLDOWN_MS) {
      this.applyHarvestStrike(ctx, player, targetNode, player.weapon, action, now);
    }

    if (parsed.phase === 'start' && targetNode.remaining > 0) {
      const cycleMs = ZOMBIE_DEFENSE_CONSTANTS.HARVEST_CYCLE_MS;
      this.activeSessions.set(player.sessionId, {
        nodeId: targetNode.id,
        resourceType: targetNode.resourceType,
        action,
        nextHarvestAt: now + cycleMs,
      });
      ctx.extendPlayerActionLock(player, action, cycleMs + HARVEST_LOCK_GRACE_MS);
      return;
    }

    if (targetNode.remaining <= 0) {
      this.activeSessions.delete(player.sessionId);
    }
  }

  tryMeleeHarvest(
    ctx: GameModeContext,
    player: PlayerState,
    weapon: WeaponType,
    now: number = Date.now()
  ): void {
    const last = this.lastHarvestAt.get(player.sessionId) ?? 0;
    if (now - last < ZOMBIE_DEFENSE_CONSTANTS.HARVEST_COOLDOWN_MS) return;

    const targetNode = resolveTargetNode(ctx, player, undefined);
    if (!targetNode) return;

    const gained = harvestResourceNode(targetNode, weapon);
    if (gained <= 0) return;

    this.lastHarvestAt.set(player.sessionId, now);
    player.resources[targetNode.resourceType] += gained;
    const resourceLabel = targetNode.resourceType === 'wood' ? 'Wood' : 'Stone';
    ctx.pushSystemMessage(`${player.name} gathered +${gained} ${resourceLabel}.`);
  }

  step(ctx: GameModeContext, now: number): void {
    if (this.activeSessions.size === 0) return;

    for (const [sessionId, session] of Array.from(this.activeSessions.entries())) {
      const player = ctx.state.players.get(sessionId);
      const node = ctx.state.resourceNodes.get(session.nodeId);

      if (!player || !player.isAlive || !node || node.remaining <= 0) {
        this.activeSessions.delete(sessionId);
        continue;
      }

      if (ctx.hasMovementInput(sessionId)) {
        this.stopSession(ctx, sessionId, true);
        continue;
      }

      const dist = Math.hypot(node.x - player.x, node.z - player.z);
      if (
        dist > ZOMBIE_DEFENSE_CONSTANTS.HARVEST_RANGE + 0.35 ||
        player.action !== session.action
      ) {
        this.activeSessions.delete(sessionId);
        continue;
      }

      player.rotationY = Math.atan2(node.x - player.x, node.z - player.z);

      if (now < session.nextHarvestAt) {
        const remainingMs = Math.max(200, session.nextHarvestAt - now + HARVEST_LOCK_GRACE_MS);
        ctx.extendPlayerActionLock(player, session.action, remainingMs);
        continue;
      }

      this.applyHarvestStrike(ctx, player, node, player.weapon, session.action, now);
      if (node.remaining <= 0) {
        this.activeSessions.delete(sessionId);
        ctx.extendPlayerActionLock(player, session.action, HARVEST_DEPLETION_TAIL_MS);
        continue;
      }

      const cycleMs = ZOMBIE_DEFENSE_CONSTANTS.HARVEST_CYCLE_MS;
      session.nextHarvestAt = now + cycleMs;
      ctx.extendPlayerActionLock(player, session.action, cycleMs + HARVEST_LOCK_GRACE_MS);
    }
  }

  private applyHarvestStrike(
    ctx: GameModeContext,
    player: PlayerState,
    targetNode: ResourceNodeState,
    weapon: WeaponType,
    action: PlayerAction,
    now: number
  ): void {
    const gained = harvestResourceNode(targetNode, weapon);
    if (gained <= 0) return;

    this.lastHarvestAt.set(player.sessionId, now);
    player.resources[targetNode.resourceType] += gained;
    ctx.triggerPlayerAction(
      player,
      action,
      ZOMBIE_DEFENSE_CONSTANTS.HARVEST_CYCLE_MS
    );

    const resourceLabel = targetNode.resourceType === 'wood' ? 'Wood' : 'Stone';
    ctx.pushSystemMessage(`${player.name} gathered +${gained} ${resourceLabel}.`);
  }
}

function parseHarvestPayload(payload: unknown): HarvestResourcePayload {
  if (typeof payload !== 'object' || payload === null) return {};
  const data = payload as Partial<HarvestResourcePayload>;
  return {
    nodeId: typeof data.nodeId === 'string' ? data.nodeId : undefined,
    phase:
      data.phase === 'start' || data.phase === 'stop' ? data.phase : undefined,
  };
}

function resolveTargetNode(
  ctx: GameModeContext,
  player: PlayerState,
  requestedNodeId: string | undefined
): ResourceNodeState | null {
  if (requestedNodeId) {
    const candidate = ctx.state.resourceNodes.get(requestedNodeId) ?? null;
    if (!candidate || candidate.remaining <= 0) return null;
    const dist = Math.hypot(candidate.x - player.x, candidate.z - player.z);
    return dist <= ZOMBIE_DEFENSE_CONSTANTS.HARVEST_RANGE + 0.35
      ? candidate
      : null;
  }

  return findResourceNodeInRange(
    player,
    Array.from(ctx.state.resourceNodes.values())
  );
}
