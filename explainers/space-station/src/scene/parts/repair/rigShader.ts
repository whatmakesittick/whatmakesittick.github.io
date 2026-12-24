import { MeshDepthMaterial } from 'three';
import type { IUniform, Material } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import { STRAND_STRIDE } from '../../geometry/repair/rig';
import type { Rig } from '../../geometry/repair/rig';
import { insertAfter } from '../shaderInserts';
import type { Insert } from '../shaderInserts';

const head = ({ size }: Rig): string => /* glsl */ `
attribute float rig;
uniform mat4 uBones[${size.bones}];
${size.limbs + size.curves > 0 ? `uniform vec4 uStrands[${(size.limbs + size.curves) * STRAND_STRIDE}];` : ''}
vec3 swing(vec3 v, vec3 from, vec3 to) {
vec3 h = from + to;
return v - h * (dot(v, h) / (1.0 + dot(from, to))) + to * (2.0 * dot(v, from));
}
${size.limbs > 0 ? LIMB : ''}
${size.curves > 0 ? CURVE : ''}
void applyRig(inout vec3 p, inout vec3 n) {
int part = int(rig + 0.5);
if (part < ${size.bones}) {
p = (uBones[part] * vec4(p, 1.0)).xyz;
n = mat3(uBones[part]) * n;
return;
}
int base = (part - ${size.bones}) * ${STRAND_STRIDE};
${size.limbs > 0 ? `if (part < ${size.bones + size.limbs}) { bendLimb(base, p, n); return; }` : ''}
${size.curves > 0 ? 'layCurve(base, p, n);' : ''}
}
`;

const LIMB = /* glsl */ `
const float WRIST = 0.035;
void bendLimb(int base, inout vec3 p, inout vec3 n) {
vec3 root = uStrands[base].xyz;
float bend = uStrands[base].w;
vec3 joint = uStrands[base + 1].xyz;
vec3 tip = uStrands[base + 2].xyz;
vec3 hinge = uStrands[base + 4].xyz;
vec3 a = joint - root;
float upper = length(a);
a /= upper;
vec3 b = tip - joint;
float lower = length(b);
b /= lower;
vec3 c = normalize(uStrands[base + 3].xyz - tip);
mat3 frame = mat3(hinge, a, cross(hinge, a));
vec3 v = frame * vec3(p.x, 0.0, p.z);
vec3 m = frame * n;
float s = clamp((p.y - upper + bend) / (2.0 * bend), 0.0, 1.0);
vec3 t = normalize(mix(a, b, s));
v = swing(v, a, t);
m = swing(m, a, t);
vec3 center = root + a * p.y;
if (s >= 1.0) center = joint + b * (p.y - upper);
else if (s > 0.0) center = joint + bend * (s * s * b - (1.0 - s) * (1.0 - s) * a);
float w = clamp((p.y - upper - lower + WRIST) / (2.0 * WRIST), 0.0, 1.0);
if (w > 0.0) {
t = normalize(mix(b, c, w));
v = swing(v, b, t);
m = swing(m, b, t);
center = w < 1.0 ? tip + WRIST * (w * w * c - (1.0 - w) * (1.0 - w) * b) : tip + c * (p.y - upper - lower);
}
p = center + v;
n = m;
}
`;

const CURVE = /* glsl */ `
void layCurve(int base, inout vec3 p, inout vec3 n) {
vec3 from = uStrands[base].xyz;
vec3 leave = uStrands[base + 1].xyz;
bool isHidden = dot(leave, leave) == 0.0;
if (isHidden) { p = from; return; }
vec3 to = uStrands[base + 2].xyz;
vec3 arrive = uStrands[base + 3].xyz;
vec3 side = uStrands[base + 4].xyz;
float s = clamp(p.y, 0.0, 1.0);
float r = 1.0 - s;
vec3 center = from * (1.0 + 2.0 * s) * r * r + leave * s * r * r + to * s * s * (3.0 - 2.0 * s) - arrive * s * s * r;
vec3 t = normalize((to - from) * 6.0 * s * r + leave * r * (1.0 - 3.0 * s) + arrive * s * (3.0 * s - 2.0));
vec3 a = normalize(leave);
vec3 middle = normalize((to - from) * 1.5 - (leave + arrive) * 0.25);
mat3 frame = mat3(side, a, cross(side, a));
vec3 v = frame * vec3(p.x, 0.0, p.z);
vec3 m = frame * n;
if (s < 0.5) {
v = swing(v, a, t);
m = swing(m, a, t);
} else {
v = swing(swing(v, a, middle), middle, t);
m = swing(swing(m, a, middle), middle, t);
}
p = center + v;
n = m;
}
`;

const NORMAL_BODY = 'vec3 rigged = position;\napplyRig(rigged, objectNormal);';
const DEPTH_BODY =
  'vec3 rigged = position;\nvec3 unused = vec3(0.0, 1.0, 0.0);\napplyRig(rigged, unused);\ntransformed = rigged;';

const FADE_BODY = /* glsl */ `
if (uFade < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uFade) discard;
`;

const keyOf = ({ size }: Rig): string => `rig-${size.bones}-${size.limbs}-${size.curves}`;

export function rigMaterial<M extends Material>(material: M, rig: Rig, isDepth = false): M {
  return chainShaderPatch(material, keyOf(rig), (shader) => {
    shader.uniforms.uBones = { value: rig.bones };
    shader.uniforms.uStrands = { value: rig.strands };
    const bodies: readonly Insert[] = isDepth
      ? [['#include <begin_vertex>', DEPTH_BODY]]
      : [
          ['#include <beginnormal_vertex>', NORMAL_BODY],
          ['#include <begin_vertex>', 'transformed = rigged;'],
        ];
    shader.vertexShader = insertAfter(
      shader.vertexShader,
      ['#include <common>', head(rig)],
      ...bodies,
    );
  });
}

export function fadeMaterial<M extends Material>(material: M, fade: IUniform<number>): M {
  return chainShaderPatch(material, 'fade', (shader) => {
    shader.uniforms.uFade = fade;
    shader.fragmentShader = insertAfter(
      shader.fragmentShader,
      ['#include <common>', 'uniform float uFade;'],
      ['#include <clipping_planes_fragment>', FADE_BODY],
    );
  });
}

export function rigShadow(rig: Rig, fade?: IUniform<number>): MeshDepthMaterial {
  const material = rigMaterial(new MeshDepthMaterial(), rig, true);
  return fade ? fadeMaterial(material, fade) : material;
}
