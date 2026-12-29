import {
  MAP_GAME_LIMITS,
  getWaveDefinition,
  type MapDefinition,
  type WaveDefinition,
} from '@average.dev/palisade-shared';

interface QueuedSpawn {
  archetypeId: string;
  zoneIndex: number;
  delayAfterPrev: number;
}

/**
 * Manages wave progression, staggered spawn queues across map `npcSpawnZones`,
 * and active NPC concurrency caps (`recommendedMaxActiveNpcs`).
 */
export class WaveDirector {
  private queue: QueuedSpawn[] = [];
  private queueCursor = 0;
  private spawnTimer = 0;
  private activeWave: WaveDefinition | null = null;
  private nextZoneCursor = 0;

  startWave(waveNumber: number, map: MapDefinition): WaveDefinition {
    const wave = getWaveDefinition(waveNumber);
    this.activeWave = wave;
    this.queue = [];
    this.queueCursor = 0;
    this.spawnTimer = 0.25;
    const zoneCount = Math.max(1, map.npcSpawnZones.length);

    for (const group of wave.groups) {
      for (let i = 0; i < group.count; i += 1) {
        const zoneIndex =
          typeof group.spawnZoneIndex === 'number'
            ? group.spawnZoneIndex % zoneCount
            : this.nextZoneCursor++ % zoneCount;
        this.queue.push({
          archetypeId: group.archetypeId,
          zoneIndex,
          delayAfterPrev: group.spawnIntervalSeconds,
        });
      }
    }

    return wave;
  }

  clear(): void {
    this.queue = [];
    this.queueCursor = 0;
    this.spawnTimer = 0;
    this.activeWave = null;
  }

  getActiveWave(): WaveDefinition | null {
    return this.activeWave;
  }

  getQueuedCount(): number {
    return Math.max(0, this.queue.length - this.queueCursor);
  }

  step(
    dtSeconds: number,
    map: MapDefinition,
    aliveHostileCount: number,
    spawnCallback: (archetypeId: string, x: number, z: number) => void
  ): void {
    if (this.queueCursor >= this.queue.length) {
      return;
    }

    const maxActive = Math.min(
      map.recommendedMaxNpcs,
      MAP_GAME_LIMITS.recommendedMaxActiveNpcs
    );
    if (aliveHostileCount >= maxActive) {
      return;
    }

    this.spawnTimer -= dtSeconds;
    if (this.spawnTimer > 0) {
      return;
    }

    const next = this.queue[this.queueCursor];
    this.queueCursor += 1;
    const remaining = this.queue.length - this.queueCursor;

    const zone = map.npcSpawnZones[next.zoneIndex] ?? {
      id: 'fallback',
      x: 0,
      z: -Math.max(10, map.playableSize / 2 - 4),
      radius: 2,
    };

    const angle = (remaining * 2.39996) % (Math.PI * 2);
    const radius = Math.min(zone.radius * 0.55, 1.8);
    spawnCallback(
      next.archetypeId,
      zone.x + Math.cos(angle) * radius,
      zone.z + Math.sin(angle) * radius
    );

    this.spawnTimer = next.delayAfterPrev;
  }
}
