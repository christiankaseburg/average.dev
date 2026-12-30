import * as THREE from 'three';
import type { StructureDefinition } from '@average.dev/palisade-shared';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import {
  createArcaneElectricalSurgeMaterial,
  createArcanePortalMaterial,
  createArcaneWallLightningMaterial,
  type ArcanePortalHandle,
} from '../shaders/ArcanePortalShader';
import type { ModelPreviewContext, ModelPreviewPlugin } from './ModelPreviewEngine';

const GATE_OPEN_ANGLE_RAD = 1.48;
const GATE_SWING_SPEED_RAD = 6.5;
const PORTAL_OPEN_SPEED = 3.4;

export interface ObjectEffectsPreviewPluginOptions {
  initialEnabled?: boolean;
  accentColor?: string;
}

/**
 * Returns human-readable labels for shader and kinetic object effects supported
 * by a given StructureDefinition.
 */
export function describeStructureEffects(
  def: StructureDefinition | null | undefined
): string[] {
  if (!def) {
    return [];
  }
  const labels: string[] = [];
  if (def.shaderEffects?.portalSwirl) {
    labels.push('Portal Vortex Shader', 'Electrical Arch Surge');
  }
  if (def.shaderEffects?.runePulse) {
    labels.push('Arcane Rune Lightning');
  }
  if (def.shaderEffects?.crystalSpinGlow) {
    labels.push('Spinning Crystal Glow');
  }
  if (def.turret && !def.shaderEffects?.crystalSpinGlow) {
    labels.push('Rotating Turret');
  }
  if (def.shaderEffects?.ownerColorBeacon) {
    labels.push('Owner Color Beacon');
  }
  if (def.interaction) {
    labels.push(def.shaderEffects?.portalSwirl ? 'Portal Open / Dissolve' : 'Swinging Gate Doors');
  }
  return labels;
}

/**
 * ModelPreviewPlugin that applies real engine shader effects (portal swirl,
 * electrical arch surge, enchanted wall lightning, spinning crystal glow,
 * owner-color beacon, and interactive gate door animation) onto previewed
 * structures in Developer Studio, with lossless material restoration when disabled.
 */
export class ObjectEffectsPreviewPlugin implements ModelPreviewPlugin {
  readonly id = 'object-effects-preview';

  private enabled: boolean;
  private gateOpen = false;
  private accentColor: string;
  private structureDef: StructureDefinition | null = null;
  private currentRoot: THREE.Object3D | null = null;

  private readonly originalMaterials = new Map<
    THREE.Mesh,
    THREE.Material | THREE.Material[]
  >();
  private crystalCore: THREE.Object3D | null = null;
  private crystalBaseY = 0;
  private crystalBaseRotY = 0;
  private crystalMat: THREE.MeshStandardMaterial | null = null;
  private turretHead: THREE.Object3D | null = null;
  private turretBaseRotY = 0;
  private beaconMat: THREE.MeshStandardMaterial | null = null;
  private doorLeft: THREE.Object3D | null = null;
  private doorRight: THREE.Object3D | null = null;
  private doorLeftBaseRotY = 0;
  private doorRightBaseRotY = 0;
  private currentDoorAngle = 0;
  private currentPortalOpen = 0;
  private animTime = 0;

  private portalHandle: ArcanePortalHandle | null = null;
  private gateSurgeHandle: ArcanePortalHandle | null = null;
  private wallLightningHandle: ArcanePortalHandle | null = null;

  constructor(options: ObjectEffectsPreviewPluginOptions = {}) {
    this.enabled = options.initialEnabled ?? true;
    this.accentColor = options.accentColor ?? '#38bdf8';
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) {
      return;
    }
    this.enabled = enabled;
    if (enabled) {
      this.applyEffects();
    } else {
      this.clearAppliedEffects(true);
    }
  }

  isGateOpen(): boolean {
    return this.gateOpen;
  }

  setGateOpen(open: boolean): void {
    this.gateOpen = open;
    if (!this.enabled) {
      return;
    }
    // Snap slightly forward only when handles don't have a live tick loop yet
    this.portalHandle?.setOpenAmount(this.currentPortalOpen);
    this.gateSurgeHandle?.setOpenAmount(this.currentPortalOpen);
  }

  setAccentColor(hex: string): void {
    this.accentColor = hex;
    if (this.beaconMat) {
      this.beaconMat.color.set(hex);
      this.beaconMat.emissive.set(hex);
    }
  }

  setStructureDefinition(def: StructureDefinition | null): void {
    this.clearAppliedEffects(true);
    this.structureDef = def;
    this.currentDoorAngle = this.gateOpen ? GATE_OPEN_ANGLE_RAD : 0;
    this.currentPortalOpen = this.gateOpen ? 1 : 0;
    if (this.enabled && this.currentRoot) {
      this.applyEffects();
    }
  }

  getDetectedEffects(): string[] {
    return describeStructureEffects(this.structureDef);
  }

  onAssetSet(instance: InstantiatedModelAsset | null, _ctx: ModelPreviewContext): void {
    this.clearAppliedEffects(true);
    this.originalMaterials.clear();
    this.currentRoot = instance?.root ?? null;
    this.currentDoorAngle = this.gateOpen ? GATE_OPEN_ANGLE_RAD : 0;
    this.currentPortalOpen = this.gateOpen ? 1 : 0;
    this.animTime = 0;

    if (!this.currentRoot) {
      return;
    }
    this.snapshotOriginals(this.currentRoot);
    if (this.enabled) {
      this.applyEffects();
    }
  }

  onTick(dtSeconds: number): void {
    if (!this.enabled || !this.currentRoot || dtSeconds <= 0) {
      return;
    }
    this.animTime += dtSeconds;

    if (this.doorLeft || this.doorRight) {
      const targetAngle = this.gateOpen ? GATE_OPEN_ANGLE_RAD : 0;
      const diff = targetAngle - this.currentDoorAngle;
      if (Math.abs(diff) > 0.002) {
        const step = Math.min(Math.abs(diff), GATE_SWING_SPEED_RAD * dtSeconds);
        this.currentDoorAngle += Math.sign(diff) * step;
      } else {
        this.currentDoorAngle = targetAngle;
      }
      if (this.doorLeft) {
        this.doorLeft.rotation.y = this.doorLeftBaseRotY - this.currentDoorAngle;
      }
      if (this.doorRight) {
        this.doorRight.rotation.y = this.doorRightBaseRotY + this.currentDoorAngle;
      }
    }

    if (this.portalHandle || this.gateSurgeHandle) {
      const targetOpen = this.gateOpen ? 1 : 0;
      const diff = targetOpen - this.currentPortalOpen;
      if (Math.abs(diff) > 0.002) {
        const step = Math.min(Math.abs(diff), dtSeconds * PORTAL_OPEN_SPEED);
        this.currentPortalOpen += Math.sign(diff) * step;
      } else {
        this.currentPortalOpen = targetOpen;
      }
      if (this.portalHandle) {
        this.portalHandle.update(dtSeconds);
        this.portalHandle.setOpenAmount(this.currentPortalOpen);
      }
      if (this.gateSurgeHandle) {
        this.gateSurgeHandle.update(dtSeconds);
        this.gateSurgeHandle.setOpenAmount(this.currentPortalOpen);
      }
    }

    if (this.wallLightningHandle) {
      this.wallLightningHandle.update(dtSeconds);
    }

    if (this.crystalCore) {
      this.crystalCore.rotation.y += dtSeconds * 1.45;
      this.crystalCore.position.y =
        this.crystalBaseY + Math.sin(this.animTime * 2.5) * 0.14;
      if (this.crystalMat) {
        this.crystalMat.emissiveIntensity =
          1.65 + Math.sin(this.animTime * 3.0) * 0.4;
      }
    }

    if (this.turretHead) {
      this.turretHead.rotation.y = this.turretBaseRotY + this.animTime * 0.9;
    }

    if (this.beaconMat) {
      this.beaconMat.emissiveIntensity =
        1.45 + Math.sin(this.animTime * 2.4) * 0.35;
    }
  }

  onDispose(): void {
    this.clearAppliedEffects(true);
    this.originalMaterials.clear();
    this.currentRoot = null;
  }

  private snapshotOriginals(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        this.originalMaterials.set(obj, obj.material);
      }
    });
  }

  private applyEffects(): void {
    this.clearAppliedEffects(false);
    const root = this.currentRoot;
    const def = this.structureDef;
    if (!root) {
      return;
    }

    // Doors (works even without shaderEffects)
    const doorLeft = root.getObjectByName('Gate_Door_L') ?? null;
    const doorRight = root.getObjectByName('Gate_Door_R') ?? null;
    if (doorLeft) {
      this.doorLeft = doorLeft;
      this.doorLeftBaseRotY = doorLeft.rotation.y;
      doorLeft.rotation.y = this.doorLeftBaseRotY - this.currentDoorAngle;
    }
    if (doorRight) {
      this.doorRight = doorRight;
      this.doorRightBaseRotY = doorRight.rotation.y;
      doorRight.rotation.y = this.doorRightBaseRotY + this.currentDoorAngle;
    }

    // Turret swivel preview (e.g. Coastal Watchtower ballista)
    const wantTurret = Boolean(def?.turret && !def?.shaderEffects?.crystalSpinGlow);
    if (wantTurret) {
      const turretHead = root.getObjectByName('Turret_Head') ?? null;
      if (turretHead) {
        this.turretHead = turretHead;
        this.turretBaseRotY = turretHead.rotation.y;
      }
    }

    // Crystal spin glow
    const wantCrystal = Boolean(def?.shaderEffects?.crystalSpinGlow || root.getObjectByName('Crystal_Core'));
    if (wantCrystal) {
      const crystalCore = root.getObjectByName('Crystal_Core') ?? null;
      if (crystalCore) {
        this.crystalCore = crystalCore;
        this.crystalBaseY = crystalCore.position.y;
        this.crystalBaseRotY = crystalCore.rotation.y;
        if (
          crystalCore instanceof THREE.Mesh &&
          crystalCore.material instanceof THREE.MeshStandardMaterial
        ) {
          this.crystalMat = crystalCore.material.clone();
          crystalCore.material = this.crystalMat;
        }
      }
    }

    // Portal vortex + electrical arch surge
    const portalSpec = def?.shaderEffects?.portalSwirl;
    const portalObj = root.getObjectByName('Gate_Portal_Energy');
    if (portalObj instanceof THREE.Mesh) {
      this.portalHandle = createArcanePortalMaterial(
        portalSpec?.colorPrimary ?? '#2563eb',
        portalSpec?.colorSecondary ?? '#38bdf8',
        portalObj.geometry
      );
      this.portalHandle.setOpenAmount(this.currentPortalOpen);
      portalObj.material = this.portalHandle.material;
    }
    const glowObj = root.getObjectByName('Gate_Arcane_Glow');
    if (glowObj instanceof THREE.Mesh) {
      this.gateSurgeHandle = createArcaneElectricalSurgeMaterial(
        portalSpec?.colorPrimary ?? '#2563eb',
        portalSpec?.colorSecondary ?? '#38bdf8',
        glowObj.geometry
      );
      this.gateSurgeHandle.setOpenAmount(this.currentPortalOpen);
      glowObj.material = this.gateSurgeHandle.material;
    }

    // Enchanted wall rune lightning
    const runePulseSpec = def?.shaderEffects?.runePulse;
    const needle = runePulseSpec?.materialNameContains.toLowerCase() ?? 'rune_glow';
    const wallGlowMeshes: THREE.Mesh[] = [];
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) {
        return;
      }
      const nameMatch = obj.name.toLowerCase().includes('wall_arcane_glow');
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const matMatch = runePulseSpec
        ? mats.some((m) => m?.name?.toLowerCase().includes(needle))
        : false;
      if (nameMatch || matMatch) {
        wallGlowMeshes.push(obj);
      }
    });
    if (wallGlowMeshes.length > 0) {
      this.wallLightningHandle = createArcaneWallLightningMaterial(
        '#2563eb',
        '#38bdf8',
        wallGlowMeshes[0].geometry
      );
      for (const mesh of wallGlowMeshes) {
        mesh.material = this.wallLightningHandle.material;
      }
    }

    // Owner color beacon
    const beaconObj = root.getObjectByName('Beacon_Crystal');
    if (
      beaconObj instanceof THREE.Mesh &&
      beaconObj.material instanceof THREE.MeshStandardMaterial
    ) {
      this.beaconMat = beaconObj.material.clone();
      this.beaconMat.color.set(this.accentColor);
      this.beaconMat.emissive.set(this.accentColor);
      this.beaconMat.emissiveIntensity = 1.6;
      beaconObj.material = this.beaconMat;
    }
  }

  private clearAppliedEffects(restoreOriginals: boolean): void {
    this.portalHandle?.dispose();
    this.portalHandle = null;
    this.gateSurgeHandle?.dispose();
    this.gateSurgeHandle = null;
    this.wallLightningHandle?.dispose();
    this.wallLightningHandle = null;
    this.crystalMat?.dispose();
    this.crystalMat = null;
    this.beaconMat?.dispose();
    this.beaconMat = null;

    if (restoreOriginals) {
      for (const [mesh, originalMat] of this.originalMaterials.entries()) {
        mesh.material = originalMat;
      }
      if (this.crystalCore) {
        this.crystalCore.position.y = this.crystalBaseY;
        this.crystalCore.rotation.y = this.crystalBaseRotY;
      }
      if (this.turretHead) {
        this.turretHead.rotation.y = this.turretBaseRotY;
      }
      if (this.doorLeft) {
        this.doorLeft.rotation.y = this.doorLeftBaseRotY;
      }
      if (this.doorRight) {
        this.doorRight.rotation.y = this.doorRightBaseRotY;
      }
    }

    this.crystalCore = null;
    this.turretHead = null;
    this.doorLeft = null;
    this.doorRight = null;
  }
}
