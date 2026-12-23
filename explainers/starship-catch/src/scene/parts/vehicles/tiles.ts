import { MeshStandardMaterial } from 'three';
import { registered } from '@core/scene/meshes';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { THEME } from '../../../theme';
import type { MaterialGroup, PartContext } from '../context';
import { inject } from '../inject';

const TILE = {
  pitch: 0.3,
  groove: 0.05,
  jitter: 0.2,
  jitterRadius: 3,
  spare: 0.994,
  spareGrey: 0.13,
  spareFar: 0.85,
  grooveShade: 0.3,
  shade: 2.8,
  variation: 1,
  grooveRough: 0.35,
  roughness: 0.34,
  reflection: 1.2,
  lift: -1,
} as const;
const DIGITS = 3;
const NO_EDGE = 1e4;

const f = (value: number) => glslFloat(value, DIGITS);

const VERTEX = `
#ifdef TILE_HULL
  float tileRadius = length(position.xz);
  vTile = vec3(atan(position.z, position.x) * tileRadius, position.y, 1.5707963 * tileRadius);
#else
  vTile = vec3(uv, ${f(NO_EDGE)});
#endif`;

const FRAGMENT_HEAD = `
varying vec3 vTile;
float tileHash(vec2 id) { return fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453); }
vec3 tileAt(vec3 at) {
  const vec2 s = vec2(1.0, 1.7320508);
  vec2 p = at.xy / ${f(TILE.pitch)};
  vec4 c = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
  vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s);
  bool first = dot(h.xy, h.xy) < dot(h.zw, h.zw);
  vec2 local = abs(first ? h.xy : h.zw);
  vec2 id = first ? c.xy : c.zw + 0.5;
  float jitter = ${f(TILE.jitter)} * min(1.0, at.z / ${f(TILE.jitterRadius)});
  if (abs(id.x * ${f(TILE.pitch)}) > at.z + (tileHash(id + 7.0) - 0.5) * jitter) discard;
  float edge = 0.5 - max(dot(local, s * 0.5), local.x);
  float blur = length(fwidth(p));
  float groove = smoothstep(${f(TILE.groove)} - blur, ${f(TILE.groove)} + blur, edge);
  groove = mix(groove, 0.85, clamp(blur * 2.0 - 0.5, 0.0, 1.0));
  float pick = tileHash(id);
  float spare = step(${f(TILE.spare)}, pick) * (1.0 - ${f(TILE.spareFar)} * clamp(blur * 4.0 - 1.0, 0.0, 1.0));
  return vec3(${f(TILE.shade)} + ${f(TILE.variation)} * pick, groove, spare);
}`;

const VARYING = 'varying vec3 vTile;';

const TILE_COLOUR = /* glsl */ `
  vec3 tile = tileAt(vTile);
  diffuseColor.rgb = mix(diffuseColor.rgb * tile.x, vec3(${f(TILE.spareGrey)}), tile.z);
  diffuseColor.rgb *= mix(${f(TILE.grooveShade)}, 1.0, tile.y);`;

const TILE_ROUGHNESS = /* glsl */ `
  roughnessFactor = min(1.0, roughnessFactor + (1.0 - tile.y) * ${f(TILE.grooveRough)});`;

export function tileMaterial(
  context: PartContext,
  group: MaterialGroup,
  hull: boolean,
): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    color: THEME.tile,
    roughness: TILE.roughness,
    metalness: 0,
    envMap: context.environment,
    envMapIntensity: TILE.reflection,
    polygonOffset: true,
    polygonOffsetFactor: TILE.lift,
    polygonOffsetUnits: TILE.lift,
  });
  if (hull) material.defines = { TILE_HULL: '' };
  chainShaderPatch(material, hull ? 'tileHull' : 'tileFlap', (shader) => {
    const vertex = inject(shader.vertexShader, '#include <common>', VARYING);
    shader.vertexShader = inject(vertex, '#include <begin_vertex>', VERTEX);
    let fragment = inject(shader.fragmentShader, '#include <common>', FRAGMENT_HEAD);
    fragment = inject(fragment, '#include <color_fragment>', TILE_COLOUR);
    shader.fragmentShader = inject(fragment, '#include <roughnessmap_fragment>', TILE_ROUGHNESS);
  });
  return registered(context, group, material);
}
