import { Component, Suspense, useEffect, useMemo, type ReactNode } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { BuildableDefinition } from '@average.dev/barrowfolk-shared';
import {
  buildWireframeGroup,
  createProceduralBuildableGroup,
  disposeObject3D,
  normalizeBuildableScene,
  updateWireframeGroupColor,
} from './buildableAssets';

export type BuildableRenderMode = 'solid' | 'wireframe-selected' | 'wireframe-ghost';

export interface BuildableVisualProps {
  definition: BuildableDefinition;
  renderMode: BuildableRenderMode;
  wireframeColor?: string;
  onReady?: () => void;
  loadingFallback?: ReactNode;
}

class ModelErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface VisualInnerProps {
  definition: BuildableDefinition;
  renderMode: BuildableRenderMode;
  wireframeColor: string;
}

interface RenderNodeProps extends VisualInnerProps {
  sourceGroup: THREE.Group;
  ownsSourceResources: boolean;
}

function BuildableRenderNode({
  sourceGroup,
  definition,
  renderMode,
  wireframeColor,
  ownsSourceResources,
}: RenderNodeProps) {
  const wireframeGroup = useMemo(() => {
    if (renderMode === 'solid') return null;
    return buildWireframeGroup(
      sourceGroup,
      wireframeColor,
      renderMode === 'wireframe-ghost' ? 0.24 : 0.28,
      renderMode === 'wireframe-ghost' ? 0.92 : 0.96
    );
    // Color updates are applied in place below to avoid rebuilding GPU buffers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceGroup, renderMode]);

  useEffect(() => {
    if (wireframeGroup) {
      updateWireframeGroupColor(wireframeGroup, wireframeColor);
    }
  }, [wireframeGroup, wireframeColor]);

  useEffect(() => {
    if (!wireframeGroup) return undefined;
    return () => {
      disposeObject3D(wireframeGroup, {
        disposeGeometries: false,
        disposeLineGeometriesOnly: true,
        disposeMaterials: true,
      });
    };
  }, [wireframeGroup]);

  useEffect(() => {
    if (!ownsSourceResources) return undefined;
    return () => {
      disposeObject3D(sourceGroup, {
        disposeGeometries: true,
        disposeMaterials: true,
      });
    };
  }, [sourceGroup, ownsSourceResources]);

  if (renderMode === 'solid' || !wireframeGroup) {
    return <primitive object={sourceGroup} />;
  }

  const connectors = definition.snapping.connectors ?? [];
  const ringRadius = Math.max(definition.footprint.width, definition.footprint.depth) * 0.62;

  return (
    <group>
      <primitive object={wireframeGroup} />

      {renderMode === 'wireframe-selected' && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} raycast={() => null}>
          <ringGeometry args={[ringRadius, ringRadius + 0.12, 32]} />
          <meshBasicMaterial color={wireframeColor} transparent opacity={0.9} depthWrite={false} />
        </mesh>
      )}

      {connectors.map((conn, index) => (
        <mesh
          key={`socket-${index}`}
          position={[conn.localOffset[0], 0.06, conn.localOffset[2]]}
          raycast={() => null}
        >
          <sphereGeometry args={[0.1, 12, 12]} />
          <meshBasicMaterial color={wireframeColor} transparent opacity={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function GltfBuildableVisual({
  modelUrl,
  definition,
  renderMode,
  wireframeColor,
  onReady,
}: VisualInnerProps & { modelUrl: string; onReady?: () => void }) {
  const gltf = useGLTF(modelUrl, false, true);
  const normalizedGroup = useMemo(
    () => normalizeBuildableScene(gltf.scene, definition.footprint),
    [gltf.scene, definition.footprint]
  );

  useEffect(() => {
    onReady?.();
  }, [onReady]);

  return (
    <BuildableRenderNode
      sourceGroup={normalizedGroup}
      definition={definition}
      renderMode={renderMode}
      wireframeColor={wireframeColor}
      ownsSourceResources={false}
    />
  );
}

function ProceduralBuildableVisual({
  definition,
  renderMode,
  wireframeColor,
  onReady,
}: VisualInnerProps & { onReady?: () => void }) {
  const proceduralGroup = useMemo(
    () => createProceduralBuildableGroup(definition.id, definition.footprint),
    [definition.id, definition.footprint]
  );

  useEffect(() => {
    onReady?.();
  }, [onReady]);

  return (
    <BuildableRenderNode
      sourceGroup={proceduralGroup}
      definition={definition}
      renderMode={renderMode}
      wireframeColor={wireframeColor}
      ownsSourceResources={true}
    />
  );
}

export function BuildableVisual({
  definition,
  renderMode,
  wireframeColor = '#22c55e',
  onReady,
  loadingFallback,
}: BuildableVisualProps) {
  const fallback = (
    <ProceduralBuildableVisual
      definition={definition}
      renderMode={renderMode}
      wireframeColor={wireframeColor}
      onReady={onReady}
    />
  );

  if (!definition.modelUrl) {
    return fallback;
  }

  return (
    <ModelErrorBoundary fallback={fallback}>
      <Suspense fallback={loadingFallback !== undefined ? loadingFallback : fallback}>
        <GltfBuildableVisual
          modelUrl={definition.modelUrl}
          definition={definition}
          renderMode={renderMode}
          wireframeColor={wireframeColor}
          onReady={onReady}
        />
      </Suspense>
    </ModelErrorBoundary>
  );
}
