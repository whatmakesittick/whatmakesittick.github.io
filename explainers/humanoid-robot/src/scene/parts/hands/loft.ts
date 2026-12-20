import {
  BufferGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  ShapeUtils,
  Vector2,
  Vector3,
} from 'three';

export type Profile = readonly (readonly [radius: number, y: number])[];

const ARC_STEP_RAD = Math.PI / 22;
const SECTION_SIDES = 12;

const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const normal = new Vector3();
const facing = new Vector3();

function capAt(profile: Profile, phi: number, outward: number): BufferGeometry {
  const contour = profile.map(([r, y]) => new Vector2(r, y));
  const faces = ShapeUtils.triangulateShape(contour, []);
  const point = ([r, y]: readonly [number, number], out: Vector3) =>
    out.set(r * Math.sin(phi), y, r * Math.cos(phi));
  facing.set(Math.cos(phi), 0, -Math.sin(phi)).multiplyScalar(outward);
  const positions: number[] = [];
  const normals: number[] = [];
  faces.forEach(([i, j, k]) => {
    point(profile[i], a);
    point(profile[j], b);
    point(profile[k], c);
    normal.subVectors(b, a).cross(c.clone().sub(a));
    const order = normal.dot(facing) >= 0 ? [a, b, c] : [a, c, b];
    order.forEach((v) => positions.push(v.x, v.y, v.z));
    normals.push(...Array.from({ length: 3 }, () => [facing.x, facing.y, facing.z]).flat());
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  return geometry;
}

export function arcShell(profile: Profile, from: number, to: number): BufferGeometry[] {
  const phiStart = Math.PI / 2 - to;
  const phiLength = to - from;
  const segments = Math.max(3, Math.ceil(phiLength / ARC_STEP_RAD));
  const lathe = new LatheGeometry(
    profile.map(([r, y]) => new Vector2(r, y)),
    segments,
    phiStart,
    phiLength,
  );
  return [lathe, capAt(profile, phiStart, -1), capAt(profile, phiStart + phiLength, 1)];
}

export function coverProfile(
  outer: readonly (readonly [number, number])[],
  thickness: number,
  bevel: number,
): Profile {
  const top = outer[0];
  const bottom = outer[outer.length - 1];
  const inner = [...outer].reverse().map(([r, y]): [number, number] => [r - thickness, y]);
  return [
    [bottom[0] - bevel, bottom[1]],
    [bottom[0], bottom[1] + bevel],
    ...outer.slice(1, -1).reverse(),
    [top[0], top[1] - bevel],
    [top[0] - bevel, top[1]],
    [top[0] - thickness + bevel, top[1]],
    [inner[inner.length - 1][0], top[1] - bevel],
    ...inner.slice(1, -1).reverse(),
    [inner[0][0], bottom[1] + bevel],
    [bottom[0] - thickness + bevel, bottom[1]],
  ];
}

export interface Section {
  readonly width: number;
  readonly depth: number;
  readonly x: number;
}

interface Ring {
  readonly y: number;
  readonly share: number;
  readonly depth: number;
  readonly width: number;
}

const DOME_ANGLES = [0.16, 0.5, 0.95, Math.PI / 2];
const DOME_WIDTH = 0.12;

function superellipse(angle: number, power: number): [number, number] {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const exponent = 2 / power;
  return [Math.sign(cos) * Math.abs(cos) ** exponent, Math.sign(sin) * Math.abs(sin) ** exponent];
}

function loftRings(top: number, bottom: number, domeTop: number, domeBottom: number): Ring[] {
  const dome = (angle: number) => ({
    depth: Math.sin(angle),
    width: 1 - DOME_WIDTH * Math.cos(angle),
  });
  const upper = DOME_ANGLES.map((angle) => ({
    y: top - domeTop + domeTop * Math.cos(angle),
    share: 0,
    ...dome(angle),
  }));
  const middle = { y: (top - domeTop + bottom + domeBottom) / 2, share: 0.5, depth: 1, width: 1 };
  const lower = [...DOME_ANGLES].reverse().map((angle) => ({
    y: bottom + domeBottom - domeBottom * Math.cos(angle),
    share: 1,
    ...dome(angle),
  }));
  return [...upper, middle, ...lower];
}

export function taperedLoft(
  top: Section,
  bottom: Section,
  [yTop, yBottom]: readonly [number, number],
  [domeTop, domeBottom]: readonly [number, number],
  power = 2.6,
): BufferGeometry {
  const rings = loftRings(yTop, yBottom, domeTop, domeBottom);
  const positions: number[] = [];
  const mix = (a: number, b: number, share: number) => a + (b - a) * share;
  rings.forEach(({ y, share, depth, width }) => {
    const sectionWidth = mix(top.width, bottom.width, share) * width;
    const sectionDepth = mix(top.depth, bottom.depth, share) * depth;
    const x = mix(top.x, bottom.x, share);
    for (let s = 0; s < SECTION_SIDES; s++) {
      const [u, v] = superellipse((s / SECTION_SIDES) * Math.PI * 2, power);
      positions.push(x + (u * sectionDepth) / 2, y, (v * sectionWidth) / 2);
    }
  });
  const count = rings.length * SECTION_SIDES;
  positions.push(top.x, yTop, 0, bottom.x, yBottom, 0);
  const index: number[] = [];
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < SECTION_SIDES; s++) {
      const p = r * SECTION_SIDES + s;
      const q = r * SECTION_SIDES + ((s + 1) % SECTION_SIDES);
      index.push(p, q, p + SECTION_SIDES, q, q + SECTION_SIDES, p + SECTION_SIDES);
    }
  }
  const last = (rings.length - 1) * SECTION_SIDES;
  for (let s = 0; s < SECTION_SIDES; s++) {
    const next = (s + 1) % SECTION_SIDES;
    index.push(count, next, s, count + 1, last + s, last + next);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
