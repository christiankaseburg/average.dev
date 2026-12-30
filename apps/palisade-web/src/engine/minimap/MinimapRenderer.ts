import { getMapDefinition, type MapDefinition } from '@average.dev/palisade-shared';
import type { MinimapSnapshot } from '../core/EngineActions';

export interface MinimapPoint {
  x: number;
  y: number;
}

/**
 * Projects a world XZ coordinate onto a square minimap canvas (`-Z` = North = top,
 * `+X` = East = right).
 */
export function worldToMinimapPoint(
  worldX: number,
  worldZ: number,
  mapSize: number,
  pixelSize: number
): MinimapPoint {
  const safeSize = Math.max(1, mapSize);
  const half = safeSize / 2;
  const clampedX = Math.max(-half, Math.min(half, worldX));
  const clampedZ = Math.max(-half, Math.min(half, worldZ));
  return {
    x: ((clampedX + half) / safeSize) * pixelSize,
    y: ((clampedZ + half) / safeSize) * pixelSize,
  };
}

function drawUvBackdrop(
  ctx: CanvasRenderingContext2D,
  mapSize: number,
  pixelSize: number
): void {
  const cellPx = pixelSize / Math.max(1, mapSize);
  ctx.fillStyle = '#202124';
  ctx.fillRect(0, 0, pixelSize, pixelSize);

  ctx.fillStyle = '#2f3136';
  for (let z = 0; z < mapSize; z += 1) {
    for (let x = 0; x < mapSize; x += 1) {
      if ((x + z) % 2 === 0) {
        ctx.fillRect(x * cellPx, z * cellPx, Math.ceil(cellPx), Math.ceil(cellPx));
      }
    }
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let m = 0; m <= mapSize; m += 4) {
    const pos = Math.round(m * cellPx) + 0.5;
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, pixelSize);
    ctx.moveTo(0, pos);
    ctx.lineTo(pixelSize, pos);
  }
  ctx.stroke();
}

function drawTerrainBackdrop(
  ctx: CanvasRenderingContext2D,
  map: MapDefinition,
  pixelSize: number
): void {
  const { ground, playableSize } = map;
  const palette = ground.palette ?? {};
  const rows = ground.rows ?? [];
  const gridDim = rows.length;

  ctx.fillStyle = palette.G?.colorHex ?? '#6f8746';
  ctx.fillRect(0, 0, pixelSize, pixelSize);

  if (gridDim > 0) {
    const cellPx = pixelSize / gridDim;
    for (let r = 0; r < gridDim; r += 1) {
      const row = rows[r];
      for (let c = 0; c < row.length; c += 1) {
        const entry = palette[row[c]];
        if (!entry) {
          continue;
        }
        ctx.fillStyle = entry.colorHex;
        ctx.fillRect(c * cellPx, r * cellPx, Math.ceil(cellPx + 0.5), Math.ceil(cellPx + 0.5));
      }
    }
  }

  // Subtle crimson markers for NPC approach zones
  for (const zone of map.npcSpawnZones) {
    const pt = worldToMinimapPoint(zone.x, zone.z, playableSize, pixelSize);
    const radiusPx = Math.max(4, (zone.radius / playableSize) * pixelSize);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radiusPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Faint markers for ruin landmarks
  ctx.fillStyle = 'rgba(232, 224, 206, 0.85)';
  for (const prop of map.props) {
    if (prop.objectId !== 'ruin_pillar') {
      continue;
    }
    const pt = worldToMinimapPoint(prop.x, prop.z, playableSize, pixelSize);
    ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
  }

  // Sector boundaries & player-colored Citadel hints for Tower Defense maps
  if (map.sectors && map.sectors.length > 0) {
    for (const sec of map.sectors) {
      const tl = worldToMinimapPoint(sec.buildBounds.minX, sec.buildBounds.minZ, playableSize, pixelSize);
      const br = worldToMinimapPoint(sec.buildBounds.maxX, sec.buildBounds.maxZ, playableSize, pixelSize);
      ctx.strokeStyle = `${sec.defaultColorHex}66`;
      ctx.lineWidth = 1;
      ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);

      const cit = worldToMinimapPoint(sec.objectivePos.x, sec.objectivePos.z, playableSize, pixelSize);
      ctx.fillStyle = sec.defaultColorHex;
      ctx.beginPath();
      ctx.arc(cit.x, cit.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawFloatingIslandBackdrop(
  ctx: CanvasRenderingContext2D,
  map: MapDefinition,
  pixelSize: number
): void {
  const sky = ctx.createRadialGradient(
    pixelSize * 0.5,
    pixelSize * 0.5,
    pixelSize * 0.22,
    pixelSize * 0.5,
    pixelSize * 0.5,
    pixelSize * 0.54
  );
  sky.addColorStop(0, '#bfe0f5');
  sky.addColorStop(1, '#689cc7');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, pixelSize, pixelSize);

  const deckRadius = map.voidFall?.deckRadiusMeters ?? 10.6;
  const rPx = (deckRadius / Math.max(1, map.playableSize)) * pixelSize;
  const cx = pixelSize / 2;
  const cy = pixelSize / 2;

  ctx.fillStyle = '#c9bfaa';
  ctx.strokeStyle = '#6c5f4c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(180, 130, 52, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, rPx * 0.62, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, rPx * 0.26, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle architectural markers for collidable modular arena props
  for (const prop of map.props) {
    if (
      prop.objectId !== 'duel_pillar_banner' &&
      prop.objectId !== 'duel_pillar_broken' &&
      prop.objectId !== 'duel_crystal_pedestal' &&
      prop.objectId !== 'duel_curb_arc'
    ) {
      continue;
    }
    const pt = worldToMinimapPoint(prop.x, prop.z, map.playableSize, pixelSize);
    if (prop.objectId === 'duel_curb_arc') {
      const lenPx = Math.max(4, (3.0 / Math.max(1, map.playableSize)) * pixelSize);
      const thickPx = Math.max(2, (0.65 / Math.max(1, map.playableSize)) * pixelSize);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(-prop.rotationY);
      ctx.fillStyle = 'rgba(120, 108, 88, 0.85)';
      ctx.fillRect(-lenPx / 2, -thickPx / 2, lenPx, thickPx);
      ctx.restore();
    } else if (prop.objectId === 'duel_crystal_pedestal') {
      ctx.fillStyle = '#fde68a';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (prop.objectId === 'duel_pillar_banner') {
      ctx.fillStyle = '#991b1b';
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#e7e5e4';
      ctx.strokeStyle = '#57534e';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}

/**
 * Pure 2D cached-canvas renderer for the top-right HUD minimap.
 * Bakes static terrain/grid once per map change and stamps live dynamic markers
 * directly onto the target `<canvas>` with zero WebGL draw calls.
 */
export class MinimapRenderer {
  private staticCanvas: HTMLCanvasElement | null = null;
  private cachedMapId = '';
  private cachedSize = 0;

  render(
    canvas: HTMLCanvasElement,
    snapshot: MinimapSnapshot,
    pixelSize: number,
    options?: { circularMask?: boolean }
  ): void {
    const ctx = canvas.getContext?.('2d') ?? null;
    if (!ctx) {
      return;
    }

    const size = Math.max(64, Math.round(pixelSize));
    if (canvas.width !== size || canvas.height !== size) {
      canvas.width = size;
      canvas.height = size;
    }

    this.ensureStaticCache(snapshot.mapId, snapshot.mapSize, size);

    ctx.clearRect(0, 0, size, size);
    const useCircle = Boolean(options?.circularMask);
    if (useCircle) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip?.();
    }
    if (this.staticCanvas) {
      ctx.drawImage(this.staticCanvas, 0, 0, size, size);
    }

    const scale = size / Math.max(1, snapshot.mapSize);

    // Resource nodes (trees / boulders)
    for (const res of snapshot.resources) {
      const pt = worldToMinimapPoint(res.x, res.z, snapshot.mapSize, size);
      if (res.depleted) {
        ctx.fillStyle = 'rgba(120, 113, 108, 0.55)';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.fillStyle = res.resourceType === 'wood' ? '#365314' : '#d6d3d1';
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Placed structures
    for (const s of snapshot.structures) {
      const pt = worldToMinimapPoint(s.x, s.z, snapshot.mapSize, size);
      const w = Math.max(s.isCenterBase ? 6 : 2.5, s.widthCells * scale);
      const d = Math.max(s.isCenterBase ? 6 : 2.5, s.depthCells * scale);
      ctx.fillStyle = s.isCenterBase ? '#d69e2e' : '#b4783c';
      ctx.strokeStyle = s.isCenterBase ? '#fef3c7' : 'rgba(20, 16, 12, 0.85)';
      ctx.lineWidth = s.isCenterBase ? 1.4 : 0.75;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(-s.rotationY);
      ctx.fillRect(-w / 2, -d / 2, w, d);
      ctx.strokeRect(-w / 2, -d / 2, w, d);
      ctx.restore();
    }

    // Alive NPCs (distinguish defenders, regular hostiles, and bosses)
    for (const npc of snapshot.npcs) {
      if (!npc.alive) {
        continue;
      }
      const pt = worldToMinimapPoint(npc.x, npc.z, snapshot.mapSize, size);
      if (npc.role === 'defender') {
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        continue;
      }
      if (npc.isBoss) {
        ctx.fillStyle = '#dc2626';
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        continue;
      }
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Remote players
    for (const p of snapshot.players) {
      if (p.isLocal) {
        continue;
      }
      this.drawPlayerDot(ctx, p.x, p.z, p.color, p.alive, false, snapshot.mapSize, size);
    }

    // Local player view-cone + marker on top
    const local = snapshot.players.find((p) => p.isLocal);
    if (local) {
      const pt = worldToMinimapPoint(local.x, local.z, snapshot.mapSize, size);
      // Directional facing angle (+Z faces (sin(rotY), cos(rotY)))
      const faceAngle = Math.atan2(Math.cos(local.rotationY), Math.sin(local.rotationY));
      // Camera looks along (-sin(cameraYaw), -cos(cameraYaw)) in world XZ
      const cameraAngle = Math.atan2(
        -Math.cos(snapshot.cameraYaw),
        -Math.sin(snapshot.cameraYaw)
      );
      // In fixed 3/4 perspective the camera yaw never rotates, so follow player facing.
      const coneAngle =
        snapshot.cameraMode === 'three-quarter' || !snapshot.cameraMode
          ? faceAngle
          : cameraAngle;
      const coneLen = 22;
      const halfFov = 0.45;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.arc(pt.x, pt.y, coneLen, coneAngle - halfFov, coneAngle + halfFov);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      this.drawPlayerDot(ctx, local.x, local.z, local.color, local.alive, true, snapshot.mapSize, size);

      // Directional facing chevron for local player
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(faceAngle);
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(3, -3.5);
      ctx.lineTo(3, 3.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Compass 'N' label
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.font = 'bold 10px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('N', size / 2, useCircle ? 6 : 4);
    if (useCircle) {
      ctx.restore();
    }
  }

  dispose(): void {
    this.staticCanvas = null;
    this.cachedMapId = '';
    this.cachedSize = 0;
  }

  private drawPlayerDot(
    ctx: CanvasRenderingContext2D,
    worldX: number,
    worldZ: number,
    color: string,
    alive: boolean,
    isLocal: boolean,
    mapSize: number,
    pixelSize: number
  ): void {
    const pt = worldToMinimapPoint(worldX, worldZ, mapSize, pixelSize);
    if (!alive) {
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pt.x - 3, pt.y - 3);
      ctx.lineTo(pt.x + 3, pt.y + 3);
      ctx.moveTo(pt.x + 3, pt.y - 3);
      ctx.lineTo(pt.x - 3, pt.y + 3);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const radius = isLocal ? 4.5 : 3.5;
    ctx.fillStyle = color || '#2F855A';
    ctx.strokeStyle = isLocal ? '#ffffff' : 'rgba(15, 23, 42, 0.9)';
    ctx.lineWidth = isLocal ? 1.8 : 1.2;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  private ensureStaticCache(mapId: string, mapSize: number, pixelSize: number): void {
    if (this.staticCanvas && this.cachedMapId === mapId && this.cachedSize === pixelSize) {
      return;
    }
    const offscreen = document.createElement('canvas');
    offscreen.width = pixelSize;
    offscreen.height = pixelSize;
    const ctx = offscreen.getContext?.('2d') ?? null;
    if (ctx) {
      const map = getMapDefinition(mapId);
      if (map && map.ground.kind === 'painted_terrain') {
        drawTerrainBackdrop(ctx, map, pixelSize);
      } else if (map && map.ground.kind === 'floating_island') {
        drawFloatingIslandBackdrop(ctx, map, pixelSize);
      } else {
        drawUvBackdrop(ctx, mapSize, pixelSize);
      }
    }
    this.staticCanvas = offscreen;
    this.cachedMapId = mapId;
    this.cachedSize = pixelSize;
  }
}
