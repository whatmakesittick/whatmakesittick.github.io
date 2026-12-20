import { Color, DoubleSide, Matrix4, Vector2 } from 'three';
import type { IUniform, MeshStandardMaterial } from 'three';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';

export interface CapTone {
  readonly tone: string;
  readonly mix: number;
  readonly hatch: number;
}

export interface SectionCut {
  readonly frame: IUniform<Matrix4>;
  readonly on: IUniform<number>;
  readonly band: IUniform<Vector2>;
}

const WHOLE_LENGTH = 1;

const CUT_KEY = 'humanoid-section';
const DIGITS = 3;
const HATCH_PER_M = 260;
const CAP_LIGHT = 0.82;
const CAP_MIX = 0.22;
const CAP_SHADE = 0.86;
const HATCH_GAIN = 0.12;
const PLAIN_CAP: CapTone = { tone: '#000000', mix: 0, hatch: HATCH_GAIN };

const VERTEX_HEAD = /* glsl */ `
uniform mat4 uSectionFrame;
varying vec3 vSectionLocal;
`;

const VERTEX_BODY = /* glsl */ `
vec4 sectionPoint = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
sectionPoint = instanceMatrix * sectionPoint;
#endif
vSectionLocal = (uSectionFrame * modelMatrix * sectionPoint).xyz;
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform float uSectionOn;
uniform vec2 uSectionBand;
uniform vec3 uSectionCap;
uniform vec2 uSectionCapMix;
varying vec3 vSectionLocal;
`;

const FRAGMENT_CLIP = /* glsl */ `
bool sectionInside = uSectionOn > 0.5 && vSectionLocal.x < 0.0
  && vSectionLocal.y > uSectionBand.x && vSectionLocal.y < uSectionBand.y;
if (sectionInside) discard;
`;

const FRAGMENT_CAP = /* glsl */ `
if (uSectionOn > 0.5 && !gl_FrontFacing) {
  float hatch = step(0.5, fract((vSectionLocal.y + vSectionLocal.z) * ${glslFloat(HATCH_PER_M, DIGITS)}));
  vec3 cap = mix(diffuseColor.rgb, vec3(${glslFloat(CAP_LIGHT, DIGITS)}), ${glslFloat(CAP_MIX, DIGITS)});
  vec3 capTone = uSectionCap;
#ifdef USE_COLOR
  capTone *= vColor.rgb;
#endif
  cap = mix(cap, capTone, uSectionCapMix.x);
  gl_FragColor.rgb = cap * (${glslFloat(CAP_SHADE, DIGITS)} + hatch * uSectionCapMix.y);
}
`;

function after(source: string, anchor: string, code: string): string {
  return source.replace(anchor, `${anchor}\n${code}`);
}

function before(source: string, anchor: string, code: string): string {
  return source.replace(anchor, `${code}\n${anchor}`);
}

export function createSectionCut(low = -WHOLE_LENGTH, high = WHOLE_LENGTH): SectionCut {
  return {
    frame: { value: new Matrix4() },
    on: { value: 0 },
    band: { value: new Vector2(low, high) },
  };
}

export function withSection<M extends MeshStandardMaterial>(
  material: M,
  cut: SectionCut,
  cap: CapTone = PLAIN_CAP,
): M {
  material.side = DoubleSide;
  const tone = { value: new Color(cap.tone) };
  const mix = { value: new Vector2(cap.mix, cap.hatch) };
  return chainShaderPatch(material, CUT_KEY, (shader) => {
    shader.uniforms.uSectionCap = tone;
    shader.uniforms.uSectionCapMix = mix;
    shader.uniforms.uSectionFrame = cut.frame;
    shader.uniforms.uSectionOn = cut.on;
    shader.uniforms.uSectionBand = cut.band;
    shader.vertexShader = after(shader.vertexShader, '#include <common>', VERTEX_HEAD);
    shader.vertexShader = after(shader.vertexShader, '#include <project_vertex>', VERTEX_BODY);
    shader.fragmentShader = after(shader.fragmentShader, '#include <common>', FRAGMENT_HEAD);
    shader.fragmentShader = after(
      shader.fragmentShader,
      '#include <clipping_planes_fragment>',
      FRAGMENT_CLIP,
    );
    shader.fragmentShader = before(
      shader.fragmentShader,
      '#include <tonemapping_fragment>',
      FRAGMENT_CAP,
    );
  });
}
