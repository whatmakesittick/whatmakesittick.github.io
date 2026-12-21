import { Color, DoubleSide, Matrix4, Vector2 } from 'three';
import type { IUniform, Material, MeshStandardMaterial } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';

export type CapTone = readonly [tone: string, mix: number, hatch: number];

export interface SectionCut {
  readonly uSectionFrame: IUniform<Matrix4>;
  readonly uSectionOn: IUniform<number>;
  readonly uSectionBand: IUniform<Vector2>;
}

type Chunks = Readonly<Record<string, string>>;

const PLAIN_CAP: CapTone = ['#000000', 0, 0.12];

const VERTEX: Chunks = {
  common: /* glsl */ `uniform mat4 uSectionFrame;
varying vec3 vSectionLocal;`,
  project_vertex: /* glsl */ `vec4 sectionPoint = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
sectionPoint = instanceMatrix * sectionPoint;
#endif
vSectionLocal = (uSectionFrame * modelMatrix * sectionPoint).xyz;`,
};

const FRAGMENT: Chunks = {
  common: /* glsl */ `uniform float uSectionOn;
uniform vec2 uSectionBand;
uniform vec3 uSectionCap;
uniform vec2 uSectionCapMix;
varying vec3 vSectionLocal;`,
  clipping_planes_fragment: /* glsl */ `if (uSectionOn > 0.5 && vSectionLocal.x < 0.0 && vSectionLocal.y > uSectionBand.x && vSectionLocal.y < uSectionBand.y) discard;`,
  opaque_fragment: /* glsl */ `if (uSectionOn > 0.5 && !gl_FrontFacing) {
float hatch = step(0.5, fract((vSectionLocal.y + vSectionLocal.z) * 260.000));
vec3 cap = mix(diffuseColor.rgb, vec3(0.820), 0.220);
vec3 capTone = uSectionCap;
#ifdef USE_COLOR
capTone *= vColor.rgb;
#endif
cap = mix(cap, capTone, uSectionCapMix.x);
gl_FragColor.rgb = cap * (0.860 + hatch * uSectionCapMix.y);
}`,
};

function inject(source: string, chunks: Chunks): string {
  return Object.entries(chunks).reduce(
    (text, [chunk, code]) => text.replace(`#include <${chunk}>`, `$&\n${code}`),
    source,
  );
}

export function patchShader<M extends Material>(
  material: M,
  key: string,
  uniforms: Readonly<Record<string, IUniform>>,
  fragment: Chunks,
  vertex: Chunks = {},
): M {
  return chainShaderPatch(material, key, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = inject(shader.vertexShader, vertex);
    shader.fragmentShader = inject(shader.fragmentShader, fragment);
  });
}

export function createSectionCut(low = -1, high = 1): SectionCut {
  return {
    uSectionFrame: { value: new Matrix4() },
    uSectionOn: { value: 0 },
    uSectionBand: { value: new Vector2(low, high) },
  };
}

export function withSection<M extends MeshStandardMaterial>(
  material: M,
  cut: SectionCut,
  [tone, mix, hatch]: CapTone = PLAIN_CAP,
): M {
  material.side = DoubleSide;
  const uniforms = {
    ...cut,
    uSectionCap: { value: new Color(tone) },
    uSectionCapMix: { value: new Vector2(mix, hatch) },
  };
  return patchShader(material, 'humanoid-section', uniforms, FRAGMENT, VERTEX);
}
