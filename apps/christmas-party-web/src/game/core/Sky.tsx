import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import type { SkyEnvironment } from '../minigames/ClientMinigameModule';

const VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uBottom;
  varying vec3 vDir;
  void main() {
    float h = smoothstep(-0.05, 0.65, vDir.y);
    gl_FragColor = vec4(mix(uBottom, uTop, h), 1.0);
    #include <colorspace_fragment>
  }
`;

/** Gradient sky dome that follows the camera (fog color = horizon color, so it blends). */
export function Sky({ environment }: { environment: SkyEnvironment }) {
  const resources = useMemo(() => {
    const geometry = new SphereGeometry(300, 20, 12);
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uTop: { value: new Color(environment.skyTop) },
        uBottom: { value: new Color(environment.skyBottom) },
      },
      side: BackSide,
      depthWrite: false,
      fog: false,
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -10;
    return { geometry, material, mesh };
  }, [environment.skyTop, environment.skyBottom]);

  useEffect(
    () => () => {
      resources.geometry.dispose();
      resources.material.dispose();
    },
    [resources],
  );

  useFrame(({ camera }) => {
    resources.mesh.position.copy(camera.position);
  });

  return <primitive object={resources.mesh} />;
}
