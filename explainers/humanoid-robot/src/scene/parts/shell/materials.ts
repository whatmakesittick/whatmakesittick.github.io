import { AdditiveBlending, MeshPhysicalMaterial, MeshStandardMaterial } from 'three';
import type { IUniform, Material, MeshPhysicalMaterialParameters } from 'three';
import { STRUCTURE_GROUP } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import type { Scheme } from '@core/theme';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { materialOf } from '../context';
import { STRIP_EDGE } from './head';
import { INNER_ATTRIBUTE } from './loft';
import type { MaterialGroup, PartContext } from '../context';

export interface ShellFade {
  add<M extends Material>(material: M): M;
  set(share: number): void;
}

export interface StripLight {
  readonly level: IUniform<number>;
  readonly material: MeshStandardMaterial;
}

const FULL_SHELL = 0.995;
const WHITE_LIFT = { dark: 5, light: 1.4 } as const;

const NEAR_DISCARD = /* glsl */ `
float shellDither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
if (shellDither < 1.0 - smoothstep(0.12, 0.28, length(vViewPosition))) discard;
`;

const STRIP_GLOW = /* glsl */ `
totalEmissiveRadiance *= uStripLight * (1.0 - smoothstep(0.07, 0.14, vStripEdge) + 0.5 * pow(1.0 - vStripEdge, 3.0));
`;

const GHOST_BLEND = /* glsl */ `
float shellRim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.4);
gl_FragColor = vec4(
  mix(vec3(0.78, 0.86, 0.95) * (0.22 + 1.5 * shellRim), gl_FragColor.rgb, uShellShare),
  mix(0.05 + 0.42 * shellRim, gl_FragColor.a, uShellShare) *
    mix(1.0, smoothstep(0.45, 0.95, uShellShare), vShellInner)
);
`;

const coat = (
  color: string,
  roughness: number,
  metalness: number,
  clearcoat: number,
  clearcoatRoughness: number,
): MeshPhysicalMaterialParameters => ({
  color,
  roughness,
  metalness,
  clearcoat,
  clearcoatRoughness,
});

const WHITE = coat('#e6e1da', 0.3, 0, 0.75, 0.1);
const BLACK = coat('#111215', 0.52, 0.05, 0.18, 0.42);
const METAL = { color: '#a3a7ac', roughness: 0.32, metalness: 0.9 };
const SHOE = { color: '#18191b', roughness: 0.72, metalness: 0.05 };
const SOLE = { color: '#0e0e0f', roughness: 0.92, metalness: 0 };

type Edits = readonly (readonly [anchor: string, code: string])[];

function inject(source: string, edits: Edits): string {
  return edits.reduce((text, [anchor, code]) => text.replace(anchor, `${anchor}\n${code}`), source);
}

function patched<M extends Material>(
  material: M,
  key: string,
  uniforms: Record<string, IUniform>,
  fragment: Edits,
  vertex: Edits = [],
): M {
  return chainShaderPatch(material, key, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = inject(shader.vertexShader, vertex);
    shader.fragmentShader = inject(shader.fragmentShader, fragment);
  });
}

function dissolveNear<M extends Material>(material: M): M {
  return patched(material, 'shell-near', {}, [
    ['#include <clipping_planes_fragment>', NEAR_DISCARD],
  ]);
}

export function lifted<M extends Material>(material: M, scheme: Scheme): M {
  const lift = WHITE_LIFT[scheme];
  return patched(material, `shell-lift${lift}`, {}, [
    ['#include <lights_fragment_maps>', `iblIrradiance *= ${lift.toFixed(2)};`],
  ]);
}

function shellFade(): ShellFade {
  const share = { value: 1 };
  const materials: Material[] = [];
  return {
    add(material) {
      material.transparent = true;
      materials.push(material);
      return dissolveNear(
        patched(
          material,
          'shell-fade',
          { uShellShare: share },
          [
            ['#include <common>', 'uniform float uShellShare;\nvarying float vShellInner;'],
            ['#include <opaque_fragment>', GHOST_BLEND],
          ],
          [
            [
              '#include <common>',
              `attribute float ${INNER_ATTRIBUTE};\nvarying float vShellInner;`,
            ],
            ['#include <begin_vertex>', `vShellInner = ${INNER_ATTRIBUTE};`],
          ],
        ),
      );
    },
    set(value) {
      share.value = value;
      for (const material of materials) material.depthWrite = value >= FULL_SHELL;
    },
  };
}

export function shellMaterials(context: PartContext) {
  const fade = shellFade();
  const physical = (group: MaterialGroup, finish: MeshPhysicalMaterialParameters) =>
    registered(context, group, new MeshPhysicalMaterial({ ...finish }));
  const white = (group: MaterialGroup) => fade.add(lifted(physical(group, WHITE), context.scheme));
  const standard = (group: MaterialGroup, finish: typeof METAL) =>
    dissolveNear(materialOf(context, group, finish));
  return {
    fade,
    chestWhite: white('chest'),
    chestBlack: fade.add(physical('chest', BLACK)),
    white: white(STRUCTURE_GROUP),
    black: fade.add(physical(STRUCTURE_GROUP, BLACK)),
    helmet: dissolveNear(physical('head', coat('#0b0c0e', 0.34, 0.05, 0.9, 0.18))),
    visor: dissolveNear(physical('head', coat('#020304', 0.05, 0.2, 1, 0.03))),
    neck: standard('neck', { color: '#1b1c1f', roughness: 0.55, metalness: 0.25 }),
    neckMetal: standard('neck', METAL),
    shoe: standard('foot', SHOE),
    sole: standard('foot', SOLE),
    toeShoe: standard('toe', SHOE),
    toeSole: standard('toe', SOLE),
    hinge: standard('foot', METAL),
  };
}

export type ShellMaterials = ReturnType<typeof shellMaterials>;

export function stripLight(context: PartContext): StripLight {
  const level = { value: 1 };
  const material = new MeshStandardMaterial({
    color: 0,
    emissive: '#3fe6ff',
    emissiveIntensity: 4,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  registered(context, 'lightStrip', material);
  const edge = 'varying float vStripEdge;';
  patched(
    material,
    'strip-light',
    { uStripLight: level },
    [
      ['#include <common>', `uniform float uStripLight;\n${edge}`],
      ['#include <emissivemap_fragment>', STRIP_GLOW],
      ['#include <opaque_fragment>', 'gl_FragColor = vec4(totalEmissiveRadiance, 1.0);'],
    ],
    [
      ['#include <common>', `attribute float ${STRIP_EDGE};\n${edge}`],
      ['#include <begin_vertex>', `vStripEdge = ${STRIP_EDGE};`],
    ],
  );
  return { level, material: dissolveNear(material) };
}
