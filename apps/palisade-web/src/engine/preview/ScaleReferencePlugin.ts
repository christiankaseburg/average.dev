import * as THREE from 'three';
import {
  DEFAULT_CHARACTER_ASSET_KEY,
  PALISADE_SCALE_ANCHORS,
  type StructureGridFootprint,
} from '@average.dev/palisade-shared';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import { ModelAnimationController } from '../animation/ModelAnimationController';
import type { ModelPreviewContext, ModelPreviewPlugin } from './ModelPreviewEngine';

export type ScaleReferenceMode = 'hero_and_fence' | 'hero' | 'ruler' | 'off';

export interface MeasuredBoundsSize {
  width: number;
  height: number;
  depth: number;
}

export interface ScaleReferencePluginOptions {
  mode?: ScaleReferenceMode;
  footprint?: StructureGridFootprint;
  instantiateAsset?: (key: string) => InstantiatedModelAsset | null;
  onBoundsMeasured?: (size: MeasuredBoundsSize | null) => void;
}

const FENCE_ASSET_KEY = 'wood_wall_straight';
const HERO_GAP_METERS = 0.75;
const FENCE_GAP_METERS = 1.15;
const CALIPER_GAP_METERS = 0.35;
const RULER_GAP_METERS = 0.5;
const END_CAP_HALF_METERS = 0.1;

interface OwnedResources {
  instances: InstantiatedModelAsset[];
  controllers: ModelAnimationController[];
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
}

function createEmptyResources(): OwnedResources {
  return {
    instances: [],
    controllers: [],
    geometries: [],
    materials: [],
    textures: [],
  };
}

function disposeResources(resources: OwnedResources): void {
  for (const controller of resources.controllers) {
    controller.dispose();
  }
  for (const instance of resources.instances) {
    instance.dispose();
  }
  for (const geometry of resources.geometries) {
    geometry.dispose();
  }
  for (const material of resources.materials) {
    material.dispose();
  }
  for (const texture of resources.textures) {
    texture.dispose();
  }
  resources.controllers.length = 0;
  resources.instances.length = 0;
  resources.geometries.length = 0;
  resources.materials.length = 0;
  resources.textures.length = 0;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function groundAndCenterObject(obj: THREE.Object3D): THREE.Box3 {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (!box.isEmpty()) {
    const center = new THREE.Vector3();
    box.getCenter(center);
    obj.position.set(-center.x, -box.min.y, -center.z);
    obj.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(obj);
  }
  return box;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function tryGet2DContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  try {
    return canvas.getContext('2d');
  } catch {
    return null;
  }
}

/**
 * Developer Studio preview plugin placing canonical Palisade scale references
 * (1.70m Hero, 1.90m Wood Fence, 1m grid footprint, labeled W/H/D calipers, and
 * a graduated height ruler) beside the inspected model.
 */
export class ScaleReferencePlugin implements ModelPreviewPlugin {
  readonly id = 'scale-reference';

  private mode: ScaleReferenceMode;
  private footprint: StructureGridFootprint;
  private readonly instantiateAsset: (key: string) => InstantiatedModelAsset | null;
  private readonly onBoundsMeasured?: (size: MeasuredBoundsSize | null) => void;

  private ctx: ModelPreviewContext | null = null;
  private root: THREE.Group | null = null;
  private resources: OwnedResources = createEmptyResources();
  private lastMeasuredSize: MeasuredBoundsSize | null = null;
  private heroKind: 'model' | 'fallback' | 'none' = 'none';
  private fenceKind: 'model' | 'fallback' | 'none' = 'none';

  constructor(options: ScaleReferencePluginOptions = {}) {
    this.mode = options.mode ?? 'hero_and_fence';
    this.footprint = options.footprint ?? { widthCells: 1, depthCells: 1 };
    this.instantiateAsset = options.instantiateAsset ?? (() => null);
    this.onBoundsMeasured = options.onBoundsMeasured;
  }

  onAttach(ctx: ModelPreviewContext): void {
    this.ctx = ctx;
    const root = new THREE.Group();
    root.name = 'ScaleReferenceOverlay';
    this.root = root;
    ctx.scene.add(root);
    this.rebuild();
  }

  onAssetSet(_instance: InstantiatedModelAsset | null, ctx: ModelPreviewContext): void {
    this.ctx = ctx;
    this.rebuild();
  }

  onTick(dtSeconds: number): void {
    if (dtSeconds <= 0) {
      return;
    }
    for (const controller of this.resources.controllers) {
      controller.update(dtSeconds);
    }
  }

  onDispose(ctx: ModelPreviewContext): void {
    this.clearOverlay();
    if (this.root) {
      ctx.scene.remove(this.root);
      this.root = null;
    }
    this.ctx = null;
  }

  getMode(): ScaleReferenceMode {
    return this.mode;
  }

  getLastMeasuredSize(): MeasuredBoundsSize | null {
    return this.lastMeasuredSize;
  }

  getHeroReferenceKind(): 'model' | 'fallback' | 'none' {
    return this.heroKind;
  }

  getFenceReferenceKind(): 'model' | 'fallback' | 'none' {
    return this.fenceKind;
  }

  setMode(mode: ScaleReferenceMode): void {
    if (this.mode === mode) {
      return;
    }
    this.mode = mode;
    this.rebuild();
  }

  setFootprint(footprint: StructureGridFootprint): void {
    if (
      this.footprint.widthCells === footprint.widthCells &&
      this.footprint.depthCells === footprint.depthCells
    ) {
      return;
    }
    this.footprint = { ...footprint };
    this.rebuild();
  }

  refreshReferences(): void {
    this.rebuild();
  }

  private clearOverlay(): void {
    if (this.root) {
      while (this.root.children.length > 0) {
        this.root.remove(this.root.children[0]);
      }
    }
    disposeResources(this.resources);
    this.heroKind = 'none';
    this.fenceKind = 'none';
  }

  private updateMeasuredSize(bounds: THREE.Box3 | null): MeasuredBoundsSize | null {
    const next: MeasuredBoundsSize | null =
      bounds && !bounds.isEmpty()
        ? {
            width: bounds.max.x - bounds.min.x,
            height: bounds.max.y - bounds.min.y,
            depth: bounds.max.z - bounds.min.z,
          }
        : null;
    this.lastMeasuredSize = next;
    this.onBoundsMeasured?.(next);
    return next;
  }

  private rebuild(): void {
    if (!this.root || !this.ctx) {
      return;
    }
    this.clearOverlay();

    const bounds = this.ctx.getPrimaryBounds();
    const measured = this.updateMeasuredSize(bounds);
    if (this.mode === 'off') {
      return;
    }

    const halfW = this.footprint.widthCells * 0.5;
    const halfD = this.footprint.depthCells * 0.5;
    const primaryMinX = bounds ? bounds.min.x : -halfW;
    const primaryMaxX = bounds ? bounds.max.x : halfW;
    const primaryMinZ = bounds ? bounds.min.z : -halfD;
    const primaryMaxZ = bounds ? bounds.max.z : halfD;
    const measuredSize: MeasuredBoundsSize = measured ?? {
      width: primaryMaxX - primaryMinX,
      height: 2.0,
      depth: primaryMaxZ - primaryMinZ,
    };
    const labelScale = clamp(measuredSize.height / 3.0, 0.85, 1.55);

    const showHero = this.mode === 'hero' || this.mode === 'hero_and_fence';
    const showFence = this.mode === 'hero_and_fence';
    const showRulerAndGrid = this.mode === 'ruler' || this.mode === 'hero_and_fence';

    if (showHero) {
      const heroX = Math.max(primaryMaxX, halfW) + HERO_GAP_METERS;
      const heroGroup = this.buildHeroReference();
      heroGroup.position.set(heroX, 0, 0);
      this.root.add(heroGroup);

      if (showFence) {
        const fenceGroup = this.buildFenceReference();
        fenceGroup.position.set(heroX + FENCE_GAP_METERS, 0, 0);
        this.root.add(fenceGroup);
      }
    }

    if (showRulerAndGrid) {
      this.root.add(this.buildFootprintGrid());
      this.root.add(
        this.buildWidthCaliper(primaryMinX, primaryMaxX, primaryMaxZ, measuredSize.width, labelScale)
      );
      this.root.add(
        this.buildDepthCaliper(primaryMinX, primaryMinZ, primaryMaxZ, measuredSize.depth, labelScale)
      );
      const rulerGroup = this.buildHeightRuler(measuredSize.height, labelScale);
      rulerGroup.position.set(primaryMinX - RULER_GAP_METERS, 0, primaryMinZ);
      this.root.add(rulerGroup);
    }
  }

  private addLineSegments(
    parent: THREE.Object3D,
    vertices: number[],
    color: string,
    opacity = 1
  ): void {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    const mat = new THREE.LineBasicMaterial({
      color,
      transparent: opacity < 1,
      opacity,
    });
    this.resources.geometries.push(geo);
    this.resources.materials.push(mat);
    parent.add(new THREE.LineSegments(geo, mat));
  }

  private createLabelSprite(
    text: string,
    accentColor: string,
    worldWidth: number,
    worldHeight: number,
    fontPx = 30
  ): THREE.Sprite {
    const canvas =
      typeof document !== 'undefined' ? document.createElement('canvas') : null;
    let material: THREE.SpriteMaterial;

    if (canvas) {
      canvas.width = 256;
      canvas.height = 64;
      const ctx2d = tryGet2DContext(canvas);
      if (ctx2d) {
        ctx2d.clearRect(0, 0, canvas.width, canvas.height);
        drawRoundedRect(ctx2d, 6, 6, canvas.width - 12, canvas.height - 12, 16);
        ctx2d.fillStyle = 'rgba(17, 19, 23, 0.9)';
        ctx2d.fill();
        ctx2d.lineWidth = 4;
        ctx2d.strokeStyle = accentColor;
        ctx2d.stroke();

        ctx2d.font = `700 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx2d.fillStyle = '#f8fafc';
        ctx2d.textAlign = 'center';
        ctx2d.textBaseline = 'middle';
        ctx2d.fillText(text, canvas.width / 2, canvas.height / 2 + 1);

        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.needsUpdate = true;
        this.resources.textures.push(texture);
        material = new THREE.SpriteMaterial({
          map: texture,
          transparent: true,
          depthTest: false,
          depthWrite: false,
        });
      } else {
        material = new THREE.SpriteMaterial({
          color: accentColor,
          transparent: true,
          depthTest: false,
          depthWrite: false,
        });
      }
    } else {
      material = new THREE.SpriteMaterial({
        color: accentColor,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
    }

    this.resources.materials.push(material);
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(worldWidth, worldHeight, 1);
    sprite.renderOrder = 10;
    sprite.userData.labelText = text;
    return sprite;
  }

  private buildWidthCaliper(
    minX: number,
    maxX: number,
    maxZ: number,
    widthMeters: number,
    labelScale: number
  ): THREE.Group {
    const group = new THREE.Group();
    group.name = 'ScaleDimensionWidth';
    const z = maxZ + CALIPER_GAP_METERS;
    const y = 0.04;
    const color = '#fbbf24';

    this.addLineSegments(
      group,
      [
        minX, y, z, maxX, y, z,
        minX, y, z - END_CAP_HALF_METERS, minX, y, z + END_CAP_HALF_METERS,
        maxX, y, z - END_CAP_HALF_METERS, maxX, y, z + END_CAP_HALF_METERS,
      ],
      color
    );

    const label = this.createLabelSprite(
      `W: ${widthMeters.toFixed(2)}m`,
      color,
      1.15 * labelScale,
      0.29 * labelScale,
      28
    );
    label.position.set((minX + maxX) * 0.5, 0.22 * labelScale, z);
    group.add(label);
    return group;
  }

  private buildDepthCaliper(
    minX: number,
    minZ: number,
    maxZ: number,
    depthMeters: number,
    labelScale: number
  ): THREE.Group {
    const group = new THREE.Group();
    group.name = 'ScaleDimensionDepth';
    const x = minX - CALIPER_GAP_METERS;
    const y = 0.04;
    const color = '#38bdf8';

    this.addLineSegments(
      group,
      [
        x, y, minZ, x, y, maxZ,
        x - END_CAP_HALF_METERS, y, minZ, x + END_CAP_HALF_METERS, y, minZ,
        x - END_CAP_HALF_METERS, y, maxZ, x + END_CAP_HALF_METERS, y, maxZ,
      ],
      color
    );

    const label = this.createLabelSprite(
      `D: ${depthMeters.toFixed(2)}m`,
      color,
      1.15 * labelScale,
      0.29 * labelScale,
      28
    );
    label.position.set(x, 0.22 * labelScale, (minZ + maxZ) * 0.5);
    group.add(label);
    return group;
  }

  private buildHeroReference(): THREE.Group {
    const group = new THREE.Group();
    group.name = 'ScaleReferenceHero';

    const ringGeo = new THREE.RingGeometry(0.36, 0.48, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#f4efe6',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    this.resources.geometries.push(ringGeo);
    this.resources.materials.push(ringMat);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    group.add(ring);

    const instance = this.instantiateAsset(DEFAULT_CHARACTER_ASSET_KEY);
    if (instance) {
      this.heroKind = 'model';
      this.resources.instances.push(instance);
      groundAndCenterObject(instance.root);
      group.add(instance.root);
      const controller = new ModelAnimationController(instance.root, instance.clips);
      controller.play('Idle', { loop: true, fadeSeconds: 0 });
      this.resources.controllers.push(controller);
      return group;
    }

    this.heroKind = 'fallback';
    const mat = new THREE.MeshStandardMaterial({
      color: '#9ae6b4',
      transparent: true,
      opacity: 0.65,
      roughness: 0.6,
    });
    const bodyGeo = new THREE.BoxGeometry(0.46, 1.32, 0.24);
    const headGeo = new THREE.SphereGeometry(0.16, 12, 10);
    this.resources.materials.push(mat);
    this.resources.geometries.push(bodyGeo, headGeo);

    const body = new THREE.Mesh(bodyGeo, mat);
    body.position.y = 0.66;
    const head = new THREE.Mesh(headGeo, mat);
    head.position.y = PALISADE_SCALE_ANCHORS.heroHeightMeters - 0.16;
    group.add(body, head);
    return group;
  }

  private buildFenceReference(): THREE.Group {
    const group = new THREE.Group();
    group.name = 'ScaleReferenceFence';

    const instance = this.instantiateAsset(FENCE_ASSET_KEY);
    if (instance) {
      this.fenceKind = 'model';
      this.resources.instances.push(instance);
      groundAndCenterObject(instance.root);
      group.add(instance.root);
      return group;
    }

    this.fenceKind = 'fallback';
    const h = PALISADE_SCALE_ANCHORS.palisadeFenceHeightMeters;
    const geo = new THREE.BoxGeometry(1.0, h, 0.3);
    const mat = new THREE.MeshStandardMaterial({
      color: '#d69e2e',
      transparent: true,
      opacity: 0.45,
      roughness: 0.78,
    });
    const edgesGeo = new THREE.EdgesGeometry(geo);
    const edgesMat = new THREE.LineBasicMaterial({ color: '#f6e05e' });
    this.resources.geometries.push(geo, edgesGeo);
    this.resources.materials.push(mat, edgesMat);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = h * 0.5;
    const edges = new THREE.LineSegments(edgesGeo, edgesMat);
    edges.position.y = h * 0.5;
    group.add(mesh, edges);
    return group;
  }

  private buildFootprintGrid(): THREE.Group {
    const group = new THREE.Group();
    group.name = 'ScaleReferenceFootprint';
    const w = Math.max(1, this.footprint.widthCells);
    const d = Math.max(1, this.footprint.depthCells);
    const halfW = w * 0.5;
    const halfD = d * 0.5;
    const y = 0.018;

    const vertices: number[] = [];
    for (let x = 0; x <= w; x += 1) {
      const px = -halfW + x;
      vertices.push(px, y, -halfD, px, y, halfD);
    }
    for (let z = 0; z <= d; z += 1) {
      const pz = -halfD + z;
      vertices.push(-halfW, y, pz, halfW, y, pz);
    }

    this.addLineSegments(group, vertices, '#60a5fa', 0.85);
    return group;
  }

  private buildHeightRuler(measuredHeight: number, labelScale: number): THREE.Group {
    const group = new THREE.Group();
    group.name = 'ScaleReferenceRuler';
    const maxHeight = Math.max(2.5, Math.ceil(measuredHeight));

    // Vertical spine
    this.addLineSegments(group, [0, 0, 0, 0, maxHeight, 0], '#cbd5e0', 0.8);

    // Minor half-meter ticks
    const minorTicks: number[] = [];
    for (let y = 0.5; y < maxHeight; y += 1.0) {
      minorTicks.push(-0.14, y, 0, 0.05, y, 0);
    }
    if (minorTicks.length > 0) {
      this.addLineSegments(group, minorTicks, '#94a3b8', 0.65);
    }

    // Major meter ticks and numeric labels
    const meterTicks: number[] = [];
    for (let m = 0; m <= maxHeight; m += 1) {
      meterTicks.push(-0.28, m, 0, 0.12, m, 0);
      if (Math.abs(m - measuredHeight) < 0.28) {
        continue;
      }
      const tickLabel = this.createLabelSprite(
        `${m}m`,
        '#94a3b8',
        0.58 * labelScale,
        0.2 * labelScale,
        30
      );
      tickLabel.position.set(-0.62 * labelScale, m, 0);
      group.add(tickLabel);
    }
    this.addLineSegments(group, meterTicks, '#e2e8f0', 0.9);

    // Canonical anchor ticks (labels shown only when clear of top callout and meter ticks)
    const anchors: Array<{ y: number; color: string; text: string }> = [
      { y: PALISADE_SCALE_ANCHORS.heroHeightMeters, color: '#48bb78', text: 'Hero 1.7m' },
      {
        y: PALISADE_SCALE_ANCHORS.palisadeFenceHeightMeters,
        color: '#d69e2e',
        text: 'Fence 1.9m',
      },
    ];
    if (measuredHeight >= 3.2) {
      anchors.push({
        y: PALISADE_SCALE_ANCHORS.towerDeckTargetHeightMeters,
        color: '#22d3ee',
        text: 'Deck 2.8m',
      });
    }

    for (const anchor of anchors) {
      if (anchor.y > maxHeight + 0.05) {
        continue;
      }
      this.addLineSegments(group, [-0.36, anchor.y, 0, 0.2, anchor.y, 0], anchor.color);
      const nearestMeterDist = Math.abs(anchor.y - Math.round(anchor.y));
      if (
        Math.abs(anchor.y - measuredHeight) >= 0.32 &&
        nearestMeterDist >= 0.32
      ) {
        const anchorLabel = this.createLabelSprite(
          anchor.text,
          anchor.color,
          0.92 * labelScale,
          0.22 * labelScale,
          24
        );
        anchorLabel.position.set(-0.82 * labelScale, anchor.y, 0);
        group.add(anchorLabel);
      }
    }

    // Top measured height callout and leader line back toward the model edge
    const heightColor = '#4ade80';
    this.addLineSegments(group, [-0.4, measuredHeight, 0, RULER_GAP_METERS, measuredHeight, 0], heightColor);
    const topLabel = this.createLabelSprite(
      `H: ${measuredHeight.toFixed(2)}m`,
      heightColor,
      1.18 * labelScale,
      0.3 * labelScale,
      28
    );
    topLabel.position.set(-0.92 * labelScale, measuredHeight, 0);
    group.add(topLabel);

    return group;
  }
}
