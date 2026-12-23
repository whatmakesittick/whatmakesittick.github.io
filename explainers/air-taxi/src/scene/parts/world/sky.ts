import { BackSide, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { registered } from '@core/scene/meshes';
import { WORLD_GROUP } from '../context';
import type { PartContext } from '../context';
import { ATMOSPHERE, FINISH } from './atmosphere';
import type { Uniforms } from './atmosphere';

const DOME = { radius: 1, width: 32, height: 16, order: -1000 } as const;

const VERTEX = /* glsl */ `
varying vec3 vDirection;
void main() {
vDirection = position;
gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
}
`;

const FRAGMENT = /* glsl */ `
${ATMOSPHERE}
uniform vec3 uCloud;
uniform vec3 uCloudLit;
uniform float uCover;
varying vec3 vDirection;
float streaks(vec2 p) {
return noise2(p) * 0.55 + noise2(p * 2.03 + 3.1) * 0.3 + noise2(p * 4.1 + 7.7) * 0.15;
}
void main() {
vec3 d = normalize(vDirection);
vec3 c = skyColor(d);
float sd = max(dot(d, uSun), 0.0);
#ifndef SOFT
if (d.y > 0.0) {
vec2 p = d.xz / (d.y + 0.06);
p = mat2(0.82, -0.57, 0.57, 0.82) * p;
float n = streaks(p * vec2(0.35, 3.2) + vec2(0.0, noise2(p * 0.4) * 2.0));
float m = smoothstep(1.0 - uCover, 1.25 - uCover * 0.7, n) * smoothstep(0.015, 0.14, d.y);
m *= 0.55 + 0.45 * noise2(p * 0.9);
vec3 cloud = mix(uCloud, uCloudLit, clamp(pow(sunward(d), 4.0) + pow(sd, 6.0) * 0.6, 0.0, 1.0));
c = mix(c, cloud, m * 0.8);
}
#endif
float disc = smoothstep(0.99988, 0.99995, sd) * smoothstep(-0.004, 0.004, d.y);
c += uGlow * disc * 14.0;
gl_FragColor = vec4(c, 1.0);
${FINISH}
}
`;

export function skyDome(context: PartContext, uniforms: Uniforms): Mesh {
  const material = registered(
    context,
    WORLD_GROUP,
    new ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side: BackSide,
      depthWrite: false,
      fog: false,
      defines: context.software ? { SOFT: '' } : {},
    }),
  );
  const mesh = new Mesh(
    context.tracker.track(new SphereGeometry(DOME.radius, DOME.width, DOME.height)),
    material,
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = DOME.order;
  mesh.name = 'sky';
  return mesh;
}
