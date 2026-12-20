import { Color, DoubleSide } from 'three';
import type { Mesh, MeshStandardMaterial } from 'three';
import { MathUtils } from 'three';
import type { IUniform } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import type { MaterialFinish } from '@core/scene/materials';
import type { ActuatorDesignId, ActuatorFocus } from '../../../ids';
import { familyOf } from '../../../model/actuators';
import { schemeColors } from '../../../theme';
import { FINISH } from '../../finishes';
import { materialOf } from '../context';
import type { MaterialGroup, PartContext } from '../context';
import type { RobotRole } from '../robot/kit';

const TONE: MaterialFinish = {
  roughness: 0.4,
  metalness: 0.3,
  envMapIntensity: 0.9,
  emissive: '#000000',
  emissiveIntensity: 1,
};
const GLOW_GAIN = 0.5;
const GLOW_NEAR_M = 0.8;
const GLOW_FAR_M = 6;
const GLOW_FAR_GAIN = 1.8;
const DARKEN_KEY = 'humanoid-darken';

const DARKEN_HEAD = /* glsl */ `
uniform float uDarken;
uniform vec3 uDarkTone;
`;

const DARKEN_BODY = /* glsl */ `
diffuseColor.rgb = mix(diffuseColor.rgb, uDarkTone, uDarken);
`;

function withDarkening(
  material: MeshStandardMaterial,
  darken: IUniform<number>,
  tone: IUniform<Color>,
): MeshStandardMaterial {
  return chainShaderPatch(material, DARKEN_KEY, (shader) => {
    shader.uniforms.uDarken = darken;
    shader.uniforms.uDarkTone = tone;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${DARKEN_HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${DARKEN_BODY}`);
  });
}

export type PaintVariant = 'whole' | 'cut';

export interface Paint {
  readonly design: ActuatorDesignId;
  readonly tone: MeshStandardMaterial;
  readonly grey: MeshStandardMaterial;
  readonly colour: Color;
}

export class Palette {
  private readonly paints = new Map<string, Paint>();
  private readonly greys = new Map<string, MeshStandardMaterial>();
  private readonly users: { target: Mesh; paint: Paint }[] = [];
  private glow = -1;
  private readonly darken: IUniform<number> = { value: 0 };
  private readonly darkTone: IUniform<Color> = { value: new Color(FINISH.satinBlack.color) };

  private readonly context: PartContext;
  readonly role: RobotRole;

  constructor(context: PartContext, role: RobotRole) {
    this.context = context;
    this.role = role;
  }

  paint(group: MaterialGroup, design: ActuatorDesignId, variant: PaintVariant = 'whole'): Paint {
    const key = `${group}|${design}|${variant}`;
    let paint = this.paints.get(key);
    if (!paint) {
      const colour = new Color(schemeColors(this.context.scheme).design[design]);
      const side = variant === 'cut' ? { side: DoubleSide } : {};
      const finish: MaterialFinish = { ...TONE, ...side, color: colour.getHex() };
      const tone = withDarkening(
        materialOf(this.context, group, finish),
        this.darken,
        this.darkTone,
      );
      paint = { design, tone, grey: this.greyOf(group, variant), colour };
      this.paints.set(key, paint);
    }
    return paint;
  }

  use<T extends Mesh>(target: T, paint: Paint): T {
    target.material = paint.tone;
    this.users.push({ target, paint });
    return target;
  }

  apply(focus: ActuatorFocus, shell: number, cameraDistance: number): void {
    const reveal = this.role === 'walker' ? 1 - shell : 0;
    this.darken.value = this.role === 'walker' ? shell : 0;
    const far = MathUtils.clamp((cameraDistance - GLOW_NEAR_M) / (GLOW_FAR_M - GLOW_NEAR_M), 0, 1);
    const gain = GLOW_GAIN * MathUtils.lerp(1, GLOW_FAR_GAIN, far);
    this.users.forEach(({ target, paint }) => {
      const lit = focus === 'all' || familyOf(paint.design) === focus;
      target.material = lit ? paint.tone : paint.grey;
    });
    const level = focus === 'all' ? reveal * gain : gain;
    if (level === this.glow) return;
    this.glow = level;
    this.paints.forEach((paint) => paint.tone.emissive.copy(paint.colour).multiplyScalar(level));
  }

  private greyOf(group: MaterialGroup, variant: PaintVariant): MeshStandardMaterial {
    const key = `${group}|${variant}`;
    let grey = this.greys.get(key);
    if (!grey) {
      const side = variant === 'cut' ? { side: DoubleSide } : {};
      grey = materialOf(this.context, group, { ...FINISH.blastedAluminium, ...side });
      this.greys.set(key, grey);
    }
    return grey;
  }
}
