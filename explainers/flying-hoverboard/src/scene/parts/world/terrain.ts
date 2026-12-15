import { BufferAttribute, BufferGeometry, Color, Mesh, Vector3 } from 'three';
import type { DataTexture, MeshStandardMaterial, Texture } from 'three';
import { clamp, smoothstep } from '@core/math';
import type { MaterialLibrary } from '@core/scene/materials';
import type { Steps } from '@core/scene/pacing';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { riverCentreZ } from '../../../model/layout';
import { COLUMNS, ROWS, arcLengths, cliffRelief, gridIndex, profileHeight } from './grid';
import { LOOK, PALETTE } from './look';
import { fieldNoise } from './noise';
import { TERRAIN_TILE_M } from './paint/layouts';
import { band } from './paint/texel';
import { worldMaterial } from './shading';

type Weights = readonly [rock: number, foliage: number];

interface Stop {
  at: number;
  color: string;
  weights: Weights;
}

const ROCK: Weights = [1, 0];
const FOLIAGE: Weights = [0, 1];
const GROUND: Weights = [0, 0];

const STOPS: readonly Stop[] = [
  { at: -200, color: PALETTE.forest, weights: FOLIAGE },
  { at: -74, color: PALETTE.darkForest, weights: FOLIAGE },
  { at: -70.6, color: PALETTE.meadow, weights: [0.35, 0.45] },
  { at: -68, color: PALETTE.limestone, weights: ROCK },
  { at: -37, color: PALETTE.limestone, weights: ROCK },
  { at: -33.5, color: PALETTE.talus, weights: [0.7, 0] },
  { at: -31.5, color: PALETTE.wetRock, weights: ROCK },
  { at: -29, color: PALETTE.bed, weights: GROUND },
  { at: 29, color: PALETTE.bed, weights: GROUND },
  { at: 30.2, color: PALETTE.wetGravel, weights: GROUND },
  { at: 32.5, color: PALETTE.gravel, weights: GROUND },
  { at: 37.6, color: PALETTE.gravel, weights: GROUND },
  { at: 38.4, color: PALETTE.meadow, weights: [0.45, 0.3] },
  { at: 39.6, color: PALETTE.grass, weights: [0.25, 0.4] },
  { at: 40.5, color: PALETTE.grass, weights: GROUND },
  { at: 70, color: PALETTE.grass, weights: [0, 0.2] },
  { at: 74, color: PALETTE.forest, weights: FOLIAGE },
  { at: 200, color: PALETTE.forest, weights: FOLIAGE },
];

const VARIETY = {
  zones: { scale: [1 / 60, 1 / 45], share: 0.55 },
  ochre: { scale: [1 / 34, 1 / 26], from: 0.58, to: 0.74, share: 0.6 },
  streaks: { scale: [1 / 7, 1 / 110], from: 0.52, to: 0.72, share: 0.75 },
  ledges: { spacing: 17, sway: 0.35, from: 0.82, to: 0.93, gate: [0.42, 0.6], share: 0.85 },
  foot: { height: 4, share: 0.35 },
  forest: { scale: 1 / 80, share: 0.6 },
  meadow: { scale: 1 / 170, from: 0.6, to: 0.74, share: 0.7, thin: 0.6 },
  outcrop: { scale: 1 / 33, from: 0.68, to: 0.8, share: 0.7, above: 10 },
  shade: { scale: 1 / 20, gain: 0.24 },
  near: [180, 260],
} as const;
const CRAG = { scale: 0.11, reach: 0.5 } as const;
const EDGE = { at: -68.5, width: 3.5 } as const;
const RELIEF_SHADE = { gain: 0.16, range: [0.6, 1.35] } as const;
const ROWS_PER_STEP = 40;
const DETAIL = {
  base: 0.3,
  gain: 1.4,
  broadTile: 61,
  broadBase: 0.6,
  broadGain: 0.8,
  broadRelief: 1.6,
  relief: 1.4,
} as const;
const SEEDS = {
  zones: 3,
  ochre: 5,
  streaks: 7,
  ledges: 9,
  forest: 11,
  meadow: 13,
  outcrop: 17,
  shade: 19,
  crag: 23,
} as const;

const COLOURS = new Map(STOPS.map((stop) => [stop.color, new Color(stop.color)]));
const TINTS = {
  stain: new Color(PALETTE.stain),
  ochre: new Color(PALETTE.ochre),
  dark: new Color(PALETTE.darkForest),
  meadow: new Color(PALETTE.meadow),
  rock: new Color(PALETTE.rock),
  edge: new Color(LOOK.sky.band),
};

function stopAt(offset: number): readonly [Stop, Stop, number] {
  const next = STOPS.findIndex((stop) => stop.at >= offset);
  if (next <= 0) return [STOPS[Math.max(next, 0)], STOPS[Math.max(next, 0)], 0];
  const from = STOPS[next - 1];
  const to = STOPS[next];
  return [from, to, (offset - from.at) / (to.at - from.at)];
}

function baseSurface(offset: number, colour: Color): Weights {
  const clamped = Math.min(Math.max(offset, STOPS[0].at), STOPS[STOPS.length - 1].at);
  const [from, to, share] = stopAt(clamped);
  colour.copy(COLOURS.get(from.color)!).lerp(COLOURS.get(to.color)!, share);
  return [
    from.weights[0] + (to.weights[0] - from.weights[0]) * share,
    from.weights[1] + (to.weights[1] - from.weights[1]) * share,
  ];
}

function noiseAt(x: number, y: number, scale: readonly [number, number], seed: number): number {
  return fieldNoise(x * scale[0], y * scale[1], 3, seed);
}

function cliffColour(x: number, y: number, rock: number, colour: Color): number {
  const { zones, ochre, streaks, ledges, foot } = VARIETY;
  colour.lerp(TINTS.rock, rock * zones.share * noiseAt(x, y, zones.scale, SEEDS.zones));
  const rust = smoothstep(noiseAt(x, y, ochre.scale, SEEDS.ochre), ochre.from, ochre.to);
  colour.lerp(TINTS.ochre, rock * rust * ochre.share);
  const streak = smoothstep(noiseAt(x, y, streaks.scale, SEEDS.streaks), streaks.from, streaks.to);
  colour.lerp(TINTS.stain, rock * streak * streaks.share);
  colour.lerp(TINTS.stain, rock * foot.share * (1 - smoothstep(y, 0, foot.height)));
  const sway = ledges.sway * fieldNoise(x / ledges.spacing, 0, 2, SEEDS.ledges);
  const level = y / ledges.spacing + sway;
  const gate = smoothstep(
    fieldNoise(x / ledges.spacing, level, 2, SEEDS.ledges + 1),
    ...ledges.gate,
  );
  const ledge = smoothstep(level - Math.floor(level), ledges.from, ledges.to) * gate * rock;
  colour.lerp(TINTS.dark, ledge * ledges.share);
  return ledge * ledges.share;
}

function vary(x: number, y: number, z: number, weights: Weights, colour: Color): Weights {
  const [rock, foliage] = weights;
  const { forest, meadow, outcrop, shade, near } = VARIETY;
  const close = 1 - smoothstep(Math.abs(z - riverCentreZ(x)), ...near);
  const ledge = rock > 0 ? cliffColour(x, y, rock, colour) : 0;
  const dense = fieldNoise(x * forest.scale, z * forest.scale, 3, SEEDS.forest);
  const open =
    close *
    smoothstep(
      fieldNoise(x * meadow.scale, z * meadow.scale, 2, SEEDS.meadow),
      meadow.from,
      meadow.to,
    );
  colour
    .lerp(TINTS.dark, foliage * (close * dense + (1 - close) / 2) * forest.share)
    .lerp(TINTS.meadow, foliage * open * meadow.share);
  const crag =
    close *
    smoothstep(
      fieldNoise(x * outcrop.scale, z * outcrop.scale, 2, SEEDS.outcrop),
      outcrop.from,
      outcrop.to,
    );
  const bare = foliage * crag * (y > outcrop.above ? outcrop.share : 0);
  colour.lerp(TINTS.rock, bare);
  colour.multiplyScalar(
    (1 +
      close *
        shade.gain *
        (fieldNoise(x * shade.scale, (y + z) * shade.scale, 2, SEEDS.shade) - 0.5) *
        2) *
      LOOK.albedo,
  );
  return [
    Math.max(0, Math.min(1, rock + bare - ledge)),
    Math.min(1, foliage * (1 - open * meadow.thin) * (1 - bare) + ledge),
  ];
}

function craggy(normals: BufferAttribute, positions: BufferAttribute, surfaces: BufferAttribute) {
  const normal = new Vector3();
  for (let index = 0; index < normals.count; index += 1) {
    const rock = surfaces.getX(index);
    if (rock <= 0) continue;
    const x = positions.getX(index) * CRAG.scale;
    const y = positions.getY(index) * CRAG.scale;
    normal.fromBufferAttribute(normals, index);
    normal.x += (fieldNoise(x, y, 2, SEEDS.crag) - 0.5) * CRAG.reach * rock;
    normal.z += (fieldNoise(y, x, 2, SEEDS.crag + 1) - 0.5) * CRAG.reach * rock;
    normal.y += (fieldNoise(x + y, x, 2, SEEDS.crag + 2) - 0.5) * CRAG.reach * rock;
    normal.normalize();
    normals.setXYZ(index, normal.x, normal.y, normal.z);
  }
}

function* terrainGeometry(): Steps<BufferGeometry> {
  const columns = COLUMNS.length;
  const count = ROWS.length * columns;
  const positions = new Float32Array(count * 3);
  const colours = new Float32Array(count * 3);
  const surfaces = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const heights = COLUMNS.map(profileHeight);
  const arcs = arcLengths(COLUMNS);
  const colour = new Color();
  for (let row = 0; row < ROWS.length; row += 1) {
    const x = ROWS[row];
    const centre = riverCentreZ(x);
    COLUMNS.forEach((offset, column) => {
      const index = row * columns + column;
      const y = heights[column];
      const shift = cliffRelief(x, y, offset);
      const z = centre + offset + shift;
      const [rock, foliage] = vary(x, y, z, baseSurface(offset, colour), colour);
      colour.multiplyScalar(clamp(1 + RELIEF_SHADE.gain * shift, ...RELIEF_SHADE.range));
      colour.lerp(TINTS.edge, LOOK.edgeLight * band(offset, EDGE.at, EDGE.width));
      positions.set([x, y, z], index * 3);
      colours.set([colour.r, colour.g, colour.b], index * 3);
      surfaces.set([rock, foliage, Math.max(0, 1 - rock - foliage)], index * 3);
      uvs.set([x / TERRAIN_TILE_M, arcs[column] / TERRAIN_TILE_M], index * 2);
    });
    if (row % ROWS_PER_STEP === ROWS_PER_STEP - 1) yield;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  geometry.setAttribute('surface', new BufferAttribute(surfaces, 3));
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setIndex(gridIndex(ROWS.length, columns));
  geometry.computeVertexNormals();
  yield;
  craggy(
    geometry.getAttribute('normal') as BufferAttribute,
    geometry.getAttribute('position') as BufferAttribute,
    geometry.getAttribute('surface') as BufferAttribute,
  );
  return geometry;
}

const f = (value: number) => glslFloat(value, 4);

const SURFACE_VERTEX = /* glsl */ `
attribute vec3 surface;
varying vec3 vSurface;
`;

const SURFACE_FRAGMENT = /* glsl */ `
varying vec3 vSurface;
float terrainRelief = 0.0;
vec3 reliefNormal(vec3 position, vec3 normal, vec2 slope, float facing) {
  vec3 sigmaX = normalize(dFdx(position));
  vec3 sigmaY = normalize(dFdy(position));
  vec3 r1 = cross(sigmaY, normal);
  vec3 r2 = cross(normal, sigmaX);
  float det = dot(sigmaX, r1) * facing;
  return normalize(abs(det) * normal - sign(det) * (slope.x * r1 + slope.y * r2));
}
`;

const DETAIL_FRAGMENT = /* glsl */ `
vec4 detail = texture2D(map, vMapUv);
vec4 broad = texture2D(map, vec2(vMistWorld.x, vMistWorld.y + vMistWorld.z) * ${f(1 / DETAIL.broadTile)});
float grain = dot(detail.rgb, vSurface);
float coarse = dot(broad.rgb, vSurface);
terrainRelief = (detail.a + broad.a * ${f(DETAIL.broadRelief)}) * vSurface.x;
diffuseColor.rgb *= (${f(DETAIL.base)} + ${f(DETAIL.gain)} * grain) * (${f(DETAIL.broadBase)} + ${f(DETAIL.broadGain)} * coarse);
`;

const RELIEF_FRAGMENT = /* glsl */ `
normal = reliefNormal(-vViewPosition, normal, vec2(dFdx(terrainRelief), dFdy(terrainRelief)) * ${f(DETAIL.relief)}, faceDirection);
`;

export function terrainMaterial(
  materials: MaterialLibrary,
  detail: DataTexture,
  envMap: Texture,
  flatShading = false,
): MeshStandardMaterial {
  const material = worldMaterial(materials, 'gorge', {
    envMap,
    flatShading,
    color: '#ffffff',
    vertexColors: true,
    map: detail,
    roughness: 0.94,
    metalness: 0,
    envMapIntensity: 0.4,
  });
  return chainShaderPatch(material, 'world-terrain', (shader) => {
    shader.vertexShader =
      SURFACE_VERTEX +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSurface = surface;',
      );
    shader.fragmentShader =
      SURFACE_FRAGMENT +
      shader.fragmentShader
        .replace('#include <map_fragment>', DETAIL_FRAGMENT)
        .replace('#include <normal_fragment_maps>', RELIEF_FRAGMENT);
  });
}

export function* buildTerrain(material: MeshStandardMaterial): Steps<Mesh> {
  const geometry = yield* terrainGeometry();
  const mesh = new Mesh(geometry, material);
  mesh.name = 'terrain';
  return mesh;
}
