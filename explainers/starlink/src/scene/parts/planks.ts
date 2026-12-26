import type { Mesh } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { FINISHES } from '../finishes';
import type { PartContext } from './context';
import { insertAfter } from './shaderInserts';

const VARYING = 'varying vec3 vPlank;';

const HEAD = /* glsl */ `
${VARYING}
float plankHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float seamAt(float at, float width) {
  float blur = fwidth(at);
  float away = abs(fract(at + .5) - .5);
  return (1. - smoothstep(width * .5, width * .5 + blur, away)) * min(1., width * 1.5 / max(blur, width));
}
`;

const PLANKS = /* glsl */ `
float across = vPlank.z / .056;
float plank = floor(across + .5);
float along = vPlank.x / 1.7 + plankHash(vec2(plank, 3.));
vec2 board = vec2(plank, floor(along + .5));
float seam = max(seamAt(across + .5, .11), seamAt(along, .004));
float grain = sin(vPlank.z * 420. + sin(vPlank.x * 3.1 + board.x * 1.7) * 3.) * .5 + .5;
diffuseColor.rgb *= .72 + .5 * plankHash(board) + .12 * grain * smoothstep(.05, .01, fwidth(across) * .1);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.012, .011, .012), seam * .9);
`;

const LAMPLIGHT = /* glsl */ `
vec2 fromHatch = (vPlank.xz - vec2(2.3, 0.)) * vec2(.55, .8);
totalEmissiveRadiance += diffuseColor.rgb * vec3(1.5, .72, .28) * exp(-dot(fromHatch, fromHatch));
`;

const STITCHES = /* glsl */ `
float cloth = (vPlank.y + vPlank.x * .16) / 1.35;
diffuseColor.rgb *= 1. - .2 * seamAt(cloth, .02) - .035 * plankHash(vec2(floor(cloth + .5), 5.));
`;

export function stitched({ materials }: PartContext, mesh: Mesh): Mesh {
  chainShaderPatch(materials.get('boat', FINISHES.sails), 'stitches', (shader) => {
    shader.vertexShader = insertAfter(
      shader.vertexShader,
      ['common', VARYING],
      ['begin_vertex', 'vPlank = position;'],
    );
    shader.fragmentShader = insertAfter(
      shader.fragmentShader,
      ['common', HEAD],
      ['color_fragment', STITCHES],
    );
  });
  return mesh;
}

export function planked({ materials }: PartContext, mesh: Mesh): Mesh {
  chainShaderPatch(materials.get('boat', FINISHES.teak), 'planks', (shader) => {
    shader.vertexShader = insertAfter(
      shader.vertexShader,
      ['common', VARYING],
      ['begin_vertex', 'vPlank = position;'],
    );
    shader.fragmentShader = insertAfter(
      shader.fragmentShader,
      ['common', HEAD],
      ['color_fragment', PLANKS],
      ['emissivemap_fragment', LAMPLIGHT],
    );
  });
  return mesh;
}
