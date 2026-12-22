import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  Color,
  Matrix4,
  PlaneGeometry,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from 'three';
import { useInstancedGroup, useModelParts } from '../../../assets/InstancedGroup';
import { useModel } from '../../../assets/useModel';
import { useGameRuntime } from '../../core/runtime';
import { StaticModel } from '../shared/StaticModel';
import { seededRandom } from '../shared/StaticProps';

export const LAKE_Y = -3.1;

const VERTEX = /* glsl */ `
  uniform float uTime;
  varying float vWave;
  varying vec2 vXZ;
  #include <fog_pars_vertex>
  void main() {
    vec3 p = position;
    float w = sin(p.x * 0.8 + uTime * 1.1) * 0.07
            + cos(p.z * 0.7 + uTime * 0.8) * 0.07
            + sin((p.x + p.z) * 0.4 + uTime * 0.6) * 0.05;
    p.y += w;
    vWave = w;
    vXZ = p.xz;
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uTime;
  varying float vWave;
  varying vec2 vXZ;
  #include <fog_pars_fragment>
  void main() {
    float k = smoothstep(-0.1, 0.12, vWave);
    vec3 col = mix(uColorA, uColorB, k);
    float swirl = sin(vXZ.x * 1.7 + vXZ.y * 1.3 + uTime * 0.5) * 0.5 + 0.5;
    col += vec3(0.05, 0.03, 0.015) * swirl;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

/** Hot-cocoa lake: a big plane with GPU wave displacement (no CPU vertex work). */
function ProceduralLake() {
  const resources = useMemo(() => {
    const geometry = new PlaneGeometry(90, 90, 36, 36);
    geometry.rotateX(-Math.PI / 2);
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      fog: true,
      uniforms: UniformsUtils.merge([
        UniformsLib.fog,
        {
          uTime: { value: 0 },
          uColorA: { value: new Color('#5a2f17') },
          uColorB: { value: new Color('#8b5330') },
        },
      ]),
    });
    return { geometry, material };
  }, []);

  useEffect(
    () => () => {
      resources.geometry.dispose();
      resources.material.dispose();
    },
    [resources],
  );

  useFrame(({ clock }) => {
    resources.material.uniforms.uTime.value = clock.elapsedTime;
  });

  return <mesh geometry={resources.geometry} material={resources.material} position={[0, LAKE_Y, 0]} />;
}

/** Floating marshmallows bobbing on the cocoa (visible once tiles fall away). */
function Marshmallows({ count }: { count: number }) {
  const parts = useModelParts('marshmallow');
  const group = useInstancedGroup(parts, count);
  const data = useMemo(() => {
    const rand = seededRandom(1225);
    return Array.from({ length: count }, () => {
      const angle = rand() * Math.PI * 2;
      const radius = 2 + rand() * 12;
      return { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius, phase: rand() * 6.28, spin: rand() * 3 };
    });
  }, [count]);
  const scratch = useMemo(() => ({ m: new Matrix4(), p: new Vector3() }), []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < data.length; i += 1) {
      const d = data[i];
      scratch.m.makeRotationY(d.spin + t * 0.15);
      scratch.p.set(d.x + Math.sin(t * 0.3 + d.phase) * 0.3, LAKE_Y + 0.03 + Math.sin(t * 1.3 + d.phase) * 0.06, d.z);
      scratch.m.setPosition(scratch.p);
      group.setMatrix(i, scratch.m);
    }
    group.commit();
  });

  return <primitive object={group.root} />;
}

export function CocoaLake() {
  const runtime = useGameRuntime();
  const lakeModel = useModel('frosty_lake');
  // The lake GLB is authored with its surface at y = 0 (and already includes marshmallows).
  return (
    <>
      <StaticModel assetKey="frosty_lake" position={[0, LAKE_Y, 0]} fallback={<ProceduralLake />} />
      {lakeModel ? null : <Marshmallows count={runtime.quality.marshmallows} />}
    </>
  );
}
