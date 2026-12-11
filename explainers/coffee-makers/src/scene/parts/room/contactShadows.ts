import { MeshBasicMaterial, PlaneGeometry } from 'three';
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
import { ROOM_LOOK } from './roomLook';

export type ContactSpot = readonly [
  x: number,
  z: number,
  width: number,
  depth: number,
  height: number,
  round?: boolean,
];
type Span = readonly number[];
export type ShadowLayer = readonly [blur: number, opacity: number, lean: number];

const SLICE_UV = [0, 0.5, 0.5, 1] as const;
const SHADOW_PX = 128;
const GRID = 3;
const LIFT_M = 0.0004;
const BEADS = 28;
const BEAD_M = 0.012;
const [lightX, lightY, lightZ] = COFFEE_LIGHTS.key.direction;

function slices(centre: number, size: number, blur: number): number[] {
  const reach = blur / SHADOW_PAINT.blur / 2;
  const outer = 2 * reach * SHADOW_PAINT.inset;
  const half = size / 2;
  const inner = Math.min(reach - outer, half);
  return [-half - outer, inner - half, half - inner, half + outer].map((at) => centre + at);
}

function spotGeometry(spot: ContactSpot, [blur, , lean]: ShadowLayer): BufferGeometry {
  const [x, z, width, depth, height] = spot;
  const shift = (height * lean) / lightY;
  const xs = slices(x - shift * lightX, width, blur);
  const zs = slices(z - shift * lightZ, depth, blur);
  const geometry = new PlaneGeometry(1, 1, GRID, GRID).rotateX(-Math.PI / 2);
  const { position, uv } = geometry.attributes;
  for (let at = 0; at < position.count; at += 1) {
    const [row, column] = [Math.floor(at / (GRID + 1)), at % (GRID + 1)];
    position.setXYZ(at, xs[column], LIFT_M, zs[row]);
    uv.setXY(at, SLICE_UV[column], SLICE_UV[row]);
  }
  return geometry;
}

function beads([x, z, size, , height]: ContactSpot): ContactSpot[] {
  const radius = (size - BEAD_M) / 2;
  return Array.from({ length: BEADS }, (_, bead) => {
    const angle = (bead / BEADS) * Math.PI * 2;
    return [x + Math.cos(angle) * radius, z + Math.sin(angle) * radius, BEAD_M, BEAD_M, height];
  });
}

export function spanSpot([x0, x1]: Span, [z0, z1]: Span, height: number, round = false) {
  return [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, height, round] as const;
}

export function machineSpots(): ContactSpot[] {
  const [drip, espresso, moka] = (['drip', 'espresso', 'moka'] as const).map(worldFootprint);
  const { footprint, dripTray } = ESPRESSO_GEOMETRY;
  const origin = MACHINE_ORIGINS.espresso;
  const burner = MOKA_GEOMETRY.burner.diameter / 2;
  return [
    spanSpot(drip.x, drip.z, drip.y[1]),
    spanSpot([origin + dripTray.x[0], origin + footprint.depth / 2], espresso.z, espresso.y[1]),
    spanSpot(
      [-burner, burner].map((at) => at + MACHINE_ORIGINS.moka),
      moka.z,
      moka.y[1],
      true,
    ),
  ];
}

export function contactShadows(context: PartContext, spots: readonly ContactSpot[]): Mesh[] {
  const alphaMap = context.tracker.track(paintedTexture(SHADOW_PX, paintShadow, [1, 1], false));
  const tight = spots.flatMap((spot) => (spot[5] ? beads(spot) : [spot]));
  const layers = [
    [spots, ROOM_LOOK.wideShadow],
    [tight, ROOM_LOOK.tightShadow],
  ] as const;
  return layers.map(([layerSpots, layer]) => {
    const material = new MeshBasicMaterial({
      color: 0,
      alphaMap,
      transparent: true,
      depthWrite: false,
    });
    material.opacity = layer[1];
    applyCut(registered(context, UNDIMMED_GROUP, material), 'clip');
    const geometry = mergeGeometries(layerSpots.map((spot) => spotGeometry(spot, layer)));
    const mesh = trackedMesh(context, geometry, material);
    mesh.renderOrder = -1;
    return mesh;
  });
}
