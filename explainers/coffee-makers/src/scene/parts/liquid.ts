import { Color, Float32BufferAttribute, SRGBColorSpace, Vector3 } from 'three';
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
  readonly base: IUniform<Vector3>;
  readonly hot: IUniform<Vector3>;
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
const ALONG = 'along';
const FLOW_DASHES_PER_M = 140;
const FLOW_DASH = { start: 0.6, peak: 0.78, end: 0.95, lift: 0.45 } as const;
const FLOW_SPEED_BASE = 0.5;
const DEPTH_SHADE = { reachM: 0.05, amount: 0.3 } as const;
const TINT_SATURATION = 1.6;
const HOT_SATURATION = 0.35;
const MENISCUS = { innerPx: 1.2, outerPx: 2.6, lift: 0.55 } as const;
const SHEEN = { power: 3, amount: 0.25, tint: 0.5 } as const;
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
attribute float ${ALONG};
varying float vLiquidY;
varying float vAlong;
`;

const VERTEX_BODY = /* glsl */ `
vLiquidY = (modelMatrix * vec4(transformed, 1.0)).y;
vAlong = ${ALONG};
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform float uLevel;
uniform float uFloor;
uniform float uTint;
uniform vec3 uBase;
uniform vec3 uHot;
uniform float uFlow;
uniform float uFlowTime;
varying float vLiquidY;
varying float vAlong;
const vec3 LIQUID_LUMA = vec3(0.2126, 0.7152, 0.0722);
`;

const FRAGMENT_CLIP = /* glsl */ `
if (vLiquidY > uLevel || vLiquidY < uFloor) discard;
`;

const FRAGMENT_COLOR = /* glsl */ `
vec3 shownTone = pow(max(diffuseColor.rgb, 0.0), vec3(0.4545));
float baseGrey = max(dot(uBase, LIQUID_LUMA), 0.001);
float shownGrey = dot(shownTone, LIQUID_LUMA);
float dimLight = shownGrey / baseGrey;
float dimSaturation = length(shownTone - shownGrey) / max(dimLight * length(uBase - baseGrey), 0.001);
vec3 warmTone = mix(uBase, uHot, uTint);
float warmGrey = dot(warmTone, LIQUID_LUMA);
float boost = 1.0 + ${HOT_SATURATION.toFixed(2)} * uTint + ${TINT_SATURATION.toFixed(2)} * uTint * (1.0 - uTint);
warmTone = (warmGrey + (warmTone - warmGrey) * boost * dimSaturation) * dimLight;
diffuseColor.rgb = pow(max(warmTone, 0.0), vec3(2.2));
float dashCycle = fract(vAlong * ${FLOW_DASHES_PER_M.toFixed(1)} - uFlowTime);
float dash = smoothstep(${FLOW_DASH.start.toFixed(2)}, ${FLOW_DASH.peak.toFixed(2)}, dashCycle) * (1.0 - smoothstep(${FLOW_DASH.peak.toFixed(2)}, ${FLOW_DASH.end.toFixed(2)}, dashCycle));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), ${FLOW_DASH.lift.toFixed(2)} * uFlow * dash);
float liquidDepth = uLevel - vLiquidY;
diffuseColor.rgb *= 1.0 - ${DEPTH_SHADE.amount.toFixed(2)} * clamp(liquidDepth / ${DEPTH_SHADE.reachM.toFixed(3)}, 0.0, 1.0);
float depthPixel = max(fwidth(vLiquidY), 0.00001);
float meniscus = 1.0 - smoothstep(${MENISCUS.innerPx.toFixed(2)} * depthPixel, ${MENISCUS.outerPx.toFixed(2)} * depthPixel, liquidDepth);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), ${MENISCUS.lift.toFixed(2)} * meniscus * step(uLevel, ${NO_LIMIT.toFixed(1)} - 1.0));
`;

const FRAGMENT_GLOW = /* glsl */ `
float glowShare = dot(totalEmissiveRadiance, LIQUID_LUMA) / max(dot(pow(uBase, vec3(2.2)), LIQUID_LUMA), 0.001);
totalEmissiveRadiance = diffuseColor.rgb * glowShare;
`;

const FRAGMENT_SURFACE = /* glsl */ `
if (!gl_FrontFacing) {
  vec3 upView = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  float sheen = pow(1.0 - abs(dot(normalize(vViewPosition), upView)), ${SHEEN.power.toFixed(1)});
  outgoingLight = diffuseColor.rgb * 0.92 + totalEmissiveRadiance + ${SHEEN.amount.toFixed(2)} * sheen * mix(diffuseColor.rgb, vec3(1.0), ${SHEEN.tint.toFixed(2)});
}
`;

function toneOf(color: Color): Vector3 {
  const tone = color.getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
  return new Vector3(tone.r, tone.g, tone.b);
}

function ensureAlong(geometry: BufferGeometry): BufferGeometry {
  if (geometry.getAttribute(ALONG)) return geometry;
  const position = geometry.getAttribute('position');
  const along = Array.from({ length: position.count }, (_, index) => position.getY(index));
  geometry.setAttribute(ALONG, new Float32BufferAttribute(along, 1));
  return geometry;
}

export function flowingDown(geometry: BufferGeometry): BufferGeometry {
  const along = ensureAlong(geometry).getAttribute(ALONG);
  for (let index = 0; index < along.count; index += 1) along.setX(index, -along.getX(index));
  return geometry;
}

function patchLiquid(shader: WebGLProgramParametersWithUniforms, uniforms: LiquidUniforms): void {
  shader.uniforms.uLevel = uniforms.level;
  shader.uniforms.uFloor = uniforms.floor;
  shader.uniforms.uTint = uniforms.tint;
  shader.uniforms.uBase = uniforms.base;
  shader.uniforms.uHot = uniforms.hot;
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
    '#include <emissivemap_fragment>',
    FRAGMENT_GLOW,
  );
  shader.fragmentShader = inject(
    shader.fragmentShader,
    '#include <opaque_fragment>',
    FRAGMENT_SURFACE,
    true,
  );
}

function baseFinish(kind: LiquidKind) {
  return kind === 'gas' ? GAS_FINISH : FINISHES[kind];
}

function createUniforms(kind: LiquidKind): LiquidUniforms {
  const base = toneOf(new Color(baseFinish(kind).color));
  return {
    level: { value: NO_LIMIT },
    floor: { value: NO_FLOOR },
    tint: { value: 0 },
    base: { value: base },
    hot: { value: kind === 'water' ? toneOf(new Color(THEME.hotWater)) : base },
    flow: { value: 0 },
    flowTime: { value: 0 },
  };
}

function liquidMaterial(context: PartContext, spec: LiquidSpec, uniforms: LiquidUniforms) {
  const material = partMaterial(context, spec.part, { ...baseFinish(spec.kind) });
  return chainShaderPatch(material, 'coffee-liquid', (shader) => patchLiquid(shader, uniforms));
}

export class Liquid {
  readonly half: Mesh;
  readonly full: Mesh | null;
  private readonly uniforms: LiquidUniforms;
  private readonly material: MeshStandardMaterial;
  private readonly flowRate: number;
  private shown = true;
  private open = true;

  constructor(context: PartContext, spec: LiquidSpec) {
    this.uniforms = createUniforms(spec.kind);
    this.material = liquidMaterial(context, spec, this.uniforms);
    this.half = trackedMesh(context, ensureAlong(spec.half), this.material);
    this.full = spec.full ? trackedMesh(context, ensureAlong(spec.full), this.material) : null;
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
    this.uniforms.flowTime.value =
      effectSeconds *
      this.flowRate *
      (FLOW_SPEED_BASE + (1 - FLOW_SPEED_BASE) * Math.min(amount, 1));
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
