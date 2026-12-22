import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';

const BOX = { x: 40, y: 22, z: 40 } as const;

const VERTEX = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform vec3 uCenter;
  uniform vec3 uSize;
  uniform float uScale;
  varying float vAlpha;
  void main() {
    vec3 base = position * uSize;
    vec3 drift = vec3(
      sin(uTime * 0.4 + aSeed * 6.2831) * 0.6 + uTime * 0.2,
      -uTime * (0.9 + aSeed * 1.1),
      cos(uTime * 0.35 + aSeed * 9.0) * 0.6
    );
    vec3 w = base + drift;
    vec3 world = uCenter + mod(w - uCenter + uSize * 0.5, uSize) - uSize * 0.5;
    vec4 mv = viewMatrix * vec4(world, 1.0);
    gl_Position = projectionMatrix * mv;
    float dist = -mv.z;
    gl_PointSize = clamp((0.07 + 0.07 * aSeed) * uScale / max(0.5, dist), 1.5, 14.0);
    vAlpha = smoothstep(70.0, 25.0, dist) * 0.9;
  }
`;

const FRAGMENT = /* glsl */ `
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = dot(c, c);
    if (d > 0.25) discard;
    gl_FragColor = vec4(1.0, 1.0, 1.0, vAlpha * smoothstep(0.25, 0.08, d));
  }
`;

/** Falling snow: a single `Points` draw call animated entirely in the vertex shader. */
export function Snowfall({ count }: { count: number }) {
  const resources = useMemo(() => {
    const geometry = new BufferGeometry();
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = Math.random();
      positions[i * 3 + 1] = Math.random();
      positions[i * 3 + 2] = Math.random();
      seeds[i] = Math.random();
    }
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('aSeed', new BufferAttribute(seeds, 1));
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uCenter: { value: new Vector3() },
        uSize: { value: new Vector3(BOX.x, BOX.y, BOX.z) },
        uScale: { value: 600 },
      },
      transparent: true,
      depthWrite: false,
    });
    const points = new Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 6;
    return { geometry, material, points, forward: new Vector3() };
  }, [count]);

  useEffect(
    () => () => {
      resources.geometry.dispose();
      resources.material.dispose();
    },
    [resources],
  );

  useFrame(({ camera, clock, size, gl }) => {
    const u = resources.material.uniforms;
    u.uTime.value = clock.elapsedTime;
    camera.getWorldDirection(resources.forward);
    (u.uCenter.value as Vector3).copy(camera.position).addScaledVector(resources.forward, 14);
    const fov = (camera as { fov?: number }).fov ?? 50;
    u.uScale.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan((fov * Math.PI) / 360));
  });

  return <primitive object={resources.points} />;
}
