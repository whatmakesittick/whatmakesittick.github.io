import { CylinderGeometry, Matrix4, SphereGeometry, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TAU, bar, box, paint, rgb, rod } from './geometry';
import type { Rgb } from './geometry';

type Xyz = readonly [number, number, number];

const SEAM = rgb('#1d2124');
const STEEL = rgb('#7d8489');
const CABLE = rgb('#202224');
const GLASS = rgb('#24384a');
const DOME_RISE = 0.42;
const UP = new Vector3(0, 1, 0);

const shade = (colour: Rgb, k: number): Rgb => [colour[0] * k, colour[1] * k, colour[2] * k];
const at = (x: number, y: number, z: number) => new Vector3(x, y, z);

function alongAxis(from: Vector3, to: Vector3): Matrix4 {
  const y = to.clone().sub(from).normalize();
  const helper = Math.abs(y.y) > 0.99 ? new Vector3(1, 0, 0) : UP;
  const x = new Vector3().crossVectors(helper, y).normalize();
  const z = new Vector3().crossVectors(x, y).normalize();
  return new Matrix4().makeBasis(x, y, z).setPosition(from);
}

export function tank(from: Vector3, to: Vector3, r: number, colour: Rgb): BufferGeometry[] {
  const length = from.distanceTo(to);
  const frame = alongAxis(from, to);
  const dome = (flip: boolean) =>
    paint(
      new SphereGeometry(r, 18, 5, 0, TAU, 0, Math.PI / 2)
        .scale(1, DOME_RISE, 1)
        .rotateX(flip ? Math.PI : 0)
        .translate(0, flip ? 0 : length, 0)
        .applyMatrix4(frame),
      colour,
    );
  const parts = [rod(from, to, r, colour, 18, true), dome(false), dome(true)];
  [0.12, 0.5, 0.88].forEach((t) => {
    const centre = from.clone().lerp(to, t);
    const step = to.clone().sub(from).setLength(0.05);
    parts.push(rod(centre.clone().sub(step), centre.add(step), r + 0.03, shade(colour, 0.8), 18));
  });
  const nozzle = from.clone().lerp(to, 0.7);
  const outward = new Vector3(0, 1, 0).applyMatrix4(new Matrix4().extractRotation(frame));
  const side = Math.abs(outward.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  parts.push(rod(nozzle, nozzle.clone().addScaledVector(side, r + 0.22), 0.07, STEEL, 8));
  return parts;
}

export function saddles(from: Vector3, to: Vector3, r: number, floor: number): BufferGeometry[] {
  return [0.2, 0.8].map((t) => {
    const centre = from.clone().lerp(to, t);
    const height = centre.y - floor;
    return box([r * 1.5, height, 0.22], [centre.x, floor + height / 2, centre.z], SEAM);
  });
}

export function cabinet(centre: Xyz, size: Xyz, colour: Rgb, facing: 1 | -1): BufferGeometry[] {
  const [w, h, d] = size;
  const [x, y, z] = centre;
  const front = x + (facing * w) / 2 + facing * 0.006;
  const body = paint(new RoundedBoxGeometry(w, h, d, 2, 0.04).translate(x, y, z), colour);
  const parts = [body, box([w + 0.04, 0.12, d + 0.04], [x, y - h / 2 + 0.06, z], SEAM)];
  parts.push(box([0.012, h - 0.3, 0.012], [front, y + 0.04, z], SEAM));
  [-1, 1].forEach((s) => {
    parts.push(box([0.04, 0.2, 0.04], [front + facing * 0.02, y + 0.1, z + s * 0.08], STEEL));
    parts.push(box([0.012, 0.012, d - 0.14], [front, y + s * (h / 2 - 0.16) + 0.04, z], SEAM));
  });
  for (let k = 0; k < 4; k += 1)
    parts.push(box([0.014, 0.03, d * 0.5], [front, y - h / 2 + 0.3 + k * 0.07, z], SEAM));
  parts.push(box([w * 0.6, 0.14, d * 0.4], [x, y + h / 2 + 0.07, z], shade(colour, 0.7)));
  return parts;
}

export function drum(centre: Vector3, r: number, width: number, colour: Rgb): BufferGeometry[] {
  const half = new Vector3(width / 2, 0, 0);
  const left = centre.clone().sub(half);
  const right = centre.clone().add(half);
  const parts = [rod(left, right, r * 0.72, CABLE, 22)];
  [-1, 1].forEach((s) => {
    const face = centre.clone().addScaledVector(half, s);
    parts.push(rod(face, face.clone().add(new Vector3(s * 0.07, 0, 0)), r, colour, 26));
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * TAU;
      const tip = face
        .clone()
        .add(new Vector3(s * 0.08, Math.sin(a) * r * 0.85, Math.cos(a) * r * 0.85));
      parts.push(
        bar(face.clone().add(new Vector3(s * 0.08, 0, 0)), tip, 0.07, 0.1, shade(colour, 0.75)),
      );
    }
  });
  for (let k = 1; k < 6; k += 1) {
    const x = left.x + (k / 6) * width;
    parts.push(
      rod(
        at(x - 0.03, centre.y, centre.z),
        at(x + 0.03, centre.y, centre.z),
        r * 0.75,
        shade(CABLE, 1.8),
        22,
        true,
      ),
    );
  }
  parts.push(
    rod(
      left.clone().sub(half.clone().setLength(0.3)),
      right.clone().add(half.clone().setLength(0.3)),
      0.09,
      STEEL,
      10,
    ),
  );
  return parts;
}

export function transformer(centre: Xyz, colour: Rgb): BufferGeometry[] {
  const [x, y, z] = centre;
  const parts = [paint(new RoundedBoxGeometry(1.4, 1.7, 2.2, 2, 0.05).translate(x, y, z), colour)];
  for (let k = 0; k < 7; k += 1) {
    const dz = -0.9 + k * 0.3;
    [-1, 1].forEach((s) =>
      parts.push(box([0.24, 1.3, 0.04], [x + s * 0.82, y - 0.05, z + dz], shade(colour, 0.82))),
    );
  }
  [-0.4, 0, 0.4].forEach((dz) =>
    parts.push(rod(at(x, y + 0.85, z + dz), at(x, y + 1.15, z + dz), 0.06, rgb('#8c5a3c'), 8)),
  );
  return parts;
}

export function cabin(centre: Xyz, size: Xyz, colour: Rgb): BufferGeometry[] {
  const [w, h, d] = size;
  const [x, y, z] = centre;
  const parts = [
    paint(new RoundedBoxGeometry(w, h, d, 2, 0.06).translate(x, y, z), colour),
    box([w + 0.02, h * 0.34, d - 0.6], [x, y + h * 0.14, z], GLASS),
    box([w + 0.16, 0.08, d + 0.16], [x, y + h / 2 + 0.04, z], shade(colour, 0.7)),
    box([0.9, 0.4, 1.2], [x, y + h / 2 + 0.28, z - d * 0.25], shade(colour, 0.85)),
  ];
  for (let k = 0; k <= 4; k += 1) {
    const dz = -d / 2 + 0.3 + (k * (d - 0.6)) / 4;
    parts.push(box([w + 0.05, h * 0.36, 0.05], [x, y + h * 0.14, z + dz], SEAM));
  }
  parts.push(box([w + 0.05, 0.05, d - 0.6], [x, y + h * 0.32, z], SEAM));
  parts.push(box([w + 0.05, 0.05, d - 0.6], [x, y - h * 0.04, z], SEAM));
  return parts;
}

export function crate(centre: Xyz, colour: Rgb): BufferGeometry[] {
  const [x, y, z] = centre;
  const parts = [box([1.1, 0.8, 1.1], [x, y, z], colour)];
  [-0.5, 0.5].forEach((d) => {
    parts.push(box([1.14, 0.08, 0.1], [x, y + 0.25, z + d], shade(colour, 0.7)));
    parts.push(box([0.1, 0.08, 1.14], [x + d, y - 0.25, z], shade(colour, 0.7)));
  });
  parts.push(box([1.2, 0.12, 1.2], [x, y - 0.46, z], SEAM));
  return parts;
}

export function cylinderTank(
  base: Vector3,
  r: number,
  height: number,
  colour: Rgb,
): BufferGeometry[] {
  const top = base.clone().add(new Vector3(0, height, 0));
  const parts = tank(base.clone().add(new Vector3(0, 0.25, 0)), top, r, colour);
  parts.push(
    paint(
      new CylinderGeometry(r * 0.9, r * 0.95, 0.25, 16).translate(base.x, base.y + 0.125, base.z),
      SEAM,
    ),
  );
  [-1, 1].forEach((s) =>
    parts.push(
      bar(
        at(base.x + r + 0.08, base.y + 0.3, base.z + s * 0.2),
        at(base.x + r + 0.08, top.y, base.z + s * 0.2),
        0.04,
        0.04,
        STEEL,
      ),
    ),
  );
  for (let y = base.y + 0.6; y < top.y; y += 0.35)
    parts.push(
      bar(
        at(base.x + r + 0.08, y, base.z - 0.2),
        at(base.x + r + 0.08, y, base.z + 0.2),
        0.03,
        0.03,
        STEEL,
      ),
    );
  return parts;
}
