import { DoubleSide, MeshPhysicalMaterial } from 'three';
import type { Material, MeshStandardMaterial } from 'three';
import { STRUCTURE_GROUP } from '@core/scene/materials';
import type { MaterialFinish } from '@core/scene/materials';
import type { Scheme } from '@core/theme';
import type { PartId } from '../../../ids';
import type { AirTaxiColors } from '../../../theme';
import { schemeColors } from '../../../theme';
import type { PartContext } from '../context';
import { materialOf, owned } from '../context';
import { CUTAWAY, RENDER_ORDER } from './constants';

export type FinishId =
  | 'ring'
  | 'lip'
  | 'spinner'
  | 'drive'
  | 'follower'
  | 'mast'
  | 'steel'
  | 'bay'
  | 'copper'
  | 'inverter'
  | 'cooler'
  | 'module'
  | 'moduleTop';

const FINISH_GROUPS: Readonly<Record<FinishId, PartId>> = {
  ring: 'motor',
  lip: 'motor',
  spinner: 'propeller',
  drive: 'linkage',
  follower: 'linkage',
  mast: 'linkage',
  steel: 'linkage',
  bay: 'inboardPod',
  copper: 'motor',
  inverter: 'motor',
  cooler: 'motor',
  module: 'battery',
  moduleTop: 'battery',
};

function finishesFor(colors: AirTaxiColors): Readonly<Record<FinishId, MaterialFinish>> {
  return {
    ring: { color: '#2b2e33', metalness: 0.55, roughness: 0.38 },
    lip: { color: '#d9dce0', metalness: 1, roughness: 0.22 },
    spinner: { color: colors.spinner, metalness: 0.25, roughness: 0.2 },
    drive: { vertexColors: true, metalness: 0.55, roughness: 0.36 },
    follower: { vertexColors: true, metalness: 0.75, roughness: 0.3 },
    mast: { color: '#b9bec5', metalness: 0.9, roughness: 0.3 },
    steel: { color: '#e2e4e7', metalness: 1, roughness: 0.18 },
    bay: { color: '#5b6068', metalness: 0.3, roughness: 0.6 },
    copper: { color: '#c8773a', metalness: 1, roughness: 0.32 },
    inverter: { color: '#24272c', metalness: 0.4, roughness: 0.45 },
    cooler: { color: '#a7adb5', metalness: 0.9, roughness: 0.36 },
    module: { color: '#30353d', metalness: 0.3, roughness: 0.5 },
    moduleTop: { color: '#9aa1aa', metalness: 0.7, roughness: 0.35 },
  };
}

const FINISHES: Readonly<Record<Scheme, Readonly<Record<FinishId, MaterialFinish>>>> = {
  dark: finishesFor(schemeColors('dark')),
  light: finishesFor(schemeColors('light')),
};

export type SkinId = 'tip' | 'inboard' | 'tail';

const SKIN_GROUPS: Readonly<Record<SkinId, PartId>> = {
  tip: 'wingtipPod',
  inboard: 'inboardPod',
  tail: 'tailPod',
};

export interface Finishes {
  readonly colors: AirTaxiColors;
  get(id: FinishId): MeshStandardMaterial;
  paint(id: SkinId): MeshPhysicalMaterial;
  readonly glass: MeshPhysicalMaterial;
  readonly blades: MeshPhysicalMaterial;
}

function paintOf(context: PartContext, color: string, group: PartId): MeshPhysicalMaterial {
  return owned(
    context,
    group,
    new MeshPhysicalMaterial({
      color,
      roughness: 0.35,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      sheen: 0.25,
      sheenColor: '#fff4e8',
      sheenRoughness: 0.6,
    }),
  );
}

export function createFinishes(context: PartContext): Finishes {
  const colors = schemeColors(context.scheme);
  const finishes = FINISHES[context.scheme];
  const paints: Record<SkinId, MeshPhysicalMaterial> = {
    tip: paintOf(context, colors.paint, SKIN_GROUPS.tip),
    inboard: paintOf(context, colors.paint, SKIN_GROUPS.inboard),
    tail: paintOf(context, colors.tailBlue, SKIN_GROUPS.tail),
  };
  const glass = owned(
    context,
    STRUCTURE_GROUP,
    new MeshPhysicalMaterial({
      color: '#dfe9f2',
      roughness: 0.08,
      metalness: 0,
      clearcoat: 1,
      transparent: true,
      opacity: CUTAWAY.skinOpacity,
      depthWrite: false,
      side: DoubleSide,
    }),
  );
  const blades = owned(
    context,
    'propeller',
    new MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.15,
      clearcoat: 0.7,
      clearcoatRoughness: 0.25,
      transparent: true,
    }),
  );
  return {
    colors,
    get: (id) => materialOf(context, FINISH_GROUPS[id], finishes[id]),
    paint: (id) => paints[id],
    glass,
    blades,
  };
}

export function glassOrder(material: Material): number {
  return material.transparent ? RENDER_ORDER.glass : 0;
}
