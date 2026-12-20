import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type WheelEvent,
} from 'react';
import { Flex, Spinner, Text } from '@chakra-ui/react';
import { Canvas, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { extractStaticItemGroup } from '../arena/character/characterAssets';
import {
  THUMBNAIL_BASE_PADDING,
  type ThumbnailDisplayProfile,
  type ThumbnailItemEntry,
} from '../arena/character/itemThumbnails';
import { useCharacterAssets } from '../arena/character/useCharacterAssets';

export interface ItemStudioPreviewCanvasProps {
  item: ThumbnailItemEntry;
  profile: ThumbnailDisplayProfile;
  onNudgeRotation: (dxRad: number, dyRad: number) => void;
  onZoomChange: (zoom: number) => void;
  onReady?: () => void;
}

interface PreviewItemMeshProps {
  item: ThumbnailItemEntry;
  profile: ThumbnailDisplayProfile;
  onReady?: () => void;
}

function PreviewItemMesh({ item, profile, onReady }: PreviewItemMeshProps) {
  const { browDrawScene, swordScene } = useCharacterAssets();

  useEffect(() => {
    onReady?.();
  }, [onReady]);
  const { camera } = useThree();
  const meshKey = item.meshNames.join('|');

  const centeredGroup = useMemo(() => {
    const extracted = extractStaticItemGroup(
      browDrawScene,
      swordScene,
      item.meshNames,
      1.0
    );
    const inner = extracted.children[0];
    if (!inner || inner.children.length === 0) return null;

    extracted.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(extracted);
    const center = new THREE.Vector3();
    bounds.getCenter(center);
    extracted.position.sub(center);
    return extracted;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [browDrawScene, swordScene, meshKey]);

  const pivot = useMemo(() => new THREE.Group(), []);

  useEffect(() => {
    pivot.clear();
    if (!centeredGroup) return;

    pivot.add(centeredGroup);
    pivot.position.set(0, 0, 0);
    pivot.rotation.set(
      profile.rotation[0],
      profile.rotation[1],
      profile.rotation[2]
    );
    pivot.updateMatrixWorld(true);

    const bounds = new THREE.Box3().setFromObject(pivot);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    bounds.getCenter(center);
    bounds.getSize(size);
    pivot.position.sub(center);

    if (camera instanceof THREE.OrthographicCamera) {
      const halfExtent =
        (Math.max(size.x, size.y, 0.01) * 0.5 * THUMBNAIL_BASE_PADDING) /
        Math.max(0.25, profile.zoom);
      camera.left = -halfExtent;
      camera.right = halfExtent;
      camera.top = halfExtent;
      camera.bottom = -halfExtent;
      camera.position.set(0, 0, 5);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
    }
  }, [pivot, centeredGroup, profile, camera]);

  if (!centeredGroup) return null;
  return <primitive object={pivot} />;
}

export function ItemStudioPreviewCanvas({
  item,
  profile,
  onNudgeRotation,
  onZoomChange,
  onReady,
}: ItemStudioPreviewCanvasProps) {
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  const handleReady = useCallback(() => {
    setIsLoaded(true);
    onReady?.();
  }, [onReady]);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    if (!dragRef.current) return;
    const dx = event.clientX - dragRef.current.x;
    const dy = event.clientY - dragRef.current.y;
    dragRef.current = { x: event.clientX, y: event.clientY };
    onNudgeRotation(dy * 0.012, dx * 0.012);
  };

  const handlePointerUp = (): void => {
    dragRef.current = null;
  };

  const handleWheel = (event: WheelEvent<HTMLDivElement>): void => {
    event.preventDefault();
    const delta = event.deltaY < 0 ? 0.08 : -0.08;
    onZoomChange(profile.zoom + delta);
  };

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        cursor: 'grab',
        touchAction: 'none',
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
    >
      <Canvas
        orthographic
        dpr={[1, 2]}
        camera={{ position: [0, 0, 5], near: 0.1, far: 20, zoom: 1 }}
        style={{ width: '100%', height: '100%', display: 'block' }}
      >
        <ambientLight intensity={1.35} />
        <directionalLight position={[2.2, 3.2, 3.0]} intensity={1.65} color="#ffffff" />
        <directionalLight position={[-2.0, 1.2, -2.2]} intensity={0.95} color="#e2e8f0" />
        <Suspense fallback={null}>
          <PreviewItemMesh item={item} profile={profile} onReady={handleReady} />
        </Suspense>
      </Canvas>

      {!isLoaded && (
        <Flex
          position="absolute"
          inset={0}
          bg="#f5e9d3"
          direction="column"
          align="center"
          justify="center"
          gap={2.5}
          zIndex={5}
        >
          <Spinner size="md" color="#2f5d3a" />
          <Text fontSize="xs" fontWeight="600" color="#52402d">
            Loading 3D item…
          </Text>
        </Flex>
      )}
    </div>
  );
}
