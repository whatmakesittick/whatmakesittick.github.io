import { AdditiveBlending, Color, DoubleSide, Mesh, ShaderMaterial } from 'three';
import type { MeshStandardMaterial } from 'three';
import { BOARD } from '../../../model';
import { LOOK } from '../../finishes';
import {
  extrudeBevelled,
  fillet,
  loopFrames,
  merge,
  offsetConvex,
  planShape,
  roundedRectProfile,
  sweep,
} from './geometry';
import type { Plan, ProfilePoint } from './geometry';
import type { BoardKit } from './kit';

const { deck, centrePlate, lightRim } = BOARD;
const HALF_LENGTH = deck.length / 2;
const HALF_WIDTH = deck.width / 2;
const END_HALF = deck.endWidth / 2;
const CHAMFER_X = 0.75;
const END_RADIUS = 0.1;
const JUNCTION_RADIUS = 0.17;
const CORNER_SAMPLES = 7;
const RIM_CORNER = 0.022;
const SLAB = { inset: 0.045, bottom: 0.508, top: 0.552, bevel: { size: 0.006, segments: 2 } };
const PLATE_BEVEL = { size: 0.003, segments: 1 };
const PLATE_RADIUS = 0.06;
const WALL = 0.045;
const CELL_RADIUS = 0.03;
const SPOKE = { plateZ: 0.09, rimX: 0.68 };
const STRIP = { inner: -0.003, outer: 0.0045, radius: 0.004 };
const HALO = {
  band: 0.008,
  below: 0.035,
  above: 0.04,
  reach: 0.07,
  skirtDrop: 0.006,
  under: 0.1,
  underGap: 0.0015,
};
const HALO_STRENGTH = 0.6;

const RAW_OUTLINE: readonly Plan[] = [
  [HALF_LENGTH, -END_HALF],
  [HALF_LENGTH, END_HALF],
  [CHAMFER_X, HALF_WIDTH],
  [-CHAMFER_X, HALF_WIDTH],
  [-HALF_LENGTH, END_HALF],
  [-HALF_LENGTH, -END_HALF],
  [-CHAMFER_X, -HALF_WIDTH],
  [CHAMFER_X, -HALF_WIDTH],
];

const HALO_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const HALO_FRAGMENT = `
uniform vec3 color;
uniform float strength;
varying vec2 vUv;
void main() {
  float glow = sin(3.14159265 * clamp(vUv.y, 0.0, 1.0));
  gl_FragColor = vec4(color, glow * glow * strength);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export type HaloMaterial = ShaderMaterial & { color: Color };

export interface DeckLights {
  strip: MeshStandardMaterial;
  halo: HaloMaterial;
}

function isEnd(point: Plan): boolean {
  return Math.abs(point[0]) > (CHAMFER_X + HALF_LENGTH) / 2;
}

export function deckOutline(inset = 0): Plan[] {
  const polygon = inset === 0 ? [...RAW_OUTLINE] : offsetConvex(RAW_OUTLINE, -inset);
  const radii = polygon.map((point) => (isEnd(point) ? END_RADIUS : JUNCTION_RADIUS) - inset);
  return fillet(polygon, radii, CORNER_SAMPLES);
}

function innerCorners(): { junctionX: number; endZ: number } {
  const inner = offsetConvex(RAW_OUTLINE, -deck.rim);
  const junction = inner.find((point) => !isEnd(point) && point[0] > 0) ?? RAW_OUTLINE[2];
  const end = inner.find((point) => isEnd(point) && point[0] > 0) ?? RAW_OUTLINE[1];
  return { junctionX: junction[0], endZ: Math.abs(end[1]) };
}

function cellsAtEnd(sx: number): Plan[][] {
  const { junctionX, endZ } = innerCorners();
  const plateX = centrePlate.length / 2;
  const sideZ = HALF_WIDTH - deck.rim;
  const endX = HALF_LENGTH - deck.rim;
  const end: Plan[] = [
    [plateX, -SPOKE.plateZ],
    [plateX, SPOKE.plateZ],
    [SPOKE.rimX, sideZ],
    [junctionX, sideZ],
    [endX, endZ],
    [endX, -endZ],
    [junctionX, -sideZ],
    [SPOKE.rimX, -sideZ],
  ];
  const sides = [1, -1].map((sz): Plan[] => [
    [plateX, sz * SPOKE.plateZ],
    [plateX, sz * sideZ],
    [SPOKE.rimX, sz * sideZ],
  ]);
  return [end, ...sides].map((cell) =>
    fillet(
      offsetConvex(
        cell.map(([x, z]): Plan => [sx * x, z]),
        -WALL / 2,
      ),
      CELL_RADIUS,
      CORNER_SAMPLES,
    ),
  );
}

function plateOutline(): Plan[] {
  const x = centrePlate.length / 2;
  const z = centrePlate.width / 2;
  return fillet(
    [
      [x, -z],
      [x, z],
      [-x, z],
      [-x, -z],
    ],
    PLATE_RADIUS,
    CORNER_SAMPLES,
  );
}

function deckBody() {
  const outline = deckOutline();
  const rim = sweep(
    loopFrames(outline),
    roundedRectProfile(-deck.rim, 0, deck.underside, deck.top, RIM_CORNER, 4),
    true,
  );
  const cells = [1, -1].flatMap(cellsAtEnd);
  const slab = extrudeBevelled(
    planShape(deckOutline(SLAB.inset), cells),
    SLAB.bottom,
    SLAB.top,
    SLAB.bevel,
  );
  const plate = extrudeBevelled(planShape(plateOutline()), SLAB.top - 0.004, deck.top, PLATE_BEVEL);
  return merge([rim, slab, plate]);
}

function stripGeometry() {
  const top = deck.top - lightRim.belowTop;
  return sweep(
    loopFrames(deckOutline()),
    roundedRectProfile(STRIP.inner, STRIP.outer, top - lightRim.height, top, STRIP.radius, 2),
    true,
  );
}

function haloGeometry() {
  const centre = deck.top - lightRim.belowTop - lightRim.height / 2;
  const frames = loopFrames(deckOutline());
  const band: ProfilePoint[] = [
    [HALO.band, centre - HALO.below, 0],
    [HALO.band, centre + HALO.above, 1],
  ];
  const skirt: ProfilePoint[] = [
    [STRIP.outer, centre, 0.5],
    [HALO.reach, centre - HALO.skirtDrop, 1],
  ];
  const underY = deck.underside - HALO.underGap;
  const under: ProfilePoint[] = [
    [STRIP.outer, underY, 0.5],
    [-HALO.under, underY, 1],
  ];
  return merge([band, skirt, under].map((profile) => sweep(frames, profile, true, false)));
}

function haloMaterial(): HaloMaterial {
  const color = new Color(LOOK.rim);
  const material = new ShaderMaterial({
    uniforms: { color: { value: color }, strength: { value: HALO_STRENGTH } },
    vertexShader: HALO_VERTEX,
    fragmentShader: HALO_FRAGMENT,
    transparent: true,
    opacity: HALO_STRENGTH,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    toneMapped: false,
  });
  return Object.assign(material, { color });
}

export function buildDeck(kit: BoardKit): DeckLights {
  kit.register('deck', kit.finishes.deck);
  kit.add('deck', kit.finishes.deck, deckBody());
  const strip = kit.material('lightRim', kit.finishes.rimStrip) as MeshStandardMaterial;
  kit.add('lightRim', strip, stripGeometry());
  const halo = kit.register('lightRim', haloMaterial());
  const glow = new Mesh(kit.tracker.track(haloGeometry()), halo);
  glow.renderOrder = 1;
  kit.roots.lightRim.add(glow);
  return { strip, halo };
}

export const HALO_LEVEL = HALO_STRENGTH;
