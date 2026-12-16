import { Vector2, Vector3, Vector4 } from 'three';
import { smoothstep } from '@core/math';
import type { AssemblyState, Point } from '../../../ids';
import {
  ARMS,
  CARRIAGE,
  SITE,
  TOWER,
  VEHICLE_HEIGHT,
  VEHICLE_RADIUS,
  armAngle,
} from '../../../model/layout';
import { MOUNT_LOOK } from '../../constants';
import { vehicleAxisPoint } from '../../pose';

export const PANEL_KIND = { solid: 0, lattice: 1, truss: 2, table: 3 } as const;

export const LATTICE = {
  column: 0.6,
  inset: 5.3,
  module: TOWER.height / TOWER.modules,
  girt: 0.25,
  brace: 0.25,
  roof: TOWER.height - TOWER.roof,
} as const;

const CLAD = { back: 13, side: 15, cover: 0.9 } as const;
const TABLE_COVER = 1;
const TRUSS_COVER = 0.85;
const VEHICLE_FADE = [300, 150] as const;

interface Panel {
  origin: readonly [x: number, z: number];
  along: readonly [x: number, z: number];
  length: number;
  bottom: number;
  top: number;
  kind: number;
  clad: number;
  cover: number;
}

function wall(
  origin: Panel['origin'],
  along: Panel['along'],
  length: number,
  rest: Partial<Panel> & Pick<Panel, 'top' | 'kind'>,
): Panel {
  return { origin, along, length, bottom: 0, clad: TOWER.height, cover: 1, ...rest };
}

function towerFaces(cx: number, cz: number): Panel[] {
  const reach = LATTICE.inset + LATTICE.column;
  const span = 2 * reach;
  const lattice = { top: TOWER.height, kind: PANEL_KIND.lattice, cover: CLAD.cover };
  const clad = (modules: number) => modules * LATTICE.module;
  return [
    wall([cx + LATTICE.inset, cz - reach], [0, 1], span, { ...lattice, clad: LATTICE.roof }),
    wall([cx - LATTICE.inset, cz - reach], [0, 1], span, { ...lattice, clad: clad(CLAD.back) }),
    wall([cx - reach, cz + LATTICE.inset], [1, 0], span, { ...lattice, clad: clad(CLAD.side) }),
    wall([cx - reach, cz - LATTICE.inset], [1, 0], span, { ...lattice, clad: clad(CLAD.side) }),
  ];
}

function mountFaces(): Panel[] {
  const half = MOUNT_LOOK.deckHalf;
  const table = { top: MOUNT_LOOK.deckTop, kind: PANEL_KIND.table, cover: TABLE_COVER };
  return [
    wall([half, -half], [0, 1], 2 * half, table),
    wall([-half, -half], [0, 1], 2 * half, table),
    wall([-half, half], [1, 0], 2 * half, table),
    wall([-half, -half], [1, 0], 2 * half, table),
  ];
}

function moving(beamTop: number, open: number): Panel[] {
  const angle = armAngle(open);
  const carriage = wall(
    [TOWER.frontX + CARRIAGE.depth / 2, -CARRIAGE.width / 2],
    [0, 1],
    CARRIAGE.width,
    {
      bottom: beamTop - CARRIAGE.height,
      top: beamTop,
      kind: PANEL_KIND.solid,
    },
  );
  const arms = [1, -1].flatMap((side) => {
    const along = [Math.cos(angle), side * Math.sin(angle)] as const;
    return [1, -1].map((offset) => {
      const shift = (offset * ARMS.width) / 2;
      const origin = [
        ARMS.hingeX - along[1] * shift,
        side * ARMS.hingeZ + along[0] * shift,
      ] as const;
      return wall(origin, along, ARMS.length, {
        bottom: beamTop - ARMS.depth,
        top: beamTop,
        kind: PANEL_KIND.truss,
        cover: TRUSS_COVER,
      });
    });
  });
  return [carriage, ...arms];
}

const MAIN: readonly Panel[] = [...towerFaces(TOWER.centre[0], TOWER.centre[2]), ...mountFaces()];
const PAD_ONE: readonly Panel[] = towerFaces(SITE.padOneTower[0], SITE.padOneTower[2]);
const MAIN_COUNT = MAIN.length + moving(0, 0).length;
const BOX_MARGIN = 10;
const ARM_REACH = ARMS.hingeZ + ARMS.length * Math.sin(ARMS.openAngle) + ARMS.width;

export const PANEL_COUNT = MAIN_COUNT + PAD_ONE.length;

export interface ShadowGroup {
  from: number;
  to: number;
  low: Point;
  high: Point;
}

function towerBox(
  x: number,
  z: number,
  from: number,
  to: number,
  east = x + TOWER.width / 2,
  side = TOWER.width / 2,
): ShadowGroup {
  const low: Point = [x - TOWER.width / 2 - BOX_MARGIN, 0, z - side - BOX_MARGIN];
  return {
    from,
    to,
    low,
    high: [east + BOX_MARGIN, TOWER.height + BOX_MARGIN, z + side + BOX_MARGIN],
  };
}

export const SHADOW_GROUPS: readonly ShadowGroup[] = [
  towerBox(TOWER.centre[0], TOWER.centre[2], 0, MAIN_COUNT, MOUNT_LOOK.deckHalf, ARM_REACH),
  towerBox(SITE.padOneTower[0], SITE.padOneTower[2], MAIN_COUNT, PANEL_COUNT),
];
const VECTORS_PER_PANEL = 3;

export interface ShadowUniforms {
  uPanels: { value: Vector4[] };
  uCapA: { value: Vector3 };
  uCapB: { value: Vector3 };
  uCap: { value: Vector2 };
}

export function shadowUniforms(): ShadowUniforms {
  const panels = Array.from({ length: PANEL_COUNT * VECTORS_PER_PANEL }, () => new Vector4());
  pack(MAIN, panels, 0);
  pack(PAD_ONE, panels, MAIN_COUNT);
  return {
    uPanels: { value: panels },
    uCapA: { value: new Vector3() },
    uCapB: { value: new Vector3() },
    uCap: { value: new Vector2() },
  };
}

function pack(panels: readonly Panel[], into: Vector4[], from: number): void {
  panels.forEach(({ origin, along, length, bottom, top, kind, clad, cover }, index) => {
    const at = (from + index) * VECTORS_PER_PANEL;
    into[at].set(origin[0], origin[1], along[0], along[1]);
    into[at + 1].set(length, bottom, top, kind);
    into[at + 2].set(clad, cover, 0, 0);
  });
}

export function vehicleShadowFade(base: Point, visible: boolean): number {
  return visible ? smoothstep(base[1], ...VEHICLE_FADE) : 0;
}

export function poseShadows(uniforms: ShadowUniforms, { run }: AssemblyState): void {
  const { vehicle, arms } = run;
  pack(moving(arms.beamTop, arms.open), uniforms.uPanels.value, MAIN.length);
  const base = vehicleAxisPoint(vehicle, 0);
  uniforms.uCapA.value.set(...base);
  uniforms.uCapB.value.set(...vehicleAxisPoint(vehicle, VEHICLE_HEIGHT[vehicle.id]));
  uniforms.uCap.value.set(VEHICLE_RADIUS[vehicle.id], vehicleShadowFade(base, vehicle.visible));
}
