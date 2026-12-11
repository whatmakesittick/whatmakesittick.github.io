import type { Material, WebGLProgramParametersWithUniforms } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { inject } from './shaderChunks';

export type Surface = 'brushed' | 'glass';

const BRUSH = { linesPerM: 2600, wobble: 1.7, fade: 0.6, roughness: 0.5, tone: 0.08 } as const;
const GLASS_EDGE = { power: 3, opacity: 0.8, glow: 0.45 } as const;

const surfaces = new WeakMap<MaterialFinish, Surface>();

const BRUSH_VERTEX_HEAD = /* glsl */ `
varying vec3 vBrush;
`;

const BRUSH_VERTEX_BODY = /* glsl */ `
vBrush = (modelMatrix * vec4(transformed, 1.0)).xyz;
`;

const BRUSH_FRAGMENT_HEAD = /* glsl */ `
varying vec3 vBrush;
`;

const BRUSH_FRAGMENT = /* glsl */ `
float brushLine = vBrush.y * ${BRUSH.linesPerM.toFixed(1)} + sin(vBrush.x * 37.0 + vBrush.z * 23.0) * ${BRUSH.wobble.toFixed(2)};
float brushFade = clamp(1.0 - fwidth(brushLine) * ${BRUSH.fade.toFixed(2)}, 0.0, 1.0);
float brushStreak = mix(0.5, fract(sin(floor(brushLine) * 91.345) * 47453.21), brushFade);
roughnessFactor = clamp(roughnessFactor * (1.0 + ${BRUSH.roughness.toFixed(2)} * (brushStreak - 0.5)), 0.04, 1.0);
diffuseColor.rgb *= 1.0 + ${BRUSH.tone.toFixed(2)} * (brushStreak - 0.5);
`;

const GLASS_FRAGMENT = /* glsl */ `
float glassEdge = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), ${GLASS_EDGE.power.toFixed(1)});
diffuseColor.a = mix(diffuseColor.a, ${GLASS_EDGE.opacity.toFixed(2)}, glassEdge);
outgoingLight += ${GLASS_EDGE.glow.toFixed(2)} * glassEdge;
`;

function brush(shader: WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = inject(shader.vertexShader, '#include <common>', BRUSH_VERTEX_HEAD);
  shader.vertexShader = inject(shader.vertexShader, '#include <project_vertex>', BRUSH_VERTEX_BODY);
  shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', BRUSH_FRAGMENT_HEAD);
  shader.fragmentShader = inject(
    shader.fragmentShader,
    '#include <roughnessmap_fragment>',
    BRUSH_FRAGMENT,
  );
}

function glaze(shader: WebGLProgramParametersWithUniforms): void {
  shader.fragmentShader = inject(
    shader.fragmentShader,
    '#include <opaque_fragment>',
    GLASS_FRAGMENT,
    true,
  );
}

const PATCHES = { brushed: brush, glass: glaze } as const;

export function withSurface<F extends MaterialFinish>(finish: F, surface: Surface): F {
  surfaces.set(finish, surface);
  return finish;
}

export function applySurface<M extends Material>(material: M, finish: MaterialFinish): M {
  const surface = surfaces.get(finish);
  if (!surface) return material;
  return chainShaderPatch(material, `coffee-${surface}`, PATCHES[surface]);
}
