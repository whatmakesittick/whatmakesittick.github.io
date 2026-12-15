import { Color } from 'three';
import type { Material, WebGLProgramParametersWithUniforms } from 'three';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { KIT } from '../finishes';

export const JACKET_PAINT = 'jacketPaint';
const DIGITS = 4;
const SHADE = { band: 0.9, seam: 0.62, stitch: 0.7, stitchM: 0.003 } as const;

function vec3(hex: string): string {
  const { r, g, b } = new Color(hex);
  return `vec3(${[r, g, b].map((value) => glslFloat(value, DIGITS)).join(', ')})`;
}

const VERTEX_HEAD = `attribute vec4 ${JACKET_PAINT};\nvarying vec4 vJacketPaint;`;
const VERTEX_BODY = `vJacketPaint = ${JACKET_PAINT};`;
const FRAGMENT_HEAD = /* glsl */ `
varying vec4 vJacketPaint;
float jacketCover(float gap) {
  return clamp(gap / max(fwidth(gap), 1e-5) + 0.5, 0.0, 1.0);
}
`;
const FRAGMENT_PAINT = /* glsl */ `
float band = jacketCover(vJacketPaint.y);
float stitch = band * (1.0 - jacketCover(vJacketPaint.y - ${glslFloat(SHADE.stitchM, DIGITS)}));
float seam = max(jacketCover(vJacketPaint.z), jacketCover(vJacketPaint.w));
diffuseColor.rgb *= mix(1.0, ${glslFloat(SHADE.band, DIGITS)}, band);
diffuseColor.rgb *= 1.0 - ${glslFloat(1 - SHADE.stitch, DIGITS)} * stitch;
diffuseColor.rgb *= mix(1.0, ${glslFloat(SHADE.seam, DIGITS)}, seam);
diffuseColor.rgb = mix(diffuseColor.rgb, ${vec3(KIT.zip)}, jacketCover(vJacketPaint.x));
diffuseColor.rgb = gl_FrontFacing ? diffuseColor.rgb : ${vec3(KIT.liner)};
`;

function inject(source: string, anchor: string, addition: string): string {
  if (!source.includes(anchor)) throw new Error(`Shader anchor missing: ${anchor}`);
  return source.replace(anchor, `${anchor}\n${addition}`);
}

function patch(shader: WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = inject(shader.vertexShader, '#include <common>', VERTEX_HEAD);
  shader.vertexShader = inject(shader.vertexShader, '#include <begin_vertex>', VERTEX_BODY);
  shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', FRAGMENT_HEAD);
  shader.fragmentShader = inject(
    shader.fragmentShader,
    '#include <color_fragment>',
    FRAGMENT_PAINT,
  );
}

export function applyJacketPaint<M extends Material>(material: M): M {
  return chainShaderPatch(material, 'jacketPaint', patch);
}
