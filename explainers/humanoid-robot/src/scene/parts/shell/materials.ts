import { MeshPhysicalMaterial, MeshStandardMaterial } from 'three';
import type { IUniform, Material } from 'three';
import { STRUCTURE_GROUP } from '@core/scene/materials';
import type { MaterialFinish } from '@core/scene/materials';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { materialOf, owned } from '../context';
import { INNER_ATTRIBUTE } from './loft';
import type { MaterialGroup, PartContext } from '../context';

export const SHELL_FINISH = {
  white: {
    color: '#e6e1da',
    roughness: 0.3,
    metalness: 0,
    clearcoat: 0.75,
    clearcoatRoughness: 0.1,
  },
  black: {
    color: '#111215',
    roughness: 0.52,
    metalness: 0.05,
    clearcoat: 0.18,
    clearcoatRoughness: 0.42,
  },
  helmet: {
    color: '#0b0c0e',
    roughness: 0.34,
    metalness: 0.05,
    clearcoat: 0.9,
    clearcoatRoughness: 0.18,
  },
  visor: {
    color: '#020304',
    roughness: 0.05,
    metalness: 0.2,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
  },
} as const;

export const FINISH = {
  neck: { color: '#1b1c1f', roughness: 0.55, metalness: 0.25 },
  metal: { color: '#a3a7ac', roughness: 0.32, metalness: 0.9 },
  shoe: { color: '#18191b', roughness: 0.72, metalness: 0.05 },
  sole: { color: '#0e0e0f', roughness: 0.92, metalness: 0 },
  strip: {
    color: '#0a0c0e',
    roughness: 0.2,
    metalness: 0,
    emissive: '#3fe6ff',
    emissiveIntensity: 2.4,
  },
} as const satisfies Record<string, MaterialFinish>;

const NEAR = { inside: 0.12, outside: 0.28 } as const;
const GHOST = { alpha: 0.05, rimAlpha: 0.42, base: 0.22, rim: 1.5, power: 2.4 } as const;
const GHOST_TINT = '0.78, 0.86, 0.95';
const FULL_SHELL = 0.995;
const INNER_FADE = { from: 0.45, to: 0.95 } as const;

const DITHER = /* glsl */ `
float shellDither(vec2 pixel) {
  return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
}
`;

const NEAR_DISCARD = /* glsl */ `
float nearCut = 1.0 - smoothstep(${NEAR.inside.toFixed(3)}, ${NEAR.outside.toFixed(3)}, length(vViewPosition));
if (shellDither(gl_FragCoord.xy) < nearCut) discard;
`;

const GHOST_BLEND = /* glsl */ `
float shellRim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), ${GHOST.power.toFixed(2)});
vec3 shellGhost = vec3(${GHOST_TINT}) * (${GHOST.base.toFixed(2)} + ${GHOST.rim.toFixed(2)} * shellRim);
float shellGhostAlpha = ${GHOST.alpha.toFixed(2)} + ${GHOST.rimAlpha.toFixed(2)} * shellRim;
float shellInnerSeen = mix(1.0, smoothstep(${INNER_FADE.from.toFixed(2)}, ${INNER_FADE.to.toFixed(2)}, uShellShare), vShellInner);
gl_FragColor = vec4(
  mix(shellGhost, gl_FragColor.rgb, uShellShare),
  mix(shellGhostAlpha, gl_FragColor.a, uShellShare) * shellInnerSeen
);
`;

function inject(source: string, anchor: string, addition: string): string {
  return source.replace(anchor, `${anchor}\n${addition}`);
}

export function dissolveNear<M extends Material>(material: M): M {
  return chainShaderPatch(material, 'shell-near', (shader) => {
    shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', DITHER);
    shader.fragmentShader = inject(
      shader.fragmentShader,
      '#include <clipping_planes_fragment>',
      NEAR_DISCARD,
    );
  });
}

export class ShellFade {
  readonly share: IUniform<number> = { value: 1 };
  private readonly materials: Material[] = [];

  add<M extends Material>(material: M): M {
    material.transparent = true;
    this.materials.push(material);
    chainShaderPatch(material, 'shell-fade', (shader) => {
      shader.uniforms.uShellShare = this.share;
      shader.vertexShader = inject(
        shader.vertexShader,
        '#include <common>',
        `attribute float ${INNER_ATTRIBUTE};\nvarying float vShellInner;`,
      );
      shader.vertexShader = inject(
        shader.vertexShader,
        '#include <begin_vertex>',
        `vShellInner = ${INNER_ATTRIBUTE};`,
      );
      shader.fragmentShader = inject(
        shader.fragmentShader,
        '#include <common>',
        'uniform float uShellShare;\nvarying float vShellInner;',
      );
      shader.fragmentShader = inject(
        shader.fragmentShader,
        '#include <opaque_fragment>',
        GHOST_BLEND,
      );
    });
    return dissolveNear(material);
  }

  set(share: number): void {
    this.share.value = share;
    const solid = share >= FULL_SHELL;
    for (const material of this.materials) material.depthWrite = solid;
  }
}

export function physical(
  context: PartContext,
  group: MaterialGroup,
  finish: (typeof SHELL_FINISH)[keyof typeof SHELL_FINISH],
): MeshPhysicalMaterial {
  return owned(context, group, new MeshPhysicalMaterial({ ...finish }));
}

export function standard(
  context: PartContext,
  group: MaterialGroup,
  finish: MaterialFinish,
): MeshStandardMaterial {
  return dissolveNear(materialOf(context, group, finish));
}

export interface ShellMaterials {
  readonly fade: ShellFade;
  readonly chestWhite: MeshPhysicalMaterial;
  readonly chestBlack: MeshPhysicalMaterial;
  readonly white: MeshPhysicalMaterial;
  readonly black: MeshPhysicalMaterial;
  readonly helmet: MeshPhysicalMaterial;
  readonly visor: MeshPhysicalMaterial;
  readonly neck: MeshStandardMaterial;
  readonly neckMetal: MeshStandardMaterial;
  readonly shoe: MeshStandardMaterial;
  readonly sole: MeshStandardMaterial;
  readonly toeShoe: MeshStandardMaterial;
  readonly toeSole: MeshStandardMaterial;
  readonly hinge: MeshStandardMaterial;
}

export function shellMaterials(context: PartContext): ShellMaterials {
  const fade = new ShellFade();
  return {
    fade,
    chestWhite: fade.add(physical(context, 'chest', SHELL_FINISH.white)),
    chestBlack: fade.add(physical(context, 'chest', SHELL_FINISH.black)),
    white: fade.add(physical(context, STRUCTURE_GROUP, SHELL_FINISH.white)),
    black: fade.add(physical(context, STRUCTURE_GROUP, SHELL_FINISH.black)),
    helmet: dissolveNear(physical(context, 'head', SHELL_FINISH.helmet)),
    visor: dissolveNear(physical(context, 'head', SHELL_FINISH.visor)),
    neck: standard(context, 'neck', FINISH.neck),
    neckMetal: standard(context, 'neck', FINISH.metal),
    shoe: standard(context, 'foot', FINISH.shoe),
    sole: standard(context, 'foot', FINISH.sole),
    toeShoe: standard(context, 'toe', FINISH.shoe),
    toeSole: standard(context, 'toe', FINISH.sole),
    hinge: standard(context, 'foot', FINISH.metal),
  };
}

export class StripLight {
  readonly level: IUniform<number> = { value: 1 };
  readonly material: MeshStandardMaterial;

  constructor(context: PartContext) {
    const material = owned(context, 'lightStrip', new MeshStandardMaterial({ ...FINISH.strip }));
    this.material = chainShaderPatch(material, 'strip-light', (shader) => {
      shader.uniforms.uStripLight = this.level;
      shader.fragmentShader = inject(
        shader.fragmentShader,
        '#include <common>',
        'uniform float uStripLight;',
      );
      shader.fragmentShader = inject(
        shader.fragmentShader,
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance *= uStripLight;',
      );
    });
    dissolveNear(this.material);
  }
}
