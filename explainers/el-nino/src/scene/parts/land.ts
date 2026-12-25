import { Color, Vector2 } from 'three';
import type { BufferGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { STRUCTURE_GROUP, createMaterial } from '@core/scene/materials';
import { finishMesh, meshOf, registered } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import { namedGroup } from '@core/scene/parts';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { altitudeToY } from '../../model/scale';
import { LAND, SEA } from '../../theme';
import { FINISHES } from '../finishes';
import { eastGrid, otherSeaGrid, wallStrips, westGrid } from '../geometry/landGrids';
import { TOWN } from '../geometry/town';
import type { PartContext, PartName } from './context';
import { NOISE_GLSL, OCEAN_GLSL } from './fields';
import { buildTown } from './town';
import { SEAM_GLSL } from './waterFaces';

const f = (value: number) => glslFloat(value, 4);

const GROUND_VERTEX = /* glsl */ `
attribute float aDesert;
varying vec3 vGround;
varying vec3 vUpward;
varying float vDesert;
`;

const GROUND_FRAGMENT = /* glsl */ `
${OCEAN_GLSL}
${NOISE_GLSL}
uniform vec3 uForest;
uniform vec3 uSand;
uniform vec3 uRidge;
uniform vec3 uSnow;
uniform vec3 uFoam;
uniform vec3 uOtherSea;
uniform vec2 uTown;
uniform float uCoastRain;
varying vec3 vGround;
varying vec3 vUpward;
varying float vDesert;
float reliefAt(vec3 at) {
  float broad = noise3(at * vec3(5., 3.4, 5.));
  float gullies = 1. - abs(2. * noise3(at * vec3(13., 5., 13.) + 7.) - 1.);
  return broad * .42 + gullies * .3 + noise3(at * 34.) * .26;
}
vec3 groundColour(float relief, vec3 upward) {
  float km = vGround.y / ${f(altitudeToY(1))};
  float steep = 1. - upward.y;
  float patches = noise2(vGround.xz * 2.3 + 4.);
  vec3 forest = mix(uForest * .5, uForest * 1.12, relief * .8 + patches * .3);
  forest = mix(forest, vec3(.32, .36, .12), smoothstep(.55, .9, patches) * .5);
  vec3 sand = uSand * mix(.72, 1.14, relief + .2 * patches);
  vec3 rock = uRidge * mix(.5, 1.25, relief);
  vec3 colour = mix(forest, sand, max(vDesert, 0.));
  float bare = smoothstep(1.9, 3.1, km + (relief - .5) * 1.6) * mix(.55, 1., vDesert);
  colour *= mix(.72, 1.12, smoothstep(.2, .75, relief));
  colour = mix(colour, rock, clamp(bare + smoothstep(.72, .9, steep) * .5 * step(.6, km), 0., 1.));
  float snow = smoothstep(4.1, 4.75, km + (relief - .5) * 1.9 - steep * .5);
  colour = mix(colour, uSnow, snow);
  float level = levelAt(waterAt(vGround.x), vGround.z);
  float above = vGround.y - level;
  if (above < -.02 - uRelief * 4. && vDesert > -.5) discard;
  float beach = smoothstep(.13, .06, above) * step(steep, .995);
  colour = mix(colour, uSand * 1.12, beach * .85);
  float wash = .014 + .012 * noise2(vGround.xz * 9. + uTime * .25);
  colour = mix(colour, uFoam * 1.1, smoothstep(wash + .02, wash, above) * uRelief);
  vec2 town = vGround.xz - uTown;
  float away = length(town) + .05 * (noise2(town * 14.) - .5);
  vec2 plot = floor(mat2(.92, .39, -.39, .92) * town * vec2(13., 9.));
  vec3 crops = mix(uForest * 1.2, uSand * vec3(.86, .92, .5), hash21(plot));
  float farmed = smoothstep(.62, .5, away) * step(.3, hash21(plot + 4.)) * step(.02, vDesert);
  colour = mix(colour, crops * mix(.85, 1.1, relief), farmed * .8);
  colour = mix(colour, uSand * vec3(1.12, 1.02, .86), smoothstep(.37, .3, away));
  float bends = uTown.y - .47 + .09 * sin(vGround.x * 5.) + .03 * sin(vGround.x * 13.);
  float river = smoothstep(.034 + .03 * uCoastRain, .018 + .03 * uCoastRain, abs(vGround.z - bends));
  river *= smoothstep(.62, .4, vGround.y) * step(town.x, 1.);
  colour = mix(colour, mix(vec3(.14, .42, .5), vec3(.32, .24, .13), uCoastRain * .6), river);
  return mix(colour, uOtherSea, smoothstep(-.4, -.6, vDesert));
}
`;

const GROUND_ALBEDO = /* glsl */ `
#include <color_fragment>
float relief = reliefAt(vGround);
vec3 ground = groundColour(relief, normalize(vUpward));
ground = mix(vec3(dot(ground, vec3(.2126, .7152, .0722))), ground, mix(.35, 1., diffuse.g));
diffuseColor.rgb *= ground;
`;

const GROUND_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
vec2 bump = vec2(reliefAt(vGround + vec3(.012, 0., 0.)), reliefAt(vGround + vec3(0., 0., .012))) - relief;
normal = normalize(normal - (viewMatrix * vec4(bump.x, 0., bump.y, 0.)).xyz * 2.4 * uRelief);
`;

function groundMaterial(context: PartContext, group: PartName): MeshStandardMaterial {
  const material = registered(context, group, createMaterial(FINISHES.land));
  return chainShaderPatch(material, 'el-nino-ground', (shader) => {
    Object.assign(shader.uniforms, context.fields.uniforms, {
      uForest: { value: new Color(LAND.forest) },
      uSand: { value: new Color(LAND.coastDesert) },
      uRidge: { value: new Color(LAND.ridge) },
      uSnow: { value: new Color(LAND.snow) },
      uFoam: { value: new Color(SEA.foam) },
      uOtherSea: { value: new Color(FINISHES.otherSea.color) },
      uTown: { value: new Vector2(TOWN.x, TOWN.z) },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${GROUND_VERTEX}`)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvGround = position;\nvUpward = normal;\nvDesert = aDesert;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${GROUND_FRAGMENT}`)
      .replace('#include <color_fragment>', GROUND_ALBEDO)
      .replace('#include <normal_fragment_maps>', GROUND_NORMAL);
  });
}

const ROCK_VERTEX = /* glsl */ `
attribute float aUnder;
varying vec3 vGround;
varying float vUnder;
`;

const ROCK_FRAGMENT = /* glsl */ `
${NOISE_GLSL}
${SEAM_GLSL}
uniform vec3 uRock;
varying vec3 vGround;
varying float vUnder;
vec3 strataColour() {
  float along = vGround.x + vGround.z * .83;
  float bend = noise2(vec2(along * .55, 2.)) * 1.5 + noise2(vec2(along * 1.7, 8.)) * .28;
  float level = vGround.y * 2.6 + bend;
  float band = noise2(vec2(level * 2.1, floor(level) * .37));
  float thin = noise2(vec2(level * 9.3, 5.));
  float grain = noise2(vec2(along, vGround.y) * 24.);
  vec3 colour = uRock * mix(.62, 1.42, band) * mix(.84, 1.12, thin) * mix(.88, 1.08, grain);
  colour = mix(colour, vec3(.36, .24, .15), smoothstep(.6, .8, band) * .35);
  float joint = abs(fract(level) - .5);
  colour *= mix(.62, 1., smoothstep(.5, .455, joint));
  float soil = 1. - smoothstep(.03, .07, vUnder + .02 * grain);
  colour = mix(colour, vec3(.09, .06, .04), soil * step(-.45, vGround.y));
  colour *= 1. - .3 * smoothstep(-.4, -3.4, vGround.y);
  return withSeam(colour, vGround.y, along);
}
`;

const ROCK_ALBEDO = /* glsl */ `
#include <color_fragment>
vec3 strata = strataColour();
strata = mix(vec3(dot(strata, vec3(.2126, .7152, .0722))), strata, mix(.35, 1., diffuse.g));
diffuseColor.rgb *= strata;
`;

function rockMaterial(context: PartContext): MeshStandardMaterial {
  const material = registered(context, STRUCTURE_GROUP, createMaterial(FINISHES.land));
  return chainShaderPatch(material, 'el-nino-rock', (shader) => {
    Object.assign(shader.uniforms, {
      uRock: { value: new Color(LAND.rock) },
      uRoom: { value: new Color(SEA.room) },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${ROCK_VERTEX}`)
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvGround = position;\nvUnder = aUnder;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${ROCK_FRAGMENT}`)
      .replace('#include <color_fragment>', ROCK_ALBEDO);
  });
}

export interface Land {
  readonly root: Group;
  readonly southAmerica: Group;
  readonly indonesia: Group;
  readonly piura: Group;
  readonly otherSea: Mesh;
}

export function* buildLand(context: PartContext): Steps<Land> {
  const coarseness = context.software ? 2 : 1;
  const root = namedGroup('land');
  const southAmerica = namedGroup('southAmerica', root);
  const indonesia = namedGroup('indonesia', root);
  const piura = namedGroup('piura', root);
  const ground = (group: PartName, geometry: BufferGeometry) =>
    meshOf(context, geometry, groundMaterial(context, group));
  piura.add(buildTown(context));
  southAmerica.add(ground('southAmerica', yield* eastGrid(coarseness)));
  yield;
  indonesia.add(ground('indonesia', yield* westGrid(coarseness)));
  yield;
  const otherSea = finishMesh(context, otherSeaGrid(), STRUCTURE_GROUP, FINISHES.otherSea);
  root.add(meshOf(context, wallStrips(), rockMaterial(context)), otherSea);
  return { root, southAmerica, indonesia, piura, otherSea };
}
