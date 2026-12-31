import { AIR_GLSL, FIRELIGHT_GLSL, GRAIN_GLSL, HAZE_GLSL, SCALE_GLSL, SEEN_GLSL, f } from './glsl';

const FAR_M = 400000;

export const FLAT_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

const SHAPE_GLSL = /* glsl */ `
uniform highp sampler3D uNoise;
uniform sampler2D uGround;
uniform vec4 uGroundBox;
uniform vec3 uStem;
uniform vec2 uFoot;
uniform vec2 uSpan;
uniform vec4 uBody;
uniform vec4 uCap;
uniform vec4 uVeil;
uniform vec4 uDust;
uniform float uDustFrom;
uniform vec2 uWay;
uniform float uDense;
uniform float uPace;
uniform float uThin;

float groundAt(vec2 at) { return texture(uGround, (at - uGroundBox.xy) * uGroundBox.zw).r; }
float lumpsAt(vec3 spot, bool fine) {
  vec4 big = texture(uNoise, spot);
  if (!fine) return big.r;
  vec4 small = texture(uNoise, spot.zxy * 3.4 + big.gar * .26);
  return big.r * .5 + small.r * .32 + texture(uNoise, spot.yzx * 10.7 + small.gar * .2).r * .18;
}
vec2 middleAt(float up) { return uStem.xz + uWay * uBody.w * uBody.y * pow(clamp(up / uBody.y, 0., 1.4), 1.5); }

struct Gas {
  vec2 from;
  vec2 off;
  float wide;
  float up;
  float coat;
};

Gas gasPlace(vec3 p) {
  Gas gas;
  gas.up = p.y - uStem.y;
  gas.wide = uBody.x + uBody.z * max(gas.up, 0.);
  gas.from = p.xz - middleAt(gas.up);
  gas.off = gas.from;
  vec2 span = uSpan * smoothstep(.5, 0., gas.up / uBody.y);
  gas.off -= span * clamp(dot(gas.off, span) / max(dot(span, span), 1.), -.5, .5);
  float head = max(gas.up / uBody.y - .62, 0.) / .38;
  float below = max(-gas.up, 0.) / (uBody.x * 1.5);
  float far = sqrt(dot(gas.off, gas.off) / (gas.wide * gas.wide) + head * head + below * below);
  if (uCap.w > 0.) {
    float aside = length(p.xz - middleAt(uCap.x - uStem.y)) / uCap.z;
    far = min(far, length(vec2(aside, (p.y - uCap.x) / (uCap.y * mix(1.15, .55, min(aside, 1.))))));
  }
  gas.coat = 1. - far;
  return gas;
}

float gasDense(Gas gas, bool fine) {
  float grown = uBody.z > .001 ? log(gas.wide / uBody.x) / uBody.z : gas.up / uBody.x;
  vec3 spot = vec3(gas.from.x / gas.wide, grown - uTime * uPace, gas.from.y / gas.wide) * .36;
  float thin = mix(uThin, 1., smoothstep(.0, .22, gas.up / uBody.y));
  float lumps = lumpsAt(spot, fine);
  float dense = gas.coat * 1.2 + (lumps - .5) * mix(2.6, 1.9, thin);
  return clamp(dense * mix(1.2, 3., thin), 0., 1.) * thin;
}

vec2 leeOf(vec3 p) {
  vec2 to = p.xz - uFoot;
  return vec2(dot(to, uWay), dot(to, vec2(-uWay.y, uWay.x)));
}

float veilPlace(vec3 p, vec2 lee) {
  float down = max(lee.x, 0.);
  float roof = uStem.y + uBody.y * pow(clamp(down / (uBody.w * uBody.y), 0., 1.2), .6667);
  float side = abs(lee.y) / (uVeil.z + .4 * down);
  return max(max(side, max(p.y - roof, 0.) / (uBody.x + down * .3)), max(uVeil.w - lee.x, 0.) / 60.);
}

float veilDense(vec3 p, vec2 lee, float place) {
  float fall = p.y + uTime * 22.;
  vec4 broad = texture(uNoise, vec3(lee.y * .0019, fall * .00035, lee.x * .0013));
  float streak = broad.g * .7 + broad.r * .3;
  float thread = texture(uNoise, vec3(lee.y * .0067, fall * .0009, lee.x * .0031)).g;
  float amount = .1 + 2.4 * smoothstep(.34, .66, streak * .5 + thread * .5);
  return uVeil.x * amount * smoothstep(1., .45, place + (thread - .5) * .7 + (broad.g - .5) * .7) * exp(-max(lee.x, 0.) / uVeil.y);
}

float dustPlace(vec2 lee, float above) {
  float down = max(lee.x - uDustFrom, 0.);
  float high = uDust.z * (.2 + .8 * (1. - exp(-down / 240.)));
  float broad = uDust.w * (.75 + 1.2 * down / uDust.y);
  float ends = max(uDustFrom - lee.x, 0.) / 40. + max(down - uDust.y * .5, 0.) / (uDust.y * .5);
  return length(vec3(lee.y / broad, max(above, 0.) / high, ends));
}

float dustDense(vec2 lee, float above, float place, bool fine) {
  vec3 spot = vec3(lee.x - uTime * 11., above - uTime * 3., lee.y) / (uDust.z * 1.7);
  float lumps = lumpsAt(spot, fine);
  return clamp(((1. - place) * 1.1 + (lumps - .5) * 2.4) * 3., 0., 1.) * smoothstep(-2., 10., above);
}
`;

export const MARCH_FRAGMENT = /* glsl */ `
layout(location = 0) out vec4 outLight;
layout(location = 1) out vec4 outFar;
${SCALE_GLSL}
${AIR_GLSL}
${SEEN_GLSL}
${FIRELIGHT_GLSL}
${HAZE_GLSL}
${SHAPE_GLSL}
uniform vec3 uEye;
uniform mat4 uRays;
uniform vec3 uLow;
uniform vec3 uHigh;
uniform vec3 uGasTone;
uniform vec3 uAshTone;
uniform vec3 uDustTone;
varying vec2 vAt;

float pairOf(vec2 at) { return fract(at.x * .5 + at.y * at.y * .75); }
float forward(float c, float g) { return (1. - g * g) / pow(1. + g * g - 2. * g * c, 1.5); }

void main() {
  vec4 end = uRays * vec4(vAt, 1., 1.);
  vec3 d = normalize(end.xyz / end.w);
  vec3 a = (uLow - uEye) / d;
  vec3 b = (uHigh - uEye) / d;
  vec3 near = min(a, b);
  vec3 past = max(a, b);
  float at = max(max(max(near.x, near.y), near.z), 0.);
  float last = min(min(past.x, past.y), past.z);
  outLight = vec4(0.);
  outFar = vec4(1.);
  if (last <= at) return;
  vec2 cell = floor(gl_FragCoord.xy);
  float jitter = pairOf(floor(cell * .5)) * .25 + pairOf(cell) + .03;
  float glint = forward(dot(d, uSun), .4) * .5 + .5;
  float low = uStem.y + uDust.z * 2.;
  vec3 light = vec3(0.);
  float clear = 1.;
  float farSum = 0.;
  bool fresh = true;
  for (int i = 0; i < STEPS && at < last; i++) {
    vec3 p = uEye + d * at;
    Gas gas = gasPlace(p);
    vec2 lee = leeOf(p);
    float above = p.y > low && uVeil.x <= 0. ? 1e4 : p.y - groundAt(p.xz);
    if (above < -14.) break;
    float gasGap = (-.42 - gas.coat) * gas.wide;
    float veil = uVeil.x > 0. ? veilPlace(p, lee) : 9.;
    float dust = uDust.x > 0. ? dustPlace(lee, above) : 9.;
    float gap = min(gasGap, min(uDust.x > 0. ? (dust - 1.42) * uDust.z * .6 : 1e6, uVeil.x > 0. ? (veil - 1.) * 50. : 1e6));
    if (gap > 0.) {
      at += max(gap * .85, 10.);
      fresh = true;
      continue;
    }
    float stride = gasGap <= 0. ? gas.wide * .15 : 1e6;
    if (dust <= 1.42) stride = min(stride, uDust.z * .13);
    if (veil <= 1.) stride = min(stride, 38.);
    if (fresh) {
      fresh = false;
      at += stride * jitter;
      continue;
    }
    float gasIs = gasGap <= 0. ? gasDense(gas, true) : 0.;
    float dustIs = dust <= 1.42 ? dustDense(lee, above, dust, true) * uDust.x : 0.;
    float veilLoss = veil <= 1. ? veilDense(p, lee, veil) : 0.;
    float gasLoss = gasIs * uDense / gas.wide;
    float dustLoss = dustIs * 7. / uDust.z * smoothstep(-40., 130., lee.x - uDustFrom);
    float loss = gasLoss + dustLoss + veilLoss;
    if (loss * stride > .004) {
      float shade = veilLoss > 0. ? 1.1 : 0.;
      float airy = .75;
      if (gasLoss > 0.) {
        shade += gasDense(gasPlace(p + uSun * gas.wide * .14), true) * uDense * .15;
        shade += gasDense(gasPlace(p + uSun * gas.wide * .62), false) * uDense * .28;
        airy = .5 + .5 * smoothstep(1.05, -.2, gas.coat + gasIs * .35);
      }
      if (dustLoss > 0.) {
        vec3 p1 = p + uSun * uDust.z * .24;
        vec2 lee1 = leeOf(p1);
        float above1 = above + uSun.y * uDust.z * .24;
        shade += dustDense(lee1, above1, dustPlace(lee1, above1), false) * 1.8;
        airy = .45 + .55 * clamp(above / uDust.z, 0., 1.);
      }
      vec3 tone = (uGasTone * gasLoss + uDustTone * dustLoss + uAshTone * mix(.6, 1.2, smoothstep(60., 1000., lee.x)) * veilLoss) / loss;
      float sunny = exp(-shade) * .85 + exp(-shade * .2) * .17;
      vec3 lit = uSunTone * sunny * glint * .62 + mix(uEarthTone, uSkyTone, airy) * airy * .62;
      vec3 n = normalize(vec3(gas.off.x, gas.wide * .3, gas.off.y));
      vec3 warm = fireOn(p, gasLoss > 0. ? n : vec3(0., 1., 0.), 1.) * mix(2.2, .5, dustLoss / loss);
      if (gasLoss > 0. && warm.r > .01) {
        vec3 toFire = normalize(uFires[0].xyz - p);
        warm *= .12 + 1.1 * exp(-gasDense(gasPlace(p + toFire * gas.wide * .16), true) * uDense * .16);
      }
      lit += warm;
      float take = 1. - exp(-loss * (gasIs > .05 ? min(stride, gas.wide * .085) : stride));
      light += clear * take * hazed(tone * lit, at);
      farSum += clear * take * at;
      clear *= 1. - take;
      if (clear < .03) {
        clear = 0.;
        break;
      }
    }
    at += gasIs > .05 ? min(stride, gas.wide * .085) : stride;
  }
  float cover = 1. - clear;
  if (cover < .003) return;
  float far = min(sqrt(farSum / cover / ${f(FAR_M)}), .999);
  outLight = vec4(seen(light / cover) * cover, cover);
  outFar = vec4(floor(far * 255.) / 255., fract(far * 255.), cover, 1.);
}
`;

export const LAID_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy;
  gl_Position = vec4(position.xy, .999, 1.);
}
`;

export const LAID_FRAGMENT = /* glsl */ `
${SCALE_GLSL}
${GRAIN_GLSL}
uniform sampler2D uLight;
uniform sampler2D uFar;
uniform mat4 uRays;
uniform mat4 uLens;
uniform vec3 uAhead;
uniform vec2 uTexel;
uniform float uAmount;
varying vec2 vAt;
void main() {
  vec2 at = vAt * .5 + .5;
  vec2 cell = at / uTexel - .5;
  vec2 part = fract(cell);
  vec2 corner = floor(cell) - .5;
  vec3 row = vec3(1. / (2. - part.x), 2.5, 4.) + corner.x;
  vec3 column = vec3(1. / (2. - part.y), 2.5, 4.) + corner.y;
  vec3 across = vec3(2. - part.x, 2., part.x) * .25;
  vec3 up = vec3(2. - part.y, 2., part.y) * .25;
  vec4 light = vec4(0.);
  for (int tap = 0; tap < 9; tap++)
    light += texture(uLight, vec2(row[tap % 3], column[tap / 3]) * uTexel) * across[tap % 3] * up[tap / 3];
  if (light.a < .004) discard;
  vec4 end = uRays * vec4(vAt, 1., 1.);
  vec3 d = normalize(end.xyz / end.w);
  float far = 0.;
  float whole = 1e-5;
  for (int side = 0; side < 4; side++) {
    ivec2 nook = ivec2(side % 2, side / 2);
    vec3 texel = texelFetch(uFar, ivec2(cell) + nook, 0).rgb;
    vec2 near = mix(1. - part, part, vec2(nook));
    float weight = near.x * near.y * texel.b;
    far += (texel.r + texel.g / 255.) * weight;
    whole += weight;
  }
  far = whole > .001 ? far * far / whole / whole * ${f(FAR_M)} * METRE : 1e4;
  float deep = (far * .995 - 3. * METRE) * dot(d, uAhead);
  vec4 clip = uLens * vec4(0., 0., -deep, 1.);
  gl_FragDepth = clamp(clip.z / clip.w * .5 + .5, 0., 1.);
  gl_FragColor = vec4(light.rgb + grainAt(gl_FragCoord.xy) * light.a, light.a) * uAmount;
}
`;
