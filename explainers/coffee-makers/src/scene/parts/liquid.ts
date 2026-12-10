import { Color, Vector3 } from 'three';
import type {
  BufferGeometry,
  IUniform,
  Mesh,
  MeshStandardMaterial,
  WebGLProgramParametersWithUniforms,
} from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import type { PartId } from '../../ids';
import { THEME } from '../../theme';
import { FINISHES } from '../finishes';
import { partMaterial, trackedMesh } from './context';
import type { PartContext } from './context';
import { inject } from './shaderChunks';

export type LiquidKind = 'water' | 'coffee' | 'crema' | 'gas';

export interface LiquidUniforms {
  readonly level: IUniform<number>;
  readonly floor: IUniform<number>;
  readonly tint: IUniform<number>;
  readonly tintRatio: IUniform<Vector3>;
  readonly flow: IUniform<number>;
  readonly flowTime: IUniform<number>;
}

export interface LiquidSpec {
  readonly part: PartId;
  readonly kind: LiquidKind;
  readonly half: BufferGeometry;
  readonly full?: BufferGeometry;
  readonly flowRate?: number;
}

const NO_LIMIT = 10;
const NO_FLOOR = -10;
const FLOW_STRIPES_PER_M = 260;
const DEPTH_SHADE = { reachM: 0.05, amount: 0.3 } as const;
const TINT_SATURATION = 3.6;
const HOT_SATURATION = 0.5;
const MENISCUS = { bandM: 0.0007, gain: 1.3 } as const;
const GAS_OPACITY = { rest: 0.06, full: 0.3 } as const;
const GAS_FINISH = {
  color: THEME.steam,
  roughness: 0.4,
  metalness: 0,
  transparent: true,
  opacity: GAS_OPACITY.rest,
  depthWrite: false,
} as const;

const VERTEX_HEAD = /* glsl */ `
varying float vLiquidY;
`;

const VERTEX_BODY = /* glsl */ `
vLiquidY = (modelMatrix * vec4(transformed, 1.0)).y;
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform float uLevel;
uniform float uFloor;
uniform float uTint;
uniform vec3 uTintRatio;
uniform float uFlow;
uniform float uFlowTime;
varying float vLiquidY;
`;

const FRAGMENT_CLIP = /* glsl */ `
if (vLiquidY > uLevel || vLiquidY < uFloor) discard;
`;

const FRAGMENT_COLOR = /* glsl */ `
vec3 coldTint = sqrt(diffuseColor.rgb);
vec3 hotTint = sqrt(diffuseColor.rgb * uTintRatio);
diffuseColor.rgb = pow(mix(coldTint, hotTint, uTint), vec3(2.0));
vec3 tintGrey = vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)));
diffuseColor.rgb = max(mix(tintGrey, diffuseColor.rgb, 1.0 + ${HOT_SATURATION.toFixed(2)} * uTint + ${TINT_SATURATION.toFixed(2)} * uTint * (1.0 - uTint)), 0.0);
float flowBand = 0.5 + 0.5 * sin(6.2831853 * (vLiquidY * ${FLOW_STRIPES_PER_M.toFixed(1)} - uFlowTime));
diffuseColor.rgb *= 1.0 + uFlow * (flowBand - 0.5);
float liquidDepth = uLevel - vLiquidY;
diffuseColor.rgb *= 1.0 - ${DEPTH_SHADE.amount.toFixed(2)} * clamp(liquidDepth / ${DEPTH_SHADE.reachM.toFixed(3)}, 0.0, 1.0);
diffuseColor.rgb *= liquidDepth < ${MENISCUS.bandM.toFixed(4)} ? ${MENISCUS.gain.toFixed(2)} : 1.0;
`;

const FRAGMENT_SURFACE = /* glsl */ `
if (!gl_FrontFacing) outgoingLight = diffuseColor.rgb * 0.92 + totalEmissiveRadiance;
`;

function tintRatio(): Vector3 {
  const cold = new Color(THEME.coldWater);
  const hot = new Color(THEME.hotWater);
  return new Vector3(hot.r / cold.r, hot.g / cold.g, hot.b / cold.b);
}

function patchLiquid(shader: WebGLProgramParametersWithUniforms, uniforms: LiquidUniforms): void {
  shader.uniforms.uLevel = uniforms.level;
  shader.uniforms.uFloor = uniforms.floor;
  shader.uniforms.uTint = uniforms.tint;
  shader.uniforms.uTintRatio = uniforms.tintRatio;
  shader.uniforms.uFlow = uniforms.flow;
  shader.uniforms.uFlowTime = uniforms.flowTime;
  shader.vertexShader = inject(shader.vertexShader, '#include <common>', VERTEX_HEAD);
  shader.vertexShader = inject(shader.vertexShader, '#include <project_vertex>', VERTEX_BODY);
  shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', FRAGMENT_HEAD);
  shader.fragmentShader = inject(
    shader.fragmentShader,
    '#include <clipping_planes_fragment>',
    FRAGMENT_CLIP,
  );
  shader.fragmentShader = inject(
    shader.fragmentShader,
    '#include <color_fragment>',
    FRAGMENT_COLOR,
  );
  shader.fragmentShader = inject(
    shader.fragmentShader,
    '#include <opaque_fragment>',
    FRAGMENT_SURFACE,
    true,
  );
}

function createUniforms(): LiquidUniforms {
  return {
    level: { value: NO_LIMIT },
    floor: { value: NO_FLOOR },
    tint: { value: 0 },
    tintRatio: { value: tintRatio() },
    flow: { value: 0 },
    flowTime: { value: 0 },
  };
}

function liquidMaterial(context: PartContext, spec: LiquidSpec, uniforms: LiquidUniforms) {
  const base = spec.kind === 'gas' ? GAS_FINISH : FINISHES[spec.kind];
  const material = partMaterial(context, spec.part, { ...base });
  return chainShaderPatch(material, 'coffee-liquid', (shader) => patchLiquid(shader, uniforms));
}

export class Liquid {
  readonly half: Mesh;
  readonly full: Mesh | null;
  private readonly uniforms = createUniforms();
  private readonly material: MeshStandardMaterial;
  private readonly flowRate: number;
  private shown = true;
  private open = true;

  constructor(context: PartContext, spec: LiquidSpec) {
    this.material = liquidMaterial(context, spec, this.uniforms);
    this.half = trackedMesh(context, spec.half, this.material);
    this.full = spec.full ? trackedMesh(context, spec.full, this.material) : null;
    this.flowRate = spec.flowRate ?? 0;
    this.sync();
  }

  get meshes(): Mesh[] {
    return this.full ? [this.half, this.full] : [this.half];
  }

  setLevel(y: number): this {
    this.uniforms.level.value = y;
    return this;
  }

  setFloor(y: number): this {
    this.uniforms.floor.value = y;
    return this;
  }

  setTint(share: number): this {
    this.uniforms.tint.value = Math.min(Math.max(share, 0), 1);
    return this;
  }

  setFlow(amount: number, effectSeconds: number): this {
    this.uniforms.flow.value = amount;
    this.uniforms.flowTime.value = effectSeconds * this.flowRate;
    return this;
  }

  setGas(share: number): this {
    this.material.opacity = GAS_OPACITY.rest + (GAS_OPACITY.full - GAS_OPACITY.rest) * share;
    return this;
  }

  setShown(shown: boolean): this {
    this.shown = shown;
    this.sync();
    return this;
  }

  setSection(open: boolean): this {
    this.open = open;
    this.sync();
    return this;
  }

  private sync(): void {
    this.half.visible = this.shown && (this.open || !this.full);
    if (this.full) this.full.visible = this.shown && !this.open;
  }
}
