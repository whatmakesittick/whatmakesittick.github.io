import { AdditiveBlending, Color, DoubleSide, ShaderMaterial, Vector4 } from 'three';
import type { IUniform } from 'three';
import type { WaterLightUniforms } from '../sea/waterLight';
import {
  ANATOMY_FRAGMENT,
  ANATOMY_VERTEX,
  GLOW_FRAGMENT,
  GLOW_VERTEX,
  HALO_FRAGMENT,
  HALO_VERTEX,
  RING_FRAGMENT,
  RING_VERTEX,
} from './anatomyShader';

export type AnatomyFeature = 'SHIFT' | 'WAX' | 'LENS' | 'PULSE' | 'FLASH' | 'DENSE' | 'FAINT';
export type AnatomyLayer = 'solid' | 'wax' | 'film' | 'ghost';

export interface AnatomyLook {
  readonly layer: AnatomyLayer;
  readonly color: string;
  readonly shade: string;
  readonly glow: number;
  readonly rim: number;
  readonly opacity: number;
  readonly features?: readonly AnatomyFeature[];
  readonly denseColor?: string;
  readonly lens?: readonly [perMetre: number, centreY: number, centreZ: number, curve: number];
}

export const PULSE_COLOR = '#fff2cf';
const GLOW_ORDER = -1;

interface LayerSetup {
  readonly transparent: boolean;
  readonly depthWrite: boolean;
  readonly doubleSided: boolean;
  readonly renderOrder: number;
}

const LAYERS: Record<AnatomyLayer, LayerSetup> = {
  solid: { transparent: false, depthWrite: true, doubleSided: false, renderOrder: 0 },
  ghost: { transparent: true, depthWrite: false, doubleSided: true, renderOrder: -4 },
  film: { transparent: true, depthWrite: false, doubleSided: true, renderOrder: -3 },
  wax: { transparent: true, depthWrite: true, doubleSided: false, renderOrder: -2 },
};

export class AnatomyMaterial extends ShaderMaterial {
  readonly color: Color;
  private readonly pulse: Vector4;
  private readonly flash: IUniform<number>;
  private readonly dense: IUniform<number>;

  constructor(light: WaterLightUniforms, look: AnatomyLook) {
    const tint = new Color(1, 1, 1);
    const features = look.features ?? [];
    const pulse = new Vector4(0, 1, 0, 0);
    const flash = { value: 0 };
    const dense = { value: 0 };
    const lens = look.lens ?? [0, 0, 0, 0];
    super({
      uniforms: {
        ...light,
        uTint: { value: tint },
        uColor: { value: new Color(look.color) },
        uShade: { value: new Color(look.shade) },
        uGlow: { value: look.glow },
        uRim: { value: look.rim },
        uOpacity: { value: look.opacity },
        uDense: dense,
        uDenseColor: { value: new Color(look.denseColor ?? look.color) },
        uPulse: { value: pulse },
        uPulseColor: { value: new Color(PULSE_COLOR) },
        uFlash: flash,
        uLens: { value: new Vector4(...lens) },
      },
      defines: Object.fromEntries(features.map((feature) => [feature, ''])),
      vertexShader: ANATOMY_VERTEX,
      fragmentShader: ANATOMY_FRAGMENT,
    });
    const layer = LAYERS[look.layer];
    this.transparent = layer.transparent;
    this.depthWrite = layer.depthWrite;
    if (layer.doubleSided) this.side = DoubleSide;
    this.color = tint;
    this.pulse = pulse;
    this.flash = flash;
    this.dense = dense;
  }

  static renderOrderOf(look: AnatomyLook): number {
    return LAYERS[look.layer].renderOrder;
  }

  setPulse(share: number, width: number, strength: number): void {
    this.pulse.set(share, width, strength, 0);
  }

  setFlash(strength: number): void {
    this.flash.value = strength;
  }

  setDense(share: number): void {
    this.dense.value = share;
  }
}

function additive(material: ShaderMaterial): void {
  material.transparent = true;
  material.depthWrite = false;
  material.blending = AdditiveBlending;
}

export interface PathGlowState {
  readonly uHead: IUniform<number>;
  readonly uLegStart: IUniform<number>;
  readonly uTrail: IUniform<number>;
  readonly uStrength: IUniform<number>;
}

export class PathGlowMaterial extends ShaderMaterial {
  readonly color: Color;
  readonly state: PathGlowState;

  constructor() {
    const tint = new Color(1, 1, 1);
    const state: PathGlowState = {
      uHead: { value: 0 },
      uLegStart: { value: 0 },
      uTrail: { value: 0 },
      uStrength: { value: 0 },
    };
    super({
      uniforms: {
        uTint: { value: tint },
        uPulseColor: { value: new Color(PULSE_COLOR) },
        ...state,
      },
      vertexShader: GLOW_VERTEX,
      fragmentShader: GLOW_FRAGMENT,
    });
    additive(this);
    this.depthTest = false;
    this.color = tint;
    this.state = state;
  }
}

export class HaloMaterial extends ShaderMaterial {
  readonly color: Color;
  private readonly size: IUniform<number>;
  private readonly strength: IUniform<number>;

  constructor() {
    const tint = new Color(1, 1, 1);
    const size = { value: 0.3 };
    const strength = { value: 0 };
    super({
      uniforms: {
        uTint: { value: tint },
        uPulseColor: { value: new Color(PULSE_COLOR) },
        uSize: size,
        uStrength: strength,
      },
      vertexShader: HALO_VERTEX,
      fragmentShader: HALO_FRAGMENT,
    });
    additive(this);
    this.depthTest = false;
    this.color = tint;
    this.size = size;
    this.strength = strength;
  }

  set(sizeM: number, strength: number): void {
    this.size.value = sizeM;
    this.strength.value = strength;
  }
}

export class RingMaterial extends ShaderMaterial {
  readonly color: Color;
  private readonly strength: IUniform<number>;

  constructor() {
    const tint = new Color(1, 1, 1);
    const strength = { value: 0 };
    super({
      uniforms: {
        uTint: { value: tint },
        uPulseColor: { value: new Color(PULSE_COLOR) },
        uStrength: strength,
      },
      vertexShader: RING_VERTEX,
      fragmentShader: RING_FRAGMENT,
    });
    additive(this);
    this.color = tint;
    this.strength = strength;
  }

  setStrength(strength: number): void {
    this.strength.value = strength;
  }
}

export const GLOW_RENDER_ORDER = GLOW_ORDER;
