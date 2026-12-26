import type { IUniform, MeshStandardMaterial } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { CRAFT } from '../../theme';
import { FINISHES } from '../finishes';
import { FOLD_LENGTH, WING } from '../geometry/satellite';
import type { PartContext, SceneGroup } from './context';
import { f, toneOf } from './glsl';
import { insertAfter } from './shaderInserts';

const PATCH_KEY = 'craft';
const FOLDING = 'FOLDING';
const FAR_GOLD = 0.42;

const VERTEX_HEAD = /* glsl */ `
attribute float aWing;
varying float vWing;
varying vec3 vPart;
#ifdef FOLDING
uniform float uUnfold;
#endif
`;

const VERTEX_BODY = /* glsl */ `
vWing = aWing;
vPart = position;
#ifdef FOLDING
if (aWing > .5) {
  float side = sign(position.x);
  float along = (abs(position.x) - ${f(WING.root)}) / ${f(FOLD_LENGTH)};
  float bend = (1. - uUnfold) * 1.53;
  float zigzag = abs(mod(along + 1., 2.) - 1.);
  transformed.x = side * (${f(WING.root)} + along * ${f(FOLD_LENGTH)} * cos(bend));
  transformed.y += (zigzag - .5) * ${f(FOLD_LENGTH)} * sin(bend);
}
#endif
`;

const FRAGMENT_HEAD = /* glsl */ `
varying float vWing;
varying vec3 vPart;
float craftHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float lineAt(float at, float width) {
  float blur = fwidth(at);
  float away = abs(fract(at + .5) - .5);
  float line = 1. - smoothstep(width * .5, width * .5 + blur, away);
  return line * min(1., width * 1.6 / max(blur, width));
}
uniform float uGold;
uniform float uHeat;
float wingSheen = 0.;
vec3 wingBlue = vec3(0.);
`;

const CELLS = /* glsl */ `
if (vWing > .5) {
  float along = (abs(vPart.x) - ${f(WING.root)}) / ${f(FOLD_LENGTH)};
  float across = vPart.z / ${f(WING.width)} + .5;
  vec2 cell = vec2(along * 2., across * 10.);
  float fold = floor(along);
  float tone = .82 + .3 * craftHash(floor(cell)) + .22 * (craftHash(vec2(fold, 7.)) - .5);
  vec3 cells = ${toneOf(CRAFT.wings)} * tone;
  float grid = max(lineAt(cell.x, .07), lineAt(cell.y, .06));
  float seam = lineAt(along, .06);
  float frame = smoothstep(.478, .486, abs(across - .5));
  cells = mix(cells, vec3(.16, .23, .42), grid * .6);
  cells = mix(cells, vec3(.62, .66, .72), max(seam * .5, frame));
  diffuseColor.rgb = cells * mix(.42, 1., max(seam * .5, frame));
  wingBlue = cells * vec3(.42, .62, 1.05) * (1. - frame);
  wingSheen = (1. - frame) * (1. - .7 * grid) * (.7 + .6 * craftHash(vec2(fold, sign(vPart.x))));
}
`;

const SHEEN = /* glsl */ `
float charred = uHeat * (.25 + .75 * craftHash(floor(vPart.xz * vec2(1.4, 1.1))));
wingBlue *= 1. - uHeat;
diffuseColor.rgb *= 1. - .85 * uHeat;
totalEmissiveRadiance += mix(vec3(.42, .03, .0), vec3(1.5, .5, .04), charred) * uHeat;
if (vWing > .5) {
  vec3 facing = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
  vec3 mirrored = reflect(-normalize(vViewPosition), facing);
  vec3 toward = normalize((viewMatrix * vec4(-.62, .5, .34, 0.)).xyz);
  float glow = pow(max(dot(mirrored, toward), 0.), 4.);
  float sweep = smoothstep(-.55, 1., sin(vPart.x * .31 + vPart.z * .42 + 1.9));
  float gold = (1. - uHeat) * clamp(wingSheen * (.05 + uGold + glow * .95 * sweep), 0., 1.);
  diffuseColor.rgb *= 1. - .85 * gold;
  totalEmissiveRadiance += wingBlue * (1. - gold);
  totalEmissiveRadiance += ${toneOf(CRAFT.wingGlow)} * vec3(1.05, 1.5, .85) * gold * 1.05;
}
`;

export interface CraftLook {
  readonly unfold?: IUniform<number>;
  readonly gold?: number;
  readonly heat?: IUniform<number>;
}

export function craftMaterial(
  { materials }: PartContext,
  group: SceneGroup,
  { unfold, gold = FAR_GOLD, heat = { value: 0 } }: CraftLook = {},
): MeshStandardMaterial {
  const finish = unfold ? { ...FINISHES.satellite } : FINISHES.satellite;
  const material = materials.get(group, finish);
  if (unfold) material.defines = { ...material.defines, [FOLDING]: '' };
  return chainShaderPatch(material, PATCH_KEY, (shader) => {
    if (unfold) shader.uniforms.uUnfold = unfold;
    shader.uniforms.uGold = { value: gold };
    shader.uniforms.uHeat = heat;
    shader.vertexShader = insertAfter(
      shader.vertexShader,
      ['common', VERTEX_HEAD],
      ['begin_vertex', VERTEX_BODY],
    );
    shader.fragmentShader = insertAfter(
      shader.fragmentShader,
      ['common', FRAGMENT_HEAD],
      ['color_fragment', CELLS],
      ['emissivemap_fragment', SHEEN],
    );
  });
}
