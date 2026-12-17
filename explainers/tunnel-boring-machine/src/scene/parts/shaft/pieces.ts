import { CylinderGeometry, ExtrudeGeometry, Mesh, Path, Shape } from 'three';
import type { BufferGeometry, Material, Object3D } from 'three';
import { CUT, PORTAL, SHAFT, SHAFT_GROUND_Y } from '../../../model/layout';
import { merged } from '../context';
import type { PartContext } from '../context';
import { metreUv, rgb, shade, slab, smooth, tint } from './geometry';
import type { Rgb } from './geometry';
import type { ShaftMaterials } from './finishes';

export type Zone = 'shell' | 'portal' | 'far' | 'site';
export type Variant = 'whole' | 'section';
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
export const BASE = FLOOR - 1;
export const OPENING = PORTAL.diameter / 2;
export const CUT_Y = CUT.floorY;
export const WALL_TILE_M = 6;
export const RED = rgb('#c23a2c');
export const WHITE: Rgb = [1, 1, 1];
const BOTH: readonly Variant[] = ['whole', 'section'];
const FLANGE_OUTER = OPENING + PORTAL.flangeWidth;
const BOLTS = 72;
const ARC_STEPS = 96;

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
    (variants ?? (removable(geometry) ? ['whole'] : BOTH)).forEach((variant, i) => {
      const key = `${zone}-${variant}-${material.uuid}`;
      const list = this.lists.get(key) ?? { zone, variant, material, parts: [] };
      list.parts.push(i === 0 ? geometry : geometry.clone());
      this.lists.set(key, list);
    });
  }

  build(context: PartContext, parent: Object3D): ZoneMesh[] {
    return [...this.lists.values()].map(({ zone, variant, material, parts }) => {
      const mesh = new Mesh(context.tracker.track(merged(parts)), material);
      parent.add(mesh);
      return { mesh, zone, variant };
    });
  }
}

function removable(geometry: BufferGeometry): boolean {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  return box !== null && box.min.x > CUT.x - 0.01 && box.min.y > CUT_Y - 0.01;
}

export function grime(y: number): Rgb {
  const scale = 0.74 + 0.26 * smooth(FLOOR, FLOOR + 5, y) - 0.08 * smooth(TOP - 4, TOP, y);
  return shade(WHITE, scale);
}

export function wallSlab(
  min: readonly [number, number, number],
  max: readonly [number, number, number],
): BufferGeometry {
  return metreUv(
    slab(min, max, (p) => grime(p.y)),
    WALL_TILE_M,
  );
}

function extruded(shape: Shape, depth: number, z: number): BufferGeometry {
  return new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: ARC_STEPS,
  }).translate(0, 0, z);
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
    WALL_TILE_M,
  );
}

function addPortal(pieces: Pieces, materials: ShaftMaterials): void {
  pieces.add('portal', materials.wall, portalWall(false), ['whole']);
  pieces.add('portal', materials.wall, portalWall(true), ['section']);
  const flangeRed = rgb('#b4402f');
  [false, true].forEach((section) => {
    const flange = tint(
      extruded(band(OPENING, FLANGE_OUTER, section), PORTAL.flangeProud, 0),
      flangeRed,
    );
    pieces.add('portal', materials.portalPaint, flange, [section ? 'section' : 'whole']);
    const sleeve = tint(
      extruded(band(OPENING - 0.04, OPENING, section), WALL - 0.02, -WALL + 0.01),
      shade(flangeRed, 0.8),
    );
    pieces.add('portal', materials.portalPaint, sleeve, [section ? 'section' : 'whole']);
  });
  for (let i = 0; i < BOLTS; i++) {
    const angle = (i / BOLTS) * Math.PI * 2;
    const radius = (OPENING + FLANGE_OUTER) / 2;
    const bolt = new CylinderGeometry(0.05, 0.05, 0.08, 6).rotateX(Math.PI / 2);
    bolt.translate(radius * Math.cos(angle), radius * Math.sin(angle), PORTAL.flangeProud + 0.03);
    pieces.add('portal', materials.portalPaint, tint(bolt, rgb('#6e2c22')));
  }
  const cloth = (x0: number, x1: number, y0: number, y1: number): BufferGeometry =>
    slab([x0, y0, 0], [x1, y1, 0.04], (p) => shade(RED, 0.9 + 0.1 * smooth(y0, y1, p.y)));
  [-1, 1].forEach((side) => {
    pieces.add(
      'portal',
      materials.paint,
      cloth(Math.min(0, side * 9.6), Math.max(0, side * 9.6), 10.4, 13),
    );
    pieces.add(
      'portal',
      materials.paint,
      cloth(Math.min(side * 9.2, side * 10.6), Math.max(side * 9.2, side * 10.6), -3, 9.4),
    );
  });
}

function addShell(pieces: Pieces, materials: ShaftMaterials): void {
  pieces.add(
    'shell',
    materials.wall,
    wallSlab([-HALF - WALL, BASE, -WALL], [-HALF, TOP, LENGTH + WALL]),
  );
  pieces.add(
    'shell',
    materials.wall,
    wallSlab([HALF, BASE, -WALL], [HALF + WALL, CUT_Y, LENGTH + WALL]),
  );
  pieces.add(
    'shell',
    materials.wall,
    wallSlab([HALF, CUT_Y, -WALL], [HALF + WALL, TOP, LENGTH + WALL]),
  );
  const floor = metreUv(
    slab([-HALF, BASE, -WALL], [HALF, FLOOR, LENGTH + WALL], (p) =>
      shade(WHITE, 0.78 + 0.06 * Math.sin(p.x + p.z)),
    ),
    WALL_TILE_M,
  );
  pieces.add('shell', materials.wall, floor);
  [-1, 1].forEach((side) => {
    const x = side * (HALF - 0.03);
    [3, 9, 15].forEach((z) => {
      pieces.add(
        'shell',
        materials.paint,
        slab([x - 0.03, -1.5, z - 0.8], [x + 0.03, 9.5, z + 0.8], RED),
      );
    });
    pieces.add(
      'shell',
      materials.paint,
      slab([x - 0.03, 11.5, 0.6], [x + 0.03, 16.5, LENGTH - 0.6], shade(RED, 0.95)),
    );
  });
  const dark = rgb('#3a3f44');
  [-1.3, 1.3].forEach((x) => {
    pieces.add(
      'shell',
      materials.paint,
      slab([x - 0.2, FLOOR, 0.4], [x + 0.2, FLOOR + 0.52, 15.4], dark),
    );
    pieces.add(
      'shell',
      materials.paint,
      slab([x - 0.07, FLOOR + 0.52, 0.4], [x + 0.07, FLOOR + 0.6, 15.4], rgb('#8b9095')),
    );
  });
  for (let z = 0.6; z < 15.4; z += 2.4) {
    pieces.add(
      'shell',
      materials.paint,
      slab([-2.4, FLOOR, z], [2.4, FLOOR + 0.3, z + 0.35], dark),
    );
  }
}

export function shellPieces(pieces: Pieces, materials: ShaftMaterials): void {
  addShell(pieces, materials);
  addPortal(pieces, materials);
  pieces.add('far', materials.wall, wallSlab([-HALF, BASE, LENGTH], [0, TOP, LENGTH + WALL]));
  pieces.add('far', materials.wall, wallSlab([0, BASE, LENGTH], [HALF, CUT_Y, LENGTH + WALL]));
  pieces.add('far', materials.wall, wallSlab([0, CUT_Y, LENGTH], [HALF, TOP, LENGTH + WALL]));
}
