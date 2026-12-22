import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2, Vector3 } from 'three';
import { FULL_TURN } from '@core/math';
import { lathe, superPow } from '../geometry/shapes';
import type { Profile } from '../geometry/shapes';

export interface Section {
  readonly width: number;
  readonly depth: number;
  readonly x: number;
}

const ARC_STEP_RAD = Math.PI / 22;
const SECTION_SIDES = 12;
const DOME_ANGLES = [0.16, 0.5, 0.95, Math.PI / 2];
const DOME_WIDTH = 0.12;
const normal = new Vector3();
const facing = new Vector3();

function geometryOf(positions: number[]): BufferGeometry {
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(positions, 3));
}

function capAt(profile: Profile, phi: number, outward: number): BufferGeometry {
  const corners = profile.map(([r, y]) => new Vector3(r * Math.sin(phi), y, r * Math.cos(phi)));
  const contour = profile.map(([r, y]) => new Vector2(r, y));
  facing.set(Math.cos(phi), 0, -Math.sin(phi)).multiplyScalar(outward);
  const positions: number[] = [];
  ShapeUtils.triangulateShape(contour, []).forEach((face) => {
    const [a, b, c] = face.map((i) => corners[i]);
    normal.subVectors(b, a).cross(c.clone().sub(a));
    const order = normal.dot(facing) >= 0 ? [a, b, c] : [a, c, b];
    order.forEach((v) => positions.push(v.x, v.y, v.z));
  });
  const normals = positions.map((_, i) => facing.getComponent(i % 3));
  return geometryOf(positions).setAttribute('normal', new Float32BufferAttribute(normals, 3));
}

export function arcShell(profile: Profile, from: number, to: number): BufferGeometry[] {
  const phiStart = Math.PI / 2 - to;
  const phiLength = to - from;
  const segments = Math.max(3, Math.ceil(phiLength / ARC_STEP_RAD));
  return [
    lathe(profile, segments, phiStart, phiLength),
    capAt(profile, phiStart, -1),
    capAt(profile, phiStart + phiLength, 1),
  ];
}

export function coverProfile(outer: Profile, thickness: number, bevel: number): Profile {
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

function loftRings(top: number, bottom: number, domeTop: number, domeBottom: number) {
  const dome = (angle: number, y: number, share: number) => ({
    y,
    share,
    depth: Math.sin(angle),
    width: 1 - DOME_WIDTH * Math.cos(angle),
  });
  return [
    ...DOME_ANGLES.map((a) => dome(a, top - domeTop + domeTop * Math.cos(a), 0)),
    { y: (top - domeTop + bottom + domeBottom) / 2, share: 0.5, depth: 1, width: 1 },
    ...[...DOME_ANGLES]
      .reverse()
      .map((a) => dome(a, bottom + domeBottom - domeBottom * Math.cos(a), 1)),
  ];
}

export function taperedLoft(
  top: Section,
  bottom: Section,
  [yTop, yBottom]: readonly [number, number],
  [domeTop, domeBottom]: readonly [number, number],
  power = 2.6,
): BufferGeometry {
  const rings = loftRings(yTop, yBottom, domeTop, domeBottom);
  const mix = (a: number, b: number, share: number) => a + (b - a) * share;
  const positions: number[] = [];
  rings.forEach(({ y, share, depth, width }) => {
    const sectionWidth = mix(top.width, bottom.width, share) * width;
    const sectionDepth = mix(top.depth, bottom.depth, share) * depth;
    const x = mix(top.x, bottom.x, share);
    for (let s = 0; s < SECTION_SIDES; s++) {
      const angle = (s / SECTION_SIDES) * FULL_TURN;
      const u = superPow(Math.cos(angle), 2 / power);
      const v = superPow(Math.sin(angle), 2 / power);
      positions.push(x + (u * sectionDepth) / 2, y, (v * sectionWidth) / 2);
    }
  });
  const count = rings.length * SECTION_SIDES;
  const last = count - SECTION_SIDES;
  positions.push(top.x, yTop, 0, bottom.x, yBottom, 0);
  const index: number[] = [];
  const caps: number[] = [];
  for (let p = 0; p < count; p++) {
    const s = p % SECTION_SIDES;
    const q = p - s + ((s + 1) % SECTION_SIDES);
    if (p < last) index.push(p, q, p + SECTION_SIDES, q, q + SECTION_SIDES, p + SECTION_SIDES);
    else caps.push(count, q - last, s, count + 1, p, q);
  }
  index.push(...caps);
  const geometry = geometryOf(positions);
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
