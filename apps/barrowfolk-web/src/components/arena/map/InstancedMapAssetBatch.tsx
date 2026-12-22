import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import {
  MAP_ASSET_REGISTRY,
  createProceduralMapParts,
  disposeInstancedParts,
  extractNormalizedInstancedMeshParts,
  type InstancedMeshPart,
  type MapAssetId,
  type MapInstanceTransform,
} from './mapAssets';

export interface InstancedMapAssetBatchProps {
  assetId: MapAssetId;
  transforms: readonly MapInstanceTransform[];
  castShadow?: boolean;
  receiveShadow?: boolean;
  disableRaycast?: boolean;
}

class BatchErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

function InstancedPartsRenderer({
  parts,
  transforms,
  castShadow,
  receiveShadow,
  disableRaycast,
}: {
  parts: readonly InstancedMeshPart[];
  transforms: readonly MapInstanceTransform[];
  castShadow: boolean;
  receiveShadow: boolean;
  disableRaycast: boolean;
}) {
  const meshRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    for (let p = 0; p < parts.length; p += 1) {
      const mesh = meshRefs.current[p];
      if (!mesh) continue;
      for (let i = 0; i < transforms.length; i += 1) {
        const t = transforms[i];
        dummy.position.set(t.x, t.y ?? 0, t.z);
        dummy.rotation.set(0, t.rotationY ?? 0, 0);
        dummy.scale.setScalar(t.scale ?? 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }, [parts, transforms, dummy]);

  if (transforms.length === 0) return null;

  return (
    <group>
      {parts.map((part, idx) => (
        <instancedMesh
          key={`${idx}-${transforms.length}`}
          ref={(node) => {
            meshRefs.current[idx] = node;
          }}
          args={[part.geometry, part.material, transforms.length]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
          frustumCulled={false}
          raycast={disableRaycast ? () => null : undefined}
        />
      ))}
    </group>
  );
}

function ProceduralBatch({
  assetId,
  transforms,
  castShadow,
  receiveShadow,
  disableRaycast,
}: {
  assetId: MapAssetId;
  transforms: readonly MapInstanceTransform[];
  castShadow: boolean;
  receiveShadow: boolean;
  disableRaycast: boolean;
}) {
  const parts = useMemo(() => createProceduralMapParts(assetId), [assetId]);

  useEffect(() => {
    return () => {
      disposeInstancedParts(parts);
    };
  }, [parts]);

  return (
    <InstancedPartsRenderer
      parts={parts}
      transforms={transforms}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      disableRaycast={disableRaycast}
    />
  );
}

function GltfBatch({
  assetId,
  modelUrl,
  transforms,
  castShadow,
  receiveShadow,
  disableRaycast,
}: {
  assetId: MapAssetId;
  modelUrl: string;
  transforms: readonly MapInstanceTransform[];
  castShadow: boolean;
  receiveShadow: boolean;
  disableRaycast: boolean;
}) {
  const gltf = useGLTF(modelUrl, false, true);
  const parts = useMemo(
    () => extractNormalizedInstancedMeshParts(gltf.scene, MAP_ASSET_REGISTRY[assetId]),
    [gltf.scene, assetId]
  );

  useEffect(() => {
    return () => {
      disposeInstancedParts(parts);
    };
  }, [parts]);

  return (
    <InstancedPartsRenderer
      parts={parts}
      transforms={transforms}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      disableRaycast={disableRaycast}
    />
  );
}

export function InstancedMapAssetBatch({
  assetId,
  transforms,
  castShadow = false,
  receiveShadow = true,
  disableRaycast = false,
}: InstancedMapAssetBatchProps) {
  if (transforms.length === 0) return null;

  const def = MAP_ASSET_REGISTRY[assetId];
  const fallback = (
    <ProceduralBatch
      assetId={assetId}
      transforms={transforms}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      disableRaycast={disableRaycast}
    />
  );

  if (!def.modelUrl) {
    return fallback;
  }

  return (
    <BatchErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <GltfBatch
          assetId={assetId}
          modelUrl={def.modelUrl}
          transforms={transforms}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
          disableRaycast={disableRaycast}
        />
      </Suspense>
    </BatchErrorBoundary>
  );
}
