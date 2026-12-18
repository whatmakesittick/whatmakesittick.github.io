import {
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { extrudePlan, planHole, planShape } from '@core/scene/geometry/extrude';
import type { Shape } from './plan';

const BOTTOM_FACE = { start: 18, count: 6 } as const;
const STEPS: readonly (readonly [number, number, number])[] = [
  [0, 0.55, 1],
  [0.55, 0.8, 0.8],
  [0.8, 1, 0.58],
];
const TAPER_TOP = 0.62;
const WALL_THICKNESS = 0.012;
const PALM = { trunkTop: 0.8, fronds: 6, reach: 0.5, droop: 0.2, width: 0.09 } as const;
const SUPERTALL = { core: 600, spire: 828, wing: 44, wingWidth: 20, tiers: 9, tier: 62 } as const;
const TWISTED = { height: 306, floors: 40, size: 32, turn: Math.PI / 2 } as const;

function flat(geometry: BufferGeometry): BufferGeometry {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  plain.deleteAttribute('uv');
  plain.computeVertexNormals();
  return plain;
}

function slab(bottom: number, top: number, scale: number): BufferGeometry {
  const box = new BoxGeometry(scale, top - bottom, scale);
  const index = Array.from(box.index?.array ?? []);
  index.splice(BOTTOM_FACE.start, BOTTOM_FACE.count);
  box.setIndex(index);
  return box.translate(0, (top + bottom) / 2, 0);
}

function merged(parts: BufferGeometry[]): BufferGeometry {
  const geometry = mergeGeometries(parts.map(flat));
  parts.forEach((part) => part.dispose());
  return geometry;
}

function taper(): BufferGeometry {
  const box = slab(0, 1, 1);
  const position = box.getAttribute('position');
  for (let i = 0; i < position.count; i += 1) {
    if (position.getY(i) > 0.5)
      position.setXYZ(i, position.getX(i) * TAPER_TOP, 1, position.getZ(i) * TAPER_TOP);
  }
  return flat(box);
}

function wall(): BufferGeometry {
  const outer = 0.5;
  const inner = outer - WALL_THICKNESS;
  const square = (r: number) => [
    { x: -r, z: -r },
    { x: r, z: -r },
    { x: r, z: r },
    { x: -r, z: r },
  ];
  const shape = planShape(square(outer));
  shape.holes.push(planHole(square(inner)));
  return flat(extrudePlan(shape, 0, 1));
}

function palm(): BufferGeometry {
  const trunk = new CylinderGeometry(0.035, 0.055, PALM.trunkTop, 5, 1, true).translate(
    0,
    PALM.trunkTop / 2,
    0,
  );
  const points: number[] = [];
  const top = PALM.trunkTop + 0.04;
  for (let i = 0; i < PALM.fronds; i += 1) {
    const a = (i / PALM.fronds) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const mid = PALM.reach * 0.55;
    const tip = [c * PALM.reach, top - PALM.droop, s * PALM.reach];
    const left = [c * mid - s * PALM.width, top + 0.05, s * mid + c * PALM.width];
    const right = [c * mid + s * PALM.width, top + 0.05, s * mid - c * PALM.width];
    points.push(0, top, 0, ...left, ...tip, 0, top, 0, ...tip, ...right);
  }
  const fronds = new BufferGeometry();
  fronds.setAttribute('position', new Float32BufferAttribute(points, 3));
  return merged([trunk, fronds]);
}

export function supertall(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const core = new CylinderGeometry(9, 13, SUPERTALL.core, 6, 1).translate(
    0,
    SUPERTALL.core / 2,
    0,
  );
  parts.push(core);
  for (let wing = 0; wing < 3; wing += 1) {
    for (let tier = 0; tier < SUPERTALL.tiers; tier += 1) {
      const bottom = tier * SUPERTALL.tier;
      const top = bottom + SUPERTALL.tier + wing * (SUPERTALL.tier / 3);
      const length = SUPERTALL.wing * (1 - tier / SUPERTALL.tiers) - wing * 2;
      const box = new BoxGeometry(
        length,
        Math.min(top, SUPERTALL.core) - bottom,
        SUPERTALL.wingWidth * (1 - tier * 0.05),
      );
      box.translate(length / 2, (Math.min(top, SUPERTALL.core) + bottom) / 2, 0);
      parts.push(box.rotateY((wing * Math.PI * 2) / 3));
    }
  }
  const spire = SUPERTALL.spire - SUPERTALL.core;
  parts.push(new ConeGeometry(6, spire, 6, 1, true).translate(0, SUPERTALL.core + spire / 2, 0));
  return merged(parts);
}

export function twisted(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const floor = TWISTED.height / TWISTED.floors;
  for (let i = 0; i < TWISTED.floors; i += 1) {
    const box = new BoxGeometry(TWISTED.size, floor, TWISTED.size).translate(
      0,
      floor * (i + 0.5),
      0,
    );
    parts.push(box.rotateY((TWISTED.turn * i) / TWISTED.floors));
  }
  return merged(parts);
}

function jet(): BufferGeometry {
  return merged([
    slab(0.05, 0.12, 1).scale(1, 1, 0.11),
    slab(0.07, 0.085, 1).scale(0.24, 1, 1),
    slab(0.12, 0.3, 1).scale(0.12, 1, 0.016).translate(-0.44, 0, 0),
    slab(0.11, 0.125, 1).scale(0.1, 1, 0.32).translate(-0.45, 0, 0),
  ]);
}

export function shapeGeometry(shape: Shape): BufferGeometry {
  if (shape === 'jet') return jet();
  if (shape === 'stepped')
    return merged(STEPS.map(([bottom, top, scale]) => slab(bottom, top, scale)));
  if (shape === 'taper') return taper();
  if (shape === 'prism') return flat(new CylinderGeometry(0.5, 0.5, 1, 8, 1).translate(0, 0.5, 0));
  if (shape === 'wall') return wall();
  if (shape === 'spire') return flat(new ConeGeometry(0.5, 1, 6, 1, true).translate(0, 0.5, 0));
  if (shape === 'palm') return palm();
  return flat(slab(0, 1, 1));
}
