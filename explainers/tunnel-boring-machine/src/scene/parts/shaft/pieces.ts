import { CylinderGeometry, ExtrudeGeometry, Mesh, Path, Shape } from 'three';
import type { BufferGeometry, Material, Object3D } from 'three';
import { CUT, PORTAL, SHAFT, SHAFT_GROUND_Y } from '../../../model/layout';
import type { Steps } from '@core/scene/pacing';
import { merged } from '../context';
import type { PartContext } from '../context';
import { metreUv, rgb, shade, slab, smooth, tint } from './geometry';
import type { Rgb, Xyz } from './geometry';
import type { ShaftMaterials } from './finishes';

export type Zone = 'shell' | 'portal' | 'far' | 'site' | 'stretch';
export type Variant = 'whole' | 'section';
export type Make = (min: Xyz, max: Xyz) => BufferGeometry;
export interface ZoneMesh {
  mesh: Mesh;
  zone: Zone;
  variant: Variant;
}

export const TOP = SHAFT_GROUND_Y;
export const HALF = SHAFT.halfWidth;
export const WALL = SHAFT.wallThickness;
export const LENGTH = SHAFT.length;
export const FLOOR = SHAFT.floorY;
export const OPENING = PORTAL.diameter / 2;
export const BASE = FLOOR - 1;
const CUT_Y = CUT.floorY;
const FLANGE_OUTER = OPENING + PORTAL.flangeWidth;
const FLANGE_RED = rgb('#c8331f');

export function grime(y: number, k = 1): Rgb {
  const scale = 0.72 + 0.16 * smooth(FLOOR, FLOOR + 5, y) + 0.2 * smooth(FLOOR + 5, TOP, y);
  return [scale * k, scale * k, scale * k];
}

export const concrete: Make = (min, max) =>
  metreUv(
    slab(min, max, (p) => grime(p.y, 1.04)),
    6,
  );

function removable(geometry: BufferGeometry): boolean {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  return box !== null && box.min.x > CUT.x - 0.01 && box.min.y > CUT_Y - 0.01;
}

export class Pieces {
  private readonly lists = new Map<
    string,
    { zone: Zone; variant: Variant; material: Material; parts: BufferGeometry[] }
  >();

  add(
    zone: Zone,
    material: Material,
    geometry: BufferGeometry,
    variants?: readonly Variant[],
  ): void {
    (variants ?? (removable(geometry) ? ['whole'] : ['whole', 'section'])).forEach((variant, i) => {
      const key = `${zone}-${variant}-${material.uuid}`;
      const list = this.lists.get(key) ?? { zone, variant, material, parts: [] };
      list.parts.push(i === 0 ? geometry : geometry.clone());
      this.lists.set(key, list);
    });
  }

  box(zone: Zone, material: Material, min: Xyz, max: Xyz, make: Make = concrete): void {
    const parts: [Xyz, Xyz][] = [];
    if (min[0] < 0) parts.push([min, [Math.min(max[0], 0), max[1], max[2]]]);
    if (max[0] > 0 && min[1] < CUT_Y)
      parts.push([
        [Math.max(min[0], 0), min[1], min[2]],
        [max[0], Math.min(max[1], CUT_Y), max[2]],
      ]);
    const inside = max[0] <= 0 || (min[0] >= 0 && max[1] <= CUT_Y);
    this.add(zone, material, make(min, max), inside ? ['whole', 'section'] : ['whole']);
    if (!inside) parts.forEach(([a, b]) => this.add(zone, material, make(a, b), ['section']));
  }

  build(context: PartContext, parent: Object3D): ZoneMesh[] {
    return [...this.lists.values()].map(({ zone, variant, material, parts }) => {
      const mesh = new Mesh(context.tracker.track(merged(parts)), material);
      parent.add(mesh);
      return { mesh, zone, variant };
    });
  }
}

function extruded(shape: Shape, depth: number, z: number): BufferGeometry {
  return new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 96 }).translate(
    0,
    0,
    z,
  );
}

function band(inner: number, outer: number, section: boolean): Shape {
  const shape = new Shape();
  if (!section) {
    shape.absarc(0, 0, outer, 0, Math.PI * 2, false);
    shape.holes.push(new Path().absarc(0, 0, inner, 0, Math.PI * 2, true));
    return shape;
  }
  const end = (radius: number): number => Math.PI * 2 + Math.asin(CUT_Y / radius);
  shape.absarc(0, 0, outer, Math.PI / 2, end(outer), false);
  shape.absarc(0, 0, inner, end(inner), Math.PI / 2, true);
  return shape;
}

function portalWall(section: boolean): BufferGeometry {
  const shape = new Shape().moveTo(-HALF, BASE).lineTo(HALF, BASE);
  if (section) {
    const x = Math.sqrt(OPENING ** 2 - CUT_Y ** 2);
    shape.lineTo(HALF, CUT_Y).lineTo(x, CUT_Y);
    shape.absarc(0, 0, OPENING, Math.atan2(CUT_Y, x), Math.PI / 2, true);
    shape.lineTo(0, TOP);
  } else {
    shape.lineTo(HALF, TOP);
    shape.holes.push(new Path().absarc(0, 0, OPENING, 0, Math.PI * 2, true));
  }
  shape.lineTo(-HALF, TOP).lineTo(-HALF, BASE);
  return metreUv(
    tint(extruded(shape, WALL, -WALL), (p) => grime(p.y)),
    6,
  );
}

export function* shellPieces(pieces: Pieces, materials: ShaftMaterials): Steps<void> {
  const { wall, paint, portalPaint } = materials;
  const wallSlab: Make = (min, max) =>
    metreUv(
      slab(min, max, (p) => grime(p.y)),
      6,
    );
  pieces.box('shell', wall, [-HALF - WALL, BASE, -WALL], [-HALF, TOP, LENGTH + WALL], wallSlab);
  pieces.box('shell', wall, [HALF, BASE, -WALL], [HALF + WALL, TOP, LENGTH + WALL], wallSlab);
  pieces.box('far', wall, [-HALF, BASE, LENGTH], [HALF, TOP, LENGTH + WALL], wallSlab);
  const floorTone = (p: { x: number; z: number }) =>
    shade([1, 1, 1], 0.78 + 0.06 * Math.sin(p.x + p.z));
  pieces.add(
    'shell',
    wall,
    metreUv(slab([-HALF, BASE, -WALL], [HALF, FLOOR, LENGTH + WALL], floorTone), 6),
  );
  const dark = rgb('#3a3f44');
  [-1.3, 1.3].forEach((x) => {
    pieces.add('shell', paint, slab([x - 0.2, FLOOR, 0.4], [x + 0.2, FLOOR + 0.52, 15.4], dark));
    pieces.add(
      'shell',
      paint,
      slab([x - 0.07, FLOOR + 0.52, 0.4], [x + 0.07, FLOOR + 0.6, 15.4], rgb('#8b9095')),
    );
  });
  for (let z = 0.6; z < 15.4; z += 2.4)
    pieces.add('shell', paint, slab([-2.4, FLOOR, z], [2.4, FLOOR + 0.3, z + 0.35], dark));
  yield;
  for (const section of [false, true]) {
    const variant: Variant[] = [section ? 'section' : 'whole'];
    pieces.add('portal', wall, portalWall(section), variant);
    const flange = extruded(band(OPENING, FLANGE_OUTER, section), PORTAL.flangeProud, 0);
    pieces.add('portal', portalPaint, tint(flange, FLANGE_RED), variant);
    const sleeve = extruded(band(OPENING - 0.04, OPENING, section), WALL - 0.02, -WALL + 0.01);
    pieces.add('portal', portalPaint, tint(sleeve, shade(FLANGE_RED, 0.8)), variant);
    yield;
  }
  const radius = (OPENING + FLANGE_OUTER) / 2;
  for (let i = 0; i < 72; i++) {
    const angle = (i / 72) * Math.PI * 2;
    const bolt = new CylinderGeometry(0.05, 0.05, 0.08, 5).rotateX(Math.PI / 2);
    bolt.translate(radius * Math.cos(angle), radius * Math.sin(angle), PORTAL.flangeProud + 0.03);
    pieces.add('portal', portalPaint, tint(bolt, rgb('#6e2c22')));
  }
}
