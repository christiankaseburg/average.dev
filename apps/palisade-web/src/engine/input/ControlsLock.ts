export type ControlLockScope = 'movement' | 'actions' | 'camera' | 'all';

export interface ControlsLockSnapshot {
  readonly movementLocked: boolean;
  readonly actionsLocked: boolean;
  readonly cameraLocked: boolean;
  readonly activeReasons: readonly string[];
}

const DEFAULT_LOCK_SCOPES: readonly ControlLockScope[] = ['movement', 'actions'];

/**
 * Pure TypeScript reference-counted controls lock helper.
 * Multiple independent sources (e.g. `duel_countdown`, `cutscene`, `stun`) can
 * hold scoped locks simultaneously; a scope unlocks only when every reason
 * holding it has been released.
 */
export class ControlsLockController {
  private readonly locks = new Map<string, ReadonlySet<Exclude<ControlLockScope, 'all'>>>();

  lock(reason: string, scopes: readonly ControlLockScope[] = DEFAULT_LOCK_SCOPES): void {
    const key = reason.trim();
    if (!key) {
      return;
    }
    const expanded = new Set<Exclude<ControlLockScope, 'all'>>();
    for (const scope of scopes) {
      if (scope === 'all') {
        expanded.add('movement');
        expanded.add('actions');
        expanded.add('camera');
      } else {
        expanded.add(scope);
      }
    }
    if (expanded.size === 0) {
      this.locks.delete(key);
      return;
    }
    this.locks.set(key, expanded);
  }

  unlock(reason: string): void {
    const key = reason.trim();
    if (!key) {
      return;
    }
    this.locks.delete(key);
  }

  setLock(
    reason: string,
    locked: boolean,
    scopes: readonly ControlLockScope[] = DEFAULT_LOCK_SCOPES
  ): void {
    if (locked) {
      this.lock(reason, scopes);
    } else {
      this.unlock(reason);
    }
  }

  isLocked(scope: Exclude<ControlLockScope, 'all'>): boolean {
    for (const held of this.locks.values()) {
      if (held.has(scope)) {
        return true;
      }
    }
    return false;
  }

  getSnapshot(): ControlsLockSnapshot {
    return {
      movementLocked: this.isLocked('movement'),
      actionsLocked: this.isLocked('actions'),
      cameraLocked: this.isLocked('camera'),
      activeReasons: Array.from(this.locks.keys()),
    };
  }

  clear(): void {
    this.locks.clear();
  }
}
