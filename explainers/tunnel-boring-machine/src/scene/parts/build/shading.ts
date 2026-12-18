import { Color, Matrix4 } from 'three';
import type { MeshStandardMaterial, Vector4 } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { SEGMENTS } from '../../../model/layout';
import { THEME } from '../../../theme';

export const STREAK_ROW = 0.05;
export const PIECE_COUNT = SEGMENTS.length + 1;

export interface Lamps {
  readonly value: Vector4[];
}
export type LampLook = readonly [gain: number, wrap: number, shine: number, spec: number];
export interface StreakUniforms {
  readonly uS: { value: number };
  readonly uP: { value: number };
}
export type Pool = readonly [uniforms: StreakUniforms, period: number, glow: number, spot?: string];

export interface Lit {
  lamps?: Lamps;
  look?: LampLook;
  gloss?: string;
  pool?: Pool;
  pieces?: { value: Matrix4[] };
}

const TINT = { value: new Color(THEME.lampWarm) };
const f = (value: number) => value.toFixed(3);

export const pieceMatrices = () => ({
  value: Array.from({ length: PIECE_COUNT }, () => new Matrix4()),
});

export function lit(
  material: MeshStandardMaterial,
  key: string,
  { lamps, look = [1, 0, 1, 0], gloss = '1.', pool, pieces }: Lit,
): MeshStandardMaterial {
  const code: Record<string, string> = {};
  const add = (chunk: string, text: string) =>
    (code[chunk] = `${code[chunk] ?? `#include <${chunk.slice(2)}>`}\n${text}`);
  const uniforms: Record<string, unknown> = { uT: TINT };
  if (pieces) {
    uniforms.uM = pieces;
    add('v:common', `attribute float piece;uniform mat4 uM[${PIECE_COUNT}];`);
    add('v:beginnormal_vertex', 'mat4 pM=uM[int(piece+.5)];objectNormal=mat3(pM)*objectNormal;');
    add('v:begin_vertex', 'transformed=(pM*vec4(transformed,1.)).xyz;');
  }
  if (pool) {
    const [streak, period, glow, spot = '1.'] = pool;
    Object.assign(uniforms, streak);
    const varying = 'varying float vPZ;varying float vPA;';
    add('v:common', varying);
    add('f:common', `${varying}uniform float uS;uniform float uP;`);
    add(
      'v:begin_vertex',
      `vec4 pA=vec4(transformed,1.);vPA=atan(-objectNormal.y,-objectNormal.x);
#ifdef USE_INSTANCING
pA=instanceMatrix*pA;
#endif
vPZ=(modelMatrix*pA).z;`,
    );
    add(
      'f:map_fragment',
      `diffuseColor.rgb=mix(diffuseColor.rgb,diffuse*texture2D(map,vec2(vMapUv.x,${STREAK_ROW})).rgb,uS);`,
    );
    add(
      'f:emissivemap_fragment',
      `totalEmissiveRadiance+=vec3(1.,.72,.42)*diffuseColor.rgb*${f(glow)}*pow(.5+.5*cos(6.2831853*(vPZ-uP)/${f(period)}),6.)*${spot}*(1.-.6*uS);`,
    );
  }
  if (lamps) {
    const n = lamps.value.length;
    const [gain, wrap, shine, spec] = look;
    uniforms.uL = lamps;
    const head = `uniform vec4 uL[${n}];varying vec3 vL[${n}];`;
    add('v:common', head);
    add('f:common', `${head}uniform vec3 uT;`);
    add(
      'v:project_vertex',
      `for(int i=0;i<${n};i++)vL[i]=(modelViewMatrix*vec4(uL[i].xyz,1.)).xyz;`,
    );
    add(
      'f:emissivemap_fragment',
      `for(int i=0;i<${n};i++){vec3 t=vL[i]+vViewPosition;float d=length(t);t/=d;
totalEmissiveRadiance+=uT/(1.+d*d/(uL[i].w*uL[i].w))*(diffuseColor.rgb*clamp((dot(normal,t)+${f(wrap)})/${f(1 + wrap)},0.,1.)*${f(gain)}+pow(max(dot(normal,normalize(t+normalize(vViewPosition))),0.),${f(shine)})*${f(spec)}*(${gloss}));}`,
    );
  }
  return chainShaderPatch(material, `build-${key}`, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    Object.entries(code).forEach(([chunk, text]) => {
      const stage = chunk[0] === 'v' ? 'vertexShader' : 'fragmentShader';
      shader[stage] = shader[stage].replace(`#include <${chunk.slice(2)}>`, text);
    });
  });
}
