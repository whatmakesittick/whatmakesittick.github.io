import { Color, Mesh } from 'three';
import type { BufferGeometry } from 'three';
import { glslFloat } from '@core/scene/shaderPatch';
import { UNITS_PER_LAYER_METRE, UPPER_HEIGHT } from '../../model/scale';
import { SLAB } from '../../model/layout';
import { MARKERS, SEA } from '../../theme';
import { LAYERS, SEAM, WATER_FADE, WAVE_TONES } from '../constants';
import { gridFaces, shaped } from '../geometry/attributes';
import { ALL_LINES, pointsOf } from '../geometry/faceLines';
import type { FaceLine } from '../geometry/faceLines';
import { shaded } from './context';
import type { PartContext } from './context';
import { NOISE_GLSL, OCEAN_GLSL } from './fields';

const f = (value: number) => glslFloat(value, 5);

export function stripAlong(lines: readonly FaceLine[], levels: readonly number[]): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const corners: number[] = [];
  const faces: number[] = [];
  lines.forEach((line) => {
    const points = pointsOf(line);
    faces.push(...gridFaces(line.steps, levels.length - 1, positions.length / 3));
    levels.forEach((level) =>
      points.forEach(({ x, z, normal, corner }) => {
        positions.push(x, level, z);
        normals.push(...normal);
        corners.push(corner);
      }),
    );
  });
  return shaped({ position: [positions, 3], normal: [normals, 3], aCorner: [corners, 1] }, faces);
}

const VERTEX = /* glsl */ `
${OCEAN_GLSL}
attribute float aCorner;
varying vec3 vSpot;
varying vec3 vFace;
varying vec3 vEye;
varying vec3 vLayer;
varying vec2 vEnds;
void main() {
  vec4 water = waterAt(position.x);
  float depth = depthAt(water, position.z);
  float level = levelAt(water, position.z);
  float top = level + rippleAt(position.xz);
  float border = layerY(depth, level);
  vec3 at = position;
  at.y = isWarm ? mix(border, top, position.y) : mix(${f(SLAB.floor)}, border, position.y);
  vSpot = at;
  vFace = normal;
  vLayer = vec3(top, border, depth);
  vEnds = vec2(surfaceC(position.x, position.z), aCorner);
  vec4 world = modelMatrix * vec4(at, 1.);
  vEye = cameraPosition - world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const SEAM_GLSL = /* glsl */ `
uniform vec3 uRoom;
vec3 withSeam(vec3 colour, float y, float along) {
  float wave = .022 * sin(along * 2.1) + .012 * sin(along * 5.3 + 1.);
  float off = y + ${f(UPPER_HEIGHT)} - wave;
  float soft = max(fwidth(off), .004);
  float dark = 1. - smoothstep(${f(SEAM.half)}, ${f(SEAM.half)} + soft, abs(off));
  float line = 1. - smoothstep(.006, .006 + soft * 1.4, abs(abs(off) - ${f(SEAM.half + 0.014)}));
  float below = smoothstep(${f(-UPPER_HEIGHT)}, ${f(SLAB.floor)}, y);
  colour = mix(colour, uRoom, below * .92);
  colour = mix(colour, uRoom * .5, dark * .9);
  return colour + vec3(.32, .46, .56) * line * .34;
}
`;

const FRAGMENT = /* glsl */ `
${OCEAN_GLSL}
${NOISE_GLSL}
${SEAM_GLSL}
uniform vec3 uFlatWarm;
uniform vec3 uFlatCold;
uniform vec3 uSheen;
uniform float uShafts;
varying vec3 vSpot;
varying vec3 vFace;
varying vec3 vEye;
varying vec3 vLayer;
varying vec2 vEnds;

float celsiusAt(float under, float depth, float layer, float surface) {
  float edge = min(20., surface);
  if (depth >= layer) return mix(4., edge, exp((layer - depth) / ${f(WATER_FADE.belowM)}));
  float reach = 1. - exp(-layer / ${f(WATER_FADE.mixedM)});
  return mix(edge, surface, (1. - exp((depth - layer) / ${f(WATER_FADE.mixedM)})) / reach);
}

float shaftsAt(float along, float metres) {
  float slant = along + metres * .0062;
  float wide = noise2(vec2(slant * .55 + uTime * .013, 3.7));
  float fine = noise2(vec2(slant * 1.9 - uTime * .021, 9.1));
  return smoothstep(.42, .86, wide * .72 + fine * .34);
}

float netAt(vec2 at) {
  vec2 p = at;
  float light = 0.;
  for (int i = 0; i < 3; i++) {
    p += vec2(sin(p.y * 1.7 + uTime * .45), cos(p.x * 1.4 - uTime * .37)) * .55;
    light += abs(sin(p.x + p.y * .6));
  }
  return pow(1. - light / 3., 3.);
}

vec3 roomAt(vec3 ray) {
  float panel = smoothstep(.1, .34, ray.y + ray.x * .3) * smoothstep(.82, .5, ray.y + ray.x * .3);
  float side = smoothstep(-.95, -.2, ray.x) * smoothstep(.75, .1, ray.x);
  return uSheen * (.25 + panel * side);
}

float glassAt(vec3 ray) {
  float slant = ray.x * 1.5 - ray.y * .8;
  float wide = smoothstep(.1, .16, slant) * smoothstep(.46, .4, slant);
  float slim = smoothstep(.5, .53, slant) * smoothstep(.6, .57, slant);
  return wide * .7 + slim * .5;
}

void main() {
  float top = vLayer.x, border = vLayer.y, layer = vLayer.z;
  float under = max(top - vSpot.y, 0.);
  float metres = vSpot.y > border
    ? layer * under / max(top - border, .001)
    : layer + (border - vSpot.y) / ${f(UNITS_PER_LAYER_METRE)};
  bool south = abs(vFace.x) < .5;
  float along = south ? vSpot.x : vSpot.z + 31.;
  vec3 view = normalize(vEye);

  vec3 tinted = temperatureColour(celsiusAt(under, metres, layer, vEnds.x));
  vec3 flatTone = metres < layer ? uFlatWarm : mix(uFlatCold, uFlatCold * .55, smoothstep(layer, 250., metres));
  vec3 colour = mix(flatTone, tinted, uTemperature);

  vec2 inward = view.xy / max(abs(dot(view, vFace)), .3);
  float slide = south ? inward.x : view.z / max(abs(view.x), .3);
  float light = 0.;
  light += shaftsAt(along - slide * .35, metres) * .5;
  light += shaftsAt(along - slide * 1.1 + 40., metres) * .5;
  light *= exp(-metres / 62.) * uShafts;
  float net = netAt(vec2(along * 2.6 - slide * .5, under * 5.)) * (1. - smoothstep(8., 42., metres)) * uShafts;

  float glow = isWarm ? .36 : 0.;
  float lit = isWarm ? .74 + .1 * exp(-under * 1.4) : .82;
  colour *= lit + glow + light * .085 + net * .22;

  float lift = exp(-abs(vSpot.y - border) / .16);
  colour += tinted * lift * (isWarm ? .1 : .32);

  vec2 cell = vec2(along * 3.1, vSpot.y * 3.1 + uTime * .035);
  vec2 id = floor(cell);
  vec2 off = fract(cell) - .25 - .5 * vec2(hash21(id), hash21(id + 7.3));
  float speck = smoothstep(.055, .0, length(off)) * step(.72, hash21(id + 3.1));
  colour += vec3(.4, .62, .74) * speck * smoothstep(.1, .8, border - vSpot.y) * .3 * hash21(id + 5.7);

  colour = withSeam(colour, vSpot.y, along);

  float facing = abs(dot(view, vFace));
  vec3 ray = reflect(-view, vFace);
  vec3 sheen = roomAt(south ? ray : ray.zyx * vec3(1., 1., -1.));
  float deep = 1. - .75 * smoothstep(-3.2, -4.9, vSpot.y);
  colour += sheen * (.05 + .75 * pow(1. - facing, 4.)) * deep;
  colour += vec3(.34, .7, .95) * glassAt(south ? ray : ray.zyx * vec3(1., 1., -1.)) * .036 * deep;

  float soft = max(fwidth(under), .003);
  float rim = 1. - smoothstep(.02, .02 + soft * 1.5, under);
  colour += (tinted * .5 + vec3(.55, .62, .62)) * rim * .8;
  colour += tinted * exp(-under / .09) * .3;
  float bevel = 1. - smoothstep(.012, .012 + max(fwidth(vEnds.y), .004) * 1.5, vEnds.y);
  colour += uSheen * bevel * .8 * deep;

  gl_FragColor = vec4(dimmed(max(colour, 0.)), 1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (grainAt(gl_FragCoord.xy) - .5) / 255.;
}
`;

const LINE_VERTEX = /* glsl */ `
${OCEAN_GLSL}
varying vec3 vSpot;
varying float vOff;
varying vec2 vCarried;
void main() {
  vec4 water = waterAt(position.x);
  float border = layerY(depthAt(water, position.z), levelAt(water, position.z));
  vOff = position.y;
  vSpot = position + normal * .008;
  vSpot.y = border + position.y;
  vCarried = water.gb;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vSpot, 1.);
}
`;

const LINE_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
uniform vec3 uKelvin;
uniform vec3 uRossby;
varying float vOff;
varying vec2 vCarried;
void main() {
  float pixel = max(fwidth(vOff), .0005);
  float kelvin = smoothstep(2., 15., vCarried.x);
  float rossby = smoothstep(.8, 4., abs(vCarried.y));
  float wide = max(.0175, pixel * .85) * (1. + .35 * max(kelvin, rossby));
  float off = abs(vOff);
  float core = 1. - smoothstep(wide - pixel * .5, wide + pixel * .5, off);
  float halo = exp(-pow(off / .075, 1.3)) * .34 * (1. - smoothstep(.2, .3, off));
  vec3 tone = mix(mix(uColour, mix(uKelvin, vec3(1.), .75), kelvin), mix(uRossby, vec3(1.), .7), rossby);
  gl_FragColor = vec4(dimmed(tone), max(core, halo));
  #include <colorspace_fragment>
}
`;

const LINE_LEVELS = [-0.3, 0.3];
const ENDS = [0, 1];

export interface WaterFaces {
  readonly warm: Mesh;
  readonly cold: Mesh;
  readonly line: Mesh;
}

function drawnMesh(context: PartContext, geometry: BufferGeometry, material: Mesh['material']) {
  const mesh = new Mesh(context.tracker.track(geometry), material);
  mesh.frustumCulled = false;
  return mesh;
}

export function buildWaterFaces(context: PartContext): WaterFaces {
  const uniforms = {
    uRoom: { value: new Color(SEA.room) },
    uFlatWarm: { value: new Color(SEA.plainWarm) },
    uFlatCold: { value: new Color(SEA.plainCold) },
    uSheen: { value: new Color(SEA.roomGlow) },
    uShafts: { value: context.software ? 0 : 1 },
  };
  const face = (group: 'warmLayer' | 'coldWater') => {
    const isWarm = `const bool isWarm = ${group === 'warmLayer'};\n`;
    return shaded(context, group, uniforms, {
      vertexShader: isWarm + VERTEX,
      fragmentShader: isWarm + FRAGMENT,
    });
  };
  const strip = stripAlong(ALL_LINES, ENDS);
  const line = drawnMesh(
    context,
    stripAlong(ALL_LINES, LINE_LEVELS),
    shaded(
      context,
      'thermocline',
      {
        uColour: { value: new Color(MARKERS.thermocline) },
        uKelvin: { value: new Color(WAVE_TONES.kelvin) },
        uRossby: { value: new Color(WAVE_TONES.rossby) },
      },
      {
        vertexShader: LINE_VERTEX,
        fragmentShader: LINE_FRAGMENT,
        transparent: true,
        depthWrite: false,
      },
    ),
  );
  line.renderOrder = LAYERS.thermocline;
  return {
    warm: drawnMesh(context, strip, face('warmLayer')),
    cold: drawnMesh(context, strip, face('coldWater')),
    line,
  };
}
