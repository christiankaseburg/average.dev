/**
 * staging -> production -> public optimization pipeline for Palisade 3D assets.
 *
 *   yarn assets:palisade
 *   yarn nx optimize-assets palisade-web
 *
 * Reads exported .glb files from apps/palisade-web/assets/staging, validates rigs,
 * required animation clips, required socket nodes, and size budgets, applies dedup/prune/
 * resample/WebP/Meshopt compression, writes production .glb + manifest.json, and mirrors
 * production into apps/palisade-web/public/assets/models for Vite to serve.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import {
  dedup,
  prune,
  reorder,
  resample,
  textureCompress,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');
const CONFIG_PATH = path.resolve(__dirname, '../assets-src/pipeline.config.json');

const TRIANGLES_MODE = 4;

function mulMat4(a, b) {
  const out = new Array(16).fill(0);
  for (let col = 0; col < 4; col += 1) {
    for (let row = 0; row < 4; row += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) {
        sum += a[k * 4 + row] * b[col * 4 + k];
      }
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

function invertMat4(m) {
  const inv = new Array(16);
  inv[0] = m[5] * m[10] * m[15] - m[5] * m[11] * m[14] - m[9] * m[6] * m[15] + m[9] * m[7] * m[14] + m[13] * m[6] * m[11] - m[13] * m[7] * m[10];
  inv[4] = -m[4] * m[10] * m[15] + m[4] * m[11] * m[14] + m[8] * m[6] * m[15] - m[8] * m[7] * m[14] - m[12] * m[6] * m[11] + m[12] * m[7] * m[10];
  inv[8] = m[4] * m[9] * m[15] - m[4] * m[11] * m[13] - m[8] * m[5] * m[15] + m[8] * m[7] * m[13] + m[12] * m[5] * m[11] - m[12] * m[7] * m[9];
  inv[12] = -m[4] * m[9] * m[14] + m[4] * m[10] * m[13] + m[8] * m[5] * m[14] - m[8] * m[6] * m[13] - m[12] * m[5] * m[10] + m[12] * m[6] * m[9];
  inv[1] = -m[1] * m[10] * m[15] + m[1] * m[11] * m[14] + m[9] * m[2] * m[15] - m[9] * m[3] * m[14] - m[13] * m[2] * m[11] + m[13] * m[3] * m[10];
  inv[5] = m[0] * m[10] * m[15] - m[0] * m[11] * m[14] - m[8] * m[2] * m[15] + m[8] * m[3] * m[14] + m[12] * m[2] * m[11] - m[12] * m[3] * m[10];
  inv[9] = -m[0] * m[9] * m[15] + m[0] * m[11] * m[13] + m[8] * m[1] * m[15] - m[8] * m[3] * m[13] - m[12] * m[1] * m[11] + m[12] * m[3] * m[9];
  inv[13] = m[0] * m[9] * m[14] - m[0] * m[10] * m[13] - m[8] * m[1] * m[14] + m[8] * m[2] * m[13] + m[12] * m[1] * m[10] - m[12] * m[2] * m[9];
  inv[2] = m[1] * m[6] * m[15] - m[1] * m[7] * m[14] - m[5] * m[2] * m[15] + m[5] * m[3] * m[14] + m[13] * m[2] * m[7] - m[13] * m[3] * m[6];
  inv[6] = -m[0] * m[6] * m[15] + m[0] * m[7] * m[14] + m[4] * m[2] * m[15] - m[4] * m[3] * m[14] - m[12] * m[2] * m[7] + m[12] * m[3] * m[6];
  inv[10] = m[0] * m[5] * m[15] - m[0] * m[7] * m[13] - m[4] * m[1] * m[15] + m[4] * m[3] * m[13] + m[12] * m[1] * m[7] - m[12] * m[3] * m[5];
  inv[14] = -m[0] * m[5] * m[14] + m[0] * m[6] * m[13] + m[4] * m[1] * m[14] - m[4] * m[2] * m[13] - m[12] * m[1] * m[6] + m[12] * m[2] * m[5];
  inv[3] = -m[1] * m[6] * m[11] + m[1] * m[7] * m[10] + m[5] * m[2] * m[11] - m[5] * m[3] * m[10] - m[9] * m[2] * m[7] + m[9] * m[3] * m[6];
  inv[7] = m[0] * m[6] * m[11] - m[0] * m[7] * m[10] - m[4] * m[2] * m[11] + m[4] * m[3] * m[10] + m[8] * m[2] * m[7] - m[8] * m[3] * m[6];
  inv[11] = -m[0] * m[5] * m[11] + m[0] * m[7] * m[9] + m[4] * m[1] * m[11] - m[4] * m[3] * m[9] - m[8] * m[1] * m[7] + m[8] * m[3] * m[5];
  inv[15] = m[0] * m[5] * m[10] - m[0] * m[6] * m[9] - m[4] * m[1] * m[10] + m[4] * m[2] * m[9] + m[8] * m[1] * m[6] - m[8] * m[2] * m[5];
  const det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];
  if (Math.abs(det) < 1e-12) {
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  }
  const invDet = 1 / det;
  return inv.map((v) => v * invDet);
}

function normalMatrix3FromMat4(m) {
  const a00 = m[0], a01 = m[4], a02 = m[8];
  const a10 = m[1], a11 = m[5], a12 = m[9];
  const a20 = m[2], a21 = m[6], a22 = m[10];
  const c00 = a11 * a22 - a12 * a21;
  const c01 = -(a10 * a22 - a12 * a20);
  const c02 = a10 * a21 - a11 * a20;
  const c10 = -(a01 * a22 - a02 * a21);
  const c11 = a00 * a22 - a02 * a20;
  const c12 = -(a00 * a21 - a01 * a20);
  const c20 = a01 * a12 - a02 * a11;
  const c21 = -(a00 * a12 - a02 * a10);
  const c22 = a00 * a11 - a01 * a10;
  const det = a00 * c00 + a01 * c01 + a02 * c02;
  if (Math.abs(det) < 1e-12) {
    return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  }
  const s = 1 / det;
  return [c00 * s, c01 * s, c02 * s, c10 * s, c11 * s, c12 * s, c20 * s, c21 * s, c22 * s];
}

function isMergeableUntexturedMaterial(mat) {
  if (!mat) {
    return false;
  }
  if (
    mat.getBaseColorTexture() ||
    mat.getNormalTexture() ||
    mat.getMetallicRoughnessTexture() ||
    mat.getEmissiveTexture() ||
    mat.getOcclusionTexture()
  ) {
    return false;
  }
  const em = mat.getEmissiveFactor();
  if (em[0] > 0.01 || em[1] > 0.01 || em[2] > 0.01) {
    return false;
  }
  return mat.getAlphaMode() === 'OPAQUE';
}

function computeFlatNormal(p0, p1, p2) {
  const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2];
  const bx = p2[0] - p0[0], by = p2[1] - p0[1], bz = p2[2] - p0[2];
  const nx = ay * bz - az * by;
  const ny = az * bx - ax * bz;
  const nz = ax * by - ay * bx;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

function mergePrimitiveList(document, prims, baseName) {
  const buffer = document.getRoot().listBuffers()[0] ?? document.createBuffer();
  const hasSkin = prims.some(
    (p) => p.getAttribute('JOINTS_0') && p.getAttribute('WEIGHTS_0')
  );
  const positions = [];
  const normals = [];
  const colors = [];
  const joints = [];
  const weights = [];

  let totalWeight = 0;
  let roughnessSum = 0;
  let metallicSum = 0;
  let doubleSided = false;

  const p0 = [0, 0, 0];
  const p1 = [0, 0, 0];
  const p2 = [0, 0, 0];
  const nScratch = [0, 0, 0];
  const cScratch = [1, 1, 1, 1];
  const jScratch = [0, 0, 0, 0];
  const wScratch = [1, 0, 0, 0];

  for (const prim of prims) {
    const mat = prim.getMaterial();
    const baseColor = mat ? mat.getBaseColorFactor() : [1, 1, 1, 1];
    const roughness = mat ? mat.getRoughnessFactor() : 0.85;
    const metallic = mat ? mat.getMetallicFactor() : 0;
    if (mat?.getDoubleSided()) {
      doubleSided = true;
    }

    const posAcc = prim.getAttribute('POSITION');
    const normAcc = prim.getAttribute('NORMAL');
    const colAcc = prim.getAttribute('COLOR_0');
    const jAcc = prim.getAttribute('JOINTS_0');
    const wAcc = prim.getAttribute('WEIGHTS_0');
    const idxAcc = prim.getIndices();
    const vertCount = idxAcc ? idxAcc.getCount() : posAcc.getCount();
    const triCount = vertCount / 3;

    totalWeight += triCount;
    roughnessSum += roughness * triCount;
    metallicSum += metallic * triCount;

    for (let i = 0; i + 2 < vertCount; i += 3) {
      const i0 = idxAcc ? idxAcc.getScalar(i) : i;
      const i1 = idxAcc ? idxAcc.getScalar(i + 1) : i + 1;
      const i2 = idxAcc ? idxAcc.getScalar(i + 2) : i + 2;
      posAcc.getElement(i0, p0);
      posAcc.getElement(i1, p1);
      posAcc.getElement(i2, p2);
      const flatN = normAcc ? null : computeFlatNormal(p0, p1, p2);

      const verts = [i0, i1, i2];
      const pts = [p0, p1, p2];
      for (let k = 0; k < 3; k += 1) {
        const vi = verts[k];
        positions.push(pts[k][0], pts[k][1], pts[k][2]);
        if (normAcc) {
          normAcc.getElement(vi, nScratch);
          normals.push(nScratch[0], nScratch[1], nScratch[2]);
        } else {
          normals.push(flatN[0], flatN[1], flatN[2]);
        }

        if (colAcc) {
          cScratch[0] = 1; cScratch[1] = 1; cScratch[2] = 1; cScratch[3] = 1;
          colAcc.getElement(vi, cScratch);
          colors.push(
            Math.round(Math.max(0, Math.min(1, cScratch[0] * baseColor[0])) * 65535),
            Math.round(Math.max(0, Math.min(1, cScratch[1] * baseColor[1])) * 65535),
            Math.round(Math.max(0, Math.min(1, cScratch[2] * baseColor[2])) * 65535),
            Math.round(Math.max(0, Math.min(1, cScratch[3] * baseColor[3])) * 65535)
          );
        } else {
          colors.push(
            Math.round(Math.max(0, Math.min(1, baseColor[0])) * 65535),
            Math.round(Math.max(0, Math.min(1, baseColor[1])) * 65535),
            Math.round(Math.max(0, Math.min(1, baseColor[2])) * 65535),
            Math.round(Math.max(0, Math.min(1, baseColor[3])) * 65535)
          );
        }

        if (hasSkin) {
          if (jAcc && wAcc) {
            jAcc.getElement(vi, jScratch);
            wAcc.getElement(vi, wScratch);
            joints.push(jScratch[0], jScratch[1], jScratch[2], jScratch[3]);
            weights.push(wScratch[0], wScratch[1], wScratch[2], wScratch[3]);
          } else {
            joints.push(0, 0, 0, 0);
            weights.push(1, 0, 0, 0);
          }
        }
      }
    }
  }

  const avgRoughness = totalWeight > 0 ? roughnessSum / totalWeight : 0.85;
  const avgMetallic = totalWeight > 0 ? metallicSum / totalWeight : 0;

  const mergedMat = document
    .createMaterial(`${baseName}_MergedVC`)
    .setBaseColorFactor([1, 1, 1, 1])
    .setRoughnessFactor(avgRoughness)
    .setMetallicFactor(avgMetallic)
    .setDoubleSided(doubleSided);

  const posAccessor = document.createAccessor().setBuffer(buffer).setType('VEC3').setArray(new Float32Array(positions));
  const normAccessor = document.createAccessor().setBuffer(buffer).setType('VEC3').setArray(new Float32Array(normals));
  const colAccessor = document
    .createAccessor()
    .setBuffer(buffer)
    .setType('VEC4')
    .setNormalized(true)
    .setArray(new Uint16Array(colors));

  const mergedPrim = document
    .createPrimitive()
    .setMode(TRIANGLES_MODE)
    .setMaterial(mergedMat)
    .setAttribute('POSITION', posAccessor)
    .setAttribute('NORMAL', normAccessor)
    .setAttribute('COLOR_0', colAccessor);

  if (hasSkin) {
    const jAccessor = document.createAccessor().setBuffer(buffer).setType('VEC4').setArray(new Uint16Array(joints));
    const wAccessor = document.createAccessor().setBuffer(buffer).setType('VEC4').setArray(new Float32Array(weights));
    mergedPrim.setAttribute('JOINTS_0', jAccessor);
    mergedPrim.setAttribute('WEIGHTS_0', wAccessor);
  }

  return mergedPrim;
}

function mergeUntexturedPrimitives(document) {
  for (const mesh of document.getRoot().listMeshes()) {
    const prims = mesh.listPrimitives();
    const mergeable = prims.filter(
      (p) =>
        p.getMode() === TRIANGLES_MODE &&
        Boolean(p.getAttribute('POSITION')) &&
        isMergeableUntexturedMaterial(p.getMaterial())
    );
    if (mergeable.length < 2) {
      continue;
    }
    const mergedPrim = mergePrimitiveList(document, mergeable, mesh.getName() || 'Mesh');
    for (const oldPrim of mergeable) {
      mesh.removePrimitive(oldPrim);
      oldPrim.dispose();
    }
    mesh.addPrimitive(mergedPrim);
  }
}

function mergeSkinnedRigPrimitives(document) {
  const root = document.getRoot();
  const skin = root.listSkins()[0];
  if (!skin) {
    return;
  }

  // Strip normal maps from materials so the entire rig can merge into 1 vertex-colored primitive
  for (const mat of root.listMaterials()) {
    if (mat.getNormalTexture()) {
      mat.setNormalTexture(null);
    }
  }

  const joints = skin.listJoints();
  const jointIndexByNode = new Map(joints.map((j, idx) => [j, idx]));
  const ibmAcc = skin.getInverseBindMatrices();
  const ibmArray = ibmAcc ? ibmAcc.getArray() : null;

  const meshNodes = root.listNodes().filter((n) => Boolean(n.getMesh()));
  const skinnedNodes = meshNodes.filter((n) => n.getSkin() === skin);
  const rigidNodes = meshNodes.filter((n) => !n.getSkin());
  if (skinnedNodes.length === 0) {
    return;
  }

  const primaryNode = skinnedNodes[0];
  const primaryMesh = primaryNode.getMesh();
  const buffer = root.listBuffers()[0] ?? document.createBuffer();
  const collected = [];

  for (const sNode of skinnedNodes) {
    const mesh = sNode.getMesh();
    for (const prim of mesh.listPrimitives()) {
      collected.push(prim);
    }
  }

  for (const rNode of rigidNodes) {
    let ancestor = rNode.getParentNode();
    let jointNode = null;
    let jointIndex = -1;
    while (ancestor) {
      const idx = jointIndexByNode.get(ancestor);
      if (idx !== undefined) {
        jointNode = ancestor;
        jointIndex = idx;
        break;
      }
      ancestor = ancestor.getParentNode();
    }
    if (!jointNode || jointIndex < 0) {
      continue;
    }

    const ibm = ibmArray
      ? Array.from(ibmArray.slice(jointIndex * 16, jointIndex * 16 + 16))
      : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const bindTransform = mulMat4(
      invertMat4(ibm),
      mulMat4(invertMat4(jointNode.getWorldMatrix()), rNode.getWorldMatrix())
    );
    const nMat = normalMatrix3FromMat4(bindTransform);

    const mesh = rNode.getMesh();
    for (const prim of mesh.listPrimitives()) {
      const posAcc = prim.getAttribute('POSITION');
      if (!posAcc) {
        continue;
      }
      const count = posAcc.getCount();
      const newPos = new Float32Array(count * 3);
      const v = [0, 0, 0];
      for (let i = 0; i < count; i += 1) {
        posAcc.getElement(i, v);
        const x = v[0], y = v[1], z = v[2];
        newPos[i * 3] = bindTransform[0] * x + bindTransform[4] * y + bindTransform[8] * z + bindTransform[12];
        newPos[i * 3 + 1] = bindTransform[1] * x + bindTransform[5] * y + bindTransform[9] * z + bindTransform[13];
        newPos[i * 3 + 2] = bindTransform[2] * x + bindTransform[6] * y + bindTransform[10] * z + bindTransform[14];
      }
      prim.setAttribute('POSITION', document.createAccessor().setBuffer(buffer).setType('VEC3').setArray(newPos));

      const normAcc = prim.getAttribute('NORMAL');
      if (normAcc) {
        const newNorm = new Float32Array(count * 3);
        for (let i = 0; i < count; i += 1) {
          normAcc.getElement(i, v);
          const x = v[0], y = v[1], z = v[2];
          const nx = nMat[0] * x + nMat[3] * y + nMat[6] * z;
          const ny = nMat[1] * x + nMat[4] * y + nMat[7] * z;
          const nz = nMat[2] * x + nMat[5] * y + nMat[8] * z;
          const len = Math.hypot(nx, ny, nz) || 1;
          newNorm[i * 3] = nx / len;
          newNorm[i * 3 + 1] = ny / len;
          newNorm[i * 3 + 2] = nz / len;
        }
        prim.setAttribute('NORMAL', document.createAccessor().setBuffer(buffer).setType('VEC3').setArray(newNorm));
      }

      const jArr = new Uint16Array(count * 4);
      const wArr = new Float32Array(count * 4);
      for (let i = 0; i < count; i += 1) {
        jArr[i * 4] = jointIndex;
        wArr[i * 4] = 1;
      }
      prim.setAttribute('JOINTS_0', document.createAccessor().setBuffer(buffer).setType('VEC4').setArray(jArr));
      prim.setAttribute('WEIGHTS_0', document.createAccessor().setBuffer(buffer).setType('VEC4').setArray(wArr));
      collected.push(prim);
    }
  }

  const mergedPrim = mergePrimitiveList(document, collected, primaryNode.getName() || 'Archer');
  for (const oldPrim of [...primaryMesh.listPrimitives()]) {
    primaryMesh.removePrimitive(oldPrim);
    oldPrim.dispose();
  }
  primaryMesh.addPrimitive(mergedPrim);

  for (const node of [...skinnedNodes.slice(1), ...rigidNodes]) {
    node.setMesh(null);
    node.setSkin(null);
    if (node.listChildren().length === 0) {
      node.dispose();
    }
  }
}

const kb = (bytes) => `${(bytes / 1000).toFixed(1)} KB`;
const round3 = (n) => Math.round(n * 1000) / 1000;

function transformPoint(pt, m) {
  return [
    m[0] * pt[0] + m[4] * pt[1] + m[8] * pt[2] + m[12],
    m[1] * pt[0] + m[5] * pt[1] + m[9] * pt[2] + m[13],
    m[2] * pt[0] + m[6] * pt[1] + m[10] * pt[2] + m[14],
  ];
}

function measureDocumentBounds(document) {
  const root = document.getRoot();
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const scratch = [0, 0, 0];
  let found = false;

  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) {
      continue;
    }
    const worldMatrix = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) {
        continue;
      }
      const count = pos.getCount();
      for (let i = 0; i < count; i += 1) {
        pos.getElement(i, scratch);
        const worldPt = transformPoint(scratch, worldMatrix);
        found = true;
        for (let axis = 0; axis < 3; axis += 1) {
          if (worldPt[axis] < min[axis]) min[axis] = worldPt[axis];
          if (worldPt[axis] > max[axis]) max[axis] = worldPt[axis];
        }
      }
    }
  }

  if (!found) {
    return null;
  }

  return {
    width: round3(max[0] - min[0]),
    height: round3(max[1] - min[1]),
    depth: round3(max[2] - min[2]),
    min: [round3(min[0]), round3(min[1]), round3(min[2])],
    max: [round3(max[0]), round3(max[1]), round3(max[2])],
  };
}

function validateBoundsCheck(key, bounds, check) {
  if (!check) {
    return;
  }
  if (!bounds) {
    throw new Error(`${key}: boundsCheck configured but model has no mesh bounds`);
  }
  const assertRange = (label, value, range) => {
    if (!Array.isArray(range) || range.length !== 2) {
      return;
    }
    if (value < range[0] || value > range[1]) {
      throw new Error(
        `${key}: ${label} ${value.toFixed(3)}m outside expected range [${range[0]}, ${range[1]}]m`
      );
    }
  };
  assertRange('height', bounds.height, check.heightRange);
  assertRange('width', bounds.width, check.widthRange);
  assertRange('depth', bounds.depth, check.depthRange);
  if (typeof check.maxWidth === 'number' && bounds.width > check.maxWidth) {
    throw new Error(
      `${key}: width ${bounds.width.toFixed(3)}m exceeds maxWidth ${check.maxWidth}m`
    );
  }
  if (typeof check.maxDepth === 'number' && bounds.depth > check.maxDepth) {
    throw new Error(
      `${key}: depth ${bounds.depth.toFixed(3)}m exceeds maxDepth ${check.maxDepth}m`
    );
  }
}

async function ensureDir(filePath) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
}

async function exists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function copyDir(from, to) {
  await fs.rm(to, { recursive: true, force: true });
  await fs.mkdir(to, { recursive: true });
  await fs.cp(from, to, { recursive: true });
}

async function optimizeModel(io, entry, defaults, stagingRoot, productionRoot) {
  const input = path.join(stagingRoot, entry.file);
  const output = path.join(productionRoot, entry.out);
  const document = await io.read(input);
  const root = document.getRoot();

  const animations = root.listAnimations().map((anim) => anim.getName());
  const animationSet = new Set(animations);

  if (entry.skinned && root.listSkins().length < 1) {
    throw new Error(`${entry.key}: expected at least one skin, found 0`);
  }

  if (Array.isArray(entry.requiredClips) && entry.requiredClips.length > 0) {
    const missingClips = entry.requiredClips.filter((clip) => !animationSet.has(clip));
    if (missingClips.length > 0) {
      throw new Error(`${entry.key}: missing animation clips: ${missingClips.join(', ')}`);
    }
  }

  if (Array.isArray(entry.requiredNodes) && entry.requiredNodes.length > 0) {
    const nodeNames = new Set(root.listNodes().map((node) => node.getName()));
    const missingNodes = entry.requiredNodes.filter((name) => !nodeNames.has(name));
    if (missingNodes.length > 0) {
      throw new Error(`${entry.key}: missing required nodes: ${missingNodes.join(', ')}`);
    }
  }

  if (entry.mergeSkinnedRigPrimitives) {
    mergeSkinnedRigPrimitives(document);
  } else if (entry.mergePrimitives) {
    mergeUntexturedPrimitives(document);
  }

  const transforms = [
    dedup(),
    // Preserve leaf nodes such as HandSocket.R attachment empties.
    prune({ keepLeaves: true }),
    resample({ tolerance: entry.resampleTolerance ?? defaults.resampleTolerance ?? 0.001 }),
  ];

  if (root.listTextures().length > 0) {
    const maxSize = entry.maxTextureSize ?? defaults.maxTextureSize ?? 1024;
    const quality = entry.webpQuality ?? defaults.webpQuality ?? 86;
    transforms.push(
      textureCompress({
        encoder: sharp,
        targetFormat: 'webp',
        resize: [maxSize, maxSize],
        quality,
      })
    );
  }

  transforms.push(reorder({ encoder: MeshoptEncoder }));
  await document.transform(...transforms);

  const bounds = measureDocumentBounds(document);
  validateBoundsCheck(entry.key, bounds, entry.boundsCheck);

  document
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });

  await ensureDir(output);
  await io.write(output, document);

  const bytes = (await fs.stat(output)).size;
  if (entry.budgetKb && bytes > entry.budgetKb * 1000) {
    throw new Error(`${entry.key}: ${kb(bytes)} exceeds budget of ${entry.budgetKb} KB`);
  }

  return { bytes, animations, bounds };
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const defaults = config.defaults ?? {};
  const stagingRoot = path.resolve(REPO_ROOT, config.stagingDir);
  const productionRoot = path.resolve(REPO_ROOT, config.productionDir);
  const publicRoot = path.resolve(REPO_ROOT, config.publicDir);

  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'meshopt.decoder': MeshoptDecoder,
      'meshopt.encoder': MeshoptEncoder,
    });

  await fs.rm(productionRoot, { recursive: true, force: true });
  const manifest = { version: 1, assets: {} };
  const failures = [];
  let totalBytes = 0;

  for (const entry of config.models ?? []) {
    const input = path.join(stagingRoot, entry.file);
    if (!(await exists(input))) {
      failures.push(`${entry.key}: staging file not found (${entry.file})`);
      continue;
    }

    try {
      const { bytes, animations, bounds } = await optimizeModel(
        io,
        entry,
        defaults,
        stagingRoot,
        productionRoot
      );
      manifest.assets[entry.key] = {
        key: entry.key,
        category: entry.category,
        file: entry.out,
        bytes,
        animations,
        ...(bounds ? { bounds } : {}),
      };
      totalBytes += bytes;
      const boundsLabel = bounds
        ? `  ${bounds.width.toFixed(2)}×${bounds.height.toFixed(2)}×${bounds.depth.toFixed(2)}m`
        : '';
      const clipLabel = animations.length > 0 ? `  (${animations.length} clips: ${animations.join(', ')})` : '';
      console.log(`✔ ${entry.key.padEnd(24)} ${kb(bytes).padStart(10)}${boundsLabel}${clipLabel}`);
    } catch (error) {
      failures.push(error instanceof Error ? error.message : String(error));
    }
  }

  if (failures.length > 0) {
    console.error('\nPalisade asset pipeline failed:');
    for (const failure of failures) {
      console.error(`  ✘ ${failure}`);
    }
    process.exit(1);
  }

  const manifestPath = path.join(productionRoot, 'manifest.json');
  await ensureDir(manifestPath);
  await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  await copyDir(productionRoot, publicRoot);
  console.log(
    `\nWrote ${Object.keys(manifest.assets).length} asset(s) (${kb(totalBytes)}) to production and public.`
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
