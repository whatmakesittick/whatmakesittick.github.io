import { Float32BufferAttribute, MeshBasicMaterial, PlaneGeometry } from 'three';
import type { BufferGeometry, Mesh } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import {
  ESPRESSO_GEOMETRY,
  MACHINE_ORIGINS,
  MOKA_GEOMETRY,
  worldFootprint,
} from '../../../model/layout';
import { COFFEE_LIGHTS } from '../../lighting';
import { mergeGeometries } from '../../geometry/merge';
import { applyCut } from '../cut';
import { registered, trackedMesh } from '../context';
import type { PartContext } from '../context';
import { SHADOW_PAINT, paintShadow, paintedTexture } from './canvasTexture';

export interface ContactSpot {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly height: number;
}

export interface ShadowLayer {
  readonly blur: number;
  readonly opacity: number;
  readonly lean: number;
}

const SLICE_UV = [0, 0.5, 0.5, 1] as const;
const SLICE_HALF = 0.5;
const SHADOW_PX = 128;
const GRID = 3;
const RGBA = 4;
const LIFT_M = 0.0004;
const RING_BEADS = 28;
const BEAD_M = 0.012;
const [lightX, lightY, lightZ] = COFFEE_LIGHTS.key.direction;

function slices(centre: number, size: number, blur: number): number[] {
  const reach = (blur * SLICE_HALF) / SHADOW_PAINT.blur;
  const outer = (reach * SHADOW_PAINT.inset) / SLICE_HALF;
  const half = size / 2;
  const inner = Math.min(reach - outer, half);
  return [-half - outer, -half + inner, half - inner, half + outer].map((at) => centre + at);
}

function slicedSpot(spot: ContactSpot, layer: ShadowLayer): BufferGeometry {
  const shift = spot.height * layer.lean;
  const xs = slices(spot.x - (shift * lightX) / lightY, spot.width, layer.blur);
  const zs = slices(spot.z - (shift * lightZ) / lightY, spot.depth, layer.blur);
  const geometry = new PlaneGeometry(1, 1, GRID, GRID).rotateX(-Math.PI / 2);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let row = 0; row <= GRID; row += 1) {
    for (let column = 0; column <= GRID; column += 1) {
      const at = row * (GRID + 1) + column;
      position.setXYZ(at, xs[column], LIFT_M, zs[row]);
      uv.setXY(at, SLICE_UV[column], SLICE_UV[row]);
    }
  }
  const alpha = new Float32Array(position.count * RGBA).fill(1);
  for (let at = 0; at < position.count; at += 1) alpha[at * RGBA + RGBA - 1] = layer.opacity;
  geometry.setAttribute('color', new Float32BufferAttribute(alpha, RGBA));
  return geometry;
}

function box(minX: number, maxX: number, depth: number, height: number): ContactSpot {
  return { x: (minX + maxX) / 2, z: 0, width: maxX - minX, depth, height };
}

export interface SpotSet {
  readonly wide: readonly ContactSpot[];
  readonly tight: readonly ContactSpot[];
}

export function ringSpots(x: number, z: number, diameter: number, height: number): ContactSpot[] {
  const radius = (diameter - BEAD_M) / 2;
  return Array.from({ length: RING_BEADS }, (_, bead) => {
    const angle = (bead / RING_BEADS) * Math.PI * 2;
    const at = { x: x + Math.cos(angle) * radius, z: z + Math.sin(angle) * radius };
    return { ...at, width: BEAD_M, depth: BEAD_M, height };
  });
}

export function machineSpots(): SpotSet {
  const drip = worldFootprint('drip');
  const { footprint, dripTray } = ESPRESSO_GEOMETRY;
  const espresso = MACHINE_ORIGINS.espresso;
  const moka = MACHINE_ORIGINS.moka;
  const { diameter } = MOKA_GEOMETRY.burner;
  const bases = [
    box(drip.x[0], drip.x[1], drip.z[1] - drip.z[0], drip.y[1]),
    box(
      espresso + dripTray.x[0],
      espresso + footprint.depth / 2,
      footprint.width,
      footprint.height,
    ),
  ];
  const burner = box(moka - diameter / 2, moka + diameter / 2, diameter, MOKA_GEOMETRY.knobTopY);
  return {
    wide: [...bases, burner],
    tight: [...bases, ...ringSpots(moka, 0, diameter, burner.height)],
  };
}

export function contactShadows(
  context: PartContext,
  spots: readonly (readonly [ContactSpot, ShadowLayer])[],
): Mesh {
  const alphaMap = context.tracker.track(paintedTexture(SHADOW_PX, paintShadow, [1, 1], false));
  const material = new MeshBasicMaterial({
    color: 0x000000,
    alphaMap,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
  });
  applyCut(registered(context, UNDIMMED_GROUP, material), 'clip');
  const mesh = trackedMesh(
    context,
    mergeGeometries(spots.map(([spot, layer]) => slicedSpot(spot, layer))),
    material,
  );
  mesh.renderOrder = -1;
  return mesh;
}
