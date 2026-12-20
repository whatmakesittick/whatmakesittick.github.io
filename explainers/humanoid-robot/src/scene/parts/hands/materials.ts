import {
  AdditiveBlending,
  Color,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NormalBlending,
  type Material,
} from 'three';
import { DIM_STYLE, STRUCTURE_GROUP } from '@core/scene/materials';
import type { ActuatorDesignId } from '../../../ids';
import { designOf } from '../../../model/actuators';
import { schemeColors } from '../../../theme';
import type { PartContext } from '../context';
import { materialOf, owned } from '../context';
import { handFinishes } from './finishes';

export interface HandMaterials {
  readonly frame: Material;
  readonly anodised: Material;
  readonly covers: Material;
  readonly glass: Material;
  readonly rods: Material;
  readonly ferrules: Material;
  readonly cable: Material;
  readonly cableLit: Material;
  readonly link: Material;
  readonly joints: Material;
  readonly satin: Material;
  readonly palmCover: Material;
  readonly palmGlass: Material;
  readonly pads: Material;
  readonly padGlow: Material;
  readonly grey: Material;
  readonly cableTones: readonly [Color, Color];
  readonly squeeze: Color;
  readonly warning: Color;
}

export type ToneGroup = 'wristActuator' | 'forearmActuators';

const GLOW_FULL = 1.5;
const GLOW_SHELLED = 0.12;
const ROTARY_DESIGN: ActuatorDesignId = designOf('rightWristRoll') ?? 'rotary20';
const LINEAR_DESIGN: ActuatorDesignId = designOf('rightWristPitch') ?? 'linear500';

export function handMaterials(context: PartContext): HandMaterials {
  const colors = schemeColors(context.scheme);
  const finish = handFinishes(colors);
  const basic = (group: 'cables' | 'fingertips', additive: boolean) =>
    owned(
      context,
      group,
      new MeshBasicMaterial({
        vertexColors: true,
        transparent: additive,
        blending: additive ? AdditiveBlending : NormalBlending,
        depthWrite: !additive,
      }),
    );
  return {
    frame: materialOf(context, STRUCTURE_GROUP, finish.aluminium),
    anodised: materialOf(context, 'forearmActuators', finish.anodised),
    covers: materialOf(context, STRUCTURE_GROUP, finish.satinBlack),
    glass: materialOf(context, STRUCTURE_GROUP, finish.glass),
    rods: materialOf(context, 'forearmActuators', finish.rod),
    ferrules: materialOf(context, 'cables', finish.ferrule),
    cable: materialOf(context, 'cables', finish.cable),
    cableLit: basic('cables', false),
    link: materialOf(context, 'hand', finish.link),
    joints: materialOf(context, 'hand', finish.aluminium),
    satin: materialOf(context, 'hand', finish.satinBlack),
    palmCover: materialOf(context, 'hand', finish.satinBlack),
    palmGlass: materialOf(context, 'hand', finish.glass),
    pads: materialOf(context, 'fingertips', finish.pad),
    padGlow: basic('fingertips', true),
    grey: materialOf(context, STRUCTURE_GROUP, finish.frameGrey),
    cableTones: [new Color('#59616b'), new Color(colors.visor)],
    squeeze: new Color(colors.squeeze),
    warning: new Color(colors.hoistOrange),
  };
}

export class ToneMaterial {
  readonly material: MeshStandardMaterial;
  private readonly context: PartContext;
  private readonly group: ToneGroup;

  constructor(context: PartContext, group: ToneGroup, family: 'rotary' | 'linear') {
    const tone = schemeColors(context.scheme).design[
      family === 'rotary' ? ROTARY_DESIGN : LINEAR_DESIGN
    ];
    this.context = context;
    this.group = group;
    this.material = owned(
      context,
      group,
      new MeshStandardMaterial({
        color: tone,
        emissive: tone,
        emissiveIntensity: GLOW_FULL,
        metalness: 0.35,
        roughness: 0.42,
      }),
    );
  }

  setShell(shell: number): void {
    const emphasis = this.context.materials.emphasisOf(this.group);
    const dim = DIM_STYLE.emissive + (1 - DIM_STYLE.emissive) * emphasis;
    const glow = GLOW_SHELLED + (GLOW_FULL - GLOW_SHELLED) * (1 - shell);
    this.material.emissiveIntensity = glow * dim;
  }
}

const SHELL_VISIBLE = 0.01;

export class HandShell {
  readonly material: MeshStandardMaterial;

  constructor(context: PartContext) {
    this.material = owned(
      context,
      'hand',
      new MeshStandardMaterial({
        color: schemeColors(context.scheme).shell,
        metalness: 0.05,
        roughness: 0.28,
      }),
    );
  }

  visibleAt(share: number): boolean {
    const solid = share >= 1;
    if (this.material.transparent === solid) {
      this.material.transparent = !solid;
      this.material.needsUpdate = true;
    }
    this.material.opacity = share;
    this.material.depthWrite = solid;
    return share > SHELL_VISIBLE;
  }
}
