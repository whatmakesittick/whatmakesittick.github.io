import { WATER_LIGHT_GLSL } from '../../sea/waterLight';
import { FROM_AIR_GLSL } from './submergedFade';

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

vec3 noised(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  vec2 du = 6.0 * f * (1.0 - f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  float k = a - b - c + d;
  float value = a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y;
  vec2 grad = du * vec2(b - a + k * u.y, c - a + k * u.x);
  return vec3(value, grad);
}

float valueNoise(vec2 p) {
  return noised(p).x;
}
`;

const RELIEF_GLSL = /* glsl */ `
const float WRINKLE_SPACING = 11.0;
const float WRINKLE_DEPTH = 0.0045;
const float WRINKLE_SHARPNESS = 34.0;
const float CRACKLE_SCALE = 38.0;
const float CRACKLE_DEPTH = 0.00055;
const float PORE_SCALE = 150.0;
const float PORE_DEPTH = 0.00022;
const float MICRO_NEAR_M = 0.0022;
const float MICRO_FAR_M = 0.005;

vec3 crease(float q, vec2 dq) {
  float f = fract(q) - 0.5;
  float e = exp(-f * f * WRINKLE_SHARPNESS);
  return vec3(-e, dq * 2.0 * WRINKLE_SHARPNESS * f * e);
}

vec3 wrinkles(vec2 p, float amount) {
  if (amount <= 0.0) return vec3(0.0);
  vec3 a = noised(p * vec2(0.6, 1.6));
  vec3 b = noised(p * vec2(2.2, 5.0) + 3.0);
  float wave = p.x * 1.1 + p.y * 0.8;
  float q = p.y * WRINKLE_SPACING + a.x * 3.2 + b.x * 1.1 + sin(wave) * 0.7;
  vec2 dq = vec2(0.0, WRINKLE_SPACING) + a.yz * vec2(0.6, 1.6) * 3.2 + b.yz * vec2(2.2, 5.0) * 1.1;
  dq += cos(wave) * 0.7 * vec2(1.1, 0.8);
  float fade = 1.0 - smoothstep(0.12, 0.4, length(fwidth(p)) * length(dq));
  float breakup = smoothstep(0.2, 0.6, valueNoise(p * vec2(1.3, 5.0) + 7.0));
  return crease(q, dq) * breakup * amount * fade * WRINKLE_DEPTH;
}

vec3 ridges(vec2 p, float scale) {
  vec3 n = noised(p * scale);
  float f = n.x - 0.5;
  float e = exp(-f * f * 70.0);
  return vec3(-e, 140.0 * f * e * n.yz * scale);
}

vec3 microRelief(vec2 p, float amount) {
  float pixelM = length(fwidth(p));
  float near = 1.0 - smoothstep(MICRO_NEAR_M, MICRO_FAR_M, pixelM);
  if (near * amount <= 0.0) return vec3(0.0);
  vec3 crackle = ridges(p, CRACKLE_SCALE) + ridges(p + 9.1, CRACKLE_SCALE * 2.3) * 0.5;
  vec3 pore = noised(p * PORE_SCALE);
  float dimple = smoothstep(0.62, 0.9, pore.x);
  vec3 pores = vec3(-dimple, -6.0 * pore.yz * PORE_SCALE * dimple * (1.0 - dimple));
  return (crackle * CRACKLE_DEPTH + pores * PORE_DEPTH) * near * amount;
}

vec3 perturb(vec3 n, vec3 pos, vec2 uv, vec2 slope) {
  vec3 dp1 = dFdx(pos);
  vec3 dp2 = dFdy(pos);
  vec2 duv1 = dFdx(uv);
  vec2 duv2 = dFdy(uv);
  vec3 dp2perp = cross(dp2, n);
  vec3 dp1perp = cross(n, dp1);
  vec3 t = dp2perp * duv1.x + dp1perp * duv2.x;
  vec3 b = dp2perp * duv1.y + dp1perp * duv2.y;
  float scale = inversesqrt(max(max(dot(t, t), dot(b, b)), 1e-12));
  return normalize(n - (slope.x * t + slope.y * b) * scale);
}
`;

const MARKS_GLSL = /* glsl */ `
const float SCRATCH_WIDTH_M = 0.0022;
const float RAKE_SPACING_M = 0.028;
const float HEAD_RAKE_CELL_M = 0.42;
const float SUCKER_CELL_M = 0.11;
const float SCAR_PALE = 0.8;
const float SCAR_FAR_M = 0.012;

float stroke(vec2 p, vec2 a, vec2 b, float width) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  float taper = sqrt(sin(h * 3.14159));
  return (1.0 - smoothstep(width * 0.3, width * (0.5 + 0.7 * taper), length(pa - ba * h))) * taper;
}

float rakeMarks(vec2 p, float cellM, float chance) {
  vec2 q = p / cellM;
  vec2 i = floor(q);
  float pixelM = length(fwidth(p));
  float width = SCRATCH_WIDTH_M + pixelM;
  float energy = SCRATCH_WIDTH_M / width;
  float marks = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 c = i + vec2(float(x), float(y));
      if (hash12(c + 11.0) > chance) continue;
      vec2 r = hash22(c);
      vec2 centre = (c + r) * cellM;
      float angle = (r.x - 0.5) * 1.3 + step(0.8, r.y) * 1.4;
      vec2 dir = vec2(cos(angle), sin(angle));
      vec2 side = vec2(-dir.y, dir.x);
      float halfLength = cellM * (0.25 + 0.75 * hash12(c + 5.0));
      float count = 2.0 + floor(hash12(c + 7.0) * 3.0);
      float strength = 0.35 + 0.65 * hash12(c + 13.0);
      for (int k = 0; k < 4; k++) {
        if (float(k) >= count) break;
        vec2 offset = side * (float(k) - (count - 1.0) * 0.5) * RAKE_SPACING_M;
        vec2 slide = dir * (hash12(c + float(k) * 2.7) - 0.5) * halfLength * 0.4;
        float line = stroke(p, centre - dir * halfLength + offset + slide, centre + dir * halfLength + offset + slide, width);
        marks = max(marks, line * strength * (0.6 + 0.4 * hash12(c + float(k) * 3.1)));
      }
    }
  }
  return marks * energy;
}

float suckerScars(vec2 p, float cluster) {
  vec2 q = p / SUCKER_CELL_M;
  vec2 cell = floor(q);
  vec2 rnd = hash22(cell + 17.0);
  float present = step(1.0 - 0.45 * cluster, hash12(cell + 3.0));
  float radiusM = 0.01 + rnd.x * 0.015;
  vec2 offset = (fract(q) - (0.3 + rnd * 0.4)) * SUCKER_CELL_M;
  float pixelM = length(fwidth(p));
  float width = 0.003 + pixelM;
  float ring = 1.0 - smoothstep(width * 0.3, width, abs(length(offset) - radiusM));
  float fill = (1.0 - smoothstep(radiusM * 0.6, radiusM, length(offset))) * 0.25;
  return present * max(ring, fill) * (0.5 + 0.5 * rnd.y) * (0.003 / width);
}

float scarring(vec2 p, vec2 body, float head, float mouthZone) {
  float pixelM = length(fwidth(p));
  if (head + mouthZone < 0.01 || pixelM > SCAR_FAR_M) return 0.0;
  float rakes = rakeMarks(p, HEAD_RAKE_CELL_M, 0.45) * max(head, mouthZone);
  float front = 1.0 - smoothstep(0.08, 0.14, body.x);
  float jaw = smoothstep(1.4, 2.0, abs(body.y)) * (1.0 - smoothstep(0.22, 0.3, body.x));
  float cluster = smoothstep(0.5, 0.75, valueNoise(p * 1.6 + 2.0)) * max(front * head, jaw);
  return max(rakes, suckerScars(p, cluster));
}
`;

export const SKIN_FRAGMENT = /* glsl */ `
${WATER_LIGHT_GLSL}
${FROM_AIR_GLSL}
${NOISE_GLSL}
${RELIEF_GLSL}
${MARKS_GLSL}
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
uniform vec2 uEyeSpot;
uniform float uGlass;
varying vec2 vRegion;
varying vec2 vBody;
varying vec2 vSurface;
varying vec3 vWorld;
varying vec3 vNormalW;

const float MOUTH_START_SHARE = 0.05;
const float EYE_LID_M = 0.075;
const float EYE_RING_M = 0.16;
const float WRAP = 0.6;
const float KEY_GAIN = 0.85;
const float CAUSTIC_GAIN = 1.3;
const float FILL_GAIN = 2.4;
const float FILL_SATURATION = 0.35;
const float WET_DIFFUSE = 0.85;
const float SKY_FILL = 1.1;
const float WATER_SHEEN_CAP = 0.35;
const float FOAM_M = 0.05;
const float FOAM_SHARE = 0.55;
const float BOUNCE_GAIN = 0.35;
const float RIM_GAIN = 0.9;
const float RIM_TOP = 0.5;
const float FLAT_RIM = 0.8;
const float KEY_DEPTH_M = 10.0;
const float TOP_POWER = 1.4;
const float GLASS_CORE = 0.2;
const float GLASS_EDGE = 0.95;
const float GLASS_RIM = 1.3;
const float GLASS_LINE = 0.9;
const float BONES_GLASS = 0.75;
const float SUBMERGED_BODY_SHARE = 0.55;
const float GLASS_WATER_SHARE = 0.85;
const float SKIN_WATERLINE_M = 0.04;
const vec3 LUMA = vec3(0.3, 0.5, 0.2);
const float FIN_AIR_SUN = 0.15;
const float AIR_SUN_SIDE = 0.25;
const float OVERHEAD_WET = 0.25;
const float OVERHEAD_SHEEN = 0.45;
const float TOP_SHEEN = 0.12;
const float SUNWARD_SHEEN = 0.45;
const float FIN_AIR_SHEEN = 0.85;
const vec3 GLASS_RIM_COLOR = vec3(0.7, 0.86, 1.0);

struct Skin {
  vec3 albedo;
  float gloss;
  vec3 relief;
};

float headMask(vec2 body, vec2 p) {
  float edge = uHeadEnd + (valueNoise(p * vec2(0.9, 1.4)) - 0.5) * 0.06;
  return 1.0 - smoothstep(edge - 0.035, edge + 0.035, body.x);
}

float eyeDistance(vec2 p) {
  return length(vec2(p.x - uEyeSpot.x, abs(p.y) - uEyeSpot.y));
}

Skin skinAt(vec2 body, vec2 p, float fin, float glass) {
  float share = body.x;
  float around = abs(body.y);
  float head = headMask(body, p) * (1.0 - fin);
  float rear = smoothstep(uHeadEnd + 0.02, uHeadEnd + 0.16, share) * (1.0 - smoothstep(0.9, 0.95, share));
  float belly = smoothstep(2.35, 2.75, around);
  float mottling = valueNoise(p * 0.9) * 0.5 + valueNoise(p * 3.1) * 0.3 + valueNoise(p * 8.3) * 0.2;
  vec3 color = mix(uSlate, uBrown, 0.15 + 0.7 * mottling) * (0.85 + 0.3 * mottling);
  float shed = smoothstep(0.42, 0.68, valueNoise(p * 0.55 + 5.0) * 0.7 + valueNoise(p * 2.2) * 0.3);
  float paleHead = head * (0.35 + 0.45 * shed + 0.2 * (1.0 - share / max(uHeadEnd, 0.01)));
  color = mix(color, uPale, paleHead * 0.3 * uScars);
  float jawLine = smoothstep(MOUTH_START_SHARE, MOUTH_START_SHARE + 0.02, share);
  float mouth = jawLine * (1.0 - smoothstep(uMouthEnd, uMouthEnd + 0.04, share)) * smoothstep(2.2, 2.6, around);
  float mouthZone = jawLine * (1.0 - smoothstep(uMouthEnd + 0.02, uMouthEnd + 0.1, share)) * smoothstep(1.6, 2.2, around);
  float scar = scarring(p, body, head, mouthZone * (1.0 - fin)) * uScars;
  color = mix(color, uPale * 1.15, min(scar, 1.0) * SCAR_PALE);
  float lipNoise = smoothstep(0.3, 0.6, valueNoise(p * 5.0) * 0.6 + mouth * 0.7);
  color = mix(color, uWhite, mouth * lipNoise * (1.0 - fin));
  float bellyPatch = belly * smoothstep(0.38, 0.45, share) * (1.0 - smoothstep(0.55, 0.62, share));
  color = mix(color, uPale, bellyPatch * smoothstep(0.4, 0.7, mottling) * 0.5);
  float eye = eyeDistance(p);
  float lid = 1.0 - smoothstep(0.0, 0.025, abs(eye - EYE_LID_M));
  float ring = smoothstep(EYE_LID_M, EYE_LID_M + 0.02, eye) * (1.0 - smoothstep(EYE_RING_M * 0.7, EYE_RING_M, eye));
  color = mix(color, uPale, ring * 0.3) * (1.0 - lid * 0.35);
  color *= 1.0 - 0.15 * fin;
  float glassFade = 1.0 - 0.75 * glass;
  float wrinkleAmount = rear * (1.0 - belly * 0.7) * (1.0 - fin) * uWrinkles * glassFade;
  vec3 relief = wrinkles(p, wrinkleAmount) + microRelief(p, (1.0 - 0.6 * fin) * glassFade);
  float lidSlope = (eye - EYE_LID_M) * exp(-pow((eye - EYE_LID_M) / 0.02, 2.0));
  vec2 eyeDir = vec2(p.x - uEyeSpot.x, sign(p.y) * (abs(p.y) - uEyeSpot.y)) / max(eye, 1e-4);
  relief.yz += eyeDir * lidSlope * 0.6 * (1.0 - fin);
  return Skin(color * uTint, mix(0.4 + 0.6 * head, 0.45, fin), relief);
}

vec3 shade(vec3 albedo, vec3 n, float gloss, float eye, float level, float fin) {
  float above = smoothstep(-0.04, 0.08, vWorld.y - level);
  float keyShare = max(1.0 - smoothstep(1.0, KEY_DEPTH_M, level - vWorld.y), above);
  vec3 view = normalize(cameraPosition - vWorld);
  float facing = max(dot(n, view), 0.0);
  vec3 sunDir = normalize(mix(uSunDir, uSunAir, above));
  vec3 lightDir = normalize(mix(vec3(0.0, 1.0, 0.0), sunDir, keyShare));
  float light = mix(lightAt(vWorld.y), 1.0, above);
  float wrap = pow(clamp((dot(n, sunDir) + WRAP) / (1.0 + WRAP), 0.0, 1.0), 1.5);
  wrap *= mix(1.0, FIN_AIR_SUN, fin * above);
  wrap *= mix(1.0, AIR_SUN_SIDE, smoothstep(0.0, 0.6, dot(n, sunDir)) * above * (1.0 - fin));
  float hemi = pow(0.5 + 0.5 * n.y, TOP_POWER);
  vec2 sunPlane = vWorld.xz - uSunDir.xz / max(uSunDir.y, 0.2) * vWorld.y;
  float caustic = causticAt(sunPlane * 0.9) * uCaustics * max(dot(n, lightDir), 0.0) * (1.0 - above);
  vec3 around = mix(uWaterDown * BOUNCE_GAIN, uWaterSide, smoothstep(-0.9, 0.1, n.y));
  around = mix(around, uWaterUp, smoothstep(0.1, 1.0, n.y)) * uAmbient * FILL_GAIN;
  vec3 sky = mix(uSkyHorizon, uSkyZenith, clamp(n.y, 0.0, 1.0)) * SKY_FILL;
  vec3 fill = mix(around, sky, above);
  fill = mix(vec3(dot(fill, LUMA)), fill, FILL_SATURATION);
  float lampFall;
  vec3 lamp = lampLight(vWorld, n, lampFall);
  vec3 sun = uSunColor * light;
  vec3 incident = sun * (wrap * KEY_GAIN * keyShare + caustic * CAUSTIC_GAIN) + uTopLight * hemi * (1.0 - above) + fill + lamp;
  float overhead = smoothstep(0.35, 0.85, view.y) * above;
  vec3 lit = albedo * incident * mix(1.0, WET_DIFFUSE * mix(1.0, OVERHEAD_WET, overhead), above);
  gloss = mix(gloss, 1.0, above * 0.6);
  float shine = mix(30.0, 140.0, gloss) * mix(1.0, 3.0, eye) * mix(1.0, 0.3, above);
  float specGain = mix(0.05, 0.3, gloss) * mix(1.0, 4.0, eye) * mix(1.0, 0.8, above);
  vec3 specColor = mix(uTopLight, sun, keyShare);
  lit += specColor * pow(max(dot(n, normalize(lightDir + view)), 0.0), shine) * specGain;
  vec3 lampHalf = normalize(normalize(uLampPos - vWorld) + view);
  lit += uLampColor * lampFall * pow(max(dot(n, lampHalf), 0.0), shine) * specGain;
  float fresnel = pow(1.0 - facing, 4.0);
  vec3 bounce = reflect(-view, n);
  vec3 mirrored = min(waterColor(bounce), vec3(WATER_SHEEN_CAP));
  if (above > 0.0) {
    vec3 seaFromAir = waterFromAir(bounce);
    vec3 skyLit = skyColor(bounce) * mix(1.0, SUNWARD_SHEEN, smoothstep(0.0, 0.8, dot(bounce, uSunAir)));
    mirrored = mix(mirrored, mix(seaFromAir, skyLit, smoothstep(-0.05, 0.05, bounce.y)), above);
  }
  lit += mirrored * mix(fresnel, 0.12 * (1.0 - FIN_AIR_SHEEN * fin) + 0.88 * fresnel, above) * mix(0.05, 0.22, gloss) * mix(1.0, 1.4, above) * mix(1.0, OVERHEAD_SHEEN, overhead);
  lit += skyColor(bounce) * smoothstep(0.985, 0.998, n.y) * overhead * TOP_SHEEN;
  float rim = pow(1.0 - facing, 3.0) * smoothstep(-0.1, 0.8, n.y) * (1.0 - 0.5 * keyShare) * (1.0 - FLAT_RIM * fin);
  lit += (uTopLight * RIM_TOP + uWaterUp) * rim * RIM_GAIN;
  lit += uLampColor * lampFall * fresnel * 0.25;
  return lit;
}

void main() {
  vec3 normal = normalize(vNormalW);
  if (!gl_FrontFacing) normal = -normal;
  float fin = max(vRegion.x, vRegion.y);
  float eye = step(0.5, uEye);
  float level = seaSwell(vWorld.xz).x;
  float glassView = step(0.5, uGlass);
  float waterline = mix(SKIN_WATERLINE_M, SEE_THROUGH_WATERLINE_M, glassView);
  float afloat = smoothstep(-waterline, waterline, vWorld.y - level);
  float glass = glassView * (1.0 - uAbove * afloat);
  Skin skin = Skin(vec3(0.01, 0.009, 0.011) * uTint, 1.0, vec3(0.0));
  if (eye < 0.5) skin = skinAt(vBody, vSurface, fin, glass);
  vec3 n = eye > 0.5 ? normal : perturb(normal, vWorld, vSurface, skin.relief.yz);
  vec3 lit = shade(skin.albedo, n, skin.gloss, eye, level, fin);
  float band = abs(vWorld.y - level);
  if (band < FOAM_M) {
    float foam = (1.0 - smoothstep(0.0, FOAM_M, band)) * smoothstep(0.3, 0.7, valueNoise(vSurface * vec2(3.0, 9.0) + uSeaTime * 0.6));
    lit = mix(lit, uSkyHaze * 0.85, foam * FOAM_SHARE);
  }
  float facing = max(dot(n, normalize(cameraPosition - vWorld)), 0.0);
  float edge = 1.0 - facing;
  float clearGlass = mix(GLASS_CORE, GLASS_EDGE, pow(edge, 2.0)) * mix(1.0, BONES_GLASS, step(1.5, uGlass));
  float alpha = mix(1.0, clearGlass, glass);
  float outline = pow(edge, 3.0) * GLASS_RIM + smoothstep(0.8, 0.97, edge) * GLASS_LINE;
  lit += GLASS_RIM_COLOR * outline * glass;
  vec3 seen = throughWaterAt(lit, vWorld, 1.0, level);
  float sunk = uAbove * (1.0 - afloat);
  if (sunk > 0.0) {
    vec3 ray = normalize(vWorld - cameraPosition);
    float path = pathFromAir(ray, level - vWorld.y);
    float clear = mix(exp(-path * SUBMERGED_FADE_PER_M), seeThroughClear(path), glassView);
    vec3 deep = waterFromAir(ray);
    float share = mix(SUBMERGED_BODY_SHARE, GLASS_WATER_SHARE, glassView);
    vec3 body = lit * min(1.0, dot(deep, LUMA) * share / max(dot(lit, LUMA), 1e-4));
    seen = mix(seen, mix(deep, body, clear) * vignetteAt(ray), sunk);
  }
  gl_FragColor = vec4(seen, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
