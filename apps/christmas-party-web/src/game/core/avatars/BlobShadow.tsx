import { CanvasTexture, CircleGeometry, MeshBasicMaterial, type Mesh } from 'three';
import { useMemo, type Ref } from 'react';

/** Cheap blob shadow (low quality tier): one shared geometry/material for every avatar. */
let geometry: CircleGeometry | null = null;
let material: MeshBasicMaterial | null = null;
let texture: CanvasTexture | null = null;

function ensure(): { geometry: CircleGeometry; material: MeshBasicMaterial } {
  if (!geometry) {
    geometry = new CircleGeometry(0.55, 20);
    geometry.rotateX(-Math.PI / 2);
  }
  if (!material) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
      g.addColorStop(0, 'rgba(10,20,50,0.55)');
      g.addColorStop(1, 'rgba(10,20,50,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      texture = new CanvasTexture(canvas);
    }
    material = new MeshBasicMaterial({
      map: texture ?? undefined,
      color: texture ? 0xffffff : 0x0a1432,
      transparent: true,
      opacity: texture ? 1 : 0.3,
      depthWrite: false,
      fog: false,
    });
  }
  return { geometry, material };
}

export function disposeBlobShadow(): void {
  geometry?.dispose();
  material?.dispose();
  texture?.dispose();
  geometry = null;
  material = null;
  texture = null;
}

export function BlobShadow({ meshRef }: { meshRef: Ref<Mesh> }) {
  const assets = useMemo(ensure, []);
  return <mesh ref={meshRef} geometry={assets.geometry} material={assets.material} renderOrder={1} visible={false} />;
}
