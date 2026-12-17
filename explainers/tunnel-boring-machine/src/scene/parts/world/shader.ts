import { CanvasTexture, Color, RepeatWrapping, Vector3, Vector4 } from 'three';
import type { MeshStandardMaterial, Texture } from 'three';
import { clamp, lerp } from '@core/math';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { CUT, RIVER_SHAFT, SHAFT, STRENGTHENED } from '../../../model/layout';
import { THEME } from '../../../theme';
import { BORE } from './solids';

export type Variant = 'CUT' | 'SURFACE' | 'WATER' | 'RSHAFT';

export interface GroundUniforms {
  readonly uNoise: { value: Texture | null };
  readonly uOff: { value: Vector3 };
  readonly uRun: { value: Vector4 };
  readonly uFace: { value: Vector4 };
  readonly uSoil: { value: Color };
}

const NOISE_SIZE = 128;
const CHANNEL = 255;
const CONTRAST = 1.9;
const OCTAVES = [
  [4, 0.3],
  [8, 0.22],
  [16, 0.18],
  [32, 0.14],
  [128, 0.16],
] as const;
const WALL_M = 1.2;
const f = (value: number) => glslFloat(value, 3);
const rgb = (hex: string, scale = 1) => {
  const { r, g, b } = new Color(hex).multiplyScalar(scale);
  return `vec3(${f(r)},${f(g)},${f(b)})`;
};

export const PIT = { half: SHAFT.halfWidth + SHAFT.wallThickness, floor: CUT.faceFloorY } as const;
const PIT_END = SHAFT.length + SHAFT.wallThickness;
const SHAFT_R = RIVER_SHAFT.diameter / 2;

export function groundUniforms(): GroundUniforms {
  return {
    uNoise: { value: null },
    uOff: { value: new Vector3() },
    uRun: { value: new Vector4() },
    uFace: { value: new Vector4() },
    uSoil: { value: new Color() },
  };
}

function lattice(x: number, y: number, period: number, seed: number): number {
  const value = Math.sin((x % period) * 127.1 + (y % period) * 311.7 + seed * 74.7) * 43_758.5453;
  return value - Math.floor(value);
}

function valueNoise(u: number, v: number, period: number, seed: number): number {
  const [x, y] = [u * period, v * period];
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [sx, sy] = [x - ix, y - iy].map((t) => t * t * (3 - 2 * t));
  const near = lerp(lattice(ix, iy, period, seed), lattice(ix + 1, iy, period, seed), sx);
  const far = lerp(lattice(ix, iy + 1, period, seed), lattice(ix + 1, iy + 1, period, seed), sx);
  return lerp(near, far, sy);
}

function octaves(u: number, v: number, seed: number): number {
  const sum = OCTAVES.reduce(
    (total, [period, weight]) => total + weight * valueNoise(u, v, period, seed),
    0,
  );
  return clamp(0.5 + (sum - 0.5) * CONTRAST, 0, 1);
}

export function noiseTexture(seed: number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = NOISE_SIZE;
  canvas.height = NOISE_SIZE;
  const paint = canvas.getContext('2d');
  if (paint) {
    const image = paint.createImageData(NOISE_SIZE, NOISE_SIZE);
    for (let pixel = 0; pixel < NOISE_SIZE * NOISE_SIZE; pixel += 1) {
      const [u, v] = [
        (pixel % NOISE_SIZE) / NOISE_SIZE,
        Math.floor(pixel / NOISE_SIZE) / NOISE_SIZE,
      ];
      for (let channel = 0; channel < 3; channel += 1)
        image.data[pixel * 4 + channel] = octaves(u, v, seed + channel) * CHANNEL;
      image.data[pixel * 4 + 3] = CHANNEL;
    }
    paint.putImageData(image, 0, 0);
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

const VERTEX_HEAD = `uniform vec3 uOff;
varying vec3 vP;
varying vec3 vQ;`;

const VERTEX = `vP = transformed;
#ifdef WORLD
vP -= uOff;
#endif
vQ = objectNormal;`;

const FRAGMENT_HEAD = `uniform sampler2D uNoise;
uniform vec3 uOff;
uniform vec4 uRun;
uniform vec4 uFace;
uniform vec3 uSoil;
varying vec3 vP;
varying vec3 vQ;
vec4 gT(vec2 p) { return texture2D(uNoise, p); }`;

const START = `vec3 gp = vP;
vec3 gw = vP + uOff;
vec3 gn = abs(normalize(vQ));
float gr = length(vec2(gp.x, gp.z - uRun.x + ${f(RIVER_SHAFT.distance)}));
if (gp.z > uRun.w) discard;
#ifdef RSHAFT
if (uFace.w > .5 && gp.x > 0. && gp.y > ${f(CUT.floorY)}) discard;
if (uFace.w > 1.5 && gp.z > ${f(CUT.faceZ)} && gp.y > ${f(CUT.faceFloorY)}) discard;
#else
if (abs(gp.x) < ${f(PIT.half)} && gp.z > uRun.x - ${f(SHAFT.wallThickness)} && gp.z < uRun.x + ${f(PIT_END)} && gp.y > ${f(PIT.floor)}) discard;
if (gr < ${f(SHAFT_R)} && gw.y > ${f(RIVER_SHAFT.bottomY)}) discard;
#endif
float gs = mix(1., .03, uRun.z);
vec2 gf = gn.y > .7 ? vec2(gw.z * gs, gp.x) : vec2(gn.x > gn.z ? gw.z * gs : gp.x, gw.y);
vec4 gA = gT(gf * .16);
vec4 gB = gT(gf * .013);
float gwet = 0.;
vec3 gc = vec3(1.);`;

const LAYERS = `vec4 gC = gT(vec2(gf.x * .0015, gw.y * .02));
float gy = gw.y + (gT(vec2(gf.x * .0009, .37)).r - .5) * 5. + (gB.b - .5) * .8;
gc = mix(uSoil, ${rgb(THEME.silt)}, smoothstep(-35.4, -34.6, gy));
gc = mix(gc, ${rgb(THEME.crust)}, smoothstep(-6.4, -5.6, gy));
float gband = smoothstep(.3, .7, gT(vec2(gf.x * .0005, gy * .045)).b);
gc *= mix(vec3(.8, .8, .82), vec3(1.14, 1.1, 1.), gband);
gc *= (.84 + .32 * gB.g) * (.8 + .4 * gA.r) * (.82 + .36 * gC.b);
gwet = clamp(smoothstep(.68, .8, gC.g) + .8 * smoothstep(2.5, 0., abs(gy + 33.5)) + .6 * smoothstep(2., 0., abs(gy + 4.8)), 0., 1.);
gc *= 1. - .38 * gwet;
gc = mix(gc, ${rgb(THEME.cutFace)}, .16) * 1.2;
if (abs(gp.x) < ${f(STRENGTHENED.halfWidth)} && abs(gp.y) < ${f(STRENGTHENED.halfHeight)} && gp.z > uRun.x - ${f(STRENGTHENED.fromD)} && gp.z < uRun.x - ${f(SHAFT.wallThickness)}) {
  gc = ${rgb(THEME.strengthened)} * (.93 + .14 * gT(gf * .5).r);
  gwet = 0.;
}
if (gn.z > .9 && gp.z > -1.) gc = mix(gc, ${rgb(THEME.slurry)}, .55 * (1. - smoothstep(0., .5, length(gp.xy) - ${f(BORE)})));
float gface = step(.9, gn.x) * step(-.01, gp.x) * step(${f(BORE - 0.2)}, gp.y) * step(gp.y, uFace.z + .3);
float gt = clamp((gp.y - ${f(BORE)}) / max(uFace.z - ${f(BORE)}, 1.), 0., 1.);
float gfw = mix(1., 3., gt) * (.4 + .6 * uFace.x);
float gfun = gface * smoothstep(0., .15, uFace.x) * (1. - smoothstep(gfw * .5, gfw, abs(gp.z + .5 + 2.5 * gt)));
gc = mix(gc, ${rgb(THEME.sand, 0.7)} * (.5 + .9 * gT(vec2(gp.z * .25, gp.y * .05 + uRun.y * .3)).r), gfun);
float gcz = mix(.5, 10., sqrt(gt)) + (gT(vec2(gp.y * .03, .71)).g - .5) * 2.5;
float gcd = abs(gp.z - gcz);
float gbl = gface * uFace.y;
gc = mix(gc, ${rgb(THEME.slurry)}, gbl * .6 * (1. - smoothstep(.2, 2.4, gcd)));
gc = mix(gc, vec3(.015), gbl * (1. - smoothstep(.1, .3, gcd)));`;

const SURFACE = `gc = gw.y < -.3 ? ${rgb(THEME.silt, 0.6)} : mix(${rgb(THEME.turf)}, ${rgb(THEME.crust)}, smoothstep(.3, .7, gT(gf * .0013).g));
gc *= (.82 + .3 * gA.r) * (.9 + .2 * gB.g);`;

const SHAFT_WALL = `if (gr < ${f(SHAFT_R + WALL_M)} && gw.y > ${f(RIVER_SHAFT.bottomY - WALL_M)}) gc = ${rgb(THEME.shaftConcrete)} * (.9 + .1 * gA.g);`;

const WATER = `float gd = clamp(-gw.y / 15., 0., 1.);
gc = gn.y > .7 ? ${rgb(THEME.riverSurface)} * (.92 + .16 * gB.b) : mix(${rgb(THEME.riverSurface, 0.85)}, ${rgb(THEME.water, 0.6)}, gd) * (.94 + .12 * gB.b);
gc = mix(gc, ${rgb(THEME.riverSurface, 1.3)}, (1. - gn.y) * smoothstep(-.6, 0., gw.y) * .6);
float gpl = uFace.y * exp(-pow((gp.z - 10.) / (2.5 + .7 * max(gw.y + 15., 0.)), 2.)) * (gn.y > .7 ? exp(-pow(gp.x / 22., 2.)) : 1.);
gc = mix(gc, ${rgb(THEME.slurry)}, clamp(gpl * 1.5, 0., .9));`;

const COLOR = `#ifdef CUT
${LAYERS}
${SHAFT_WALL}
gc *= 1. - .55 * smoothstep(-20., -380., gw.y);
#endif
#ifdef SURFACE
${SURFACE}
${SHAFT_WALL}
#endif
#ifdef WATER
${WATER}
#endif
#ifdef RSHAFT
gc = vec3(.9 + .15 * gB.g);
#endif
diffuseColor.rgb *= gc;`;

const ROUGHNESS = `roughnessFactor *= 1. - .45 * gwet;
#ifdef WATER
if (gn.y < .7) roughnessFactor = .5;
#endif`;

const WAVES = `#ifdef WATER
if (gn.y > .7) {
  vec2 gv = (gT(gw.xz * .003 + uRun.y * vec2(.002, .001)).rg - .5) * .3 + .06 * vec2(sin(gw.z * .23 + gw.x * .05 + uRun.y * 1.3), sin(gw.x * .19 - gw.z * .04 + uRun.y));
  normal = normalize(normal + mat3(viewMatrix) * vec3(gv.x, 0., gv.y));
}
#endif`;

function inject(source: string, anchor: string, addition: string): string {
  if (!source.includes(anchor)) throw new Error(`shader anchor missing: ${anchor}`);
  return source.replace(anchor, `${anchor}\n${addition}`);
}

export function groundPatch<M extends MeshStandardMaterial>(
  material: M,
  uniforms: GroundUniforms,
  variant: Variant,
): M {
  material.defines = { ...material.defines, [variant]: '' };
  if (variant === 'RSHAFT') material.defines.WORLD = '';
  return chainShaderPatch(material, `world-${variant}`, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    const vertex = inject(shader.vertexShader, '#include <common>', VERTEX_HEAD);
    shader.vertexShader = inject(vertex, '#include <begin_vertex>', VERTEX);
    let fragment = inject(shader.fragmentShader, '#include <common>', FRAGMENT_HEAD);
    fragment = inject(fragment, '#include <clipping_planes_fragment>', START);
    fragment = inject(fragment, '#include <color_fragment>', COLOR);
    fragment = inject(fragment, '#include <roughnessmap_fragment>', ROUGHNESS);
    shader.fragmentShader = inject(fragment, '#include <normal_fragment_maps>', WAVES);
  });
}
