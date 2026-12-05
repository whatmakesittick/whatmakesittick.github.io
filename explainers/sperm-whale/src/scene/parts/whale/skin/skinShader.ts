import { WATER_LIGHT_GLSL } from '../../sea/waterLight';

export const SKIN_VERTEX = /* glsl */ `
attribute vec2 aBody;
attribute vec2 aSurface;
attribute vec2 aRegion;
varying vec2 vRegion;
varying vec2 vBody;
varying vec2 vSurface;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vBody = aBody;
  vRegion = aRegion;
  vSurface = aSurface;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const NOISE_GLSL = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float cellEdge(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float near = 8.0;
  float next = 8.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 r = g + hash22(i + g) * 0.8 + 0.1 - f;
      float d = dot(r, r);
      next = d < near ? near : min(next, d);
      near = min(near, d);
    }
  }
  return sqrt(next) - sqrt(near);
}

vec3 bumped(vec3 position, vec3 normal, float height) {
  vec3 sigmaX = dFdx(position);
  vec3 sigmaY = dFdy(position);
  vec3 r1 = cross(sigmaY, normal);
  vec3 r2 = cross(normal, sigmaX);
  float det = dot(sigmaX, r1);
  vec3 grad = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
  return normalize(abs(det) * normal - grad);
}
`;

export const SKIN_FRAGMENT = /* glsl */ `
${WATER_LIGHT_GLSL}
${NOISE_GLSL}
uniform vec3 uTint;
uniform vec3 uSlate;
uniform vec3 uBrown;
uniform vec3 uPale;
uniform vec3 uWhite;
uniform float uScars;
uniform float uWrinkles;
uniform float uHeadEnd;
uniform float uMouthEnd;
uniform float uEye;
varying vec2 vRegion;
varying vec2 vBody;
varying vec2 vSurface;
varying vec3 vWorld;
varying vec3 vNormalW;

const float WRINKLE_SPACING = 11.0;
const float WRINKLE_DEPTH = 0.01;
const float CRACKLE_SCALE = 34.0;
const float CRACKLE_DEPTH = 0.0008;
const float MOUTH_START_SHARE = 0.05;
const float RIM_GAIN = 0.45;
const float SCRATCH_WIDTH_M = 0.006;
const float RAKE_SPACING_M = 0.035;
const float HEAD_RAKE_CELL_M = 0.38;
const float BODY_RAKE_CELL_M = 0.6;
const float SUCKER_CELLS_PER_M = 5.0;
const float SCAR_STRENGTH = 0.62;

float wrinkles(vec2 p, float amount) {
  float warp = valueNoise(p * vec2(0.6, 1.6)) * 3.2 + valueNoise(p * vec2(2.2, 5.0)) * 1.1;
  float q = p.y * WRINKLE_SPACING + warp + sin(p.x * 1.1 + p.y * 0.8) * 0.7;
  float fade = 1.0 - smoothstep(0.1, 0.35, fwidth(q));
  float groove = smoothstep(0.0, 0.55, abs(fract(q) - 0.5) * 2.0);
  float breakup = smoothstep(0.2, 0.6, valueNoise(p * vec2(1.3, 5.0) + 7.0));
  return (groove - 1.0) * breakup * amount * fade;
}

float crackle(vec2 p) {
  vec2 q = p * CRACKLE_SCALE;
  float footprint = fwidth(q.x) + fwidth(q.y);
  if (footprint > 0.4) return 0.0;
  float edge = cellEdge(q);
  return (smoothstep(0.0, 0.15, edge) - 1.0) * (1.0 - smoothstep(0.12, 0.4, footprint));
}

float stroke(vec2 p, vec2 a, vec2 b, float width) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  float taper = sqrt(sin(h * 3.14159));
  return (1.0 - smoothstep(0.0, width * (0.4 + 0.6 * taper), length(pa - ba * h))) * taper;
}

float rakeMarks(vec2 p, float cellM, float chance) {
  vec2 q = p / cellM;
  vec2 i = floor(q);
  float pixelM = (fwidth(p.x) + fwidth(p.y)) * 0.5;
  float width = SCRATCH_WIDTH_M + pixelM;
  float energy = SCRATCH_WIDTH_M / width;
  float marks = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 c = i + vec2(float(x), float(y));
      if (hash12(c + 11.0) > chance) continue;
      vec2 r = hash22(c);
      vec2 centre = (c + r) * cellM;
      float angle = (r.x - 0.5) * 1.1 + step(0.75, r.y) * 1.3;
      vec2 dir = vec2(cos(angle), sin(angle));
      vec2 side = vec2(-dir.y, dir.x);
      float halfLength = cellM * (0.4 + 0.7 * hash12(c + 5.0));
      float pick = hash12(c + 7.0);
      float count = 1.0 + floor(pick * pick * 3.0);
      float thickness = width * (0.5 + 0.9 * hash12(c + 13.0));
      float bow = (hash12(c + 9.0) - 0.5) * 0.1;
      for (int k = 0; k < 3; k++) {
        if (float(k) >= count) break;
        vec2 offset = side * ((float(k) - (count - 1.0) * 0.5) * RAKE_SPACING_M + bow * dot(p - centre, dir));
        float line = stroke(p, centre - dir * halfLength + offset, centre + dir * halfLength + offset, thickness);
        marks = max(marks, line * (0.35 + 0.65 * hash12(c + float(k) * 3.1)));
      }
    }
  }
  return marks * energy;
}

float suckerRings(vec2 p) {
  vec2 q = p * SUCKER_CELLS_PER_M;
  vec2 cell = floor(q);
  vec2 f = fract(q);
  vec2 rnd = hash22(cell + 17.0);
  float cluster = smoothstep(0.55, 0.8, valueNoise(p * 1.4 + 2.0));
  float present = step(0.88 - 0.3 * cluster, hash12(cell + 3.0));
  float radius = 0.08 + rnd.x * 0.1;
  vec2 offset = f - (0.3 + rnd * 0.4);
  float ring = abs(length(offset) - radius);
  float width = fwidth(q.x) * 1.2 + 0.025;
  float arc = 0.55 + 0.45 * sin(atan(offset.y, offset.x) * 2.0 + rnd.y * 6.28);
  return present * arc * (1.0 - smoothstep(0.0, width, ring)) * (0.025 / width);
}

float scarring(vec2 p, float head) {
  if (uScars <= 0.0) return 0.0;
  float body = rakeMarks(p + 4.0, BODY_RAKE_CELL_M, 0.05) * 0.5;
  if (head < 0.01) return body * uScars;
  float marks = max(rakeMarks(p, HEAD_RAKE_CELL_M, 0.68), suckerRings(p) * 0.85);
  return mix(body, marks, head) * uScars;
}

vec3 skinAlbedo(vec2 body, vec2 p, float fin, out float gloss, out float relief) {
  float share = body.x;
  float around = abs(body.y);
  float head = 1.0 - smoothstep(uHeadEnd - 0.05, uHeadEnd + 0.06, share);
  float rear = smoothstep(uHeadEnd + 0.02, uHeadEnd + 0.16, share) * (1.0 - smoothstep(0.9, 0.95, share));
  float belly = smoothstep(2.35, 2.75, around);
  float mottling = valueNoise(p * 0.9) * 0.6 + valueNoise(p * 3.1) * 0.4;
  vec3 color = mix(uSlate, uBrown, 0.25 + 0.5 * mottling);
  float paleHead = head * smoothstep(0.3, 0.85, mottling + 0.3 * (1.0 - share / max(uHeadEnd, 0.01)));
  color = mix(color, uPale, paleHead * 0.5 * uScars);
  color = mix(color, uWhite, min(scarring(p, head * (1.0 - fin)), 1.0) * SCAR_STRENGTH);
  float jaw = smoothstep(MOUTH_START_SHARE, MOUTH_START_SHARE + 0.02, share);
  float mouth = jaw * (1.0 - smoothstep(uMouthEnd, uMouthEnd + 0.04, share)) * smoothstep(2.2, 2.6, around);
  float lipNoise = smoothstep(0.3, 0.6, valueNoise(p * 5.0) * 0.6 + mouth * 0.7);
  color = mix(color, uWhite, mouth * lipNoise * (1.0 - fin));
  float bellyPatch = belly * smoothstep(0.38, 0.45, share) * (1.0 - smoothstep(0.55, 0.62, share));
  color = mix(color, uPale, bellyPatch * smoothstep(0.4, 0.7, mottling) * 0.5);
  color *= 1.0 - 0.18 * fin;
  gloss = mix(0.35 + 0.65 * head, 0.7, fin);
  float wrinkleAmount = rear * (1.0 - belly * 0.7) * (1.0 - fin) * uWrinkles;
  relief = wrinkles(p, wrinkleAmount) * WRINKLE_DEPTH + crackle(p) * CRACKLE_DEPTH * (0.3 + 0.7 * rear) * (1.0 - fin);
  return color * uTint;
}

void main() {
  vec3 normal = normalize(vNormalW);
  if (!gl_FrontFacing) normal = -normal;
  float gloss = 1.0;
  float relief = 0.0;
  float fin = max(vRegion.x, vRegion.y);
  vec3 albedo = uEye > 0.5 ? vec3(0.012, 0.011, 0.012) : skinAlbedo(vBody, vSurface, fin, gloss, relief);
  vec3 n = uEye > 0.5 ? normal : bumped(vWorld, normal, relief);
  vec3 view = normalize(cameraPosition - vWorld);
  float light = lightAt(vWorld.y);
  float facing = max(dot(n, view), 0.0);
  float wrap = clamp((dot(n, uSunDir) + 0.45) / 1.45, 0.0, 1.0);
  vec3 hemi = mix(uWaterDown * 0.5, uWaterUp, smoothstep(-0.6, 1.0, n.y)) * uAmbient;
  vec2 sunPlane = vWorld.xz - uSunDir.xz / max(uSunDir.y, 0.2) * vWorld.y;
  float caustic = causticAt(sunPlane * 0.9) * uCaustics * max(dot(n, uSunDir), 0.0);
  vec3 lit = albedo * (uSunColor * light * (wrap * 0.8 + caustic * 1.4) + hemi);
  vec3 halfway = normalize(uSunDir + view);
  float shine = mix(24.0, 90.0, gloss) * (uEye > 0.5 ? 3.0 : 1.0);
  float spec = pow(max(dot(n, halfway), 0.0), shine) * mix(0.06, 0.22, gloss) * (uEye > 0.5 ? 4.0 : 1.0);
  lit += uSunColor * light * spec;
  float fresnel = pow(1.0 - facing, 3.0);
  lit += uWaterUp * fresnel * smoothstep(-0.2, 0.9, n.y) * RIM_GAIN;
  float lampFall = 1.0 / (1.0 + pow(length(cameraPosition - vWorld) / uLampReach, 2.0));
  lit += uLampColor * lampFall * (albedo * facing + pow(facing, 40.0) * 0.08 * gloss);
  gl_FragColor = vec4(throughWater(lit, vWorld), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
