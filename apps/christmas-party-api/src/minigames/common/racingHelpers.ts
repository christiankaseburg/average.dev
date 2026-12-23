import {
  ITEM_REGISTRY,
  ITEMS,
  NEVER,
  SLEIGH,
  applyBoost,
  circleHitsSleigh,
  createSnowball,
  isBoosting,
  isInvincible,
  isSpinning,
  rollItem,
  spinOut,
  type ItemId,
  type SleighBody,
  type Snowball,
} from '@average.dev/christmas-party-shared';
import { addEntity } from './entities';
import type { EntityState, RacerState } from '../../rooms/schema/PartyState';
import type { MinigameContext } from '../Minigame';

export interface RacerItemState {
  item: ItemId | 'rolling' | '';
  charges: number;
  rollEndsAt: number;
  shieldUntil: number;
  finishedAt: number | null;
  padCooldownUntil: Map<string, number>;
}

export interface BoostPadPoint {
  id: string;
  x: number;
  y?: number;
  z: number;
}

export interface ItemBoxEntry {
  spawn: { id: string; x: number; y?: number; z: number };
  entity: EntityState;
  readyAt: number;
}

export interface TrapEntry {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  z: number;
  placedAt: number;
  entity: EntityState;
}

export interface SnowballEntry {
  ball: Snowball;
  entity: EntityState;
}

export function createRacerItemState(): RacerItemState {
  return {
    item: '',
    charges: 0,
    rollEndsAt: 0,
    shieldUntil: NEVER,
    finishedAt: null,
    padCooldownUntil: new Map(),
  };
}

export function resetRacerSchemaState(racer: RacerState): void {
  racer.lap = 0;
  racer.place = 0;
  racer.item = '';
  racer.itemCharges = 0;
  racer.speed = 0;
  racer.driftDir = 0;
  racer.driftCharge = 0;
  racer.boostLeft = 0;
  racer.boostPower = 0;
  racer.spinLeft = 0;
  racer.invincibleLeft = 0;
  racer.shieldLeft = 0;
  racer.bellLeft = 0;
  racer.finishTime = 0;
  racer.steer = 0;
  racer.kickX = 0;
  racer.kickZ = 0;
}

export function syncCommonRacerState(
  racer: RacerState,
  itemState: RacerItemState,
  body: SleighBody,
  now: number
): void {
  racer.item = itemState.item;
  racer.itemCharges = itemState.charges;
  racer.speed = body.speed;
  racer.steer = body.steer;
  racer.kickX = body.kickX;
  racer.kickZ = body.kickZ;
  racer.driftDir = body.driftDir;
  racer.driftCharge = body.driftCharge;
  racer.boostLeft = isBoosting(body, now) ? body.boostUntil - now : 0;
  racer.boostPower = isBoosting(body, now) ? body.boostPower : 0;
  racer.spinLeft = Math.max(0, body.spinUntil - now);
  racer.invincibleLeft = Math.max(0, body.invincibleUntil - now);
  racer.shieldLeft = Math.max(0, itemState.shieldUntil - now);
  racer.bellLeft = Math.max(0, body.bellUntil - now);
}

export function checkBoostPads(
  ctx: MinigameContext,
  id: string,
  racer: RacerItemState,
  body: SleighBody,
  pads: readonly BoostPadPoint[]
): void {
  const now = ctx.sim.now;
  if (isSpinning(body, now)) return;
  for (const pad of pads) {
    if ((racer.padCooldownUntil.get(pad.id) ?? 0) > now) continue;
    if (pad.y !== undefined && Math.abs(body.y - pad.y) > 2.2) continue;
    if (Math.hypot(body.x - pad.x, body.z - pad.z) > ITEMS.padRadius) continue;
    racer.padCooldownUntil.set(pad.id, now + 1.5);
    applyBoost(body, now, ITEMS.padSeconds, ITEMS.padPower);
    ctx.emit({ type: 'boost', sessionId: id, kind: 'pad' });
  }
}

export function checkItemBoxes(
  ctx: MinigameContext,
  id: string,
  racer: RacerItemState,
  body: SleighBody,
  boxes: readonly ItemBoxEntry[]
): void {
  if (racer.item !== '') return;
  const now = ctx.sim.now;
  for (const box of boxes) {
    if (box.entity.state !== 'ready') continue;
    if (box.spawn.y !== undefined && Math.abs(body.y - box.spawn.y) > 2.8) continue;
    if (
      Math.hypot(body.x - box.spawn.x, body.z - box.spawn.z) >
      ITEMS.boxPickupRadius + SLEIGH.radius * 0.5
    ) {
      continue;
    }
    box.entity.state = 'hidden';
    box.readyAt = now + ITEMS.boxRespawnSeconds;
    racer.item = 'rolling';
    racer.rollEndsAt = now + ITEMS.rollSeconds;
    ctx.emit({ type: 'item_pickup', sessionId: id, entityId: box.spawn.id });
    return;
  }
}

export function stepItemBoxes(boxes: readonly ItemBoxEntry[], now: number): void {
  for (const box of boxes) {
    if (box.entity.state === 'hidden' && now >= box.readyAt) box.entity.state = 'ready';
  }
}

export function resolveItemRoll(
  ctx: MinigameContext,
  id: string,
  racer: RacerItemState,
  racerCount: number
): void {
  if (racer.item !== 'rolling' || ctx.sim.now < racer.rollEndsAt) return;
  const player = ctx.state.players.get(id);
  const place = player?.racer.place ?? 0;
  const item = rollItem(place, racerCount, ctx.rng);
  racer.item = item;
  racer.charges = ITEM_REGISTRY[item].charges;
  ctx.emit({ type: 'item_ready', sessionId: id, item });
}

/** Applies a hit. Returns true when the source was consumed (hit landed or was blocked). */
export function applyRacerHit(
  ctx: MinigameContext,
  id: string,
  racer: RacerItemState | undefined,
  body: SleighBody,
  source: 'trap' | 'snowball' | 'bell'
): boolean {
  const now = ctx.sim.now;
  if (!racer || racer.finishedAt !== null) return false;
  if (now < racer.shieldUntil) {
    racer.shieldUntil = NEVER;
    body.invincibleUntil = Math.max(body.invincibleUntil, now + 0.6);
    ctx.emit({ type: 'shield_block', sessionId: id });
    return true;
  }
  if (isInvincible(body, now)) return false;
  spinOut(body, now);
  ctx.emit({ type: 'spinout', sessionId: id, source });
  return true;
}

export function removeTrapEntry(
  ctx: MinigameContext,
  traps: TrapEntry[],
  trap: TrapEntry
): void {
  ctx.state.entities.delete(trap.id);
  const index = traps.indexOf(trap);
  if (index >= 0) traps.splice(index, 1);
}

export function dropRacerTrap(
  ctx: MinigameContext,
  traps: TrapEntry[],
  ownerId: string,
  body: SleighBody,
  id: string,
  heightAt?: (x: number, z: number) => number
): void {
  const mine = traps.filter((t) => t.ownerId === ownerId);
  if (mine.length >= ITEMS.trapMaxPerPlayer) removeTrapEntry(ctx, traps, mine[0]);
  const x = body.x - Math.sin(body.faceY) * (SLEIGH.radius + ITEMS.trapDropBehind);
  const z = body.z - Math.cos(body.faceY) * (SLEIGH.radius + ITEMS.trapDropBehind);
  const y = heightAt ? heightAt(x, z) : 0;
  const entity = addEntity(ctx.state.entities, { id, kind: 'trap', x, y, z, rotY: body.faceY });
  traps.push({ id, ownerId, x, y, z, placedAt: ctx.sim.now, entity });
}

export function throwRacerSnowball(
  ctx: MinigameContext,
  balls: SnowballEntry[],
  ownerId: string,
  body: SleighBody,
  id: string
): void {
  const ball = createSnowball(id, ownerId, body);
  const entity = addEntity(ctx.state.entities, {
    id,
    kind: 'snowball',
    x: ball.x,
    y: ball.y ?? 0,
    z: ball.z,
    rotY: ball.heading,
  });
  balls.push({ ball, entity });
}

export function useRacerItem(
  ctx: MinigameContext,
  id: string,
  racer: RacerItemState,
  body: SleighBody,
  traps: TrapEntry[],
  balls: SnowballEntry[],
  nextId: (prefix: string) => string,
  heightAt?: (x: number, z: number) => number
): void {
  const now = ctx.sim.now;
  if (racer.item === '' || racer.item === 'rolling' || isSpinning(body, now)) return;
  const item = racer.item;
  ctx.emit({ type: 'item_use', sessionId: id, item });
  switch (item) {
    case 'candy_turbo':
    case 'triple_turbo':
      applyBoost(body, now, ITEMS.turboSeconds, ITEMS.turboPower);
      ctx.emit({ type: 'boost', sessionId: id, kind: 'turbo' });
      break;
    case 'present_trap':
      dropRacerTrap(ctx, traps, id, body, nextId('trap'), heightAt);
      break;
    case 'snowball':
      throwRacerSnowball(ctx, balls, id, body, nextId('ball'));
      break;
    case 'frosty_shield':
      racer.shieldUntil = now + ITEMS.shieldSeconds;
      break;
    case 'golden_bell':
      body.bellUntil = now + ITEMS.bellSeconds;
      ctx.emit({ type: 'boost', sessionId: id, kind: 'bell' });
      break;
    default:
      break;
  }
  racer.charges -= 1;
  if (racer.charges <= 0) {
    racer.item = '';
    racer.charges = 0;
  }
}

export function stepRacerTraps(
  ctx: MinigameContext,
  ids: readonly string[],
  traps: TrapEntry[],
  getRacer: (id: string) => RacerItemState | undefined,
  getBody: (id: string) => SleighBody | undefined
): void {
  const now = ctx.sim.now;
  for (const trap of [...traps]) {
    if (now - trap.placedAt > ITEMS.trapLifeSeconds) {
      removeTrapEntry(ctx, traps, trap);
      continue;
    }
    for (const id of ids) {
      const body = getBody(id);
      if (!body) continue;
      if (id === trap.ownerId && now - trap.placedAt < 1.5) continue;
      if (Math.abs(body.y - trap.y) > 1.6) continue;
      if (!circleHitsSleigh(trap.x, trap.z, ITEMS.trapRadius, body)) continue;
      if (applyRacerHit(ctx, id, getRacer(id), body, 'trap')) {
        removeTrapEntry(ctx, traps, trap);
        break;
      }
    }
  }
}

export function stepRacerSnowballs(
  ctx: MinigameContext,
  dt: number,
  ids: readonly string[],
  balls: SnowballEntry[],
  stepBall: (ball: Snowball, dt: number) => void,
  getRacer: (id: string) => RacerItemState | undefined,
  getBody: (id: string) => SleighBody | undefined
): void {
  for (const data of [...balls]) {
    stepBall(data.ball, dt);
    data.entity.x = data.ball.x;
    data.entity.y = data.ball.y ?? 0;
    data.entity.z = data.ball.z;
    data.entity.rotY = data.ball.heading;
    let spent = data.ball.age > ITEMS.snowballLifeSeconds;
    for (const id of ids) {
      if (spent || id === data.ball.ownerId) continue;
      const body = getBody(id);
      if (!body) continue;
      if (data.ball.y !== undefined && Math.abs(body.y - data.ball.y) > 2.0) continue;
      if (!circleHitsSleigh(data.ball.x, data.ball.z, ITEMS.snowballRadius, body)) continue;
      applyRacerHit(ctx, id, getRacer(id), body, 'snowball');
      spent = true;
    }
    if (spent) {
      ctx.state.entities.delete(data.ball.id);
      const index = balls.indexOf(data);
      if (index >= 0) balls.splice(index, 1);
    }
  }
}

export function checkBellBumps(
  ctx: MinigameContext,
  id: string,
  body: SleighBody,
  ids: readonly string[],
  getRacer: (id: string) => RacerItemState | undefined,
  getBody: (id: string) => SleighBody | undefined
): void {
  if (ctx.sim.now >= body.bellUntil) return;
  for (const other of ids) {
    if (other === id) continue;
    const target = getBody(other);
    if (!target || Math.abs(body.y - target.y) > 1.8) continue;
    if (!circleHitsSleigh(body.x, body.z, ITEMS.bellBumpRadius - SLEIGH.radius, target)) continue;
    applyRacerHit(ctx, other, getRacer(other), target, 'bell');
  }
}

export function cleanupOwnedProjectiles(
  ctx: MinigameContext,
  sessionId: string,
  traps: TrapEntry[],
  balls: SnowballEntry[]
): void {
  for (const trap of traps.filter((t) => t.ownerId === sessionId)) {
    removeTrapEntry(ctx, traps, trap);
  }
  for (const data of balls.filter((b) => b.ball.ownerId === sessionId)) {
    ctx.state.entities.delete(data.ball.id);
    const index = balls.indexOf(data);
    if (index >= 0) balls.splice(index, 1);
  }
}
