import {
  BoxGeometry,
  BufferGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  Matrix4,
  MeshLambertMaterial,
  OctahedronGeometry,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PartDef } from './parts';

/**
 * Procedural stand-ins for every logical prop key. Used whenever a GLB (or the whole manifest) is
 * missing so the game is always fully playable and always looks cozy and playful. All sizes match
 * the asset contract in the README, so a real model drops in without any gameplay change.
 */

type Vec3 = readonly [number, number, number];

interface Item {
  geo: BufferGeometry;
  pos?: Vec3;
  rot?: Vec3;
}

const materials = new Map<string, MeshLambertMaterial>();
const partCache = new Map<string, PartDef[]>();

function material(color: string): MeshLambertMaterial {
  let mat = materials.get(color);
  if (!mat) {
    mat = new MeshLambertMaterial({ color, flatShading: true });
    materials.set(color, mat);
  }
  return mat;
}

const scratchPos = new Vector3();
const scratchQuat = new Quaternion();
const scratchEuler = new Euler();
const unitScale = new Vector3(1, 1, 1);

function itemMatrix(item: Item, out: Matrix4): Matrix4 {
  const [px, py, pz] = item.pos ?? [0, 0, 0];
  const [rx, ry, rz] = item.rot ?? [0, 0, 0];
  scratchPos.set(px, py, pz);
  scratchQuat.setFromEuler(scratchEuler.set(rx, ry, rz));
  return out.compose(scratchPos, scratchQuat, unitScale);
}

/** Merges several primitives of the same color into a single part (= a single draw call). */
function composite(color: string, items: Item[], perInstanceColor = false): PartDef {
  const matrix = new Matrix4();
  const pieces = items.map((item) => {
    const transformed = item.geo.clone().applyMatrix4(itemMatrix(item, matrix));
    const geometry = transformed.index ? transformed.toNonIndexed() : transformed;
    if (geometry !== transformed) transformed.dispose();
    item.geo.dispose();
    return geometry;
  });
  const merged = mergeGeometries(pieces, false) ?? new BufferGeometry();
  pieces.forEach((g) => g.dispose());
  return { geometry: merged, material: material(color), local: new Matrix4(), perInstanceColor };
}

const box = (w: number, h: number, d: number): BufferGeometry => new BoxGeometry(w, h, d);
const sphere = (r: number): BufferGeometry => new SphereGeometry(r, 12, 8);
const cyl = (rTop: number, rBottom: number, h: number, seg = 10): BufferGeometry =>
  new CylinderGeometry(rTop, rBottom, h, seg);
const cone = (r: number, h: number, seg = 9): BufferGeometry => new ConeGeometry(r, h, seg);
const torus = (r: number, tube: number): BufferGeometry => new TorusGeometry(r, tube, 6, 14);
const capsule = (r: number, len: number): BufferGeometry => new CapsuleGeometry(r, len, 4, 8);
const octa = (r: number): BufferGeometry => new OctahedronGeometry(r, 0);

const RED = '#d7263d';
const GREEN = '#2f9e5b';
const GOLD = '#ffc933';
const WHITE = '#f6fbff';
const BROWN = '#7a4a2a';
const DARK = '#2b2b3a';
const ORANGE = '#ff8a1f';
const HALF_PI = Math.PI / 2;

function frostyTile(): PartDef[] {
  return [
    composite('#ffffff', [{ geo: box(1.9, 0.5, 1.9), pos: [0, -0.25, 0] }], true),
    composite(GOLD, [
      { geo: box(1.94, 0.52, 0.3), pos: [0, -0.24, 0] },
      { geo: box(0.3, 0.51, 1.94), pos: [0, -0.245, 0] },
      { geo: octa(0.2), pos: [0, 0.12, 0] },
    ]),
  ];
}

function sweeper(): PartDef[] {
  const stripes: Item[] = [];
  for (let i = 0; i < 6; i += 1) {
    stripes.push({ geo: box(0.3, 0.3, 0.36), pos: [0, 0.6, -3.8 + i * 1.52] });
  }
  const poleRings: Item[] = [0.45, 1.05, 1.65, 2.2].map((y) => ({
    geo: cyl(0.25, 0.25, 0.3),
    pos: [0, y, 0] as Vec3,
  }));
  return [
    composite(WHITE, [
      { geo: cyl(0.2, 0.24, 2.6), pos: [0, 1.3, 0] },
      { geo: box(0.26, 0.26, 8.4), pos: [0, 0.6, 0] },
    ]),
    composite(RED, [
      { geo: cyl(0.55, 0.6, 0.3), pos: [0, 0.15, 0] },
      ...poleRings,
      ...stripes,
      { geo: sphere(0.55), pos: [0, 0.6, 4.2] },
      { geo: cyl(0.12, 0.12, 0.18), pos: [0, 1.25, -4.2] },
    ]),
    composite(GOLD, [
      { geo: sphere(0.55), pos: [0, 0.6, -4.2] },
      { geo: cyl(0.12, 0.12, 0.18), pos: [0, 1.25, 4.2] },
      { geo: sphere(0.18), pos: [0, 2.7, 0] },
    ]),
  ];
}

function slidingPresent(): PartDef[] {
  return [
    composite(RED, [{ geo: box(2.6, 1.0, 1.2), pos: [0, 0.5, 0] }]),
    composite(GOLD, [
      { geo: box(0.36, 1.04, 1.24), pos: [0, 0.5, 0] },
      { geo: box(2.64, 0.96, 0.3), pos: [0, 0.5, 0] },
      { geo: octa(0.3), pos: [0, 1.15, 0] },
    ]),
  ];
}

function bumperSnowman(): PartDef[] {
  return [
    composite(WHITE, [
      { geo: sphere(0.9), pos: [0, 0.8, 0] },
      { geo: sphere(0.62), pos: [0, 1.75, 0] },
      { geo: sphere(0.42), pos: [0, 2.5, 0] },
    ]),
    composite(ORANGE, [{ geo: cone(0.1, 0.5), pos: [0, 2.5, 0.55], rot: [HALF_PI, 0, 0] }]),
    composite(DARK, [
      { geo: sphere(0.06), pos: [-0.14, 2.62, 0.38] },
      { geo: sphere(0.06), pos: [0.14, 2.62, 0.38] },
      { geo: sphere(0.08), pos: [0, 1.95, 0.58] },
      { geo: sphere(0.08), pos: [0, 1.65, 0.62] },
      { geo: cyl(0.3, 0.3, 0.45), pos: [0, 3.0, 0] },
    ]),
    composite(RED, [{ geo: torus(0.42, 0.1), pos: [0, 2.15, 0], rot: [HALF_PI, 0, 0] }]),
  ];
}

function arch(beamColor: string, checkered: boolean): PartDef[] {
  const rings: Item[] = [];
  for (const x of [-5, 5]) {
    for (const y of [0.6, 1.6, 2.6, 3.6]) {
      rings.push({ geo: cyl(0.42, 0.42, 0.4), pos: [x, y, 0] });
    }
  }
  const parts: PartDef[] = [
    composite(WHITE, [
      { geo: cyl(0.36, 0.4, 4.4), pos: [-5, 2.2, 0] },
      { geo: cyl(0.36, 0.4, 4.4), pos: [5, 2.2, 0] },
    ]),
    composite(RED, rings),
    composite(beamColor, [{ geo: box(10.8, 0.9, 0.9), pos: [0, 4.6, 0] }]),
  ];
  if (checkered) {
    const blocks: Item[] = [];
    for (let i = 0; i < 18; i += 1) {
      const row = i % 2;
      blocks.push({ geo: box(0.6, 0.45, 0.94), pos: [-5.1 + i * 0.6, 4.6 + (row ? -0.225 : 0.225), 0] });
    }
    parts.push(composite(DARK, blocks));
  }
  return parts;
}

function christmasTree(): PartDef[] {
  return [
    composite(BROWN, [{ geo: cyl(0.2, 0.28, 0.9), pos: [0, 0.45, 0] }]),
    composite(GREEN, [
      { geo: cone(1.5, 1.8), pos: [0, 1.8, 0] },
      { geo: cone(1.15, 1.6), pos: [0, 2.8, 0] },
      { geo: cone(0.8, 1.4), pos: [0, 3.7, 0] },
    ]),
    composite(GOLD, [
      { geo: octa(0.26), pos: [0, 4.6, 0] },
      { geo: sphere(0.14), pos: [0.9, 1.5, 0.7] },
      { geo: sphere(0.14), pos: [-0.5, 2.5, 0.7] },
    ]),
    composite(RED, [
      { geo: sphere(0.15), pos: [-0.9, 1.4, 0.7] },
      { geo: sphere(0.15), pos: [0.5, 2.4, 0.6] },
      { geo: sphere(0.15), pos: [0, 3.4, 0.5] },
    ]),
  ];
}

function presentStack(): PartDef[] {
  return [
    composite(RED, [{ geo: box(1.0, 0.8, 1.0), pos: [0, 0.4, 0] }]),
    composite('#2f7fd7', [{ geo: box(0.7, 0.6, 0.7), pos: [0.9, 0.3, 0.3] }]),
    composite(GREEN, [{ geo: box(0.7, 0.55, 0.7), pos: [0.1, 1.07, 0.05] }]),
    composite(GOLD, [
      { geo: box(0.2, 0.84, 1.04), pos: [0, 0.4, 0] },
      { geo: box(0.74, 0.64, 0.2), pos: [0.9, 0.3, 0.3] },
      { geo: octa(0.16), pos: [0.1, 1.45, 0.05] },
    ]),
  ];
}

function candyCane(): PartDef[] {
  return [
    composite(WHITE, [{ geo: cyl(0.1, 0.1, 1.4), pos: [0, 0.7, 0] }]),
    composite(RED, [
      { geo: cyl(0.11, 0.11, 0.25), pos: [0, 0.25, 0] },
      { geo: cyl(0.11, 0.11, 0.25), pos: [0, 0.85, 0] },
      { geo: torus(0.3, 0.1), pos: [0.3, 1.4, 0] },
    ]),
  ];
}

function snowPile(): PartDef[] {
  return [
    composite(WHITE, [
      { geo: sphere(0.7), pos: [0, 0.1, 0] },
      { geo: sphere(0.5), pos: [0.6, 0.0, 0.2] },
      { geo: sphere(0.4), pos: [-0.5, 0.0, -0.2] },
    ]),
  ];
}

function lampPost(): PartDef[] {
  return [
    composite(DARK, [
      { geo: cyl(0.08, 0.12, 3.0), pos: [0, 1.5, 0] },
      { geo: cyl(0.25, 0.2, 0.2), pos: [0, 3.1, 0] },
    ]),
    composite('#ffe9a6', [{ geo: sphere(0.28), pos: [0, 3.4, 0] }]),
  ];
}

function marshmallow(): PartDef[] {
  return [
    composite('#fff1e0', [{ geo: cyl(0.24, 0.24, 0.2, 8), pos: [0, 0.1, 0] }]),
    composite('#ffb3c7', [{ geo: cyl(0.1, 0.1, 0.22, 6), pos: [0.0, 0.1, 0] }]),
  ];
}

function flag(): PartDef[] {
  return [
    composite(WHITE, [{ geo: cyl(0.05, 0.05, 2.6), pos: [0, 1.3, 0] }]),
    composite(GOLD, [{ geo: box(0.05, 0.6, 1.0), pos: [0, 2.2, 0.5] }]),
  ];
}


const SKIN = '#ffcfa3';

function gingerbread(): PartDef[] {
  return [
    composite('#b8742f', [
      { geo: capsule(0.3, 0.45), pos: [0, 0.6, 0] },
      { geo: sphere(0.1), pos: [-0.36, 0.62, 0] },
      { geo: sphere(0.1), pos: [0.36, 0.62, 0] },
      { geo: sphere(0.12), pos: [-0.14, 0.1, 0] },
      { geo: sphere(0.12), pos: [0.14, 0.1, 0] },
      { geo: sphere(0.1), pos: [-0.2, 1.16, 0] },
      { geo: sphere(0.1), pos: [0.2, 1.16, 0] },
    ]),
    composite(WHITE, [
      { geo: torus(0.3, 0.04), pos: [0, 0.4, 0], rot: [HALF_PI, 0, 0] },
      { geo: sphere(0.06), pos: [-0.38, 0.62, 0.02] },
      { geo: sphere(0.06), pos: [0.38, 0.62, 0.02] },
      { geo: box(0.2, 0.035, 0.03), pos: [0, 0.78, 0.29] },
    ]),
    composite(DARK, [
      { geo: sphere(0.045), pos: [-0.11, 0.92, 0.27] },
      { geo: sphere(0.045), pos: [0.11, 0.92, 0.27] },
    ]),
    composite(RED, [
      { geo: sphere(0.05), pos: [0, 0.62, 0.3] },
      { geo: sphere(0.05), pos: [0, 0.2 + 0.1, 0.3] },
    ]),
    composite(GREEN, [{ geo: sphere(0.05), pos: [0, 0.46, 0.3] }]),
  ];
}

function snowman(): PartDef[] {
  return [
    composite(WHITE, [
      { geo: sphere(0.32), pos: [0, 0.32, 0] },
      { geo: sphere(0.24), pos: [0, 0.75, 0] },
      { geo: sphere(0.18), pos: [0, 1.08, 0] },
    ]),
    composite(ORANGE, [{ geo: cone(0.04, 0.2), pos: [0, 1.06, 0.26], rot: [HALF_PI, 0, 0] }]),
    composite(DARK, [
      { geo: sphere(0.03), pos: [-0.07, 1.13, 0.16] },
      { geo: sphere(0.03), pos: [0.07, 1.13, 0.16] },
      { geo: sphere(0.035), pos: [0, 0.8, 0.23] },
      { geo: sphere(0.035), pos: [0, 0.65, 0.24] },
      { geo: cyl(0.12, 0.12, 0.2), pos: [0, 1.32, 0] },
      { geo: cyl(0.22, 0.22, 0.03), pos: [0, 1.22, 0] },
    ]),
    composite(RED, [
      { geo: torus(0.19, 0.05), pos: [0, 0.92, 0], rot: [HALF_PI, 0, 0] },
      { geo: box(0.1, 0.22, 0.05), pos: [0.12, 0.78, 0.18] },
    ]),
  ];
}

function santa(): PartDef[] {
  return [
    composite(RED, [
      { geo: capsule(0.3, 0.4), pos: [0, 0.52, 0] },
      { geo: sphere(0.1), pos: [-0.36, 0.55, 0] },
      { geo: sphere(0.1), pos: [0.36, 0.55, 0] },
      { geo: cone(0.2, 0.34), pos: [0, 1.38, 0] },
    ]),
    composite(WHITE, [
      { geo: cyl(0.31, 0.31, 0.06), pos: [0, 0.14, 0] },
      { geo: sphere(0.18), pos: [0, 0.88, 0.12] },
      { geo: cyl(0.21, 0.21, 0.07), pos: [0, 1.2, 0] },
      { geo: sphere(0.07), pos: [0, 1.56, 0] },
    ]),
    composite(SKIN, [{ geo: sphere(0.19), pos: [0, 1.02, 0.02] }]),
    composite(DARK, [
      { geo: cyl(0.31, 0.31, 0.08), pos: [0, 0.46, 0] },
      { geo: sphere(0.035), pos: [-0.08, 1.08, 0.18] },
      { geo: sphere(0.035), pos: [0.08, 1.08, 0.18] },
    ]),
    composite(GOLD, [{ geo: box(0.1, 0.08, 0.04), pos: [0, 0.46, 0.31] }]),
  ];
}

function grumpy(): PartDef[] {
  return [
    composite('#5cb338', [
      { geo: capsule(0.3, 0.45), pos: [0, 0.6, 0] },
      { geo: sphere(0.1), pos: [-0.36, 0.55, 0] },
      { geo: sphere(0.1), pos: [0.36, 0.55, 0] },
      { geo: sphere(0.13), pos: [-0.14, 0.1, 0.05] },
      { geo: sphere(0.13), pos: [0.14, 0.1, 0.05] },
    ]),
    composite(RED, [{ geo: cone(0.22, 0.4), pos: [0, 1.36, -0.02], rot: [-0.25, 0, 0] }]),
    composite(WHITE, [
      { geo: cyl(0.23, 0.23, 0.07), pos: [0, 1.17, 0] },
      { geo: sphere(0.07), pos: [0, 1.52, -0.12] },
    ]),
    composite('#ffe34d', [
      { geo: sphere(0.06), pos: [-0.12, 0.92, 0.25] },
      { geo: sphere(0.06), pos: [0.12, 0.92, 0.25] },
    ]),
    composite(DARK, [
      { geo: box(0.2, 0.03, 0.03), pos: [0, 0.74, 0.29], rot: [0, 0, 0.0] },
      { geo: box(0.1, 0.025, 0.03), pos: [-0.12, 1.0, 0.27], rot: [0, 0, 0.5] },
      { geo: box(0.1, 0.025, 0.03), pos: [0.12, 1.0, 0.27], rot: [0, 0, -0.5] },
    ]),
  ];
}

function scrooge(): PartDef[] {
  return [
    composite('#3d3556', [
      { geo: capsule(0.28, 0.48), pos: [0, 0.52, 0] },
      { geo: sphere(0.095), pos: [-0.34, 0.55, 0] },
      { geo: sphere(0.095), pos: [0.34, 0.55, 0] },
      { geo: sphere(0.12), pos: [-0.13, 0.09, 0.04] },
      { geo: sphere(0.12), pos: [0.13, 0.09, 0.04] },
    ]),
    composite(SKIN, [{ geo: sphere(0.2), pos: [0, 0.98, 0.02] }]),
    composite(WHITE, [
      { geo: sphere(0.09), pos: [-0.18, 0.94, 0.06] },
      { geo: sphere(0.09), pos: [0.18, 0.94, 0.06] },
      { geo: box(0.1, 0.03, 0.04), pos: [-0.08, 1.09, 0.2], rot: [0, 0, 0.35] },
      { geo: box(0.1, 0.03, 0.04), pos: [0.08, 1.09, 0.2], rot: [0, 0, -0.35] },
    ]),
    composite(RED, [
      { geo: torus(0.21, 0.055), pos: [0, 0.82, 0], rot: [HALF_PI, 0, 0] },
      { geo: box(0.09, 0.24, 0.05), pos: [0.13, 0.68, 0.2] },
    ]),
    composite(DARK, [
      { geo: cyl(0.24, 0.24, 0.04), pos: [0, 1.18, 0] },
      { geo: cyl(0.15, 0.14, 0.34), pos: [0, 1.36, 0] },
      { geo: sphere(0.03), pos: [-0.08, 1.02, 0.19] },
      { geo: sphere(0.03), pos: [0.08, 1.02, 0.19] },
    ]),
    composite(GOLD, [
      { geo: cyl(0.148, 0.148, 0.05), pos: [0, 1.24, 0] },
      { geo: sphere(0.035), pos: [0, 0.6, 0.27] },
      { geo: sphere(0.035), pos: [0, 0.48, 0.28] },
      { geo: torus(0.055, 0.012), pos: [-0.08, 1.02, 0.2] },
      { geo: torus(0.055, 0.012), pos: [0.08, 1.02, 0.2] },
    ]),
  ];
}

function jumpRamp(): PartDef[] {
  return [
    composite('#d7ebf9', [{ geo: box(5.5, 1.4, 7.0), pos: [0, 0.7, 0], rot: [-0.24, 0, 0] }]),
    composite(RED, [
      { geo: box(0.3, 0.6, 7.0), pos: [-2.6, 0.85, 0], rot: [-0.24, 0, 0] },
      { geo: box(0.3, 0.6, 7.0), pos: [2.6, 0.85, 0], rot: [-0.24, 0, 0] },
    ]),
    composite(GOLD, [{ geo: box(5.2, 0.16, 0.45), pos: [0, 1.68, 3.25] }]),
  ];
}

function slalomGate(): PartDef[] {
  return [
    composite(WHITE, [{ geo: cyl(0.08, 0.09, 2.0), pos: [0, 1.0, 0] }]),
    composite(RED, [
      { geo: cyl(0.09, 0.09, 0.35), pos: [0, 0.45, 0] },
      { geo: cyl(0.09, 0.09, 0.35), pos: [0, 1.25, 0] },
      { geo: box(0.75, 0.45, 0.08), pos: [0.42, 1.72, 0] },
    ]),
    composite(GOLD, [{ geo: sphere(0.13), pos: [0, 2.08, 0] }]),
  ];
}

function snowRock(): PartDef[] {
  return [
    composite('#6f7f93', [
      { geo: octa(0.95), pos: [0, 0.72, 0] },
      { geo: octa(0.55), pos: [0.58, 0.38, 0.28] },
    ]),
    composite(WHITE, [{ geo: octa(0.68), pos: [0, 1.28, -0.05] }]),
  ];
}

function peppermint(): PartDef[] {
  return [
    composite(WHITE, [{ geo: cyl(0.36, 0.36, 0.16, 10), pos: [0, 0.28, 0], rot: [Math.PI / 2, 0, 0] }]),
    composite(RED, [{ geo: cyl(0.16, 0.16, 0.2, 8), pos: [0, 0.28, 0], rot: [Math.PI / 2, 0, 0] }]),
  ];
}

function gingerCookie(): PartDef[] {
  return [
    composite('#b8692a', [
      { geo: box(0.46, 0.48, 0.18), pos: [0, 0.46, 0] },
      { geo: sphere(0.24), pos: [0, 0.88, 0] },
    ]),
    composite(RED, [{ geo: sphere(0.08), pos: [0, 0.42, 0.12] }]),
  ];
}

function cocoaMug(): PartDef[] {
  return [
    composite(RED, [{ geo: cyl(0.46, 0.46, 0.72, 10), pos: [0, 0.36, 0] }]),
    composite(GOLD, [{ geo: cyl(0.49, 0.49, 0.08, 10), pos: [0, 0.7, 0] }]),
    composite(WHITE, [{ geo: sphere(0.26), pos: [0, 0.82, 0] }]),
  ];
}

const BUILDERS: Readonly<Record<string, () => PartDef[]>> = {
  frosty_tile: frostyTile,
  sweeper,
  sliding_present: slidingPresent,
  bumper_snowman: bumperSnowman,
  start_arch: () => arch(GREEN, false),
  finish_arch: () => arch(WHITE, true),
  christmas_tree: christmasTree,
  present_stack: presentStack,
  candy_cane: candyCane,
  snow_pile: snowPile,
  lamp_post: lampPost,
  checkpoint_flag: flag,
  marshmallow,
  character_gingerbread: gingerbread,
  character_snowman: snowman,
  character_santa: santa,
  character_grumpy: grumpy,
  character_scrooge: scrooge,
  jump_ramp: jumpRamp,
  slalom_gate: slalomGate,
  snow_rock: snowRock,
  peppermint,
  ginger_cookie: gingerCookie,
  cocoa_mug: cocoaMug,
};

/** Placeholder parts for a logical asset key (cached). Unknown keys return an empty list. */
export function getPlaceholderParts(key: string): PartDef[] {
  const cached = partCache.get(key);
  if (cached) return cached;
  const parts = BUILDERS[key]?.() ?? [];
  partCache.set(key, parts);
  return parts;
}

export function hasPlaceholder(key: string): boolean {
  return key in BUILDERS;
}

/** Frees every placeholder geometry/material (call when the game canvas unmounts). */
export function disposePlaceholders(): void {
  partCache.forEach((parts) => parts.forEach((p) => p.geometry.dispose()));
  partCache.clear();
  materials.forEach((m) => m.dispose());
  materials.clear();
}

export { material as placeholderMaterial };
