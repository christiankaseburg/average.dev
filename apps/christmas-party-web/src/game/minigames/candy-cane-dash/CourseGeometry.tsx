import { useEffect, useMemo } from 'react';
import { MeshLambertMaterial, type BufferGeometry, type Material } from 'three';
import { createCandyColliders, type BoxCollider } from '@average.dev/christmas-party-shared';
import { useGameRuntime } from '../../core/runtime';
import { boxWithWorldUVs } from '../shared/boxGeometry';
import { getCandyStripeTexture, getSnowTexture } from '../shared/textures';

interface Slab {
  id: string;
  geometry: BufferGeometry;
  material: Material | Material[];
  position: [number, number, number];
}

/** Ground slabs and walls come straight from the shared collider data: visuals cannot drift. */
function buildSlabs(): { slabs: Slab[]; materials: MeshLambertMaterial[]; geometries: BufferGeometry[] } {
  const stripes = new MeshLambertMaterial({
    map: getCandyStripeTexture(),
    color: getCandyStripeTexture() ? '#ffffff' : '#d7263d',
    flatShading: true,
  });
  const snow = new MeshLambertMaterial({
    map: getSnowTexture(),
    color: getSnowTexture() ? '#ffffff' : '#f4f9ff',
    flatShading: true,
  });
  const underside = new MeshLambertMaterial({ color: '#b9d3f2', flatShading: true });
  const groundMaterials = [stripes, stripes, snow, underside, stripes, stripes];

  const boxes = createCandyColliders().filter((c): c is BoxCollider => c.kind === 'box');
  const geometries: BufferGeometry[] = [];
  const slabs = boxes.map((box) => {
    const w = box.maxX - box.minX;
    const h = box.maxY - box.minY;
    const d = box.maxZ - box.minZ;
    const isGround = box.id.startsWith('ground_');
    const geometry = boxWithWorldUVs(w, h, d, isGround ? 4 : 2);
    geometries.push(geometry);
    return {
      id: box.id,
      geometry,
      material: isGround ? groundMaterials : stripes,
      position: [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2, (box.minZ + box.maxZ) / 2] as [
        number,
        number,
        number,
      ],
    };
  });
  return { slabs, materials: [stripes, snow, underside], geometries };
}

export function CourseGeometry() {
  const runtime = useGameRuntime();
  const course = useMemo(buildSlabs, []);

  useEffect(
    () => () => {
      course.geometries.forEach((g) => g.dispose());
      course.materials.forEach((m) => m.dispose());
    },
    [course],
  );

  return (
    <>
      {course.slabs.map((slab) => (
        <mesh
          key={slab.id}
          geometry={slab.geometry}
          material={slab.material}
          position={slab.position}
          receiveShadow={runtime.quality.shadows}
          castShadow={runtime.quality.shadows}
        />
      ))}
    </>
  );
}
