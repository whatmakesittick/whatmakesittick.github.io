import type { Steps } from '@core/scene/pacing';
import { metreUv, shade, slab } from './geometry';
import type { ShaftMaterials } from './finishes';
import { BASE, FLOOR, HALF, LENGTH, TOP, WALL, grime } from './pieces';
import type { Make, Pieces } from './pieces';
import { stretchRims } from './site';
import { sideWalls } from './walls';

export const STRETCH_END = 140;
const PILASTER_STEP = 5.63;
const FIRST_PILASTER = 17.45 + PILASTER_STEP;

const wallSlab: Make = (min, max) =>
  metreUv(
    slab(min, max, (p) => grime(p.y)),
    6,
  );

function pilasters(): number[] {
  const at: number[] = [];
  for (let z = FIRST_PILASTER; z < STRETCH_END; z += PILASTER_STEP) at.push(z);
  return at;
}

export function* stretchPieces(pieces: Pieces, materials: ShaftMaterials): Steps<void> {
  const { wall } = materials;
  const from = LENGTH + WALL;
  pieces.box('stretch', wall, [-HALF - WALL, BASE, from], [-HALF, TOP, STRETCH_END], wallSlab);
  pieces.box('stretch', wall, [HALF, BASE, from], [HALF + WALL, TOP, STRETCH_END], wallSlab);
  const floorTone = (p: { x: number; z: number }) =>
    shade([1, 1, 1], 0.78 + 0.06 * Math.sin(p.x + p.z));
  pieces.add(
    'stretch',
    wall,
    metreUv(slab([-HALF, BASE, from], [HALF, FLOOR, STRETCH_END], floorTone), 6),
  );
  pieces.box(
    'stretch',
    wall,
    [-HALF - WALL, BASE, STRETCH_END],
    [HALF + WALL, TOP, STRETCH_END + WALL],
    wallSlab,
  );
  yield;
  sideWalls(pieces, materials, {
    zone: 'stretch',
    from: LENGTH,
    to: STRETCH_END,
    pilasters: pilasters(),
  });
  stretchRims(pieces, materials, from, STRETCH_END);
}
