import { Color, Vector3 } from 'three';
import type { BufferGeometry, IUniform, Mesh, WebGLProgramParametersWithUniforms } from 'three';
import { meshOf } from '@core/scene/meshes';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import type { PartId } from '../../ids';
import { FINISHES, PALETTE } from '../finishes';
import { THEME } from '../../theme';
import { partMaterial } from './context';
import type { PartContext } from './context';
import { inject } from './shaderChunks';

export type WetFrom = 'below' | 'above';

interface GroundsUniforms {
  readonly front: IUniform<number>;
  readonly fromBelow: IUniform<number>;
  readonly wetRatio: IUniform<Vector3>;
}

const WET_DARKENING = 0.55;
const FRONT_SOFTNESS_M = 0.0015;
const GRAIN_PER_M = 1500;

const VERTEX_HEAD = /* glsl */ `
varying vec3 vGroundsWorld;
`;

const VERTEX_BODY = /* glsl */ `
vGroundsWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform float uWetFront;
uniform float uWetFromBelow;
uniform vec3 uWetRatio;
varying vec3 vGroundsWorld;
float groundsGrain(vec3 p) {
  return fract(sin(dot(floor(p * ${GRAIN_PER_M.toFixed(1)}), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}
`;

const FRAGMENT_COLOR = /* glsl */ `
float wetDepth = mix(vGroundsWorld.y - uWetFront, uWetFront - vGroundsWorld.y, uWetFromBelow);
float wetShare = 1.0 - smoothstep(-${FRONT_SOFTNESS_M.toFixed(4)}, ${FRONT_SOFTNESS_M.toFixed(4)}, -wetDepth);
diffuseColor.rgb *= mix(vec3(1.0), uWetRatio, wetShare);
diffuseColor.rgb *= 0.82 + 0.36 * groundsGrain(vGroundsWorld);
`;

function wetRatio(): Vector3 {
  const dry = new Color(PALETTE.groundsDry);
  const wet = new Color(THEME.coffee).lerp(dry, 1 - WET_DARKENING);
  return new Vector3(wet.r / dry.r, wet.g / dry.g, wet.b / dry.b);
}

function patchGrounds(shader: WebGLProgramParametersWithUniforms, uniforms: GroundsUniforms): void {
  shader.uniforms.uWetFront = uniforms.front;
  shader.uniforms.uWetFromBelow = uniforms.fromBelow;
  shader.uniforms.uWetRatio = uniforms.wetRatio;
  shader.vertexShader = inject(shader.vertexShader, '#include <common>', VERTEX_HEAD);
  shader.vertexShader = inject(shader.vertexShader, '#include <project_vertex>', VERTEX_BODY);
  shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', FRAGMENT_HEAD);
  shader.fragmentShader = inject(
    shader.fragmentShader,
    '#include <color_fragment>',
    FRAGMENT_COLOR,
  );
}

export class Grounds {
  readonly mesh: Mesh;
  private readonly uniforms: GroundsUniforms;
  private readonly bottom: number;
  private readonly top: number;

  constructor(
    context: PartContext,
    part: PartId,
    geometry: BufferGeometry,
    span: readonly [bottom: number, top: number],
    from: WetFrom,
  ) {
    this.uniforms = {
      front: { value: from === 'below' ? span[0] : span[1] },
      fromBelow: { value: from === 'below' ? 1 : 0 },
      wetRatio: { value: wetRatio() },
    };
    [this.bottom, this.top] = span;
    const material = partMaterial(context, part, { ...FINISHES.groundsDry });
    chainShaderPatch(material, 'coffee-grounds', (shader) => patchGrounds(shader, this.uniforms));
    this.mesh = meshOf(context, geometry, material);
  }

  setWet(share: number): void {
    const reach = (this.top - this.bottom) * share;
    this.uniforms.front.value =
      this.uniforms.fromBelow.value > 0 ? this.bottom + reach : this.top - reach;
  }
}
