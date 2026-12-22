import { Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { registered } from '@core/scene/meshes';
import { WORLD_GROUP } from '../context';
import type { PartContext } from '../context';
import { ATMOSPHERE, FINISH } from './atmosphere';
import type { Uniforms } from './atmosphere';
import { AIRPORT, BEACH_M, COAST, SZR } from './geography';
import type { GroundMaps } from './groundMap';
import { MAP } from './groundMap';
import { GROUND_DETAIL } from './groundDetail';

const PLANE_M = 60000;
const CENTRE = new Vector3(4000, 0, 0);
const f = (value: number): string => value.toFixed(3);

const VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
vec4 world = modelMatrix * vec4(position, 1.0);
vWorld = world.xyz;
gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
${ATMOSPHERE}
uniform sampler2D uMain;
uniform sampler2D uSoft;
uniform vec3 uSand;
uniform vec3 uUrban;
uniform vec3 uGreen;
uniform vec3 uAsphalt;
uniform vec3 uSea;
uniform vec3 uShallow;
uniform float uShadow;
varying vec3 vWorld;
float coastZ(float x) {
return mix(${f(COAST.z0)}, ${f(COAST.z1)}, smoothstep(${f(COAST.x0)}, ${f(COAST.x1)}, x))
+ ${f(COAST.wave)} * sin(x / ${f(COAST.waveLength)});
}
float szrZ(float x) {
return mix(${f(SZR.z)}, ${f(SZR.endZ)}, smoothstep(${f(SZR.bendX)}, ${f(SZR.endX)}, x));
}
#ifndef SOFT
${GROUND_DETAIL}
#endif
vec2 ripple(vec2 q) {
float h = noise2(q);
return vec2(noise2(q + vec2(0.35, 0.0)) - h, noise2(q + vec2(0.0, 0.35)) - h) / 0.35;
}
vec3 waterNormal(vec2 p, float dist, float strength) {
vec2 drift = vec2(uTime * 0.06, uTime * 0.035);
vec2 g = ripple(p * 0.09 + drift) * 0.6 + ripple(p * 0.31 - drift * 1.7) * 0.4;
float k = strength * (1.0 - smoothstep(250.0, 2500.0, dist));
return normalize(vec3(-g.x * k, 1.0, -g.y * k));
}
void main() {
vec2 p = vWorld.xz;
vec2 uv = (p - vec2(${f(MAP.x0)}, ${f(MAP.z0)})) / ${f(MAP.size)};
float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
vec4 base = texture2D(uMain, uv) * inside;
vec4 blur = texture2D(uMain, uv, 3.0) * inside;
vec4 soft = texture2D(uSoft, uv) * inside;
vec3 toCamera = cameraPosition - vWorld;
float dist = length(toCamera);
vec3 v = toCamera / dist;
#ifdef SOFT
float grain = 0.5;
#else
float grain = noise2(p / 45.0) * 0.6 + noise2(p / 260.0) * 0.4;
#endif
vec3 land = mix(uSand * (0.92 + 0.16 * grain), uUrban * (0.9 + 0.2 * grain), soft.b);
land = mix(land, uGreen * (0.8 + 0.4 * grain), soft.g * 0.85);
land = mix(land, mix(uUrban, vec3(0.93, 0.9, 0.84), 0.5) * 1.1, base.b * 0.9);
land *= 1.0 - 0.5 * clamp(blur.b * 1.8, 0.0, 1.0) * (1.0 - base.b);
land *= 1.0 - uShadow * soft.r;
float paved = base.g;
vec3 road = uAsphalt;
vec3 glow = vec3(0.0);
float wet = smoothstep(0.35, 0.65, base.r);
float quay = smoothstep(0.06, 0.3, blur.r) * (1.0 - smoothstep(0.3, 0.45, base.r));
#ifndef SOFT
float fw = length(fwidth(p));
if (uShadow > 0.0) {
vec2 toSun = normalize(uSun.xz + vec2(1e-5)) / ${f(MAP.size)};
float castShade = 0.0;
for (int i = 0; i < 4; i += 1) {
float t = 2.5 + 4.0 * float(i);
castShade = max(castShade, texture2D(uMain, uv + toSun * t).b * (1.0 - 0.18 * float(i)));
}
land *= 1.0 - 0.55 * uShadow * smoothstep(0.25, 0.8, castShade) * (1.0 - base.b);
}
groundDetail(p, fw, base.g, base.b, land, paved, road, glow, wet, quay);
#endif
land = mix(land, road, paved);
land = mix(land, uUrban * 1.25, quay * 0.8);
float shore = vWorld.z - coastZ(vWorld.x);
float beach = smoothstep(-${f(BEACH_M)}, -${f(BEACH_M * 0.4)}, shore);
land = mix(land, uSand * 1.12, beach);
vec3 color = lit(land, vec3(0.0, 1.0, 0.0), 1.0);
float spill = texture2D(uMain, uv, 4.0).g * inside;
#ifndef SOFT
spill *= 0.35 + 0.65 * smoothstep(0.45, 1.8, fw);
#endif
color += uNight * land * (vec3(0.09, 0.07, 0.06) + vec3(1.0, 0.6, 0.3) * (0.45 * spill + 0.5 * quay));
float cell = hash12(floor(p / 7.0));
color += uNight * base.b * step(0.82, cell) * vec3(1.0, 0.7, 0.4) * 0.5 * (1.0 - smoothstep(1500.0, 4000.0, dist));
color += uNight * base.g * vec3(1.0, 0.56, 0.24) * 0.06;
color += glow;
vec2 apron = step(vec2(${f(AIRPORT.x[0])}, ${f(AIRPORT.z[0])}), p) * step(p, vec2(${f(AIRPORT.x[1])}, ${f(AIRPORT.z[1])}));
color += uNight * apron.x * apron.y * land * vec3(1.0, 0.82, 0.6) * (0.25 + 0.2 * grain);
float water = max(smoothstep(-0.5, 0.5, shore), wet);
if (water > 0.0) {
float depth = max(clamp(shore / 500.0, 0.0, 1.0), wet * 0.8);
#ifdef SOFT
vec3 n = vec3(0.0, 1.0, 0.0);
#else
vec3 n = waterNormal(p, dist, mix(0.16, 0.07, wet * (1.0 - smoothstep(-0.5, 0.5, shore))));
#endif
vec3 r = reflect(-v, n);
float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
vec3 body = lit(mix(uShallow, uSea, depth), vec3(0.0, 1.0, 0.0), 1.0) * 0.8;
vec3 sky = skyColor(r);
float canal = wet * (1.0 - smoothstep(-0.5, 0.5, shore));
#ifndef SOFT
sky = mix(sky, mix(uSea, sky, 0.3) * 0.55, canal * 0.6 * (1.0 - smoothstep(600.0, 2500.0, dist)));
#endif
vec3 sea = mix(body, sky, fres);
float glint = max(dot(r, uSun), 0.0) * (1.0 - 0.8 * canal);
float sharp = mix(900.0, 60.0, smoothstep(200.0, 6000.0, dist));
sea += uGlow * (pow(glint, sharp) * 6.0 + pow(glint, sharp * 0.08) * 0.25);
float foam = smoothstep(-6.0, 0.0, shore) * smoothstep(14.0, 2.0, shore) * (0.5 + 0.5 * sin(shore * 0.8 - uTime * 1.2));
sea += foam * lit(vec3(0.85), vec3(0.0, 1.0, 0.0), 1.0) * 0.5;
color = mix(color, sea, water);
}
gl_FragColor = vec4(hazed(color, vWorld), 1.0);
${FINISH}
}
`;

export function groundMesh(context: PartContext, uniforms: Uniforms, maps: GroundMaps): Mesh {
  const material = registered(
    context,
    WORLD_GROUP,
    new ShaderMaterial({
      uniforms: { ...uniforms, uMain: { value: maps.main }, uSoft: { value: maps.soft } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      fog: false,
      defines: context.software ? { SOFT: '' } : {},
    }),
  );
  const geometry = context.tracker.track(new PlaneGeometry(PLANE_M, PLANE_M));
  geometry.rotateX(-Math.PI / 2);
  const mesh = new Mesh(geometry, material);
  mesh.position.copy(CENTRE);
  mesh.name = 'ground';
  return mesh;
}
