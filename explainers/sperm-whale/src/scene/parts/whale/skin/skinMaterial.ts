import { Color, ShaderMaterial } from 'three';
import type { BodyId } from '../../../../ids';
import type { WaterLightUniforms } from '../../sea/waterLight';
import { SKIN_FRAGMENT, SKIN_VERTEX } from './skinShader';

export interface SkinLook {
  readonly slate: string;
  readonly brown: string;
  readonly pale: string;
  readonly white: string;
  readonly scars: number;
  readonly wrinkles: number;
  readonly headEndShare: number;
  readonly mouthEndShare: number;
}

export const ADULT_SKIN: SkinLook = {
  slate: '#3b3d40',
  brown: '#54473b',
  pale: '#a9adad',
  white: '#e8e6df',
  scars: 1,
  wrinkles: 1,
  headEndShare: 0.274,
  mouthEndShare: 0.162,
};

export const CALF_SKIN: SkinLook = {
  ...ADULT_SKIN,
  slate: '#565b61',
  scars: 0.15,
  wrinkles: 0.8,
  headEndShare: 0.255,
  mouthEndShare: 0.15,
};

export class SkinMaterial extends ShaderMaterial {
  readonly color: Color;

  constructor(light: WaterLightUniforms, look: SkinLook, eye = false) {
    const tint = new Color(1, 1, 1);
    super({
      uniforms: {
        ...light,
        uTint: { value: tint },
        uSlate: { value: new Color(look.slate) },
        uBrown: { value: new Color(look.brown) },
        uPale: { value: new Color(look.pale) },
        uWhite: { value: new Color(look.white) },
        uScars: { value: look.scars },
        uWrinkles: { value: look.wrinkles },
        uHeadEnd: { value: look.headEndShare },
        uMouthEnd: { value: look.mouthEndShare },
        uEye: { value: eye ? 1 : 0 },
      },
      vertexShader: SKIN_VERTEX,
      fragmentShader: SKIN_FRAGMENT,
    });
    this.color = tint;
  }

  setView(view: BodyId): void {
    this.visible = view !== 'bones';
  }
}
