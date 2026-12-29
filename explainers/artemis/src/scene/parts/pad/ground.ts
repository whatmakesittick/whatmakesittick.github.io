import type { BufferGeometry } from 'three';
import { smoothstep } from '@core/math';
import { LAUNCHER } from '../../../model/scale';
import { MOUND } from '../../constants';
import { geometryOf } from '../../geometry/solids';
import { NOISE_GLSL, SITE_GLSL } from '../../shaders/earth';
import type { SkinLook } from '../../shaders/skin';

const { trench } = LAUNCHER;

export function moundAt(x: number, z: number): number {
  const { halfX, halfZ, slope, corner, height } = MOUND;
  const outX = Math.max(0, Math.abs(x) - (halfX - corner));
  const outZ = Math.max(0, Math.abs(z) - (halfZ - corner));
  const out = Math.hypot(outX, outZ) - corner;
  return -height * smoothstep(out, 0, slope);
}

function linesOf(half: number, inner: number, reach: number, count: number): readonly number[] {
  const outside = Array.from(
    { length: count },
    (_, index) => half + ((reach - half) * (index + 1)) / count,
  );
  const inside = [half, inner];
  const positive = [...inside.toReversed(), ...outside];
  return [...positive.toReversed().map((value) => -value), ...positive];
}

export function moundGeometry(): BufferGeometry {
  const across = linesOf(trench.width / 2, trench.width / 6, MOUND.reach, 34);
  const along = linesOf(trench.length / 2, trench.length / 5, MOUND.reach, 24);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const step = 0.5;
  along.forEach((z) =>
    across.forEach((x) => {
      positions.push(x, moundAt(x, z), z);
      const dx = moundAt(x + step, z) - moundAt(x - step, z);
      const dz = moundAt(x, z + step) - moundAt(x, z - step);
      const length = Math.hypot(dx, 2 * step, dz);
      normals.push(-dx / length, (2 * step) / length, -dz / length);
      uvs.push(x, z);
    }),
  );
  const wide = across.length;
  for (let row = 1; row < along.length; row += 1)
    for (let column = 1; column < wide; column += 1) {
      const x = (across[column] + across[column - 1]) / 2;
      const z = (along[row] + along[row - 1]) / 2;
      if (Math.abs(x) < trench.width / 2 && Math.abs(z) < trench.length / 2) continue;
      const [a, b] = [(row - 1) * wide + column - 1, (row - 1) * wide + column];
      const [c, d] = [row * wide + column - 1, row * wide + column];
      index.push(a, c, b, b, c, d);
    }
  return geometryOf(positions, normals, uvs, index);
}

export const GROUND_LOOK: SkinLook = {
  key: 'ground',
  head: `${NOISE_GLSL.replace(/uniform[^;]+;/, '')}\n${SITE_GLSL}`,
  tone: /* glsl */ `
  vec2 m = vPlace.xz;
  float unit = length(fwidth(vPlace)) * .7;
  Land site = landAt(m, unit);
  float apron = smoothstep(-2.2, -.4, vPlace.y + (siteNoise(m, 60., unit).r - .5) * 1.5);
  vec4 stain = siteNoise(m, 47., unit);
  vec4 fineStain = siteNoise(m, 9., unit);
  vec4 broad = siteNoise(m + 31., 160., unit);
  vec3 slab = mix(vec3(.44, .41, .36), vec3(.55, .52, .47), stain.r);
  slab *= .8 + .28 * fineStain.r + .24 * (broad.g - .5);
  vec2 joint = abs(fract(m / 7.6) - .5) * 7.6;
  float seam = max(lineAt(joint.x - 3.8, .05, unit), lineAt(joint.y - 3.8, .05, unit));
  slab *= 1. - .4 * seam;
  float scorch = exp(-pow(max(abs(m.x) - 9., 0.) / 9., 2.)) * smoothstep(80., 20., abs(m.y));
  slab *= 1. - .42 * scorch * (.6 + .6 * stain.b);
  float marking = lineAt(abs(m.x) - 31., .22, unit) * step(abs(m.y), 60.);
  slab = mix(slab, vec3(.62, .5, .16), marking * .7);
  vec3 bank = mix(site.tone, vec3(.17, .155, .085), .6 * smoothstep(-9., -1., vPlace.y) * (1. - apron));
  diffuseColor.rgb = mix(bank * 1.1, slab, apron);
  diffuseColor.a *= 1. - smoothstep(${(MOUND.reach - 34).toFixed(1)}, ${(MOUND.reach - 4).toFixed(1)}, max(abs(m.x), abs(m.y)));
  `,
  normal: /* glsl */ `
  {
    float lift = site.bump * .9 * (1. - apron) + fineStain.r * .05 * apron;
    normal = bumped(normal, -vViewPosition, vec3(dFdx(lift), dFdy(lift), 0.));
  }
  `,
};
