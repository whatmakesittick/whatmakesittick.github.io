import { ShaderMaterial } from 'three';
import type { Side } from 'three';
import { WORLD_GROUP, owned } from '../context';
import type { PartContext } from '../context';
import { ATMOSPHERE, FINISH } from './atmosphere';
import type { Uniforms } from './atmosphere';

const VERTEX = /* glsl */ `
attribute vec4 aInfo;
attribute vec3 aColor;
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vLocal;
varying vec3 vLocalNormal;
varying vec3 vSize;
varying vec4 vInfo;
varying vec3 vColor;
varying float vUnitY;
void main() {
  vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vLocal = position * s;
  vSize = s;
  vLocalNormal = normalize(normal / s);
  vUnitY = position.y;
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * (normal / (s * s)));
  vInfo = aInfo;
  vColor = aColor;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
${ATMOSPHERE}
varying vec3 vWorld;
varying vec3 vNormal;
varying vec3 vLocal;
varying vec3 vLocalNormal;
varying vec3 vSize;
varying vec4 vInfo;
varying vec3 vColor;
varying float vUnitY;

float band(float x, float width, float fw) {
  float f = fract(x);
  float h = width * 0.5;
  float m = smoothstep(0.5 - h - fw, 0.5 - h + fw, f) - smoothstep(0.5 + h - fw, 0.5 + h + fw, f);
  return mix(m, width, smoothstep(0.3, 0.8, fw));
}

void main() {
  float style = floor(vInfo.y + 0.5);
  float seed = vInfo.x;
  vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 albedo = vColor;
  float win = 0.0;
  float lights = 0.0;
  vec3 tone = vec3(1.0, 0.74, 0.45);
  bool facade = abs(vLocalNormal.y) < 0.6 && style != 5.0 && style != 7.0;
  if (style == 7.0) {
    albedo = vUnitY < 0.79 ? vec3(0.36, 0.28, 0.2) : vColor * (0.75 + 0.6 * fract(vUnitY * 7.0));
  } else if (facade) {
    vec2 t = normalize(vec2(-vLocalNormal.z, vLocalNormal.x) + vec2(1e-5));
    float u = dot(vLocal.xz, t);
    float y = vLocal.y;
    vec2 cellSize = style == 0.0 ? vec2(5.2, 3.6) : style == 1.0 ? vec2(3.3, 3.2) : style == 2.0 ? vec2(1.7, 3.9)
      : style == 4.0 ? vec2(1.5, 3.3) : style == 6.0 ? vec2(8.0, 3.0) : vec2(1.0, 4.0);
    vec2 winSize = style == 0.0 ? vec2(0.3, 0.4) : style == 1.0 ? vec2(0.58, 0.52) : style == 2.0 ? vec2(0.92, 0.8)
      : style == 4.0 ? vec2(0.6, 0.74) : style == 6.0 ? vec2(0.92, 0.42) : vec2(0.0);
    vec2 c = vec2(u, y) / cellSize;
    vec2 fw = fwidth(c);
    float far = smoothstep(0.3, 0.8, max(fw.x, fw.y));
    float blink = smoothstep(0.12, 0.45, max(fw.x, fw.y));
    vec2 id = floor(c);
    win = band(c.x, winSize.x, fw.x) * band(c.y, winSize.y, fw.y);
    float ground = step(y, 4.2) * step(0.5, vSize.y / 30.0);
    win = max(win, ground * 0.85);
    if (style == 3.0) {
      albedo *= 0.88 + 0.12 * mix(sin(u * 7.85), 0.0, smoothstep(0.1, 0.5, fwidth(u * 1.25)));
      albedo *= 1.0 - 0.5 * step(y, 4.5) * band(u / 14.0, 0.35, fwidth(u / 14.0));
    }
    if (style == 1.0) albedo *= 1.0 + 0.18 * band(c.y + 0.5, 0.12, fw.y) - 0.1 * step(0.5, hash12(vec2(id.x, seed)));
    if (style == 4.0) albedo *= 1.0 + 0.1 * band(c.x + 0.5, 0.25, fw.x);
    float roll = hash12(id + vec2(seed * 13.7, seed * 7.3));
    float row = hash12(vec2(id.y, seed * 31.0));
    float on = style == 2.0 ? step(row, vInfo.z) * step(0.25, roll) : step(roll, vInfo.z);
    on = mix(on, vInfo.z * 0.45, blink);
    float pick = hash12(id.yx + seed);
    tone = pick < 0.7 ? vec3(1.0, 0.7, 0.4) : pick < 0.9 ? vec3(1.0, 0.84, 0.62) : vec3(0.72, 0.84, 1.0);
    tone = mix(tone, vec3(1.0, 0.8, 0.58), far);
    lights = on * uNight;
    float crown = step(60.0, vSize.y) * step(vSize.y - 3.0, y) * step(style, 4.0);
    lights = max(lights, crown * uNight * 1.5);
    win = max(win, crown);
  } else if (style != 5.0) {
    vec2 edge = vSize.xz * 0.5 - abs(vLocal.xz);
    float rim = 1.0 - smoothstep(0.35, 0.7, min(edge.x, edge.y));
    albedo *= 0.78 + 0.1 * noise2(vLocal.xz * 0.4) + 0.28 * rim;
    if (style == 3.0) albedo *= 1.0 + 0.22 * band(vLocal.x / 7.0, 0.18, fwidth(vLocal.x / 7.0));
  }
  vec3 color = lit(albedo, n, sunReach(vWorld.y));
  if (win > 0.0) {
    vec3 r = reflect(-v, n);
    float fres = 0.06 + 0.94 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
    vec3 pane = mix(vColor * 0.08 + vec3(0.03, 0.045, 0.07), envColor(r) * 0.85, 0.25 + 0.6 * fres);
    pane += uGlow * pow(max(dot(r, uSun), 0.0), 90.0) * 4.0;
    pane = mix(pane, tone * (style == 0.0 ? 0.5 : 0.85), lights);
    color = mix(color, pane, win);
  }
  float foot = mix(0.55, 1.0, smoothstep(0.0, 7.0, vWorld.y)) * mix(0.8, 1.0, smoothstep(0.0, 70.0, vWorld.y));
  gl_FragColor = vec4(hazed(color * foot, vWorld), 1.0);
  ${FINISH}
}
`;

export function cityMaterial(
  context: PartContext,
  uniforms: Uniforms,
  side?: Side,
): ShaderMaterial {
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    fog: false,
  });
  if (side !== undefined) material.side = side;
  return owned(context, WORLD_GROUP, material);
}
