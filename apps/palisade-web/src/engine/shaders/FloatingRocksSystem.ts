import * as THREE from 'three';
import type { MapFloatingRocksSpec } from '@average.dev/palisade-shared';
import { extractAssetInstancedParts } from '../utils/threeUtils';

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

/**
 * GPU-driven instanced halo of low-poly floating rocks configured declaratively
 * by `MapFloatingRocksSpec`. Orbital drift, bobbing, 3D axis tumbling, and distance
 * shadow darkening all run inside GLSL vertex/fragment shaders (1 draw call per mesh
 * part, zero per-frame CPU matrix math).
 */
export class FloatingRocksSystem {
  readonly group: THREE.Group;
  readonly rockCount: number;

  private readonly timeUniforms: Array<{ value: number }> = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(spec: MapFloatingRocksSpec, loadedAssetScene?: THREE.Object3D | null) {
    this.group = new THREE.Group();
    this.group.name = 'FloatingRocksSystem';
    this.rockCount = Math.max(0, Math.floor(spec.count));

    if (this.rockCount === 0) {
      return;
    }

    const shadowTint = new THREE.Color(spec.distanceShadowTint ?? '#4f6d94');
    const shadowStrength = spec.distanceShadowStrength ?? 0.65;

    let parts: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }> = [];
    if (loadedAssetScene) {
      const extracted = extractAssetInstancedParts(loadedAssetScene);
      parts = extracted.parts;
      this.disposables.push(...extracted.ownedGeometries);
    } else {
      const geo = new THREE.DodecahedronGeometry(0.68, 0);
      geo.scale(1.05, 0.92, 0.95);
      const mat = new THREE.MeshStandardMaterial({
        color: spec.rockColorHex ?? '#8f8576',
        roughness: 0.94,
        metalness: 0.02,
        flatShading: true,
      });
      parts = [{ geometry: geo, material: mat }];
      this.disposables.push(geo, mat);
    }

    const orbitData = new Float32Array(this.rockCount * 4);
    const tumbleData = new Float32Array(this.rockCount * 4);
    const bobData = new Float32Array(this.rockCount * 3);
    const rng = seededRand(4099 + this.rockCount * 17);
    const minR = Math.max(1, spec.minRadius);
    const maxR = Math.max(minR + 0.5, spec.maxRadius);
    const minY = spec.minY;
    const maxY = Math.max(minY + 0.5, spec.maxY);

    for (let i = 0; i < this.rockCount; i += 1) {
      const radiusT = Math.pow(rng(), 0.72);
      const radius = minR + radiusT * (maxR - minR);
      const baseY = minY + rng() * (maxY - minY);
      const angularSpeed = (rng() > 0.25 ? 1 : -1) * (0.028 + (1 - radiusT) * 0.032 + rng() * 0.022);
      const initialAngle = (i / this.rockCount) * Math.PI * 2 + (rng() - 0.5) * 0.35;
      orbitData[i * 4 + 0] = radius;
      orbitData[i * 4 + 1] = baseY;
      orbitData[i * 4 + 2] = angularSpeed;
      orbitData[i * 4 + 3] = initialAngle;

      const ax = rng() * 2 - 1;
      const ay = rng() * 2 - 1;
      const az = rng() * 2 - 1;
      const len = Math.hypot(ax, ay, az) || 1;
      tumbleData[i * 4 + 0] = ax / len;
      tumbleData[i * 4 + 1] = ay / len;
      tumbleData[i * 4 + 2] = az / len;
      tumbleData[i * 4 + 3] = 0.08 + rng() * 0.22;

      bobData[i * 3 + 0] = 0.28 + rng() * 0.45;
      bobData[i * 3 + 1] = 0.42 + rng() * 0.58;
      bobData[i * 3 + 2] = 0.48 + rng() * 0.92;
    }

    const identity = new THREE.Matrix4();
    const orbitAttr = new THREE.InstancedBufferAttribute(orbitData, 4);
    const tumbleAttr = new THREE.InstancedBufferAttribute(tumbleData, 4);
    const bobAttr = new THREE.InstancedBufferAttribute(bobData, 3);

    for (let p = 0; p < parts.length; p += 1) {
      const part = parts[p];
      const geo = part.geometry.clone();
      geo.setAttribute('aOrbit', orbitAttr);
      geo.setAttribute('aTumble', tumbleAttr);
      geo.setAttribute('aBob', bobAttr);
      this.disposables.push(geo);

      const uTime = { value: 0 };
      this.timeUniforms.push(uTime);

      const mat =
        part.material instanceof THREE.MeshStandardMaterial
          ? part.material.clone()
          : new THREE.MeshStandardMaterial({
              color: spec.rockColorHex ?? '#8f8576',
              roughness: 0.94,
              flatShading: true,
            });
      mat.flatShading = true;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = uTime;
        shader.uniforms.uDistanceShadowTint = { value: shadowTint };
        shader.uniforms.uDistanceShadowStrength = { value: shadowStrength };

        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
            attribute vec4 aOrbit;
            attribute vec4 aTumble;
            attribute vec3 aBob;
            uniform float uTime;
            varying float vRockDist;
            vec3 palisadeRotateAxis(vec3 v, vec3 axis, float angle) {
              float s = sin(angle);
              float c = cos(angle);
              return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
            }`
          )
          .replace(
            '#include <beginnormal_vertex>',
            `#include <beginnormal_vertex>
            float _rockTumbleAng = uTime * aTumble.w;
            objectNormal = palisadeRotateAxis(objectNormal, aTumble.xyz, _rockTumbleAng);`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            float _orbitAng = aOrbit.w + uTime * aOrbit.z;
            float _bobY = sin(uTime * aBob.y + aOrbit.w * 1.7) * aBob.x;
            transformed = palisadeRotateAxis(transformed * aBob.z, aTumble.xyz, uTime * aTumble.w);
            vec3 _orbitOffset = vec3(cos(_orbitAng) * aOrbit.x, aOrbit.y + _bobY, sin(_orbitAng) * aOrbit.x);
            transformed += _orbitOffset;
            vRockDist = length(_orbitOffset.xz);`
          );

        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform vec3 uDistanceShadowTint;
            uniform float uDistanceShadowStrength;
            varying float vRockDist;`
          )
          .replace(
            '#include <dithering_fragment>',
            `float _distHaze = smoothstep(15.5, 34.0, vRockDist) * uDistanceShadowStrength;
            gl_FragColor.rgb = mix(gl_FragColor.rgb, uDistanceShadowTint, clamp(_distHaze, 0.0, 0.85));
            #include <dithering_fragment>`
          );
      };
      mat.customProgramCacheKey = () => 'palisade_floating_rocks_v1';
      this.disposables.push(mat);

      const inst = new THREE.InstancedMesh(geo, mat, this.rockCount);
      inst.name = `FloatingRocksBatch_${p}`;
      inst.frustumCulled = false;
      inst.castShadow = false;
      inst.receiveShadow = true;
      for (let i = 0; i < this.rockCount; i += 1) {
        inst.setMatrixAt(i, identity);
      }
      inst.instanceMatrix.needsUpdate = true;
      this.group.add(inst);
      this.disposables.push(inst);
    }
  }

  update(dtSeconds: number): void {
    if (dtSeconds <= 0 || !Number.isFinite(dtSeconds)) {
      return;
    }
    for (let i = 0; i < this.timeUniforms.length; i += 1) {
      this.timeUniforms[i].value += dtSeconds;
    }
  }

  dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
    this.timeUniforms.length = 0;
  }
}
