import { Matrix4 } from 'three';
import type { IUniform, Material } from 'three';
import { chainShaderPatch, glslFloat } from '@core/scene/shaderPatch';
import { insertBefore } from '../shaderInserts';
import { PUMP } from './dimensions';

export interface VisorView {
  readonly uSceneToModules: IUniform<readonly [Matrix4, Matrix4]>;
}

export const visorView = (): VisorView => ({
  uSceneToModules: { value: [new Matrix4(), new Matrix4()] },
});

const DIGITS = 4;
const f = (value: number): string => glslFloat(value, DIGITS);
const HALF = [PUMP.length / 2, PUMP.height / 2, PUMP.width / 2].map(f).join(', ');

const VISOR_HEAD = /* glsl */ `
uniform mat4 uSceneToModules[2];
float boxAhead(vec3 from, vec3 way, vec3 low, vec3 high, out vec3 face) {
vec3 a = (low - from) / way;
vec3 b = (high - from) / way;
vec3 near = min(a, b);
vec3 far = max(a, b);
float enter = max(near.x, max(near.y, near.z));
face = -sign(way) * step(vec3(enter), near);
return enter < min(far.x, min(far.y, far.z)) && enter > 0.0 ? enter : 1e5;
}
vec3 litOutside(vec3 n) { return uSunlight / PI * max(0.0, dot(n, uSun)) + earthOn(n) / PI + 0.02; }
vec3 trussSeen(vec3 p, vec3 n) {
float rail = step(1.08, abs(p.y));
float post = step(0.86, abs(fract(p.z / 2.4) * 2.0 - 1.0));
float brace = step(abs(abs(fract(p.z / 2.4) - 0.5) * 2.0 - p.y / 2.2 - 0.5), 0.06);
float crate = step(0.3, fract(p.z * 0.83)) * step(0.55, sin(floor(p.z * 0.83) * 5.3) * 0.5 + 0.5) * step(abs(p.y - 0.2), 0.6);
return mix(vec3(0.03), vec3(0.62, 0.62, 0.6), max(max(rail, post), max(brace * 0.8, crate))) * litOutside(n);
}
`;

const VISOR_BODY = /* glsl */ `
vec3 seen = earthAt(mirrored, 0.02) * 1.15;
vec3 face;
float nearest = boxAhead(vSpace, mirrored, vec3(-1.3, -1.33, -21.0), vec3(1.15, 1.33, -1.0), face);
if (nearest < 1e4) seen = trussSeen(vSpace + mirrored * nearest, face);
for (int i = 0; i < 2; i++) {
vec3 from = (uSceneToModules[i] * vec4(vSpace, 1.0)).xyz;
vec3 way = mat3(uSceneToModules[i]) * mirrored;
vec3 half3 = vec3(${HALF});
vec3 middle = vec3(0.0, half3.y, 0.0);
float ahead = boxAhead(from, way, middle - half3, middle + half3, face);
if (ahead < nearest) {
nearest = ahead;
vec3 local = from + way * ahead;
float seam = 0.86 + 0.14 * step(0.02, abs(abs(local.x) - 0.5));
seen = vec3(0.8, 0.77, 0.68) * seam * litOutside(face * mat3(uSceneToModules[i]));
}
}
float grazing = 1.0 - max(0.0, dot(normal, geometryViewDir));
vec3 film = mix(vec3(0.86, 0.6, 0.27), vec3(0.95, 0.88, 0.78), grazing * grazing * grazing);
outgoingLight = seen * sunHere * film * 0.62 + reflectedLight.directSpecular + film * 0.012;
`;

export function visorMaterial<M extends Material>(material: M, view: VisorView): M {
  return chainShaderPatch(material, 'visor', (shader) => {
    Object.assign(shader.uniforms, view);
    shader.fragmentShader = insertBefore(
      shader.fragmentShader,
      ['void main() {', VISOR_HEAD],
      ['#include <opaque_fragment>', VISOR_BODY],
    );
  });
}
