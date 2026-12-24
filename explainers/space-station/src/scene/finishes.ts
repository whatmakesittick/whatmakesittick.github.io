import type { IUniform, MeshStandardMaterial, MeshStandardMaterialParameters } from 'three';
import type { Look } from './geometry/bin';
import type { PartContext, SceneGroup } from './parts/context';
import {
  cellColour,
  clothColour,
  clothHeight,
  patchworkColour,
  plateColour,
  plateHeight,
  radiatorColour,
  wearColour,
} from './parts/skins';
import { spaceMaterial } from './parts/space';

export const HEAT = {
  truss: 0.2,
  module: 0.27,
  cells: 0.34,
  smallRadiator: 0.62,
  radiator: 1,
} as const;

function look(color: string, roughness: number, metalness: number, heat: number): Look {
  return { color, roughness, metalness, heat };
}

export const LOOKS = {
  aluminium: look('#bfbdb7', 0.5, 0.45, HEAT.truss),
  darkMetal: look('#6b6a68', 0.6, 0.45, HEAT.truss),
  machined: look('#d2d1cd', 0.36, 0.7, HEAT.truss),
  black: look('#17181b', 0.62, 0.1, HEAT.truss),
  handrail: look('#c58a35', 0.36, 0.8, HEAT.truss),
  bronze: look('#6f4f2a', 0.45, 0.6, HEAT.radiator * 0.7),
  shield: look('#dcdedd', 0.55, 0.2, HEAT.truss),
  ivory: look('#e8e3d9', 0.86, 0, HEAT.truss),
  warmWhite: look('#f2f0ea', 0.72, 0, HEAT.truss),
  tan: look('#c3a477', 0.8, 0, HEAT.truss),
  cable: look('#d9d4c8', 0.8, 0, HEAT.truss),
  greyPaint: look('#b5b9ba', 0.6, 0.25, HEAT.module),
  radiatorWhite: look('#fdfdfd', 0.2, 0.26, HEAT.radiator),
  smallRadiatorWhite: look('#f8f8f8', 0.2, 0.26, HEAT.smallRadiator),
  cells: look('#ffffff', 0.24, 0.35, HEAT.cells),
  copperBack: look('#ffffff', 0.5, 0.25, HEAT.cells),
  rollOutCells: look('#ffffff', 0.2, 0.4, HEAT.cells),
  rollOutBack: look('#8d7f78', 0.55, 0.1, HEAT.cells),
  orangeEdge: look('#b65d22', 0.5, 0.2, HEAT.cells),
  paleBoom: look('#d8c99c', 0.55, 0.05, HEAT.cells),
  rackBrown: look('#9b8a70', 0.6, 0.45, HEAT.truss),
  sandBlanket: look('#cbbf9f', 0.8, 0.05, HEAT.radiator * 0.6),
  goldBar: look('#dba53a', 0.42, 0.35, HEAT.cells),
} as const satisfies Record<string, Look>;

export type FinishKind =
  | 'hardware'
  | 'cloth'
  | 'plate'
  | 'patchwork'
  | 'radiator'
  | 'wingFront'
  | 'wingBack'
  | 'rollOut'
  | 'russianCells';

const CLOTH_BUMP = 4.5;
const PLATE_BUMP = 1.4;

const PARAMETERS: Readonly<
  Record<FinishKind, (context: PartContext) => MeshStandardMaterialParameters>
> = {
  hardware: (context) => ({ map: wearColour(context) }),
  cloth: (context) => ({
    map: clothColour(context),
    ...(context.software ? {} : { bumpMap: clothHeight(context), bumpScale: CLOTH_BUMP }),
  }),
  plate: (context) => ({
    map: plateColour(context),
    ...(context.software ? {} : { bumpMap: plateHeight(context), bumpScale: PLATE_BUMP }),
  }),
  patchwork: (context) => ({
    map: patchworkColour(context),
    ...(context.software ? {} : { bumpMap: clothHeight(context), bumpScale: CLOTH_BUMP }),
  }),
  radiator: (context) => ({ map: radiatorColour(context) }),
  wingFront: (context) => ({ map: cellColour(context, 'wingFront') }),
  wingBack: (context) => ({ map: cellColour(context, 'wingBack') }),
  rollOut: (context) => ({ map: cellColour(context, 'rollOut') }),
  russianCells: (context) => ({ map: cellColour(context, 'russian') }),
};

const FLAGS: Partial<Record<FinishKind, readonly string[]>> = { wingBack: ['TRANSLUCENT'] };

export function finishMaterial(
  context: PartContext,
  group: SceneGroup,
  kind: FinishKind,
  glow?: IUniform<number>,
  flags = FLAGS[kind],
): MeshStandardMaterial {
  return spaceMaterial(context, group, PARAMETERS[kind](context), flags, glow);
}
