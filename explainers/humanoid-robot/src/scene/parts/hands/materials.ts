import {
  AdditiveBlending,
  Color,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NormalBlending,
  type Material,
} from 'three';
import { DIM_STYLE, STRUCTURE_GROUP } from '@core/scene/materials';
import type { MaterialFinish } from '@core/scene/materials';
import type { ActuatorDesignId } from '../../../ids';
import { designOf } from '../../../model/actuators';
import { schemeColors } from '../../../theme';
import { FINISH } from '../../finishes';
import type { MaterialGroup, PartContext } from '../context';
import { materialOf, owned } from '../context';
import { handFinishes } from './finishes';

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
const TONE_ENV = 0.9;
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
  private readonly tone: Color;
  private readonly dark: Color;

  constructor(context: PartContext, group: ToneGroup, family: 'rotary' | 'linear') {
    const colors = schemeColors(context.scheme);
    this.tone = new Color(colors.design[family === 'rotary' ? ROTARY_DESIGN : LINEAR_DESIGN]);
    this.dark = new Color(colors.satinBlack);
    this.context = context;
    this.group = group;
    this.material = owned(
      context,
      group,
      new MeshStandardMaterial({
        color: this.tone,
        emissive: this.tone,
        emissiveIntensity: GLOW_FULL,
        metalness: 0.35,
        roughness: 0.42,
        envMapIntensity: TONE_ENV,
      }),
    );
  }

  setReveal(colour: number, glow: number): void {
    const emphasis = this.context.materials.emphasisOf(this.group);
    const dim = DIM_STYLE.emissive + (1 - DIM_STYLE.emissive) * emphasis;
    this.material.color.lerpColors(this.dark, this.tone, colour);
    this.material.emissiveIntensity = GLOW_FULL * glow * dim;
  }
}

const SHELL_VISIBLE = 0.01;
const COVER_FINISH: MaterialFinish = { roughness: 0.34, metalness: 0.08, envMapIntensity: 1 };

export class FadeMaterial {
  readonly material: MeshStandardMaterial;

  constructor(context: PartContext, group: MaterialGroup, finish: MaterialFinish, painted = false) {
    this.material = owned(
      context,
      group,
      new MeshStandardMaterial({
        vertexColors: painted,
        color: painted ? '#ffffff' : finish.color,
        metalness: finish.metalness,
        roughness: finish.roughness,
        envMapIntensity: finish.envMapIntensity ?? 1,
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

export function shellFade(context: PartContext): FadeMaterial {
  const color = schemeColors(context.scheme).shell;
  return new FadeMaterial(context, 'hand', { ...FINISH.shell, color });
}

export function coverFade(context: PartContext): FadeMaterial {
  return new FadeMaterial(context, STRUCTURE_GROUP, COVER_FINISH, true);
}
