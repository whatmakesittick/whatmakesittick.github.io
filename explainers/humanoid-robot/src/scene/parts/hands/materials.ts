import { AdditiveBlending, Color, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import type { Material, MeshStandardMaterialParameters } from 'three';
import { DIM_STYLE, STRUCTURE_GROUP } from '@core/scene/materials';
import type { MaterialFinish } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import { designOf } from '../../../model/actuators';
import { schemeColors } from '../../../theme';
import { FINISH } from '../../finishes';
import type { MaterialGroup, PartContext } from '../context';
import { materialOf } from '../context';
import { lifted } from '../shell/materials';

export interface HandMaterials {
  readonly frame: Material;
  readonly anodised: Material;
  readonly glass: Material;
  readonly rods: Material;
  readonly ferrules: Material;
  readonly cable: Material;
  readonly cableLit: Material;
  readonly link: Material;
  readonly joints: Material;
  readonly satin: Material;
  readonly palmGlass: Material;
  readonly pads: Material;
  readonly padGlow: Material;
  readonly grey: Material;
  readonly cableTones: readonly [Color, Color];
  readonly squeeze: Color;
  readonly warning: Color;
}

export interface ToneMaterial {
  readonly material: MeshStandardMaterial;
  setReveal(colour: number, glow: number): void;
}

export interface FadeMaterial {
  readonly material: MeshStandardMaterial;
  visibleAt(share: number): boolean;
}

const GLOW_FULL = 1.5;
const SHELL_VISIBLE = 0.01;
const DESIGNS = {
  rotary: designOf('rightWristRoll') ?? 'rotary20',
  linear: designOf('rightWristPitch') ?? 'linear500',
};

function surface(
  color: string,
  metalness: number,
  roughness: number,
  envMapIntensity: number,
): MaterialFinish {
  return { color, metalness, roughness, envMapIntensity };
}

export function handMaterials(context: PartContext): HandMaterials {
  const colors = schemeColors(context.scheme);
  const of = (group: MaterialGroup, finish: MaterialFinish) => materialOf(context, group, finish);
  const lit = (group: MaterialGroup, glow: boolean) =>
    registered(
      context,
      group,
      new MeshBasicMaterial(
        glow
          ? { vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false }
          : { vertexColors: true },
      ),
    );
  const aluminium = surface(colors.aluminium, 0.85, 0.42, 1.1);
  const satin = surface(colors.satinBlack, 0.25, 0.5, 0.75);
  const glass = {
    ...surface('#9fb3c4', 0.1, 0.06, 1.2),
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  };
  return {
    frame: of(STRUCTURE_GROUP, aluminium),
    anodised: of('forearmActuators', surface('#2b2e33', 0.7, 0.34, 1)),
    glass: of(STRUCTURE_GROUP, glass),
    rods: of('forearmActuators', surface('#e4e7ea', 1, 0.16, 1.4)),
    ferrules: of('cables', surface('#d8b16a', 0.9, 0.28, 1)),
    cable: of('cables', surface('#9aa1a8', 0.4, 0.38, 0.8)),
    cableLit: lit('cables', false),
    link: of('hand', surface('#3b3f45', 0.75, 0.32, 1)),
    joints: of('hand', aluminium),
    satin: of('hand', satin),
    palmGlass: of('hand', glass),
    pads: of('fingertips', surface('#151618', 0, 0.78, 0.35)),
    padGlow: lit('fingertips', true),
    grey: of(STRUCTURE_GROUP, surface('#6c7178', 0.5, 0.45, 0.9)),
    cableTones: [new Color('#59616b'), new Color(colors.visor)],
    squeeze: new Color(colors.squeeze),
    warning: new Color(colors.hoistOrange),
  };
}

export function toneMaterial(
  context: PartContext,
  group: MaterialGroup,
  family: keyof typeof DESIGNS,
): ToneMaterial {
  const colors = schemeColors(context.scheme);
  const tone = new Color(colors.design[DESIGNS[family]]);
  const dark = new Color(colors.satinBlack);
  const material = registered(
    context,
    group,
    new MeshStandardMaterial({
      color: tone,
      emissive: tone,
      emissiveIntensity: GLOW_FULL,
      metalness: 0.35,
      roughness: 0.42,
      envMapIntensity: 0.9,
    }),
  );
  return {
    material,
    setReveal(colour, glow) {
      const emphasis = context.materials.emphasisOf(group);
      material.color.lerpColors(dark, tone, colour);
      material.emissiveIntensity =
        GLOW_FULL * glow * (DIM_STYLE.emissive + (1 - DIM_STYLE.emissive) * emphasis);
    },
  };
}

function fadeMaterial(
  context: PartContext,
  group: MaterialGroup,
  parameters: MeshStandardMaterialParameters,
): FadeMaterial {
  const material = lifted(
    registered(context, group, new MeshStandardMaterial(parameters)),
    context.scheme,
  );
  return {
    material,
    visibleAt(share) {
      const solid = share >= 1;
      if (material.transparent === solid) {
        material.transparent = !solid;
        material.needsUpdate = true;
      }
      material.opacity = share;
      material.depthWrite = solid;
      return share > SHELL_VISIBLE;
    },
  };
}

export function shellFade(context: PartContext): FadeMaterial {
  return fadeMaterial(context, 'hand', {
    ...FINISH.shell,
    color: schemeColors(context.scheme).shell,
  });
}

export function coverFade(context: PartContext): FadeMaterial {
  return fadeMaterial(context, STRUCTURE_GROUP, {
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.08,
  });
}
