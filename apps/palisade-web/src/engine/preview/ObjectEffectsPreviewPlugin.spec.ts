import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getStructureDefinition } from '@average.dev/palisade-shared';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import type { ModelPreviewContext } from './ModelPreviewEngine';
import {
  ObjectEffectsPreviewPlugin,
  describeStructureEffects,
} from './ObjectEffectsPreviewPlugin';

function makeContext(): ModelPreviewContext {
  return {
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    renderer: {} as THREE.WebGLRenderer,
    primaryGroup: new THREE.Group(),
    getActiveInstance: () => null,
    getPrimaryBounds: () => null,
    getAnimationController: () => null,
  };
}

function makeAsset(key: string, root: THREE.Group): InstantiatedModelAsset {
  return {
    key,
    category: 'structure',
    root,
    clips: [],
    clipNames: [],
    boundingBox: new THREE.Box3(),
    dispose: () => undefined,
  };
}

describe('ObjectEffectsPreviewPlugin', () => {
  it('describes effects accurately for structures with shaders and interactions', () => {
    const arcaneGate = getStructureDefinition('arcane_gate');
    const enchantedWall = getStructureDefinition('enchanted_wall');
    expect(describeStructureEffects(arcaneGate)).toEqual([
      'Portal Vortex Shader',
      'Electrical Arch Surge',
      'Portal Open / Dissolve',
    ]);
    expect(describeStructureEffects(enchantedWall)).toEqual([
      'Arcane Rune Lightning',
    ]);
  });

  it('applies arcane gate portal & surge shaders, animates on tick, opens smoothly, and restores original materials when disabled', () => {
    const root = new THREE.Group();
    const portalGeo = new THREE.PlaneGeometry(0.92, 1.84);
    portalGeo.deleteAttribute('uv');
    const originalPortalMat = new THREE.MeshStandardMaterial({ color: '#2563eb' });
    const portalMesh = new THREE.Mesh(portalGeo, originalPortalMat);
    portalMesh.name = 'Gate_Portal_Energy';

    const glowGeo = new THREE.BoxGeometry(0.98, 1.82, 0.32);
    glowGeo.deleteAttribute('uv');
    const originalGlowMat = new THREE.MeshStandardMaterial({ color: '#38bdf8' });
    const glowMesh = new THREE.Mesh(glowGeo, originalGlowMat);
    glowMesh.name = 'Gate_Arcane_Glow';
    root.add(portalMesh, glowMesh);

    const plugin = new ObjectEffectsPreviewPlugin({ initialEnabled: true });
    plugin.setStructureDefinition(getStructureDefinition('arcane_gate') ?? null);
    plugin.onAssetSet(makeAsset('arcane_gate', root), makeContext());

    expect(portalMesh.material).toBeInstanceOf(THREE.ShaderMaterial);
    expect(glowMesh.material).toBeInstanceOf(THREE.ShaderMaterial);

    plugin.setGateOpen(true);
    plugin.onTick(0.2);
    const portalShader = portalMesh.material as THREE.ShaderMaterial;
    expect(portalShader.uniforms.uTime.value).toBeCloseTo(0.2, 4);
    expect(portalShader.uniforms.uOpenAmount.value).toBeGreaterThan(0);

    // Turning effects off restores original GLB materials losslessly
    plugin.setEnabled(false);
    expect(portalMesh.material).toBe(originalPortalMat);
    expect(glowMesh.material).toBe(originalGlowMat);

    // Turning effects back on re-applies shader materials
    plugin.setEnabled(true);
    expect(portalMesh.material).toBeInstanceOf(THREE.ShaderMaterial);
    expect(glowMesh.material).toBeInstanceOf(THREE.ShaderMaterial);

    plugin.onDispose();
    portalGeo.dispose();
    glowGeo.dispose();
    originalPortalMat.dispose();
    originalGlowMat.dispose();
  });

  it('applies wall lightning shader across multiple Wall_Arcane_Glow meshes on enchanted_wall', () => {
    const root = new THREE.Group();
    const g1 = new THREE.PlaneGeometry(0.64, 0.3);
    const m1 = new THREE.MeshStandardMaterial({ name: 'Enchanted_Rune_Glow' });
    const mesh1 = new THREE.Mesh(g1, m1);
    mesh1.name = 'Wall_Arcane_Glow';

    const g2 = new THREE.PlaneGeometry(0.1, 0.62);
    const m2 = new THREE.MeshStandardMaterial({ name: 'Enchanted_Rune_Glow' });
    const mesh2 = new THREE.Mesh(g2, m2);
    mesh2.name = 'Wall_Arcane_Glow_1';
    root.add(mesh1, mesh2);

    const plugin = new ObjectEffectsPreviewPlugin({ initialEnabled: true });
    plugin.setStructureDefinition(getStructureDefinition('enchanted_wall') ?? null);
    plugin.onAssetSet(makeAsset('enchanted_wall', root), makeContext());

    expect(mesh1.material).toBeInstanceOf(THREE.ShaderMaterial);
    expect(mesh2.material).toBeInstanceOf(THREE.ShaderMaterial);
    plugin.onTick(0.35);
    expect((mesh1.material as THREE.ShaderMaterial).uniforms.uTime.value).toBeCloseTo(
      0.35,
      4
    );

    plugin.setEnabled(false);
    expect(mesh1.material).toBe(m1);
    expect(mesh2.material).toBe(m2);

    plugin.onDispose();
    g1.dispose();
    g2.dispose();
    m1.dispose();
    m2.dispose();
  });

  it('reports Rotating Turret for coastal_watchtower, swivels Turret_Head on tick, and resets rotation when disabled', () => {
    const coastalTower = getStructureDefinition('coastal_watchtower');
    expect(describeStructureEffects(coastalTower)).toEqual(['Rotating Turret']);

    const root = new THREE.Group();
    const turret = new THREE.Group();
    turret.name = 'Turret_Head';
    root.add(turret);

    const plugin = new ObjectEffectsPreviewPlugin({ initialEnabled: true });
    plugin.setStructureDefinition(coastalTower ?? null);
    plugin.onAssetSet(makeAsset('coastal_watchtower', root), makeContext());

    plugin.onTick(0.5);
    expect(turret.rotation.y).toBeCloseTo(0.45, 4);

    plugin.setEnabled(false);
    expect(turret.rotation.y).toBe(0);

    plugin.onDispose();
  });
});
