import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  Vector2,
} from 'three';
import type { Texture, WebGLProgramParametersWithUniforms } from 'three';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { SITE } from '../../../model/layout';
import { SUN, THEME, sunDirection } from '../../../theme';
import { owned } from '../context';
import type { PartContext } from '../context';
import { FLAME_GAIN, flameLit } from '../flameLight';
import { WARPS } from './plan';
import type { GroundId, PaintId, Warp } from './plan';
import { LATTICE, PANEL_COUNT, PANEL_KIND, SHADOW_GROUPS } from './shadows';
import type { ShadowUniforms } from './shadows';

const RIM = { side: 16, rings: 24 } as const;
const CORNERS = [
  [1, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
] as const;

const LOOK = {
  roughness: 0.95,
  envMap: 0.6,
  caps: [0.7, 0.82],
  openWater: [0.93, 0.98],
  calm: 0.2,
  capScale: [1 / 31, 1 / 37],
  capDrift: [-0.004, 0.0015],
  capFar: [300, 2500],
  capWhite: 0.85,
  capShare: 0.6,
  farCaps: 0.015,
  farStreak: 0.05,
  capSpread: [0.4, 1.2],
  streak: [1 / 12000, 1 / 900],
  streakCut: [0.6, 0.74],
  midShare: 0.08,
  grain: 1 / 23,
  shrub: 1 / 150,
  broad: 1 / 1400,
  grainShare: 0.12,
  shrubShare: 0.34,
  wideShare: 0.08,
  speckFloor: 0.25,
  speckLum: [0.62, 0.32],
  luma: [0.3, 0.59, 0.11],
  wet: [0.5, 0.85],
  foam: [0.6, 0.85],
  foamRough: 0.85,
  wetBoost: 2.5,
  wind: 0.42,
  slickScale: [1 / 5200, 1 / 420],
  slickRough: [0.7, 1.25],
  swellC: [1 / 1100, 1 / 1300],
  turnC: 1.2,
  slopeFar: 0.12,
  tileFade: [12000, 35000],
  slab: 9,
  joint: 0.07,
  jointDark: 0.32,
  seaNear: 0.07,
  seaFar: 0.4,
  roughFrom: 40,
  roughTo: 5000,
  swellA: [1 / 150, 1 / 460],
  swellB: [1 / 41, 1 / 57],
  driftA: [-0.0021, 0.0004],
  driftB: [0.0012, 0.0031],
  turnA: 0.52,
  turnB: -0.87,
  turnCaps: 1.9,
  seaFade: [0.012, 0.05],
  slope: 0.55,
  flatFrom: 600,
  flatTo: 9000,
  airReach: 9000,
  airShare: 0.4,
  airThin: 2500,
  rimFrom: 0.72 * SITE.groundRadius,
  rimTo: 0.96 * SITE.groundRadius,
  penumbra: 0.0093,
  soft: 0.12,
  shade: 0.84,
  chord: 0.4,
  web: 0.2,
  webSlant: 0.7,
  deck: 6,
  leg: 1.6,
} as const;

export const SEA_HAZE = { share: 0.5, high: [2500, 6000] } as const;

export function seaHaze(): Color {
  return new Color(THEME.haze).lerp(new Color(THEME.sea), SEA_HAZE.share);
}

const f = (value: number) => glslFloat(value, 6);
const vec3 = (point: readonly number[]) => `vec3(${point.map(f).join(', ')})`;
const v2 = ([x, y]: readonly [number, number]) => `vec2(${f(x)}, ${f(y)})`;
const turn = (angle: number) =>
  `mat2(${f(Math.cos(angle))}, ${f(Math.sin(angle))}, ${f(-Math.sin(angle))}, ${f(Math.cos(angle))})`;

const VERTEX_HEAD = 'varying vec3 vSite;';
const VERTEX_BODY = 'vSite = (modelMatrix * vec4(transformed, 1.0)).xyz;';

function shadowGlsl(): string {
  const sun = sunDirection(SUN);
  const { column, module, girt, brace } = LATTICE;
  return /* glsl */ `
uniform vec4 uPanels[${PANEL_COUNT * 3}];
uniform vec3 uCapA;
uniform vec3 uCapB;
uniform vec2 uCap;
const vec3 SUN = normalize(vec3(${sun.map(f).join(', ')}));

bool hits(vec3 p, vec3 low, vec3 high) {
  vec3 a = (low - p) / SUN;
  vec3 b = (high - p) / SUN;
  vec3 near = min(a, b);
  vec3 far = max(a, b);
  return min(min(far.x, far.y), far.z) >= max(max(max(near.x, near.y), near.z), 0.0);
}

float trap(float d, float w, float s) {
  return clamp(min(w + 0.5 * s - d, 2.0 * w) / s, 0.0, 1.0);
}

float lattice(vec2 p, float len, float clad, float s) {
  if (p.y > clad) return 1.0;
  float v = fract(p.y / ${f(module)});
  float u = clamp((p.x - ${f(column)}) / (len - ${f(2 * column)}), 0.0, 1.0);
  float span = (len - ${f(2 * column)}) * ${f(module)} / length(vec2(len - ${f(2 * column)}, ${f(module)}));
  float post = trap(abs(min(p.x, len - p.x) - ${f(column)}), ${f(column)}, s);
  float girt = trap(min(v, 1.0 - v) * ${f(module)}, ${f(girt)}, s);
  float brace = trap(min(abs(u - v), abs(1.0 - u - v)) * span, ${f(brace)}, s);
  return max(post, max(girt, brace));
}

float truss(vec2 p, float depth, float s) {
  float zig = abs(fract(p.x / (2.0 * depth)) * 2.0 - 1.0) * depth;
  float chords = max(trap(abs(depth - ${f(LOOK.chord)} - p.y), ${f(LOOK.chord)}, s), trap(abs(p.y - ${f(LOOK.chord)}), ${f(LOOK.chord)}, s));
  return max(chords, trap(abs(p.y - zig) * ${f(LOOK.webSlant)}, ${f(LOOK.web)}, s));
}

float table(vec2 p, float len, float top, float s) {
  float deck = trap(abs(top - ${f(LOOK.deck / 2)} - p.y), ${f(LOOK.deck / 2)}, s);
  return max(deck, trap(abs(min(p.x, len - p.x) - ${f(LOOK.leg)}), ${f(LOOK.leg)}, s));
}

float panel(int i, vec3 p, float px) {
  vec4 a = uPanels[i * 3];
  vec4 b = uPanels[i * 3 + 1];
  vec4 c = uPanels[i * 3 + 2];
  vec2 n = vec2(-a.w, a.z);
  float t = dot(a.xy - p.xz, n) / dot(SUN.xz, n);
  vec3 h = p + SUN * t;
  vec2 q = vec2(dot(h.xz - a.xy, a.zw), h.y - b.y);
  float s = max(t * ${f(LOOK.penumbra)}, px) + ${f(LOOK.soft)};
  float mid = 0.5 * (b.z - b.y);
  float inside = trap(abs(q.x - 0.5 * b.x), 0.5 * b.x, s) * trap(abs(q.y - mid), mid, s) * step(0.0, t);
  if (inside <= 0.0) return 0.0;
  float kind = b.w;
  float shape = kind < ${f(PANEL_KIND.lattice - 0.5)} ? 1.0
    : kind < ${f(PANEL_KIND.truss - 0.5)} ? lattice(q, b.x, c.x - b.y, s)
    : kind < ${f(PANEL_KIND.table - 0.5)} ? truss(q, b.z - b.y, s)
    : table(q, b.x, b.z - b.y, s);
  return inside * shape * c.y;
}

float capsule(vec3 p, float px) {
  vec3 d = uCapB - uCapA;
  vec3 w = p - uCapA;
  float b = dot(SUN, d);
  float c = dot(d, d);
  float e = dot(SUN, w);
  float g = dot(d, w);
  float u = clamp((g - e * b) / max(c - b * b, 1e-3), 0.0, 1.0);
  float t = max(u * b - e, 0.0);
  u = clamp((g + t * b) / c, 0.0, 1.0);
  float s = max(t * ${f(LOOK.penumbra)}, px) + ${f(LOOK.soft)};
  return trap(length(w + SUN * t - d * u), uCap.x, s) * uCap.y;
}
`;
}

function fragmentHead(shadows: boolean): string {
  return /* glsl */ `
varying vec3 vSite;
uniform sampler2D uMap;
uniform sampler2D uDetail;
uniform vec2 uWarp;
uniform float uTime;
uniform vec3 uHaze;
uniform vec3 uSeaHaze;
vec4 seaDetail(vec2 p, mat2 turn, vec2 scale, vec2 drift) {
  vec2 uv = turn * p * scale + uTime * drift;
  vec2 foot = fwidth(uv);
  float keep = 1.0 - smoothstep(${f(LOOK.seaFade[0])}, ${f(LOOK.seaFade[1])}, max(foot.x, foot.y));
  return mix(vec4(0.5), texture2D(uDetail, uv), keep);
}
${shadows ? shadowGlsl() : ''}
`;
}

function mapBody(shadows: boolean): string {
  return /* glsl */ `
float siteFar = distance(vSite, cameraPosition);
vec4 siteTone = texture2D(uMap, asinh(vSite.xz * uWarp.x) * uWarp.y + 0.5);
float water = siteTone.a;
float open = smoothstep(${f(LOOK.openWater[0])}, ${f(LOOK.openWater[1])}, water);
float foam = smoothstep(${f(LOOK.foam[0])}, ${f(LOOK.foam[1])}, dot(siteTone.rgb, ${vec3(LOOK.luma)})) * open;
float wetLand = smoothstep(${f(LOOK.wet[0])}, ${f(LOOK.wet[1])}, water) * (1.0 - open);
float speck = mix(${f(LOOK.speckFloor)}, 1.0, smoothstep(${f(LOOK.speckLum[0])}, ${f(LOOK.speckLum[1])}, dot(siteTone.rgb, ${vec3(LOOK.luma)})));
float broad = texture2D(uDetail, vSite.xz * ${f(LOOK.broad)}).a;
float grain = (texture2D(uDetail, vSite.xz * ${f(LOOK.grain)}).b - 0.5) * ${f(LOOK.grainShare)}
  + (texture2D(uDetail, vSite.xz * ${f(LOOK.shrub)}).b - 0.5) * ${f(LOOK.shrubShare)} * speck
  + (broad - 0.5) * ${f(LOOK.wideShare)};
diffuseColor.rgb *= siteTone.rgb * (1.0 + 2.0 * grain * (1.0 - water));
float caps = smoothstep(${f(LOOK.caps[0])}, ${f(LOOK.caps[1])}, seaDetail(vSite.xz, ${turn(LOOK.turnCaps)}, ${v2(LOOK.capScale)}, ${v2(LOOK.capDrift)}).b);
caps *= open * (1.0 - smoothstep(${f(LOOK.capFar[0])}, ${f(LOOK.capFar[1])}, siteFar));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${f(LOOK.capWhite)}), caps * ${f(LOOK.capShare)});
float tiled = 1.0 - smoothstep(${f(LOOK.tileFade[0])}, ${f(LOOK.tileFade[1])}, siteFar);
float seaStreak = smoothstep(${f(LOOK.streakCut[0])}, ${f(LOOK.streakCut[1])}, texture2D(uDetail, ${turn(LOOK.wind)} * vSite.xz * ${v2(LOOK.streak)}).b);
float farCaps = open * smoothstep(${f(LOOK.capFar[0])}, ${f(LOOK.capFar[1])}, siteFar) * (${f(LOOK.farCaps)} + ${f(LOOK.farStreak)} * seaStreak * tiled) * (${f(LOOK.capSpread[0])} + ${f(LOOK.capSpread[1])} * broad);
diffuseColor.rgb *= 1.0 + 2.0 * ${f(LOOK.midShare)} * open * (broad - 0.5);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${f(LOOK.capWhite)}), farCaps);
${
  shadows
    ? `vec2 slab = abs(fract(vSite.xz / ${f(LOOK.slab)}) - 0.5) * ${f(LOOK.slab)};
float onPad = step(max(abs(vSite.x), abs(vSite.z)), ${f(SITE.padHalf)});
float joint = trap(${f(LOOK.slab / 2)} - max(slab.x, slab.y), ${f(LOOK.joint)}, length(fwidth(vSite.xz)) + 0.01);
diffuseColor.rgb *= 1.0 - ${f(LOOK.jointDark)} * joint * onPad;`
    : ''
}
`;
}

const ROUGH_BODY = /* glsl */ `
float slick = mix(0.5, texture2D(uDetail, ${turn(LOOK.wind)} * vSite.xz * ${v2(LOOK.slickScale)}).a, open * tiled);
float seaRough = mix(${f(LOOK.seaNear)}, ${f(LOOK.seaFar)}, smoothstep(${f(LOOK.roughFrom)}, ${f(LOOK.roughTo)}, siteFar));
roughnessFactor = mix(roughnessFactor, seaRough * mix(${f(LOOK.slickRough[0])}, ${f(LOOK.slickRough[1])}, slick), water);
roughnessFactor = mix(roughnessFactor, ${f(LOOK.foamRough)}, foam);
`;

const NORMAL_BODY = /* glsl */ `
vec2 swell = (seaDetail(vSite.xz, ${turn(LOOK.turnA)}, ${v2(LOOK.swellA)}, ${v2(LOOK.driftA)}).rg - 0.5) * ${turn(LOOK.turnA)}
  + (seaDetail(vSite.xz, ${turn(LOOK.turnB)}, ${v2(LOOK.swellB)}, ${v2(LOOK.driftB)}).rg - 0.5) * ${turn(LOOK.turnB)};
swell *= ${f(LOOK.slope)} * (1.0 - smoothstep(${f(LOOK.flatFrom)}, ${f(LOOK.flatTo)}, siteFar));
swell += (seaDetail(vSite.xz, ${turn(LOOK.turnC)}, ${v2(LOOK.swellC)}, vec2(0.0)).rg - 0.5) * ${turn(LOOK.turnC)} * ${f(LOOK.slopeFar)} * tiled;
swell *= mix(${f(LOOK.calm)}, 1.0, open);
normal = normalize(mix(normal, normalize((viewMatrix * vec4(-swell.x, 1.0, -swell.y, 0.0)).xyz), water));
`;

const LIGHT_BODY = /* glsl */ `
float footprint = length(fwidth(vSite.xz));
float cover = uCap.y > 0.0 ? capsule(vSite, footprint) : 0.0;
${SHADOW_GROUPS.map(
  ({ from, to, low, high }) =>
    `if (hits(vSite, ${vec3(low)}, ${vec3(high)})) for (int i = ${from}; i < ${to}; i++) cover = max(cover, panel(i, vSite, footprint));`,
).join('\n')}
float sunLit = 1.0 - ${f(LOOK.shade)} * cover;
reflectedLight.directDiffuse *= sunLit;
reflectedLight.directSpecular *= sunLit;
`;

const WET_BODY = /* glsl */ `
reflectedLight.indirectSpecular *= 1.0 + ${f(LOOK.wetBoost)} * wetLand;
`;

const AIR_BODY = /* glsl */ `
float air = (1.0 - exp(-siteFar / ${f(LOOK.airReach)})) * ${f(LOOK.airShare)} * exp(-max(cameraPosition.y, 0.0) / ${f(LOOK.airThin)});
air = max(air, smoothstep(${f(LOOK.rimFrom)}, ${f(LOOK.rimTo)}, length(vSite.xz)));
float airHigh = smoothstep(${f(SEA_HAZE.high[0])}, ${f(SEA_HAZE.high[1])}, cameraPosition.y);
gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(uHaze, uSeaHaze, airHigh), air);
`;

function inject(source: string, anchor: string, addition: string, replace = false): string {
  if (!source.includes(anchor)) throw new Error(`shader anchor missing: ${anchor}`);
  return source.replace(anchor, replace ? addition : `${anchor}\n${addition}`);
}

function before(source: string, anchor: string, addition: string): string {
  return inject(source, anchor, `${addition}\n${anchor}`, true);
}

function patchGround(shader: WebGLProgramParametersWithUniforms, shadows: boolean): void {
  let vertex = inject(shader.vertexShader, '#include <common>', VERTEX_HEAD);
  vertex = inject(vertex, '#include <project_vertex>', VERTEX_BODY);
  let fragment = inject(shader.fragmentShader, '#include <common>', fragmentHead(shadows));
  fragment = inject(fragment, '#include <map_fragment>', mapBody(shadows), true);
  fragment = inject(fragment, '#include <roughnessmap_fragment>', ROUGH_BODY);
  fragment = inject(fragment, '#include <normal_fragment_maps>', NORMAL_BODY);
  fragment = inject(fragment, '#include <lights_fragment_end>', WET_BODY);
  if (shadows) fragment = inject(fragment, '#include <lights_fragment_end>', LIGHT_BODY);
  shader.vertexShader = vertex;
  shader.fragmentShader = before(fragment, '#include <fog_fragment>', AIR_BODY);
}

export interface GroundUniforms {
  uDetail: { value: Texture };
  uTime: { value: number };
  uHaze: { value: Color };
  uSeaHaze: { value: Color };
}

export function groundUniforms(detail: Texture): GroundUniforms {
  return {
    uDetail: { value: detail },
    uTime: { value: 0 },
    uHaze: { value: new Color(THEME.haze).convertLinearToSRGB() },
    uSeaHaze: { value: seaHaze().convertLinearToSRGB() },
  };
}

function warpUniform({ half, bend }: Warp): Vector2 {
  return new Vector2(1 / bend, 0.5 / Math.asinh(half / bend));
}

function perimeter(): (readonly [number, number])[] {
  const half = SITE.siteTile / 2;
  return CORNERS.flatMap(([ax, az], side) => {
    const [bx, bz] = CORNERS[(side + 1) % CORNERS.length];
    return Array.from({ length: RIM.side }, (_, step) => {
      const share = step / RIM.side;
      return [half * (ax + (bx - ax) * share), half * (az + (bz - az) * share)] as const;
    });
  });
}

function flatGeometry(
  points: readonly (readonly [number, number])[],
  indices: number[],
): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(
      points.flatMap(([x, z]) => [x, 0, z]),
      3,
    ),
  );
  geometry.setAttribute(
    'normal',
    new Float32BufferAttribute(
      points.flatMap(() => [0, 1, 0]),
      3,
    ),
  );
  geometry.setIndex(indices);
  return geometry;
}

export function tileGeometry(): BufferGeometry {
  const rim = perimeter();
  const count = rim.length;
  const indices = rim.flatMap((_, index) => [0, 1 + ((index + 1) % count), 1 + index]);
  return flatGeometry([[0, 0], ...rim], indices);
}

export function discGeometry(): BufferGeometry {
  const rim = perimeter();
  const count = rim.length;
  const rings = Array.from({ length: RIM.rings + 1 }, (_, ring) =>
    rim.map(([x, z]) => {
      const scale = (SITE.groundRadius / Math.hypot(x, z)) ** (ring / RIM.rings);
      return [x * scale, z * scale] as const;
    }),
  );
  const indices = rings.slice(1).flatMap((_, ring) =>
    rim.flatMap((__, index) => {
      const a = ring * count + index;
      const b = ring * count + ((index + 1) % count);
      return [a, b, a + count, b, b + count, a + count];
    }),
  );
  return flatGeometry(rings.flat(), indices);
}

export interface Ground {
  readonly meshes: readonly Mesh[];
  setMap(id: PaintId, texture: Texture): void;
}

export function createGround(
  context: PartContext,
  shared: GroundUniforms,
  shadows: ShadowUniforms,
  maps: Readonly<Record<GroundId, Texture>>,
): Ground {
  const slots = {} as Record<GroundId, { value: Texture }>;
  const meshOfId = (id: GroundId) => {
    const withShadows = id === 'tile';
    slots[id] = { value: maps[id] };
    const uniforms = {
      ...shared,
      ...(withShadows ? shadows : {}),
      uMap: slots[id],
      uWarp: { value: warpUniform(WARPS[id]) },
    };
    const material = new MeshStandardMaterial({
      roughness: LOOK.roughness,
      metalness: 0,
      envMap: context.environment,
      envMapIntensity: LOOK.envMap,
    });
    chainShaderPatch(material, `starshipGround-${id}`, (shader) => {
      Object.assign(shader.uniforms, uniforms);
      patchGround(shader, withShadows);
    });
    flameLit(material, FLAME_GAIN.ground);
    const geometry = context.tracker.track(withShadows ? tileGeometry() : discGeometry());
    const mesh = new Mesh(geometry, owned(context, 'site', material));
    mesh.name = `ground-${id}`;
    mesh.frustumCulled = false;
    return mesh;
  };
  const meshes = [meshOfId('disc'), meshOfId('tile')];
  return {
    meshes,
    setMap(id, texture) {
      (id === 'detail' ? shared.uDetail : slots[id]).value = texture;
    },
  };
}
