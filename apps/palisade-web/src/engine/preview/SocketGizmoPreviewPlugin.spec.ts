import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { CharacterSocketDefinition } from '@average.dev/palisade-shared';
import type { InstantiatedModelAsset } from '../../assets/AssetTypes';
import type { ModelPreviewContext } from './ModelPreviewEngine';
import { SocketGizmoPreviewPlugin } from './SocketGizmoPreviewPlugin';

const SOCKETS: readonly CharacterSocketDefinition[] = [
  {
    name: 'HairSocket',
    label: 'Hair',
    parentBone: 'mixamorig:Head',
    attachmentMode: 'socket',
    supportedGear: ['hair'],
    gizmoColor: '#F6E05E',
  },
  {
    name: 'HandSocket.R',
    label: 'Main Hand',
    parentBone: 'mixamorig:RightHand',
    attachmentMode: 'socket',
    supportedGear: ['sword'],
    gizmoColor: '#FC8181',
  },
];

function createContext(instance: InstantiatedModelAsset): ModelPreviewContext {
  return {
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(),
    renderer: {} as THREE.WebGLRenderer,
    primaryGroup: new THREE.Group(),
    getActiveInstance: () => instance,
    getPrimaryBounds: () => null,
    getAnimationController: () => null,
  };
}

describe('SocketGizmoPreviewPlugin', () => {
  it('attaches gizmos to found sockets, reports missing sockets and scale, toggles visibility, and disposes cleanly', () => {
    const root = new THREE.Group();
    const hairSocket = new THREE.Object3D();
    hairSocket.name = 'HairSocket';
    root.add(hairSocket);

    const instance: InstantiatedModelAsset = {
      key: 'character_base',
      category: 'character',
      root,
      clips: [],
      clipNames: [],
      boundingBox: new THREE.Box3(),
      dispose: () => undefined,
    };

    const plugin = new SocketGizmoPreviewPlugin(SOCKETS, false);
    plugin.onAttach(createContext(instance));

    const report = plugin.getReport();
    expect(report).toHaveLength(2);
    expect(report[0]).toMatchObject({ name: 'HairSocket', found: true, scaleOk: true });
    expect(report[1]).toMatchObject({ name: 'HandSocket.R', found: false, scaleOk: false });

    const gizmo = hairSocket.getObjectByName('SocketGizmo_HairSocket');
    expect(gizmo).toBeDefined();
    expect(gizmo?.visible).toBe(false);

    plugin.setVisible(true);
    expect(plugin.isVisible()).toBe(true);
    expect(gizmo?.visible).toBe(true);

    plugin.onDispose();
    expect(hairSocket.getObjectByName('SocketGizmo_HairSocket')).toBeUndefined();
    expect(plugin.getReport()).toEqual([]);
  });

  it('resolves GLTFLoader-sanitized dotted socket names like HandSocketR', () => {
    const root = new THREE.Group();
    const handSocketR = new THREE.Object3D();
    handSocketR.name = 'HandSocketR';
    root.add(handSocketR);

    const instance: InstantiatedModelAsset = {
      key: 'character_base',
      category: 'character',
      root,
      clips: [],
      clipNames: [],
      boundingBox: new THREE.Box3(),
      dispose: () => undefined,
    };

    const plugin = new SocketGizmoPreviewPlugin(SOCKETS, true);
    plugin.onAttach(createContext(instance));

    const report = plugin.getReport();
    expect(report[1]).toMatchObject({ name: 'HandSocket.R', found: true, scaleOk: true });
    expect(handSocketR.getObjectByName('SocketGizmo_HandSocket.R')).toBeDefined();
    plugin.onDispose();
  });
});
