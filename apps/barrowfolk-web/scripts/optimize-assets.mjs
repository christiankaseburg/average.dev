import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import {
  dedup,
  prune,
  quantize,
  reorder,
  resample,
  textureCompress,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../..');
const CONFIG_PATH = path.resolve(
  REPO_ROOT,
  'apps/barrowfolk-web/assets-src/pipeline.config.json'
);

const REQUIRED_CHARACTER_MESHES = [
  'Base Character',
  'Hair',
  'Body Armor',
  'Legs Armor',
  'Quiver',
  'Shirt',
  'Pants',
  'Shoes',
  'Belt',
  'Sword',
  'Bow',
  'default_arrow',
  'Hatchet',
  'Pickaxe',
];

function normalizeQuat(q) {
  const len = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / len, q[1] / len, q[2] / len, q[3] / len];
}

const EXPECTED_BOW_DRAW_HAND_L_QUAT = normalizeQuat([0.093, -0.345, 0.01, 0.934]);

function formatBytes(bytes) {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`;
  if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(1)} KB`;
  return `${bytes} B`;
}

function getBufferForDoc(doc) {
  return doc.getRoot().listBuffers()[0] ?? doc.createBuffer('buffer');
}

function copyAccessor(targetDoc, sourceAccessor, accessorCache) {
  const cached = accessorCache.get(sourceAccessor);
  if (cached) return cached;

  const sourceArray = sourceAccessor.getArray();
  const clonedArray = sourceArray ? sourceArray.slice() : null;

  const targetAccessor = targetDoc
    .createAccessor(sourceAccessor.getName())
    .setBuffer(getBufferForDoc(targetDoc))
    .setType(sourceAccessor.getType())
    .setNormalized(sourceAccessor.getNormalized());

  if (clonedArray) {
    targetAccessor.setArray(clonedArray);
  }

  accessorCache.set(sourceAccessor, targetAccessor);
  return targetAccessor;
}

function copyTextureInfo(sourceInfo, targetInfo) {
  if (!sourceInfo || !targetInfo) return;
  targetInfo.setTexCoord(sourceInfo.getTexCoord());
  targetInfo.setWrapS(sourceInfo.getWrapS());
  targetInfo.setWrapT(sourceInfo.getWrapT());
  const magFilter = sourceInfo.getMagFilter();
  if (magFilter !== null) targetInfo.setMagFilter(magFilter);
  const minFilter = sourceInfo.getMinFilter();
  if (minFilter !== null) targetInfo.setMinFilter(minFilter);
}

function copyTexture(targetDoc, sourceTexture, textureCache) {
  const cached = textureCache.get(sourceTexture);
  if (cached) return cached;

  const image = sourceTexture.getImage();
  const targetTexture = targetDoc
    .createTexture(sourceTexture.getName())
    .setMimeType(sourceTexture.getMimeType());

  if (image) {
    targetTexture.setImage(image.slice());
  }

  textureCache.set(sourceTexture, targetTexture);
  return targetTexture;
}

function copyMaterial(targetDoc, sourceMaterial, textureCache, materialCache) {
  const cached = materialCache.get(sourceMaterial);
  if (cached) return cached;

  const targetMaterial = targetDoc
    .createMaterial(sourceMaterial.getName())
    .setAlphaMode(sourceMaterial.getAlphaMode())
    .setAlphaCutoff(sourceMaterial.getAlphaCutoff())
    .setDoubleSided(sourceMaterial.getDoubleSided())
    .setBaseColorFactor(sourceMaterial.getBaseColorFactor())
    .setEmissiveFactor(sourceMaterial.getEmissiveFactor())
    .setMetallicFactor(sourceMaterial.getMetallicFactor())
    .setRoughnessFactor(sourceMaterial.getRoughnessFactor())
    .setNormalScale(sourceMaterial.getNormalScale())
    .setOcclusionStrength(sourceMaterial.getOcclusionStrength());

  const baseColorTex = sourceMaterial.getBaseColorTexture();
  if (baseColorTex) {
    targetMaterial.setBaseColorTexture(
      copyTexture(targetDoc, baseColorTex, textureCache)
    );
    copyTextureInfo(
      sourceMaterial.getBaseColorTextureInfo(),
      targetMaterial.getBaseColorTextureInfo()
    );
  }

  const mrTex = sourceMaterial.getMetallicRoughnessTexture();
  if (mrTex) {
    targetMaterial.setMetallicRoughnessTexture(
      copyTexture(targetDoc, mrTex, textureCache)
    );
    copyTextureInfo(
      sourceMaterial.getMetallicRoughnessTextureInfo(),
      targetMaterial.getMetallicRoughnessTextureInfo()
    );
  }

  const normalTex = sourceMaterial.getNormalTexture();
  if (normalTex) {
    targetMaterial.setNormalTexture(
      copyTexture(targetDoc, normalTex, textureCache)
    );
    copyTextureInfo(
      sourceMaterial.getNormalTextureInfo(),
      targetMaterial.getNormalTextureInfo()
    );
  }

  const occTex = sourceMaterial.getOcclusionTexture();
  if (occTex) {
    targetMaterial.setOcclusionTexture(
      copyTexture(targetDoc, occTex, textureCache)
    );
    copyTextureInfo(
      sourceMaterial.getOcclusionTextureInfo(),
      targetMaterial.getOcclusionTextureInfo()
    );
  }

  const emissiveTex = sourceMaterial.getEmissiveTexture();
  if (emissiveTex) {
    targetMaterial.setEmissiveTexture(
      copyTexture(targetDoc, emissiveTex, textureCache)
    );
    copyTextureInfo(
      sourceMaterial.getEmissiveTextureInfo(),
      targetMaterial.getEmissiveTextureInfo()
    );
  }

  materialCache.set(sourceMaterial, targetMaterial);
  return targetMaterial;
}

function copyMesh(
  targetDoc,
  sourceMesh,
  textureCache,
  materialCache,
  accessorCache
) {
  const targetMesh = targetDoc.createMesh(sourceMesh.getName());
  targetMesh.setWeights(sourceMesh.getWeights());

  for (const srcPrim of sourceMesh.listPrimitives()) {
    const dstPrim = targetDoc
      .createPrimitive()
      .setMode(srcPrim.getMode());

    const srcIndices = srcPrim.getIndices();
    if (srcIndices) {
      dstPrim.setIndices(copyAccessor(targetDoc, srcIndices, accessorCache));
    }

    for (const semantic of srcPrim.listSemantics()) {
      const srcAttr = srcPrim.getAttribute(semantic);
      if (srcAttr) {
        dstPrim.setAttribute(
          semantic,
          copyAccessor(targetDoc, srcAttr, accessorCache)
        );
      }
    }

    const srcMat = srcPrim.getMaterial();
    if (srcMat) {
      dstPrim.setMaterial(
        copyMaterial(targetDoc, srcMat, textureCache, materialCache)
      );
    }

    for (const srcTarget of srcPrim.listTargets()) {
      const dstTarget = targetDoc.createPrimitiveTarget(srcTarget.getName());
      for (const semantic of srcTarget.listSemantics()) {
        const srcAttr = srcTarget.getAttribute(semantic);
        if (srcAttr) {
          dstTarget.setAttribute(
            semantic,
            copyAccessor(targetDoc, srcAttr, accessorCache)
          );
        }
      }
      dstPrim.addTarget(dstTarget);
    }

    targetMesh.addPrimitive(dstPrim);
  }

  return targetMesh;
}

function createMatchedSkin(
  targetDoc,
  sourceSkin,
  targetBoneByName,
  accessorCache,
  label
) {
  const targetSkin = targetDoc.createSkin(sourceSkin.getName() || label);

  const srcIBM = sourceSkin.getInverseBindMatrices();
  if (srcIBM) {
    targetSkin.setInverseBindMatrices(
      copyAccessor(targetDoc, srcIBM, accessorCache)
    );
  }

  for (const srcJoint of sourceSkin.listJoints()) {
    const name = srcJoint.getName();
    const targetBone = targetBoneByName.get(name);
    if (!targetBone) {
      throw new Error(
        `Skin "${label}" references joint "${name}" missing from base rig skeleton.`
      );
    }
    targetSkin.addJoint(targetBone);
  }

  const srcSkeletonRoot = sourceSkin.getSkeleton();
  if (srcSkeletonRoot) {
    const matchedRoot = targetBoneByName.get(srcSkeletonRoot.getName());
    if (matchedRoot) {
      targetSkin.setSkeleton(matchedRoot);
    }
  }

  return targetSkin;
}

function copyAnimation(
  targetDoc,
  sourceAnim,
  targetBoneByName,
  accessorCache,
  clipNameOverride
) {
  const targetAnim = targetDoc.createAnimation(
    clipNameOverride ?? sourceAnim.getName()
  );
  const samplerMap = new Map();

  for (const srcSampler of sourceAnim.listSamplers()) {
    const dstSampler = targetDoc
      .createAnimationSampler()
      .setInterpolation(srcSampler.getInterpolation());

    const srcInput = srcSampler.getInput();
    if (srcInput) {
      dstSampler.setInput(copyAccessor(targetDoc, srcInput, accessorCache));
    }

    const srcOutput = srcSampler.getOutput();
    if (srcOutput) {
      dstSampler.setOutput(copyAccessor(targetDoc, srcOutput, accessorCache));
    }

    targetAnim.addSampler(dstSampler);
    samplerMap.set(srcSampler, dstSampler);
  }

  let channelCount = 0;
  for (const srcChannel of sourceAnim.listChannels()) {
    const srcTargetNode = srcChannel.getTargetNode();
    const srcSampler = srcChannel.getSampler();
    if (!srcTargetNode || !srcSampler) continue;

    const targetBone = targetBoneByName.get(srcTargetNode.getName());
    if (!targetBone) continue;

    const dstSampler = samplerMap.get(srcSampler);
    if (!dstSampler) continue;

    const dstChannel = targetDoc
      .createAnimationChannel()
      .setTargetNode(targetBone)
      .setTargetPath(srcChannel.getTargetPath())
      .setSampler(dstSampler);

    targetAnim.addChannel(dstChannel);
    channelCount += 1;
  }

  if (channelCount === 0) {
    targetAnim.dispose();
    throw new Error(
      `Animation "${sourceAnim.getName()}" produced 0 matched bone channels.`
    );
  }

  return { animation: targetAnim, channelCount };
}

function findNodeWithMesh(root, nodeName) {
  return (
    root.listNodes().find((n) => n.getName() === nodeName && n.getMesh()) ??
    null
  );
}

function getBaseCharacterBounds(doc) {
  const node = findNodeWithMesh(doc.getRoot(), 'Base Character');
  if (!node) {
    throw new Error('Verification failed: missing "Base Character" mesh node.');
  }

  const worldMatrix = node.getWorldMatrix();
  const mesh = node.getMesh();
  let minY = Infinity;
  let maxY = -Infinity;

  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    if (!pos) continue;
    const count = pos.getCount();
    const elem = [0, 0, 0];
    for (let i = 0; i < count; i += 1) {
      pos.getElement(i, elem);
      const x = elem[0];
      const y = elem[1];
      const z = elem[2];
      // Column-major 4x4 matrix multiply for world Y.
      const wy =
        worldMatrix[1] * x +
        worldMatrix[5] * y +
        worldMatrix[9] * z +
        worldMatrix[13];
      if (wy < minY) minY = wy;
      if (wy > maxY) maxY = wy;
    }
  }

  return { minY, maxY };
}

function getHandLEndQuaternion(doc, clipName) {
  const anim = doc
    .getRoot()
    .listAnimations()
    .find((a) => a.getName() === clipName);
  if (!anim) return null;

  const channel = anim
    .listChannels()
    .find(
      (c) =>
        c.getTargetPath() === 'rotation' &&
        c.getTargetNode()?.getName() === 'hand.L'
    );
  if (!channel) return null;

  const output = channel.getSampler()?.getOutput();
  if (!output || output.getCount() === 0) return null;

  const q = [0, 0, 0, 1];
  output.getElement(output.getCount() - 1, q);
  return q;
}

function quaternionDot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
}

function getImageDimensions(bytes, mimeType) {
  return sharp(bytes)
    .metadata()
    .then((meta) => ({
      width: meta.width ?? 0,
      height: meta.height ?? 0,
      format: meta.format ?? mimeType,
    }));
}

async function runOptimizationPipeline(doc, defaults) {
  const { maxTextureSize, webpQuality, meshoptLevel, resampleTolerance } =
    defaults;

  // Tag Outfit 1_Fixed and Hero_Loincloth materials with distinct metadata/alphaCutoff so dedup()
  // keeps fixed-color metal plates and silk loincloth separate from tintable cloth/skin while
  // still deduplicating and WebP-compressing their shared textures.
  for (const mat of doc.getRoot().listMaterials()) {
    if (/outfit[\s_]+1[\s_]+fixed|hero[\s_]+loincloth/i.test(mat.getName())) {
      const existingExtras = mat.getExtras() ?? {};
      mat.setExtras({ ...existingExtras, fixedColor: true });
      mat.setAlphaCutoff(0.5001);
    } else if (/gorlock[\s_]+gears/i.test(mat.getName())) {
      const existingExtras = mat.getExtras() ?? {};
      mat.setExtras({ ...existingExtras, gearFx: true });
      mat.setAlphaCutoff(0.5002);
    }
  }

  await doc.transform(
    dedup(),
    prune(),
    resample({ tolerance: resampleTolerance }),
    textureCompress({
      encoder: sharp,
      targetFormat: 'webp',
      resize: [maxTextureSize, maxTextureSize],
      quality: webpQuality,
    }),
    // Preserve exact float32 rest POSITIONs for skinned bundles (Character.glb) so
    // inverseBindMatrices stay untouched and static unskinned pickup/thumbnail
    // extraction keeps exact proportions. Static standalone models may opt into
    // full POSITION quantization for maximum compression.
    reorder({ encoder: MeshoptEncoder }),
    defaults.quantizePosition
      ? quantize()
      : quantize({ pattern: /^(?!POSITION$).*$/ })
  );

  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({
      method:
        meshoptLevel === 'high'
          ? EXTMeshoptCompression.EncoderMethod.FILTER
          : EXTMeshoptCompression.EncoderMethod.QUANTIZE,
    });
}

async function buildAndVerifyCharacterBundle(io, config, bundle) {
  const defaults = config.defaults;
  const sourceDir = path.resolve(REPO_ROOT, config.sourceDir);
  const outputDir = path.resolve(REPO_ROOT, config.outputDir);
  await fs.mkdir(outputDir, { recursive: true });

  // Measure total raw source bytes across unique files used by the bundle.
  const sourceFiles = new Set([
    bundle.baseRigFile,
    ...bundle.meshImports.map((m) => m.file),
    ...bundle.animations.map((a) => a.file),
    ...(bundle.extraBonesFrom ? [bundle.extraBonesFrom.file] : []),
    ...(bundle.extraAnimChannelsFrom ? [bundle.extraAnimChannelsFrom.file] : []),
  ]);
  let sourceTotalBytes = 0;
  for (const file of sourceFiles) {
    const stat = await fs.stat(path.join(sourceDir, file));
    sourceTotalBytes += stat.size;
  }

  const baseRigPath = path.join(sourceDir, bundle.baseRigFile);
  const targetDoc = await io.read(baseRigPath);
  const targetRoot = targetDoc.getRoot();

  const rigNode = targetRoot
    .listNodes()
    .find((n) => n.getName() === 'Character_RIG');
  if (!rigNode) {
    throw new Error(
      `Base rig "${bundle.baseRigFile}" is missing node "Character_RIG".`
    );
  }

  const baseSkin = targetRoot.listSkins()[0];
  if (!baseSkin) {
    throw new Error(`Base rig "${bundle.baseRigFile}" is missing a Skin.`);
  }

  // Build bone lookup STRICTLY from baseSkin.listJoints() so mesh nodes with
  // matching names (e.g. "Bow" mesh vs "Bow" bone) can never collide.
  const targetBoneByName = new Map();
  for (const joint of baseSkin.listJoints()) {
    targetBoneByName.set(joint.getName(), joint);
  }

  // Cache loaded source documents so shared files (e.g. Sword.glb) are read once.
  const sourceDocCache = new Map();
  const loadSourceDoc = async (file) => {
    if (file === bundle.baseRigFile) return targetDoc;
    const cached = sourceDocCache.get(file);
    if (cached) return cached;
    const doc = await io.read(path.join(sourceDir, file));
    sourceDocCache.set(file, doc);
    return doc;
  };

  // Rename base-rig clip(s) (e.g. "Brow_Draw" -> "Bow_Draw") before recording checksums.
  const baseRigBowDrawSpec = bundle.animations.find(
    (a) => a.file === bundle.baseRigFile && a.clipName === 'Bow_Draw'
  );
  if (baseRigBowDrawSpec) {
    const sourceName = baseRigBowDrawSpec.sourceClipName ?? baseRigBowDrawSpec.clipName;
    const baseAnim =
      targetRoot.listAnimations().find((a) => a.getName() === sourceName) ??
      targetRoot.listAnimations().find((a) => a.getName() === baseRigBowDrawSpec.clipName);
    if (!baseAnim) {
      throw new Error(
        `Base rig "${bundle.baseRigFile}" is missing animation "${sourceName}".`
      );
    }
    baseAnim.setName(baseRigBowDrawSpec.clipName);
  }

  // Record original Bow_Draw hand.L end quaternion before optimization.
  const originalHandLQuat = getHandLEndQuaternion(targetDoc, 'Bow_Draw');

  const textureCache = new Map();
  const materialCache = new Map();
  const accessorCache = new Map();

  // Attach any extra bone nodes (e.g. loincloth_front/back, helm_socket, cape_upper/lower)
  // in parent-before-child order so mesh imports can bind cleanly against them.
  if (bundle.extraBonesFrom) {
    const boneSrcDoc = await loadSourceDoc(bundle.extraBonesFrom.file);
    const srcBoneByName = new Map();
    for (const skin of boneSrcDoc.getRoot().listSkins()) {
      for (const joint of skin.listJoints()) {
        srcBoneByName.set(joint.getName(), joint);
      }
    }
    for (const boneSpec of bundle.extraBonesFrom.bones) {
      if (targetBoneByName.has(boneSpec.name)) continue;
      const srcBone =
        srcBoneByName.get(boneSpec.name) ??
        boneSrcDoc.getRoot().listNodes().find((n) => n.getName() === boneSpec.name);
      if (!srcBone) {
        throw new Error(
          `Extra bone "${boneSpec.name}" not found in "${bundle.extraBonesFrom.file}".`
        );
      }
      const parentBone = targetBoneByName.get(boneSpec.parent);
      if (!parentBone) {
        throw new Error(
          `Parent bone "${boneSpec.parent}" for extra bone "${boneSpec.name}" missing from base rig.`
        );
      }
      const newBoneNode = targetDoc
        .createNode(boneSpec.name)
        .setTranslation(srcBone.getTranslation())
        .setRotation(srcBone.getRotation())
        .setScale(srcBone.getScale());
      parentBone.addChild(newBoneNode);
      targetBoneByName.set(boneSpec.name, newBoneNode);
    }
  }

  for (const nodeName of bundle.removeMeshNodes ?? []) {
    const existingNode = findNodeWithMesh(targetRoot, nodeName);
    if (!existingNode) continue;
    const parent = existingNode.getParentNode();
    if (parent) {
      parent.removeChild(existingNode);
    } else {
      for (const scene of targetRoot.listScenes()) {
        scene.removeChild(existingNode);
      }
    }
    existingNode.dispose();
  }

  for (const meshImport of bundle.meshImports) {
    const srcDoc = await loadSourceDoc(meshImport.file);
    const srcNode = findNodeWithMesh(srcDoc.getRoot(), meshImport.meshNodeName);
    if (!srcNode) {
      throw new Error(
        `Mesh import node "${meshImport.meshNodeName}" not found in "${meshImport.file}".`
      );
    }

    const srcMesh = srcNode.getMesh();
    const srcSkin = srcNode.getSkin();

    if (meshImport.replaceExisting) {
      const existingNode = findNodeWithMesh(
        targetRoot,
        meshImport.meshNodeName
      );
      if (existingNode) {
        const parent = existingNode.getParentNode();
        if (parent) {
          parent.removeChild(existingNode);
        } else {
          for (const scene of targetRoot.listScenes()) {
            scene.removeChild(existingNode);
          }
        }
        existingNode.dispose();
      }
    }

    const newMesh = copyMesh(
      targetDoc,
      srcMesh,
      textureCache,
      materialCache,
      accessorCache
    );
    const newNode = targetDoc
      .createNode(meshImport.meshNodeName)
      .setMesh(newMesh)
      .setTranslation(srcNode.getTranslation())
      .setRotation(srcNode.getRotation())
      .setScale(srcNode.getScale());

    if (srcSkin) {
      const matchedSkin = createMatchedSkin(
        targetDoc,
        srcSkin,
        targetBoneByName,
        accessorCache,
        `${meshImport.meshNodeName}_Skin`
      );
      newNode.setSkin(matchedSkin);
    }

    rigNode.addChild(newNode);
  }

  for (const animSpec of bundle.animations) {
    if (animSpec.file === bundle.baseRigFile) continue;
    const srcDoc = await loadSourceDoc(animSpec.file);
    const lookupName = animSpec.sourceClipName ?? animSpec.clipName;
    const srcAnim =
      srcDoc
        .getRoot()
        .listAnimations()
        .find((a) => a.getName() === lookupName) ??
      srcDoc.getRoot().listAnimations()[0];
    if (!srcAnim) {
      throw new Error(
        `Animation clip "${lookupName}" not found in "${animSpec.file}".`
      );
    }
    copyAnimation(
      targetDoc,
      srcAnim,
      targetBoneByName,
      accessorCache,
      animSpec.clipName
    );
  }

  // Merge extra secondary-motion animation channels (e.g. loincloth_*, cape_*) into matching clips.
  if (bundle.extraAnimChannelsFrom) {
    const chSrcDoc = await loadSourceDoc(bundle.extraAnimChannelsFrom.file);
    const wantedBones = new Set(bundle.extraAnimChannelsFrom.bones);
    for (const clipName of bundle.extraAnimChannelsFrom.clips) {
      const targetAnim = targetRoot
        .listAnimations()
        .find((a) => a.getName() === clipName);
      const srcAnim = chSrcDoc
        .getRoot()
        .listAnimations()
        .find((a) => a.getName() === clipName);
      if (!targetAnim) {
        throw new Error(
          `extraAnimChannelsFrom: target clip "${clipName}" missing from ${bundle.outputFile}.`
        );
      }
      if (!srcAnim) {
        throw new Error(
          `extraAnimChannelsFrom: source clip "${clipName}" missing from "${bundle.extraAnimChannelsFrom.file}".`
        );
      }

      const samplerMap = new Map();
      let addedChannels = 0;
      for (const srcChannel of srcAnim.listChannels()) {
        const srcTarget = srcChannel.getTargetNode();
        const srcSampler = srcChannel.getSampler();
        if (!srcTarget || !srcSampler) continue;
        const boneName = srcTarget.getName();
        if (!wantedBones.has(boneName)) continue;
        const dstBone = targetBoneByName.get(boneName);
        if (!dstBone) {
          throw new Error(
            `extraAnimChannelsFrom: bone "${boneName}" missing from target skeleton.`
          );
        }
        let dstSampler = samplerMap.get(srcSampler);
        if (!dstSampler) {
          dstSampler = targetDoc
            .createAnimationSampler()
            .setInterpolation(srcSampler.getInterpolation());
          const srcInput = srcSampler.getInput();
          if (srcInput) {
            dstSampler.setInput(copyAccessor(targetDoc, srcInput, accessorCache));
          }
          const srcOutput = srcSampler.getOutput();
          if (srcOutput) {
            dstSampler.setOutput(copyAccessor(targetDoc, srcOutput, accessorCache));
          }
          targetAnim.addSampler(dstSampler);
          samplerMap.set(srcSampler, dstSampler);
        }
        const dstChannel = targetDoc
          .createAnimationChannel()
          .setTargetNode(dstBone)
          .setTargetPath(srcChannel.getTargetPath())
          .setSampler(dstSampler);
        targetAnim.addChannel(dstChannel);
        addedChannels += 1;
      }
      if (addedChannels === 0) {
        throw new Error(
          `extraAnimChannelsFrom: added 0 channels for clip "${clipName}" from "${bundle.extraAnimChannelsFrom.file}".`
        );
      }
    }
  }

  await runOptimizationPipeline(targetDoc, defaults);

  const outputPath = path.join(outputDir, bundle.outputFile);
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await io.write(outputPath, targetDoc);

  // Post-build verification: re-read from disk (decodes Meshopt + reads actual written bytes).
  const outStat = await fs.stat(outputPath);
  const verifiedDoc = await io.read(outputPath);
  const verifiedRoot = verifiedDoc.getRoot();

  const meshNodeNames = new Set(
    verifiedRoot
      .listNodes()
      .filter((n) => n.getMesh() !== null)
      .map((n) => n.getName())
  );
  const expectedMeshes = bundle.requiredMeshes ?? REQUIRED_CHARACTER_MESHES;
  const missingMeshes = expectedMeshes.filter(
    (name) => !meshNodeNames.has(name)
  );
  if (missingMeshes.length > 0) {
    throw new Error(
      `Verification failed: missing meshes in ${bundle.outputFile}: ${missingMeshes.join(', ')}`
    );
  }

  const leftoverRemoved = (bundle.removeMeshNodes ?? []).filter((name) =>
    meshNodeNames.has(name)
  );
  if (leftoverRemoved.length > 0) {
    throw new Error(
      `Verification failed: removed meshes still present in ${bundle.outputFile}: ${leftoverRemoved.join(', ')}`
    );
  }

  const expectedSkinnedMeshes = [
    'Body Armor',
    'Legs Armor',
    'Quiver',
    'default_arrow',
    'Hatchet',
    'Pickaxe',
  ].filter((name) => expectedMeshes.includes(name));
  for (const skinnedName of expectedSkinnedMeshes) {
    const node = findNodeWithMesh(verifiedRoot, skinnedName);
    if (!node || !node.getSkin()) {
      throw new Error(
        `Verification failed: "${skinnedName}" is missing a valid Skin in ${bundle.outputFile}.`
      );
    }
  }

  // Verify combined armor meshes preserve two distinct material primitives (Outfit 1 + Outfit 1_Fixed).
  const expectedCombinedArmor = ['Body Armor', 'Legs Armor'].filter((name) =>
    expectedMeshes.includes(name)
  );
  for (const armorNodeName of expectedCombinedArmor) {
    const armorNode = findNodeWithMesh(verifiedRoot, armorNodeName);
    if (!armorNode) {
      throw new Error(
        `Verification failed: missing combined armor node "${armorNodeName}".`
      );
    }
    const prims = armorNode.getMesh().listPrimitives();
    const matNames = prims.map((p) => p.getMaterial()?.getName() ?? '');
    const distinctMats = new Set(matNames.filter(Boolean));
    if (prims.length < 2 || distinctMats.size < 2) {
      throw new Error(
        `Verification failed: "${armorNodeName}" expected >=2 primitives with distinct materials (Outfit 1 + Outfit 1_Fixed), got prims=${prims.length}, mats=[${matNames.join(', ')}].`
      );
    }
    const hasFixed = matNames.some((n) => /outfit[\s_]+1[\s_]+fixed/i.test(n));
    if (!hasFixed) {
      throw new Error(
        `Verification failed: "${armorNodeName}" missing "Outfit 1_Fixed" material, got [${matNames.join(', ')}].`
      );
    }
  }

  if (bundle.verifyHeroLoincloth) {
    const baseNode = findNodeWithMesh(verifiedRoot, 'Base Character');
    const prims = baseNode?.getMesh()?.listPrimitives() ?? [];
    const matNames = prims.map((p) => p.getMaterial()?.getName() ?? '');
    const distinctMats = new Set(matNames.filter(Boolean));
    if (prims.length < 2 || distinctMats.size < 2) {
      throw new Error(
        `Verification failed: "Base Character" expected >=2 primitives with distinct materials (Hero_Skin + Hero_Loincloth), got prims=${prims.length}, mats=[${matNames.join(', ')}].`
      );
    }
    if (!matNames.some((n) => /hero[\s_]+loincloth/i.test(n))) {
      throw new Error(
        `Verification failed: "Base Character" missing "Hero_Loincloth" material, got [${matNames.join(', ')}].`
      );
    }
  }

  if (bundle.extraBonesFrom) {
    const verifiedJointNames = new Set();
    for (const skin of verifiedRoot.listSkins()) {
      for (const joint of skin.listJoints()) {
        verifiedJointNames.add(joint.getName());
      }
    }
    const missingExtraBones = bundle.extraBonesFrom.bones
      .map((b) => b.name)
      .filter((name) => !verifiedJointNames.has(name));
    if (missingExtraBones.length > 0) {
      throw new Error(
        `Verification failed: missing extra skeleton bones in ${bundle.outputFile}: ${missingExtraBones.join(', ')}`
      );
    }
  }

  const verifiedAnims = verifiedRoot.listAnimations();
  const animSummary = [];
  for (const animSpec of bundle.animations) {
    const anim = verifiedAnims.find((a) => a.getName() === animSpec.clipName);
    if (!anim) {
      throw new Error(
        `Verification failed: missing animation "${animSpec.clipName}" in ${bundle.outputFile}.`
      );
    }
    const channels = anim.listChannels().length;
    if (channels === 0) {
      throw new Error(
        `Verification failed: animation "${animSpec.clipName}" has 0 channels.`
      );
    }
    let durationSec = 0;
    for (const sampler of anim.listSamplers()) {
      const inp = sampler.getInput();
      if (inp && inp.getCount() > 0) {
        const maxTime = inp.getMax([])[0] ?? 0;
        if (maxTime > durationSec) durationSec = maxTime;
      }
    }
    if (
      (animSpec.clipName === 'Chop' || animSpec.clipName === 'Mine') &&
      (durationSec < 0.4 || durationSec > 1.5)
    ) {
      throw new Error(
        `Verification failed: animation "${animSpec.clipName}" duration ${durationSec.toFixed(3)}s is outside [0.40, 1.50]s (check Blender fps / fps_base).`
      );
    }
    animSummary.push({
      name: anim.getName(),
      channels,
      durationSec: Number(durationSec.toFixed(3)),
    });
  }

  if (bundle.extraAnimChannelsFrom) {
    for (const clipName of bundle.extraAnimChannelsFrom.clips) {
      const anim = verifiedAnims.find((a) => a.getName() === clipName);
      const targetedBones = new Set(
        (anim?.listChannels() ?? [])
          .map((c) => c.getTargetNode()?.getName())
          .filter(Boolean)
      );
      const missingTrackBones = bundle.extraAnimChannelsFrom.bones.filter(
        (bn) => !targetedBones.has(bn)
      );
      if (missingTrackBones.length > 0) {
        throw new Error(
          `Verification failed: clip "${clipName}" in ${bundle.outputFile} missing animation channels for bones: ${missingTrackBones.join(', ')}`
        );
      }
    }
  }

  const bounds = getBaseCharacterBounds(verifiedDoc);
  if (!(bounds.minY < 0.05 && bounds.maxY > 1.7)) {
    throw new Error(
      `Verification failed: Base Character bounds out of range (minY=${bounds.minY.toFixed(3)}, maxY=${bounds.maxY.toFixed(3)}).`
    );
  }

  const verifiedHandLQuat = getHandLEndQuaternion(verifiedDoc, 'Bow_Draw');
  if (!verifiedHandLQuat) {
    throw new Error(
      'Verification failed: missing hand.L rotation track in Bow_Draw.'
    );
  }

  const refQuat = normalizeQuat(originalHandLQuat ?? EXPECTED_BOW_DRAW_HAND_L_QUAT);
  const actualNorm = normalizeQuat(verifiedHandLQuat);
  const dotVsRef = Math.abs(quaternionDot(actualNorm, refQuat));
  const dotVsExpected = Math.abs(
    quaternionDot(actualNorm, EXPECTED_BOW_DRAW_HAND_L_QUAT)
  );
  if (dotVsRef <= 0.995 || dotVsExpected <= 0.995) {
    throw new Error(
      `Verification failed: Bow_Draw hand.L end quaternion drifted (actual=[${verifiedHandLQuat
        .map((n) => n.toFixed(3))
        .join(', ')}], dotVsRef=${dotVsRef.toFixed(4)}, dotVsExpected=${dotVsExpected.toFixed(4)}).`
    );
  }

  const textureSummary = [];
  for (const tex of verifiedRoot.listTextures()) {
    const mime = tex.getMimeType();
    const imgBytes = tex.getImage();
    if (!imgBytes) {
      throw new Error(
        `Verification failed: texture "${tex.getName()}" has empty bytes.`
      );
    }
    if (mime !== 'image/webp') {
      throw new Error(
        `Verification failed: texture "${tex.getName()}" mimeType is "${mime}", expected "image/webp".`
      );
    }
    const meta = await getImageDimensions(imgBytes, mime);
    if (
      meta.width > defaults.maxTextureSize ||
      meta.height > defaults.maxTextureSize
    ) {
      throw new Error(
        `Verification failed: texture "${tex.getName()}" is ${meta.width}x${meta.height}, exceeds maxTextureSize ${defaults.maxTextureSize}.`
      );
    }
    textureSummary.push({
      name: tex.getName(),
      mimeType: mime,
      width: meta.width,
      height: meta.height,
      bytes: imgBytes.byteLength,
    });
  }

  const budgetBytes = bundle.sizeBudgetKb * 1024;
  if (outStat.size > budgetBytes) {
    throw new Error(
      `Verification failed: ${bundle.outputFile} is ${formatBytes(outStat.size)}, exceeds budget of ${formatBytes(budgetBytes)}.`
    );
  }

  const savingsPercent = Number(
    (((sourceTotalBytes - outStat.size) / sourceTotalBytes) * 100).toFixed(2)
  );

  return {
    outputFile: bundle.outputFile,
    sourceFileCount: sourceFiles.size,
    sourceTotalBytes,
    outputBytes: outStat.size,
    savingsPercent,
    meshCount: meshNodeNames.size,
    baseCharacterBounds: {
      minY: Number(bounds.minY.toFixed(4)),
      maxY: Number(bounds.maxY.toFixed(4)),
    },
    bowDrawHandLQuat: verifiedHandLQuat.map((n) => Number(n.toFixed(4))),
    animations: animSummary,
    textures: textureSummary,
  };
}

async function countDocTriangles(doc) {
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const indices = prim.getIndices();
      if (indices) {
        tris += Math.floor(indices.getCount() / 3);
      } else {
        const pos = prim.getAttribute('POSITION');
        if (pos) tris += Math.floor(pos.getCount() / 3);
      }
    }
  }
  return tris;
}

async function copyFileWithDir(srcPath, dstPath) {
  await fs.mkdir(path.dirname(dstPath), { recursive: true });
  await fs.copyFile(srcPath, dstPath);
}

async function optimizeStandaloneModels(io, config) {
  const results = [];
  const defaultSrcDir = config.stagingDir ?? config.sourceDir;
  const outputDir = path.resolve(REPO_ROOT, config.outputDir);

  for (const entry of config.standaloneModels ?? []) {
    const entrySrcDir = path.resolve(REPO_ROOT, entry.sourceDir ?? defaultSrcDir);
    const srcPath = path.join(entrySrcDir, entry.file);
    const outFile = entry.outputFile ?? entry.file;
    const outPath = path.join(outputDir, outFile);
    await fs.mkdir(path.dirname(outPath), { recursive: true });
    const srcStat = await fs.stat(srcPath);

    const doc = await io.read(srcPath);
    const opts = { ...config.defaults, ...entry };
    await runOptimizationPipeline(doc, opts);
    await io.write(outPath, doc);

    const outStat = await fs.stat(outPath);
    const verifiedDoc = await io.read(outPath);
    const verifiedRoot = verifiedDoc.getRoot();

    const meshCount = verifiedRoot
      .listNodes()
      .filter((n) => n.getMesh() !== null).length;
    if (meshCount === 0) {
      throw new Error(`Verification failed: ${outFile} contains 0 mesh nodes.`);
    }

    const triangleCount = await countDocTriangles(verifiedDoc);
    const textureSummary = [];
    for (const tex of verifiedRoot.listTextures()) {
      const mime = tex.getMimeType();
      const imgBytes = tex.getImage();
      if (!imgBytes) {
        throw new Error(
          `Verification failed: texture "${tex.getName()}" in ${outFile} has empty bytes.`
        );
      }
      if (mime !== 'image/webp') {
        throw new Error(
          `Verification failed: texture "${tex.getName()}" in ${outFile} is "${mime}", expected "image/webp".`
        );
      }
      const meta = await getImageDimensions(imgBytes, mime);
      if (
        meta.width > opts.maxTextureSize ||
        meta.height > opts.maxTextureSize
      ) {
        throw new Error(
          `Verification failed: texture "${tex.getName()}" in ${outFile} is ${meta.width}x${meta.height}, exceeds maxTextureSize ${opts.maxTextureSize}.`
        );
      }
      textureSummary.push({
        name: tex.getName(),
        mimeType: mime,
        width: meta.width,
        height: meta.height,
        bytes: imgBytes.byteLength,
      });
    }

    if (entry.sizeBudgetKb && outStat.size > entry.sizeBudgetKb * 1024) {
      throw new Error(
        `Verification failed: ${outFile} is ${formatBytes(outStat.size)}, exceeds budget of ${entry.sizeBudgetKb} KB.`
      );
    }

    const animSummary = [];
    const verifiedAnims = verifiedRoot.listAnimations();
    for (const expectedName of entry.expectedAnimations ?? []) {
      const anim = verifiedAnims.find((a) => a.getName() === expectedName);
      if (!anim) {
        const available = verifiedAnims.map((a) => a.getName()).join(', ');
        throw new Error(
          `Verification failed: ${outFile} missing expected animation "${expectedName}" (found: [${available}]).`
        );
      }
      const channels = anim.listChannels().length;
      if (channels === 0) {
        throw new Error(
          `Verification failed: animation "${expectedName}" in ${outFile} has 0 channels.`
        );
      }
      animSummary.push({ name: anim.getName(), channels });
    }

    results.push({
      outputFile: outFile,
      meshCount,
      triangleCount,
      sourceBytes: srcStat.size,
      outputBytes: outStat.size,
      savingsPercent: Number(
        (((srcStat.size - outStat.size) / srcStat.size) * 100).toFixed(2)
      ),
      ...(animSummary.length > 0 ? { animations: animSummary } : {}),
      textures: textureSummary,
    });
  }

  return results;
}

async function mirrorToProductionDir(config, characterResults, standaloneResults, manifestPath) {
  if (!config.productionDir) return;
  const outputDir = path.resolve(REPO_ROOT, config.outputDir);
  const productionDir = path.resolve(REPO_ROOT, config.productionDir);
  if (productionDir === outputDir) return;

  await fs.mkdir(productionDir, { recursive: true });
  for (const result of characterResults) {
    await copyFileWithDir(
      path.join(outputDir, result.outputFile),
      path.join(productionDir, result.outputFile)
    );
  }
  for (const item of standaloneResults) {
    await copyFileWithDir(
      path.join(outputDir, item.outputFile),
      path.join(productionDir, item.outputFile)
    );
  }
  await copyFileWithDir(manifestPath, path.join(productionDir, 'manifest.json'));
}

async function main() {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);

  const rawConfig = await fs.readFile(CONFIG_PATH, 'utf8');
  const config = JSON.parse(rawConfig);

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'meshopt.decoder': MeshoptDecoder,
      'meshopt.encoder': MeshoptEncoder,
    });

  const characterResult = await buildAndVerifyCharacterBundle(
    io,
    config,
    config.characterBundle
  );
  const greekHeroicResult = config.greekHeroicBundle
    ? await buildAndVerifyCharacterBundle(io, config, config.greekHeroicBundle)
    : null;
  const standaloneResults = await optimizeStandaloneModels(io, config);

  const manifest = {
    generatedAt: new Date().toISOString(),
    pipelineDefaults: config.defaults,
    characterBundle: characterResult,
    ...(greekHeroicResult ? { greekHeroicBundle: greekHeroicResult } : {}),
    standaloneModels: standaloneResults,
  };

  const manifestPath = path.resolve(
    REPO_ROOT,
    config.outputDir,
    'manifest.json'
  );
  await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  await mirrorToProductionDir(
    config,
    [characterResult, ...(greekHeroicResult ? [greekHeroicResult] : [])],
    standaloneResults,
    manifestPath
  );

  console.log('\n=== Barrowfolk Asset Optimization Complete ===');
  for (const bundleRes of [characterResult, ...(greekHeroicResult ? [greekHeroicResult] : [])]) {
    console.log(
      `Character bundle: ${bundleRes.outputFile} (${bundleRes.sourceFileCount} source GLBs merged)`
    );
    console.log(
      `  Size: ${formatBytes(bundleRes.sourceTotalBytes)} -> ${formatBytes(bundleRes.outputBytes)} (${bundleRes.savingsPercent}% saved)`
    );
    console.log(`  Meshes verified: ${bundleRes.meshCount}`);
    console.log(
      `  Animations verified: ${bundleRes.animations
        .map((a) => `${a.name}(${a.channels}${typeof a.durationSec === 'number' ? `, ${a.durationSec.toFixed(2)}s` : ''})`)
        .join(', ')}`
    );
    console.log(
      `  Base Character Y bounds: [${bundleRes.baseCharacterBounds.minY}, ${bundleRes.baseCharacterBounds.maxY}]`
    );
    console.log(
      `  Bow_Draw hand.L end quat: [${bundleRes.bowDrawHandLQuat.join(', ')}]`
    );
    console.log('  Textures:');
    for (const tex of bundleRes.textures) {
      console.log(
        `    - ${tex.name}: ${tex.width}x${tex.height} ${tex.mimeType} (${formatBytes(tex.bytes)})`
      );
    }
  }
  if (standaloneResults.length > 0) {
    console.log('Standalone models:');
    for (const item of standaloneResults) {
      const animNote = item.animations?.length
        ? ` | anims: ${item.animations.map((a) => `${a.name}(${a.channels})`).join(', ')}`
        : '';
      console.log(
        `  - ${item.outputFile}: ${item.triangleCount.toLocaleString()} tris | ${formatBytes(item.sourceBytes)} -> ${formatBytes(item.outputBytes)} (${item.savingsPercent}% saved)${animNote}`
      );
    }
  }
  console.log(`  Manifest: ${path.relative(REPO_ROOT, manifestPath)}`);
  if (config.productionDir) {
    console.log(`  Production mirror: ${config.productionDir}\n`);
  }
}

main().catch((err) => {
  console.error('\nAsset optimization FAILED:', err);
  process.exit(1);
});
