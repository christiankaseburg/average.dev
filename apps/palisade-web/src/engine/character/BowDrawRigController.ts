import * as THREE from 'three';
import type { WeaponVisualEffectSpec } from '@average.dev/palisade-shared';
import { findRigNode, smoothstep } from '../utils/threeUtils';

export interface WeaponAnimBehavior {
  update(normalizedProgress: number, active: boolean): void;
  getWeight(): number;
  dispose(): void;
}

const BOW_DRAW_START = 0.18;
const BOW_FULL_DRAW = 0.58;
const BOW_RELEASE = 0.76;
const BOW_TWANG_END = 0.88;
const BOW_ARROW_SHOW = 0.14;
const BOW_MAX_PULL_METERS = 0.54;
const BOW_DEFAULT_PULL_METERS = 0.44;
const UP_AXIS = new THREE.Vector3(0, 1, 0);

/**
 * Animates a bow's dynamic string pull-back, damped release twang, and nocked
 * arrow synchronized with `Attack_Bow_Shot` progress (0..1).
 * Caches `HandSocket.R` once and supports optional `WeaponVisualEffectSpec`
 * (e.g. glowing ember string and flaming arrow tip on `weapon_bow_fire`).
 */
export class BowDrawRigController implements WeaponAnimBehavior {
  private readonly bowRoot: THREE.Object3D;
  private readonly staticString: THREE.Object3D | null;
  private readonly handR: THREE.Object3D | null;
  private readonly topLocal: THREE.Vector3;
  private readonly midLocal: THREE.Vector3;
  private readonly bottomLocal: THREE.Vector3;
  private readonly restLocal: THREE.Vector3;
  private readonly group: THREE.Group;
  private readonly upperSeg: THREE.Mesh;
  private readonly lowerSeg: THREE.Mesh;
  private readonly arrowGroup: THREE.Group;
  private readonly arrowGlowMesh: THREE.Mesh | null;
  private readonly ownedGeometries: THREE.BufferGeometry[];
  private readonly ownedMaterials: THREE.Material[];
  private readonly scratchA = new THREE.Vector3();
  private readonly scratchB = new THREE.Vector3();
  private readonly scratchC = new THREE.Vector3();
  private readonly scratchD = new THREE.Vector3();
  private drawWeight = 0;
  private disposed = false;

  private constructor(params: {
    bowRoot: THREE.Object3D;
    staticString: THREE.Object3D | null;
    handR: THREE.Object3D | null;
    topLocal: THREE.Vector3;
    midLocal: THREE.Vector3;
    bottomLocal: THREE.Vector3;
    restLocal: THREE.Vector3;
    group: THREE.Group;
    upperSeg: THREE.Mesh;
    lowerSeg: THREE.Mesh;
    arrowGroup: THREE.Group;
    arrowGlowMesh: THREE.Mesh | null;
    ownedGeometries: THREE.BufferGeometry[];
    ownedMaterials: THREE.Material[];
  }) {
    this.bowRoot = params.bowRoot;
    this.staticString = params.staticString;
    this.handR = params.handR;
    this.topLocal = params.topLocal;
    this.midLocal = params.midLocal;
    this.bottomLocal = params.bottomLocal;
    this.restLocal = params.restLocal;
    this.group = params.group;
    this.upperSeg = params.upperSeg;
    this.lowerSeg = params.lowerSeg;
    this.arrowGroup = params.arrowGroup;
    this.arrowGlowMesh = params.arrowGlowMesh;
    this.ownedGeometries = params.ownedGeometries;
    this.ownedMaterials = params.ownedMaterials;
  }

  static create(
    characterRoot: THREE.Object3D,
    bowRoot: THREE.Object3D,
    vfx?: WeaponVisualEffectSpec
  ): BowDrawRigController | null {
    const topNode = findRigNode(bowRoot, 'BowStringTop');
    const midNode = findRigNode(bowRoot, 'BowStringMid');
    const botNode = findRigNode(bowRoot, 'BowStringBottom');
    if (!topNode || !midNode || !botNode) {
      return null;
    }

    const restNode = findRigNode(bowRoot, 'BowArrowRest');
    const staticString = findRigNode(bowRoot, 'Weapon_Bow_String') ?? null;
    const handR = findRigNode(characterRoot, 'HandSocket.R') ?? null;

    const stringGeom = new THREE.CylinderGeometry(0.0035, 0.0035, 1, 6);
    const hasStringGlow = Boolean(vfx?.stringColor);
    const stringMat = new THREE.MeshStandardMaterial({
      color: vfx?.stringColor ?? '#DDD4C4',
      emissive: hasStringGlow ? new THREE.Color(vfx?.emissiveColor ?? vfx?.stringColor) : new THREE.Color('#000000'),
      emissiveIntensity: hasStringGlow ? Math.max(0.45, vfx?.emissiveIntensity ?? 0.6) : 0,
      roughness: hasStringGlow ? 0.45 : 0.85,
      metalness: 0,
    });
    const upperSeg = new THREE.Mesh(stringGeom, stringMat);
    const lowerSeg = new THREE.Mesh(stringGeom, stringMat);
    upperSeg.name = 'BowDynamicStringUpper';
    lowerSeg.name = 'BowDynamicStringLower';

    const arrowGroup = new THREE.Group();
    arrowGroup.name = 'BowNockedArrow';
    const shaftGeom = new THREE.CylinderGeometry(0.006, 0.006, 0.72, 6);
    const shaftColor = vfx?.nockedArrowColor ?? '#7A5230';
    const shaftMat = new THREE.MeshStandardMaterial({
      color: shaftColor,
      emissive: vfx?.nockedArrowEmissive ? new THREE.Color(vfx.nockedArrowColor ?? '#EA580C') : new THREE.Color('#000000'),
      emissiveIntensity: vfx?.nockedArrowEmissive ? 0.35 : 0,
      roughness: vfx?.nockedArrowEmissive ? 0.45 : 0.8,
    });
    const shaft = new THREE.Mesh(shaftGeom, shaftMat);
    shaft.position.y = 0.36;

    const tipGeom = new THREE.ConeGeometry(0.016, 0.065, 6);
    const tipMat = new THREE.MeshStandardMaterial({
      color: vfx?.nockedArrowEmissive ?? '#9EA6B0',
      emissive: vfx?.nockedArrowEmissive ? new THREE.Color(vfx.nockedArrowEmissive) : new THREE.Color('#000000'),
      emissiveIntensity: vfx?.nockedArrowEmissive ? 1.2 : 0,
      roughness: 0.35,
      metalness: vfx?.nockedArrowEmissive ? 0.1 : 0.75,
    });
    const tip = new THREE.Mesh(tipGeom, tipMat);
    tip.position.y = 0.74;

    const fletchGeom = new THREE.BoxGeometry(0.055, 0.085, 0.004);
    const fletchMat = new THREE.MeshStandardMaterial({
      color: vfx?.nockedArrowColor ?? '#9B2C2C',
      roughness: 0.9,
    });
    const fletch1 = new THREE.Mesh(fletchGeom, fletchMat);
    fletch1.position.y = 0.05;
    const fletch2 = new THREE.Mesh(fletchGeom, fletchMat);
    fletch2.position.y = 0.05;
    fletch2.rotation.y = Math.PI / 2;
    arrowGroup.add(shaft, tip, fletch1, fletch2);

    const ownedGeometries: THREE.BufferGeometry[] = [stringGeom, shaftGeom, tipGeom, fletchGeom];
    const ownedMaterials: THREE.Material[] = [stringMat, shaftMat, tipMat, fletchMat];

    let arrowGlowMesh: THREE.Mesh | null = null;
    if (vfx?.nockedArrowEmissive) {
      const glowGeom = new THREE.SphereGeometry(0.055, 8, 6);
      const glowMat = new THREE.MeshBasicMaterial({
        color: vfx.nockedArrowEmissive,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      arrowGlowMesh = new THREE.Mesh(glowGeom, glowMat);
      arrowGlowMesh.name = 'BowNockedArrowGlow';
      arrowGlowMesh.position.y = 0.74;
      arrowGroup.add(arrowGlowMesh);
      ownedGeometries.push(glowGeom);
      ownedMaterials.push(glowMat);
    }

    const group = new THREE.Group();
    group.name = 'BowDrawRig';
    group.visible = false;
    group.add(upperSeg, lowerSeg, arrowGroup);
    bowRoot.add(group);

    return new BowDrawRigController({
      bowRoot,
      staticString,
      handR,
      topLocal: topNode.position.clone(),
      midLocal: midNode.position.clone(),
      bottomLocal: botNode.position.clone(),
      restLocal: restNode
        ? restNode.position.clone()
        : midNode.position.clone().add(new THREE.Vector3(0, 0.16, 0)),
      group,
      upperSeg,
      lowerSeg,
      arrowGroup,
      arrowGlowMesh,
      ownedGeometries,
      ownedMaterials,
    });
  }

  getWeight(): number {
    return this.drawWeight;
  }

  update(normalizedProgress: number, active: boolean): void {
    if (this.disposed) {
      this.drawWeight = 0;
      return;
    }

    const p = Math.max(0, Math.min(1, normalizedProgress));
    if (!active || p < BOW_ARROW_SHOW || p >= BOW_TWANG_END) {
      this.drawWeight = 0;
      if (this.staticString) {
        this.staticString.visible = true;
      }
      this.group.visible = false;
      this.arrowGroup.visible = false;
      return;
    }

    const isDrawing = p < BOW_RELEASE;
    let drawWeight = 0;
    let twangOffset = 0;
    if (p < BOW_DRAW_START) {
      drawWeight = 0;
    } else if (p < BOW_FULL_DRAW) {
      drawWeight = smoothstep(BOW_DRAW_START, BOW_FULL_DRAW, p);
    } else if (p < BOW_RELEASE) {
      drawWeight = 1;
    } else {
      const u = (p - BOW_RELEASE) / Math.max(0.001, BOW_TWANG_END - BOW_RELEASE);
      twangOffset = Math.sin(u * Math.PI * 3) * (1 - u) * 0.08;
    }
    this.drawWeight = drawWeight;

    const showDynamicString = drawWeight > 0.001 || Math.abs(twangOffset) > 0.001;
    if (this.staticString) {
      this.staticString.visible = !showDynamicString;
    }
    this.group.visible = true;
    this.upperSeg.visible = showDynamicString;
    this.lowerSeg.visible = showDynamicString;

    const drawDir = this.scratchA.copy(this.midLocal).sub(this.restLocal);
    if (drawDir.lengthSq() < 1e-6) {
      drawDir.set(0, 0, -1);
    } else {
      drawDir.normalize();
    }

    const nock = this.scratchB.copy(this.midLocal);
    if (isDrawing && drawWeight > 0) {
      if (this.handR) {
        this.handR.updateWorldMatrix(true, false);
        this.bowRoot.updateWorldMatrix(true, false);
        this.handR.getWorldPosition(this.scratchC);
        this.bowRoot.worldToLocal(this.scratchC);
        const pull = this.scratchD.copy(this.scratchC).sub(this.midLocal);
        const pullLen = pull.length();
        if (pullLen > BOW_MAX_PULL_METERS) {
          pull.multiplyScalar(BOW_MAX_PULL_METERS / pullLen);
        }
        nock.copy(this.midLocal).addScaledVector(pull, drawWeight);
      } else {
        nock.addScaledVector(drawDir, BOW_DEFAULT_PULL_METERS * drawWeight);
      }
    } else if (Math.abs(twangOffset) > 0.0005) {
      nock.addScaledVector(drawDir, twangOffset);
    }

    if (showDynamicString) {
      this.positionSegment(this.upperSeg, this.topLocal, nock);
      this.positionSegment(this.lowerSeg, nock, this.bottomLocal);
    }

    this.arrowGroup.visible = isDrawing;
    if (isDrawing) {
      const arrowDir = this.scratchC.copy(this.restLocal).sub(nock);
      if (arrowDir.lengthSq() > 1e-6) {
        arrowDir.normalize();
        this.arrowGroup.position.copy(nock);
        this.arrowGroup.quaternion.setFromUnitVectors(UP_AXIS, arrowDir);
      }
      if (this.arrowGlowMesh) {
        const pulse = 0.85 + 0.35 * drawWeight + 0.15 * Math.sin(p * 32);
        this.arrowGlowMesh.scale.setScalar(pulse);
      }
    }
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.drawWeight = 0;
    if (this.staticString) {
      this.staticString.visible = true;
    }
    this.group.parent?.remove(this.group);
    for (const geom of this.ownedGeometries) {
      geom.dispose();
    }
    for (const mat of this.ownedMaterials) {
      mat.dispose();
    }
  }

  private positionSegment(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3): void {
    const diff = this.scratchC.copy(to).sub(from);
    const len = diff.length();
    if (len < 1e-4) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    mesh.position.copy(from).addScaledVector(diff, 0.5);
    diff.divideScalar(len);
    mesh.quaternion.setFromUnitVectors(UP_AXIS, diff);
    mesh.scale.set(1, len, 1);
  }
}
