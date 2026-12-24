import { AdditiveBlending, FrontSide, NormalBlending, ShaderMaterial } from 'three';

/** GLSL for the status shells around a sleigh (boost aura, ice shield, golden bell shimmer). */
const SHELL_VERTEX = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocal;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);
    vLocal = position;
    gl_Position = projectionMatrix * mv;
  }
`;

const BOOST_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocal;
  void main() {
    float fres = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vViewDir))), 2.0);
    // Candy-cane stripes streaming backwards along the sleigh.
    float stripes = step(0.5, fract(vLocal.z * 2.2 - uTime * 3.5 + vLocal.x * 1.2));
    vec3 red = vec3(1.0, 0.16, 0.28);
    vec3 white = vec3(1.0, 0.97, 0.92);
    vec3 gold = vec3(1.0, 0.8, 0.2);
    vec3 col = mix(mix(red, white, stripes), gold, fres * 0.55);
    float flicker = 0.75 + 0.25 * sin(uTime * 22.0 + vLocal.z * 4.0);
    float alpha = (0.1 + fres * 0.9) * flicker * uIntensity;
    gl_FragColor = vec4(col, alpha);
  }
`;

const SHIELD_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocal;
  float hash(vec3 p) {
    return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  }
  void main() {
    float fres = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.6);
    // Faceted frost sparkle that slowly drifts.
    vec3 cell = floor(vLocal * 3.2 + vec3(0.0, uTime * 0.4, 0.0));
    float frost = smoothstep(0.82, 1.0, hash(cell));
    float pulse = 0.85 + 0.15 * sin(uTime * 3.0);
    vec3 ice = mix(vec3(0.55, 0.86, 1.0), vec3(0.95, 0.99, 1.0), fres);
    float alpha = (0.18 + fres * 0.55 + frost * 0.5) * pulse * uIntensity;
    gl_FragColor = vec4(ice + frost * 0.4, alpha);
  }
`;

const GOLD_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocal;
  void main() {
    float fres = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.8);
    // A bright band sweeps over the gold shell.
    float sweep = smoothstep(0.82, 1.0, sin(vLocal.y * 5.0 + vLocal.z * 3.0 - uTime * 5.0) * 0.5 + 0.5);
    float twinkle = step(0.97, fract(sin(dot(floor(vLocal * 6.0 + uTime * 2.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453));
    vec3 gold = vec3(1.0, 0.76, 0.18);
    vec3 col = mix(gold, vec3(1.0, 0.97, 0.7), sweep + twinkle);
    float alpha = (0.12 + fres * 0.75 + sweep * 0.45 + twinkle * 0.6) * uIntensity;
    gl_FragColor = vec4(col, alpha);
  }
`;

const DRIFT_READY_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec3 vLocal;
  void main() {
    float fres = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vViewDir))), 2.2);
    float band = smoothstep(0.35, -0.75, vLocal.y);
    float shimmer = 0.72 + 0.28 * sin(uTime * 24.0 + vLocal.z * 6.0);
    vec3 col = mix(vec3(0.05, 0.55, 1.0), vec3(0.3, 0.92, 1.0), fres);
    float alpha = (0.08 + fres * 0.85) * band * shimmer * uIntensity;
    gl_FragColor = vec4(col, alpha);
  }
`;

export type ShellKind = 'boost' | 'shield' | 'gold' | 'driftReady';

const FRAGMENTS: Readonly<Record<ShellKind, string>> = {
  boost: BOOST_FRAGMENT,
  shield: SHIELD_FRAGMENT,
  gold: GOLD_FRAGMENT,
  driftReady: DRIFT_READY_FRAGMENT,
};

export interface ShellUniforms {
  uTime: { value: number };
  uIntensity: { value: number };
}

/** Transparent shell material. Boost and gold are additive glows; the shield is a normal glass bubble. */
export function createShellMaterial(kind: ShellKind): ShaderMaterial {
  const additive = kind !== 'shield';
  return new ShaderMaterial({
    vertexShader: SHELL_VERTEX,
    fragmentShader: FRAGMENTS[kind],
    uniforms: { uTime: { value: 0 }, uIntensity: { value: 0 } } satisfies ShellUniforms,
    transparent: true,
    depthWrite: false,
    blending: additive ? AdditiveBlending : NormalBlending,
    side: FrontSide,
    fog: false,
  });
}

/** Full-screen radial speed streaks (clip-space quad; no camera attachment needed). */
export const SPEED_LINES_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const SPEED_LINES_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uAspect;
  varying vec2 vUv;
  float hash(float n) { return fract(sin(n) * 43758.5453123); }
  void main() {
    vec2 p = vUv;
    p.x *= uAspect;
    float r = length(p);
    float angle = atan(p.y, p.x);
    float slot = floor(angle * 46.0 + floor(uTime * 22.0) * 3.0);
    float n = hash(slot);
    float streak = smoothstep(0.62, 1.0, n);
    float edge = smoothstep(0.55, 1.15, r / max(1.0, uAspect * 0.8));
    float a = streak * edge * uIntensity * 0.75;
    gl_FragColor = vec4(1.0, 0.96, 0.9, a);
  }
`;
