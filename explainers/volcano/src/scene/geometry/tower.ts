import { BoxGeometry, BufferAttribute, BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TOWER } from '../../model';

type Profile = readonly (readonly [height: number, outer: number, inner: number])[];

const FULL_M = 330;
const PROFILE: Profile = [
  [0, 62.5, 37],
  [15, 54, 31],
  [30, 46.5, 26.5],
  [45, 40, 23],
  [57, 35.5, 20.5],
  [75, 29.5, 17],
  [95, 24.3, 14],
  [115, 20.2, 11],
  [140, 16.2, 7.5],
  [165, 13.2, 4],
  [190, 10.8, 1],
  [230, 8, 0.4],
  [276, 5.4, 0.2],
];
const DECKS = [
  { at: 57, half: 37, high: 5 },
  { at: 115, half: 22, high: 4.5 },
  { at: 276, half: 8, high: 5 },
] as const;
const SPIRE = [
  { from: 279, to: 300, half: 3.6 },
  { from: 300, to: 330, half: 1.2 },
] as const;
const ARCH = { inner: 30, wide: 3.4, thick: 2.4, top: 39, from: 6, sides: 14 } as const;
const SIDES = [
  [1, 1],
  [1, -1],
  [-1, -1],
  [-1, 1],
] as const;

const UNIT = TOWER.height / FULL_M;

function legs(): BufferGeometry {
  const places: number[] = [];
  const lattice: number[] = [];
  const faces: number[] = [];
  SIDES.forEach(([east, south]) => {
    const start = places.length / 3;
    PROFILE.forEach(([height, outer, inner]) => {
      const corners = [
        [outer, outer],
        [inner, outer],
        [inner, inner],
        [outer, inner],
      ];
      [...corners, corners[0]].forEach(([x, z], corner) => {
        places.push(x * east * UNIT, height * UNIT, z * south * UNIT);
        lattice.push(corner, height / Math.max(6, (outer - inner) * 0.9));
      });
    });
    const row = 5;
    for (let ring = 0; ring + 1 < PROFILE.length; ring += 1) {
      for (let corner = 0; corner < 4; corner += 1) {
        const at = start + ring * row + corner;
        faces.push(at, at + 1, at + row, at + 1, at + row + 1, at + row);
      }
    }
  });
  const geometry = new BufferGeometry()
    .setAttribute('position', new BufferAttribute(new Float32Array(places), 3))
    .setAttribute('uv', new BufferAttribute(new Float32Array(lattice), 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

function plate(width: number, height: number, depth: number, x: number, y: number, z: number) {
  const box = new BoxGeometry(width * UNIT, height * UNIT, depth * UNIT);
  box.translate(x * UNIT, y * UNIT, z * UNIT);
  const { uv } = box.attributes;
  for (let index = 0; index < uv.count; index += 1) uv.setXY(index, -1, -1);
  return box;
}

function arches(): BufferGeometry[] {
  const { inner, wide, thick, top, from, sides } = ARCH;
  return Array.from({ length: sides }, (_, side) => {
    const [a, b] = [side, side + 1].map((step) => (step / sides) * Math.PI);
    const middle = (a + b) / 2;
    const long = (Math.PI / sides) * inner * 1.12;
    return [0, 1, 2, 3].map((quarter) => {
      const box = plate(long, thick, wide, 0, 0, 0);
      box.rotateZ(middle - Math.PI / 2);
      box.translate(
        Math.cos(middle) * inner * UNIT,
        (from + Math.sin(middle) * (top - from)) * UNIT,
        47 * UNIT,
      );
      return box.rotateY((quarter * Math.PI) / 2);
    });
  }).flat();
}

export function towerGeometry(): BufferGeometry {
  const parts = [
    legs(),
    ...DECKS.map(({ at, half, high }) => plate(half * 2, high, half * 2, 0, at, 0)),
    ...SPIRE.map(({ from, to, half }) =>
      plate(half * 2, to - from, half * 2, 0, (from + to) / 2, 0),
    ),
    ...arches(),
  ];
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return merged;
}
