import type { GameEvent } from '@average.dev/christmas-party-shared';
import { CanvasTexture, DoubleSide, ShaderMaterial, SRGBColorSpace, type Texture } from 'three';

const POPUP_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 worldCenter = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float sx = length(modelMatrix[0].xyz);
    float sy = length(modelMatrix[1].xyz);
    vec4 mvCenter = viewMatrix * worldCenter;
    gl_Position = projectionMatrix * (mvCenter + vec4(position.x * sx, position.y * sy, 0.0, 0.0));
  }
`;

const POPUP_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uAlpha;
  varying vec2 vUv;
  void main() {
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.02 || uAlpha < 0.02) discard;
    float shinePos = fract(uTime * 1.35) * 1.8 - 0.4;
    float sheen = smoothstep(0.18, 0.0, abs((vUv.x + vUv.y * 0.35) - shinePos));
    vec3 col = tex.rgb + vec3(1.0, 0.98, 0.86) * sheen * 0.45;
    gl_FragColor = vec4(col, tex.a * uAlpha);
  }
`;

export interface PointsPopupUniforms {
  uMap: { value: Texture | null };
  uTime: { value: number };
  uAlpha: { value: number };
}

const textureCache = new Map<number, CanvasTexture>();

/** Crisp, high-contrast `+{points}` texture cached per point value. */
export function getPointsLabelTexture(points: number): CanvasTexture | null {
  const key = Math.max(1, Math.round(points));
  const cached = textureCache.get(key);
  if (cached) return cached;
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const text = `+${key}`;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = '900 94px Fredoka, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  // Dark outline so gold text reads crisply against bright snow
  ctx.strokeStyle = '#5a2d00';
  ctx.lineWidth = 18;
  ctx.strokeText(text, 128, 68);

  const grad = ctx.createLinearGradient(0, 22, 0, 108);
  grad.addColorStop(0, '#fff7b2');
  grad.addColorStop(0.55, '#ffd23f');
  grad.addColorStop(1, '#f29f05');
  ctx.fillStyle = grad;
  ctx.fillText(text, 128, 68);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  textureCache.set(key, texture);
  return texture;
}

export function disposePointsTextures(): void {
  textureCache.forEach((tex) => tex.dispose());
  textureCache.clear();
}

/** Returns point gain ONLY when the local player (`selfId`) eats an item or rival player. */
export function extractLocalCoinGain(event: GameEvent, selfId: string): number {
  if (!selfId) return 0;
  if (event.type === 'feast_eat_item' && event.sessionId === selfId) {
    return Math.max(0, event.points);
  }
  if (event.type === 'feast_eat_player' && event.eaterId === selfId) {
    return Math.max(0, event.points);
  }
  return 0;
}

/** Custom GLSL ShaderMaterial rendering billboarding `+{points}` text with a golden shine sweep. */
export function createPointsPopupMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: POPUP_VERTEX,
    fragmentShader: POPUP_FRAGMENT,
    uniforms: {
      uMap: { value: null },
      uTime: { value: 0 },
      uAlpha: { value: 0 },
    } satisfies PointsPopupUniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: DoubleSide,
    fog: false,
  });
}
