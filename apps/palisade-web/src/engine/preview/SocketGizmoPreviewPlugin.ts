import * as THREE from 'three';
import type { CharacterSocketDefinition } from '@average.dev/palisade-shared';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import { findRigNode } from '../character/CharacterEquipmentController';
import type { ModelPreviewContext, ModelPreviewPlugin } from './ModelPreviewEngine';

export interface SocketInspectionEntry {
  readonly name: string;
  readonly label: string;
  readonly parentBone: string;
  readonly found: boolean;
  readonly scaleOk: boolean;
  readonly worldScale: [number, number, number] | null;
}

const AXIS_LENGTH = 0.095;
const MARKER_RADIUS = 0.016;
const SCALE_TOLERANCE = 0.02;

/**
 * Reusable ModelPreviewPlugin that attaches RGB local-axis triads and color-coded
 * sphere markers directly onto declared socket nodes so engineers and artists can
 * verify socket placement, orientation, bone tracking, and 1.0 world scale live.
 */
export class SocketGizmoPreviewPlugin implements ModelPreviewPlugin {
  readonly id = 'socket-gizmos';

  private readonly socketDefs: readonly CharacterSocketDefinition[];
  private readonly sharedMarkerGeom = new THREE.SphereGeometry(MARKER_RADIUS, 10, 10);
  private readonly attachedGizmos: THREE.Object3D[] = [];
  private readonly ownedMaterials = new Set<THREE.Material>();
  private readonly ownedGeometries = new Set<THREE.BufferGeometry>();

  private ctx: ModelPreviewContext | null = null;
  private visible: boolean;
  private report: SocketInspectionEntry[] = [];

  constructor(
    socketDefs: readonly CharacterSocketDefinition[] = [],
    initialVisible = false
  ) {
    this.socketDefs = socketDefs;
    this.visible = initialVisible;
  }

  onAttach(ctx: ModelPreviewContext): void {
    this.ctx = ctx;
    this.rebuildGizmos(ctx.getActiveInstance());
  }

  onAssetSet(instance: InstantiatedModelAsset | null, ctx: ModelPreviewContext): void {
    this.ctx = ctx;
    this.rebuildGizmos(instance);
  }

  onDispose(): void {
    this.clearGizmos();
    this.sharedMarkerGeom.dispose();
    this.ctx = null;
  }

  isVisible(): boolean {
    return this.visible;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    for (const gizmo of this.attachedGizmos) {
      gizmo.visible = visible;
    }
  }

  getReport(): readonly SocketInspectionEntry[] {
    return this.report;
  }

  private clearGizmos(): void {
    for (const gizmo of this.attachedGizmos) {
      gizmo.parent?.remove(gizmo);
    }
    this.attachedGizmos.length = 0;
    for (const mat of this.ownedMaterials) {
      mat.dispose();
    }
    this.ownedMaterials.clear();
    for (const geom of this.ownedGeometries) {
      geom.dispose();
    }
    this.ownedGeometries.clear();
    this.report = [];
  }

  private rebuildGizmos(instance: InstantiatedModelAsset | null): void {
    this.clearGizmos();
    if (!instance || this.socketDefs.length === 0) {
      return;
    }

    instance.root.updateMatrixWorld(true);
    const scaleVec = new THREE.Vector3();
    const nextReport: SocketInspectionEntry[] = [];

    for (const socketDef of this.socketDefs) {
      const node = findRigNode(instance.root, socketDef.name);
      if (!node) {
        nextReport.push({
          name: socketDef.name,
          label: socketDef.label,
          parentBone: socketDef.parentBone,
          found: false,
          scaleOk: false,
          worldScale: null,
        });
        continue;
      }

      node.getWorldScale(scaleVec);
      const scaleOk =
        Math.abs(scaleVec.x - 1) <= SCALE_TOLERANCE &&
        Math.abs(scaleVec.y - 1) <= SCALE_TOLERANCE &&
        Math.abs(scaleVec.z - 1) <= SCALE_TOLERANCE;

      const gizmo = this.createGizmoGroup(socketDef);
      gizmo.visible = this.visible;
      node.add(gizmo);
      this.attachedGizmos.push(gizmo);

      nextReport.push({
        name: socketDef.name,
        label: socketDef.label,
        parentBone: socketDef.parentBone,
        found: true,
        scaleOk,
        worldScale: [
          Math.round(scaleVec.x * 1000) / 1000,
          Math.round(scaleVec.y * 1000) / 1000,
          Math.round(scaleVec.z * 1000) / 1000,
        ],
      });
    }

    this.report = nextReport;
  }

  private createGizmoGroup(socketDef: CharacterSocketDefinition): THREE.Group {
    const group = new THREE.Group();
    group.name = `SocketGizmo_${socketDef.name}`;

    const markerMat = new THREE.MeshBasicMaterial({
      color: socketDef.gizmoColor,
      depthTest: false,
      transparent: true,
      opacity: 0.92,
    });
    this.ownedMaterials.add(markerMat);
    const marker = new THREE.Mesh(this.sharedMarkerGeom, markerMat);
    marker.renderOrder = 999;
    group.add(marker);

    const axesGeom = new THREE.BufferGeometry();
    const positions = new Float32Array([
      0, 0, 0, AXIS_LENGTH, 0, 0, // +X red
      0, 0, 0, 0, AXIS_LENGTH, 0, // +Y green
      0, 0, 0, 0, 0, AXIS_LENGTH, // +Z blue
    ]);
    const colors = new Float32Array([
      1, 0.25, 0.25, 1, 0.25, 0.25,
      0.25, 1, 0.35, 0.25, 1, 0.35,
      0.25, 0.65, 1, 0.25, 0.65, 1,
    ]);
    axesGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    axesGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.ownedGeometries.add(axesGeom);

    const axesMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      depthTest: false,
      transparent: true,
      opacity: 0.95,
    });
    this.ownedMaterials.add(axesMat);
    const lines = new THREE.LineSegments(axesGeom, axesMat);
    lines.renderOrder = 1000;
    group.add(lines);

    return group;
  }
}
