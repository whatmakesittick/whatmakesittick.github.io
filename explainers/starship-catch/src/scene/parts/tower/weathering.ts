import type { MeshStandardMaterial } from 'three';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { FLAME_GAIN, flameLit } from '../flameLight';

export interface Weather {
  readonly mottle: number;
  readonly streak: number;
  readonly under: number;
  readonly base: number;
  readonly scuff: number;
  readonly grain: number;
  readonly ribs?: number;
  readonly tip?: boolean;
  readonly splice?: number;
  readonly bare?: number;
  readonly flame?: number;
  readonly neutral?: number;
}

const DIGITS = 3;
const BARE = { metalness: 0.72, roughness: 0.42, low: 0.3, high: 0.45 } as const;
const BOLT = { cells: 5, head: 0.2, flag: 0.03 } as const;
const SOOT = { fade: 16, tipFrom: 8, tipTo: 22 } as const;
const RIB = { pitch: 0.3 } as const;
const SPLICE = { inner: 0.22, outer: 0.32, shade: 0.4, share: 0.8 } as const;

const f = (value: number) => glslFloat(value, DIGITS);

const VERTEX_HEAD = `
varying vec3 vWeather;
varying vec3 vWeatherNormal;
varying vec2 vWeatherUv;
#ifdef WEATHER_RIBS
varying vec3 vWeatherRib;
#endif`;

const VERTEX = `
vec4 weatherAt = vec4(transformed, 1.0);
vec3 weatherNormal = objectNormal;
#ifdef USE_INSTANCING
  weatherAt = instanceMatrix * weatherAt;
  weatherNormal = mat3(instanceMatrix) * weatherNormal;
#endif
vWeather = weatherAt.xyz;
vWeatherNormal = normalize(weatherNormal);
vWeatherUv = uv;
#ifdef WEATHER_RIBS
  vWeatherRib = normalize(normalMatrix * cross(vec3(0.0, 1.0, 0.0), vWeatherNormal + vec3(0.0, 0.0, 1e-4)));
#endif`;

const FRAGMENT_HEAD = `
varying vec3 vWeather;
varying vec3 vWeatherNormal;
varying vec2 vWeatherUv;
#ifdef WEATHER_RIBS
varying vec3 vWeatherRib;
#endif
float weatherHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float weatherNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 u = fract(p);
  u = u * u * (3.0 - 2.0 * u);
  return mix(mix(weatherHash(i), weatherHash(i + vec2(1.0, 0.0)), u.x),
    mix(weatherHash(i + vec2(0.0, 1.0)), weatherHash(i + vec2(1.0, 1.0)), u.x), u.y);
}`;

function colorChunk(weather: Weather): string {
  return `
  vec3 wn = normalize(vWeatherNormal);
  vec3 wp = vWeather;
  vec3 wAxis = abs(wn);
  float wAcross = wAxis.x > wAxis.z ? wp.z : wp.x;
  float wSide = step(wAxis.y, max(wAxis.x, wAxis.z));
  vec2 wFace = wSide > 0.5 ? vec2(wAcross, wp.y) : wp.xz;
  float wMottle = weatherNoise(wFace * 0.3) * 0.6 + weatherNoise(wFace * 1.6 + 7.0) * 0.4;
  float wStreak = wSide * smoothstep(0.55, 0.95, weatherNoise(vec2(wAcross * 3.0, wp.y * 0.12)))
    * (0.4 + 0.6 * weatherNoise(vec2(wAcross * 0.6, wp.y * 0.45)));
  float wScuff = smoothstep(0.75, 0.95, weatherNoise(wFace * 7.0));
  float wSoot = smoothstep(-0.15, -0.9, wn.y) * ${f(weather.under)};
#ifdef WEATHER_TIP
  wSoot *= smoothstep(${f(SOOT.tipFrom)}, ${f(SOOT.tipTo)}, wp.x);
#endif
  wSoot = max(wSoot, ${f(weather.base)} * exp(-max(wp.y, 0.0) / ${f(SOOT.fade)}));
  wSoot *= 0.55 + 0.45 * weatherNoise(wFace * 0.8 + 3.0);
  float wBare = 0.0;
#ifdef USE_COLOR
  float wTint = max(vColor.r, max(vColor.g, vColor.b));
  wBare = 1.0 - smoothstep(${f(BARE.low)}, ${f(BARE.high)}, wTint);
#ifdef WEATHER_BARE
  diffuseColor.rgb = mix(diffuseColor.rgb, vColor.rgb / max(wTint, 0.01) * WEATHER_BARE, wBare);
#endif
  if (vColor.b - vColor.r > ${f(BOLT.flag)}) {
    vec2 wCell = vWeatherUv * ${f(BOLT.cells)};
    vec2 wEdge = min(wCell, ${f(BOLT.cells)} - wCell);
    vec2 wDot = fract(wCell) - 0.5;
    float wHead = smoothstep(${f(BOLT.head)}, ${f(BOLT.head * 0.7)}, length(wDot))
      * step(min(wEdge.x, wEdge.y), 1.0);
    float wShine = smoothstep(0.12, 0.0, length(wDot - vec2(-0.06, 0.06)));
    diffuseColor.rgb *= 1.0 - 0.45 * wHead + 0.5 * wHead * wShine;
  }
#endif
#ifdef WEATHER_SPLICE
  float wJoint = abs(fract(wp.y / WEATHER_SPLICE + 0.5) - 0.5) * WEATHER_SPLICE;
  wBare = max(wBare, ${f(SPLICE.share)} * smoothstep(${f(SPLICE.outer)}, ${f(SPLICE.inner)}, wJoint));
  diffuseColor.rgb *= 1.0 - ${f(SPLICE.shade)} * smoothstep(${f(SPLICE.outer)}, ${f(SPLICE.inner)}, wJoint);
#endif
  float wPaint = 1.0 - wBare;
  diffuseColor.rgb *= 1.0 + ${f(weather.mottle)} * (wMottle - 0.5) * (0.4 + wPaint);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.6, 0.57), wStreak * ${f(weather.streak)});
  diffuseColor.rgb *= 1.0 - ${f(weather.scuff)} * wScuff * wPaint;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.045, 0.04), clamp(wSoot, 0.0, 0.85));`;
}

const ROUGHNESS = `
  roughnessFactor = mix(roughnessFactor, ${f(BARE.roughness)}, wBare);
  roughnessFactor = clamp(roughnessFactor + (wMottle - 0.5) * GRAIN + wSoot * 0.25 + wStreak * 0.1, 0.05, 1.0);`;

const METALNESS = `
  metalnessFactor = mix(metalnessFactor, ${f(BARE.metalness)}, wBare) * (1.0 - 0.6 * clamp(wSoot, 0.0, 1.0));`;

const RIBS = `
#ifdef WEATHER_RIBS
  float wRibPhase = wAcross * ${f((2 * Math.PI) / RIB.pitch)};
  float wRibFade = 1.0 - clamp(fwidth(wRibPhase) * 0.5, 0.0, 1.0);
  normal = normalize(normal + vWeatherRib * cos(wRibPhase) * RIBS_AMP * wRibFade);
#endif`;

const NEUTRAL = `
#ifdef WEATHER_NEUTRAL
  vec3 wLit = outgoingLight - totalEmissiveRadiance;
  wLit = mix(wLit, vec3(dot(wLit, vec3(0.2126, 0.7152, 0.0722))), WEATHER_NEUTRAL);
  outgoingLight = wLit + totalEmissiveRadiance;
#endif`;

function cacheName(weather: Weather): string {
  return `weather-${Object.values(weather).join('-')}`;
}

export function weathered(material: MeshStandardMaterial, weather: Weather): MeshStandardMaterial {
  const defines: Record<string, string> = { GRAIN: f(weather.grain) };
  if (weather.ribs) defines.WEATHER_RIBS = '';
  if (weather.ribs) defines.RIBS_AMP = f(weather.ribs);
  if (weather.tip) defines.WEATHER_TIP = '';
  if (weather.splice) defines.WEATHER_SPLICE = f(weather.splice);
  if (weather.bare) defines.WEATHER_BARE = f(weather.bare);
  if (weather.neutral) defines.WEATHER_NEUTRAL = f(weather.neutral);
  material.defines = { ...material.defines, ...defines };
  flameLit(material, weather.flame ?? FLAME_GAIN.paint);
  return chainShaderPatch(material, cacheName(weather), (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${VERTEX_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${FRAGMENT_HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${colorChunk(weather)}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${ROUGHNESS}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>${METALNESS}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${RIBS}`)
      .replace(
        '#include <opaque_fragment>',
        `${NEUTRAL}
#include <opaque_fragment>`,
      );
  });
}
