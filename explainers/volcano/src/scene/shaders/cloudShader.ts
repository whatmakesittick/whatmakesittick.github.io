import { COLUMN_GLSL, FAR_GLSL, STEM_GLSL } from './columnShader';
import { AIR_GLSL, FIRELIGHT_GLSL, LAND_GLSL, SCALE_GLSL, SKY_GLSL } from './glsl';

export const FLAT_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy;
  gl_Position = vec4(position.xy, 0., 1.);
}
`;

const PLACE_GLSL = /* glsl */ `
const float SLANT = .42;
const mat3 ASKEW = mat3(.74, .48, -.47, -.35, .87, .34, .57, -.09, .81);
uniform vec2 uFoot;
uniform vec2 uSpan;
uniform vec4 uDust;
vec2 middleAt(float up) { return uStem.xz + uWay * uBody.w * uBody.y * pow(clamp(up / uBody.y, 0., 1.4), 1.5); }

struct Gas {
  vec2 from;
  vec2 off;
  float wide;
  float along;
  float coat;
  float under;
};

Gas gasPlace(vec3 p) {
  Gas gas;
  float up = p.y - uStem.y;
  float reach = uBody.w * uBody.y;
  gas.from = p.xz - middleAt(up);
  float lee = dot(p.xz - uStem.xz, uWay);
  float ahead = dot(gas.from, uWay);
  float over = up - uBody.y * pow(clamp(lee / reach, 0., 1.4), .6667);
  float straight = abs(over) / max(length(vec2(over, ahead)), 1.);
  gas.from -= uWay * ahead * (1. - straight) * smoothstep(-uBody.x, uBody.x, lee);
  float path = length(vec2(max(up, 0.), max(lee, 0.)));
  gas.along = path / length(vec2(uBody.y, reach));
  gas.wide = uBody.x + uBody.z * path;
  gas.off = gas.from;
  vec2 span = uSpan * smoothstep(.5, 0., gas.along);
  gas.off -= span * clamp(dot(gas.off, span) / max(dot(span, span), 1.), -.5, .5);
  float head = max(gas.along - .62, 0.) / .38;
  gas.under = max(-up, 0.) / gas.wide;
  float below = max(-up, 0.) / (uBody.x * 1.5);
  gas.coat = 1. - sqrt(dot(gas.off, gas.off) / (gas.wide * gas.wide) + head * head + below * below);
  return gas;
}

vec3 gasSpot(Gas gas) {
  float grown = uBody.z > .001 ? log(gas.wide / uBody.x) / uBody.z : gas.along * uBody.y / uBody.x;
  return vec3(gas.from.x / gas.wide, grown - gas.under - uTime * uPace, gas.from.y / gas.wide) * uGrain * ASKEW;
}

vec2 leeOf(vec3 p) {
  vec2 to = p.xz - uFoot;
  return vec2(dot(to, uWay), dot(to, vec2(-uWay.y, uWay.x)));
}

const float ROLLS = 1.7;
vec3 dustSpot(vec2 lee, float above) {
  return vec3(lee.x - uTime * 11., above - uTime * 3., lee.y) / (uDust.z * ROLLS);
}
`;

const SHAPE_GLSL = /* glsl */ `
uniform vec4 uVeil;
uniform float uDustFrom;
uniform float uDense;
uniform float uThin;
uniform float uThick;
uniform float uCurl;
uniform float uWisp;
uniform float uFade;

float groundAt(vec2 at) { return landAt(inBox(at * METRE)) / METRE; }
float lumpsAt(vec3 spot, bool fine) {
  vec4 big = texture(uNoise, spot);
  if (!fine) return big.r;
  vec4 small = texture(uNoise, spot.zxy * 3.4 + big.gar * .26);
  return big.r * .5 + small.r * .32 + texture(uNoise, spot.yzx * 10.7 + small.gar * .2).r * .18;
}
float gasDense(Gas gas, bool fine) {
  vec3 spot = gasSpot(gas);
  float thin = mix(uThin, uThick, smoothstep(.0, .22, gas.along)) * (1. - uFade * smoothstep(.3, .95, gas.along));
  float lumps = lumpsAt(spot, fine);
  float dense = gas.coat * 1.2 + (lumps - .5) * mix(uWisp, uCurl, thin);
  return clamp(dense * mix(1.2, 4.2, thin), 0., 1.) * thin;
}

float veilPlace(vec3 p, vec2 lee) {
  float down = max(lee.x, 0.);
  float roof = uStem.y + uBody.y * pow(clamp(down / (uBody.w * uBody.y), 0., 1.2), .6667);
  float side = abs(lee.y) / (uVeil.z + .42 * down);
  float early = max(uVeil.w - lee.x, 0.) / (uVeil.w * .6);
  return max(length(vec2(side, early)), (p.y - roof) / (uBody.x + down * .6) + .45);
}

float veilDense(vec3 p, vec2 lee, float place) {
  float left = lee.x + p.y * SLANT;
  float fall = p.y + uTime * 22.;
  float sheet = texture(uNoise, vec3(lee.y * .0016, left * .0021, fall * .00012)).g;
  float streak = texture(uNoise, vec3(lee.y * .0058, left * .0066, fall * .0004 + .4)).g;
  float thread = texture(uNoise, vec3(lee.y * .0021, left * .0024, fall * .0006 + .7)).a;
  float body = smoothstep(1., .1, place + (sheet - .5) * .9);
  float amount = smoothstep(.42, .72, sheet * .45 + streak * .4 + thread * .15) * 3.4 + .12;
  return uVeil.x * amount * body * body * exp(-max(lee.x, 0.) / uVeil.y);
}

float dustPlace(vec2 lee, float above) {
  float down = max(lee.x - uDustFrom, 0.);
  float high = uDust.z * (.16 + .84 * (1. - exp(-down / 300.)));
  float broad = uDust.w * (.75 + 1.2 * down / uDust.y);
  float ends = max(uDustFrom - lee.x, 0.) / 40. + max(down - uDust.y * .5, 0.) / (uDust.y * .5);
  return length(vec3(lee.y / broad, max(above, 0.) / high, ends));
}

float puffAt(vec4 noise) {
  float cone = mix(noise.r, noise.b, .1);
  return cone * (2. - cone) - .62;
}
float dustDense(vec2 lee, float above, float place, bool fine) {
  vec3 spot = dustSpot(lee, above);
  vec4 big = texture(uNoise, spot);
  float lumps = puffAt(big) * .9 + (big.g - .5) * .9;
  if (fine) {
    vec4 small = texture(uNoise, spot.zxy * 2.7 + big.gar * .22);
    lumps += puffAt(small) * .42 + puffAt(texture(uNoise, spot.yzx * 7.3 + small.gar * .2)) * .2;
  }
  return clamp(((1. - place) * 1.1 + lumps * 1.5) * 6., 0., 1.) * smoothstep(-4., 22., above) * smoothstep(1.4, 1.05, place);
}
`;

export const MARCH_FRAGMENT = /* glsl */ `
layout(location = 0) out vec4 outLight;
layout(location = 1) out vec4 outFar;
${SCALE_GLSL}
${AIR_GLSL}
${FIRELIGHT_GLSL}
${SKY_GLSL}
${LAND_GLSL}
${STEM_GLSL}
${PLACE_GLSL}
${SHAPE_GLSL}
${FAR_GLSL}
uniform vec3 uEye;
uniform mat4 uRays;
uniform vec3 uFrom;
uniform vec3 uUpTo;
uniform vec3 uGasTone;
uniform vec3 uFootTone;
uniform vec3 uAshTone;
uniform vec3 uDustTone;
uniform int uSteps;
varying vec2 vAt;

float pairOf(vec2 at) { return fract(at.x * .5 + at.y * at.y * .75); }
float forward(float c, float g) { return (1. - g * g) / pow(1. + g * g - 2. * g * c, 1.5); }

void main() {
  vec4 end = uRays * vec4(vAt, 1., 1.);
  vec3 d = normalize(end.xyz / end.w);
  vec3 a = (uFrom - uEye) / d;
  vec3 b = (uUpTo - uEye) / d;
  vec3 near = min(a, b);
  vec3 past = max(a, b);
  float at = max(max(max(near.x, near.y), near.z), 0.);
  float last = min(min(past.x, past.y), past.z);
  outLight = vec4(0.);
  outFar = vec4(1., 1., 0., 1.);
  if (last <= at) return;
  vec2 cell = floor(gl_FragCoord.xy);
  float jitter = pairOf(floor(cell * .5)) * .25 + pairOf(cell) + .03;
  float glint = forward(dot(d, uSun), .4) * .5 + .5;
  vec3 aloft = normalize(vec3(uSun.x, max(uSun.y, .16), uSun.z));
  float low = uStem.y + uDust.z * 2.;
  vec3 light = vec3(0.);
  float clear = 1.;
  float farSum = 0.;
  float ashSum = 0.;
  bool fresh = true;
  bool hidden = false;
  float closest = 1e9;
  float closestAt = at;
  float longer = max(1., 64. / float(uSteps));
  for (int i = 0; i < uSteps && at < last; i++) {
    vec3 p = uEye + d * at;
    Gas gas = gasPlace(p);
    vec2 lee = leeOf(p);
    float above = p.y > low && uVeil.x <= 0. ? 1e4 : p.y - groundAt(p.xz);
    if (above < -14.) {
      if (clear > .99) outFar.a = 0.;
      hidden = clear > .99;
      break;
    }
    float gasGap = (-.42 - gas.coat) * gas.wide;
    float veil = uVeil.x > 0. ? veilPlace(p, lee) : 9.;
    float dust = uDust.x > 0. ? dustPlace(lee, above) : 9.;
    float gap = min(gasGap, min(uDust.x > 0. ? (dust - 1.42) * uDust.z * .6 : 1e6, uVeil.x > 0. ? (veil - 1.) * (min(uVeil.z, uBody.x) * .8 + .25 * max(lee.x, 0.)) : 1e6));
    if (gap > 0.) {
      if (gap < closest) {
        closest = gap;
        closestAt = at;
      }
      at += max(gap * .85, 10. * longer);
      fresh = true;
      continue;
    }
    float stride = gasGap <= 0. ? gas.wide * .11 : 1e6;
    if (dust <= 1.42) stride = min(stride, uDust.z * .075);
    if (veil <= 1.) stride = min(stride, max(38., uVeil.z * .6));
    stride *= longer;
    if (fresh) {
      fresh = false;
      at += stride * jitter;
      continue;
    }
    float gasIs = gasGap <= 0. ? gasDense(gas, true) : 0.;
    float dustIs = dust <= 1.42 ? dustDense(lee, above, dust, true) * uDust.x : 0.;
    float veilLoss = veil <= 1. ? veilDense(p, lee, veil) : 0.;
    float gasLoss = gasIs * uDense / gas.wide;
    float dustLoss = dustIs * 13. / uDust.z * mix(.5, 1., smoothstep(0., 260., lee.x - uDustFrom));
    float clearing = smoothstep(60., 700., at) * (1. - uRoom * smoothstep(-80., 60., p.z));
    dustLoss *= clearing;
    veilLoss *= clearing;
    float loss = gasLoss + dustLoss + veilLoss;
    if (loss * stride > .004) {
      vec3 toSun = uNight > .3 ? aloft : uSun;
      float shade = veilLoss > 0. ? .25 + 1.5 * smoothstep(.9, .1, veil) : 0.;
      float airy = .75;
      if (gasLoss > 0.) {
        shade += gasDense(gasPlace(p + toSun * gas.wide * .13), true) * uDense * .24;
        shade += gasDense(gasPlace(p + toSun * gas.wide * .55), false) * uDense * .42;
        airy = .5 + .5 * smoothstep(1.05, -.2, gas.coat + gasIs * .35);
      }
      if (dustLoss > 0.) {
        vec3 p1 = p + uSun * uDust.z * .24;
        vec2 lee1 = leeOf(p1);
        float above1 = above + uSun.y * uDust.z * .24;
        shade += dustDense(lee1, above1, dustPlace(lee1, above1), false) * 1.5;
        vec3 p2 = p + uSun * uDust.z * .07;
        vec2 lee2 = leeOf(p2);
        float above2 = above + uSun.y * uDust.z * .07;
        shade += dustDense(lee2, above2, dustPlace(lee2, above2), true) * .9;
        airy = .45 + .55 * clamp(above / uDust.z, 0., 1.);
      }
      float high = smoothstep(uShadowM - 3200., uShadowM + 3800., p.y);
      vec3 tone = (mix(uFootTone, uGasTone, smoothstep(0., .34, gas.along)) * gasLoss + uDustTone * dustLoss + uAshTone * mix(.6, 1.2, smoothstep(60., 1000., lee.x)) * veilLoss) / loss;
      float sunny = exp(-shade) * .85 + exp(-shade * .2) * .17;
      vec3 lit = mix(uSunTone, uHighSunTone, high) * sunny * glint * .62 + mix(uEarthTone, uSkyTone, airy) * airy * .62;
      vec3 n = normalize(vec3(gas.off.x, gas.wide * .3, gas.off.y));
      lit += uHighSunTone * high * uNight * airy * airy * .2;
      lit += vec3(.5, .62, 1.) * .34 * uNight * uNight * uNight * (1. - uRoom) * smoothstep(1500., 7000., at) * (.3 + .7 * exp(-shade)) * airy;
      vec3 warm = fireOn(p, gasLoss > 0. ? n : vec3(0., 1., 0.), 1.) * mix(1.1, .5, dustLoss / loss);
      if (gasLoss > 0. && warm.r > .01) {
        vec3 toFire = normalize(uFires[0].xyz - p);
        warm *= .12 + 1.1 * exp(-gasDense(gasPlace(p + toFire * gas.wide * .16), true) * uDense * .16);
      }
      lit += warm;
      float take = 1. - exp(-loss * (gasIs > .05 ? min(stride, gas.wide * .05 * longer) : stride));
      light += clear * take * tone * lit;
      farSum += clear * take * at;
      ashSum += clear * take * veilLoss / loss;
      clear *= 1. - take;
      if (clear < .05) {
        clear = 0.;
        break;
      }
    }
    at += gasIs > .05 ? min(stride, gas.wide * .05 * longer) : stride;
  }
  float cover = 1. - clear;
  if (hidden) return;
  outFar = farOf(closestAt, .004);
  if (cover < .003) return;
  float far = farSum / cover;
  outLight = vec4(hazed(light / cover, d, far) * cover, cover);
  outFar = farOf(far, max(cover, .004));
  outFar.a = ashSum / cover;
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
${AIR_GLSL}
${LAND_GLSL}
${STEM_GLSL}
${COLUMN_GLSL}
${PLACE_GLSL}
${FAR_GLSL}
uniform sampler2D uLight;
uniform sampler2D uFar;
uniform mat4 uRays;
uniform mat4 uLens;
uniform mat4 uDrawn;
uniform vec3 uEye;
uniform vec3 uAhead;
uniform vec2 uTexel;
uniform float uAmount;
uniform float uMoved;
uniform float uCrisp;
uniform float uYield;
uniform vec3 uKey;
varying vec2 vAt;
vec2 drawnAt(vec3 p) {
  vec4 clip = uDrawn * vec4(p, 1.);
  return clip.xy / max(clip.w, 1e-3) * .5 + .5;
}
const float EVEN_HEAD = .62;
const float DETAIL = 6.;
const float BESIDE = .06;
const float RAGGED = .8;
const float CREASED = .75;
const float RELIEF = .7;
vec4 crisped(vec4 light, vec4 sharp, vec3 p, float pixel) {
  float slant = max(length(dFdx(p)), length(dFdy(p))) / pixel;
  float unit;
  vec3 spot;
  bodyAt(p, unit, spot);
  float scale = uGrain * SMALLER * DETAIL;
  float texel = pixel / unit * scale * .5;
  vec3 grain = spot.zxy * scale;
  float knob = headsAt(noiseBy(grain, texel), .12);
  float beside = headsAt(noiseBy(grain + uKey.zxy * BESIDE, texel), .12);
  float face = clamp(1.5 - slant * .25, 0., 1.);
  float crumb = domed(noiseBy(grain * 2.7 + .3, texel * 2.7).r) - EVEN_HEAD;
  float lump = (knob - EVEN_HEAD + crumb * .55) * face;
  float edge = light.a + lump * RAGGED;
  float soft = max(fwidth(light.a) * .8, .04);
  float cover = smoothstep(.5 - soft, .5 + soft, edge) * smoothstep(.02, .2, light.a);
  vec3 tone = max(mix(light.rgb / max(light.a, .01), sharp.rgb / max(sharp.a, .01), .5 * smoothstep(.4, .9, sharp.a)), 0.);
  return vec4(tone * clamp(1. + lump * CREASED + (knob - beside) * face * RELIEF, .5, 1.4), 1.) * cover;
}
const float HEAD = .45;
vec4 frayed(vec4 light, vec3 d, float far, float pixel, float ash) {
  vec3 p = uEye + d * far;
  Gas gas = gasPlace(p);
  vec2 lee = leeOf(p);
  float rolls = smoothstep(-.3, -.75, gas.coat);
  vec3 spot = gasSpot(gas);
  if (rolls > .5) {
    float away = max(length(uFoot + uWay * 400. - uEye.xz) / max(length(d.xz), .2), 200.);
    vec3 q = uEye + d * away;
    spot = dustSpot(leeOf(q), q.y);
    pixel *= away / far;
  }
  float step_ = pixel / (rolls > .5 ? uDust.z * ROLLS : gas.wide / uGrain);
  vec3 toSun = normalize(vec3(uSun.x, max(uSun.y, .3), uSun.z)) * (rolls > .5 ? mat3(1.) : ASKEW);
  vec4 bend = noiseBy(spot * 3. + .4, step_ * 3.);
  vec3 first = spot.yzx * 5.3 + bend.gar * .35;
  vec4 big = noiseBy(first, step_ * 5.3);
  vec3 second = spot * 12.7 + big.gar * .4;
  vec4 small = noiseBy(second, step_ * 12.7);
  vec4 least = noiseBy(spot.zxy * 31. + small.gar * .45, step_ * 31.);
  if (rolls > .5 && ash < .6) {
    float knob = headsAt(big, .1) - .62 + (headsAt(small, .1) - .62) * .6 + (headsAt(least, .1) - .62) * .3;
    float lit = headsAt(big, .1) - headsAt(noiseBy(first + toSun.yzx * .07, step_ * 5.3), .1) + .5 * (headsAt(small, .1) - headsAt(noiseBy(second + toSun * .07, step_ * 12.7), .1));
    float body = smoothstep(.1, .9, light.a + (knob + (big.g - .5) * .5) * .8 * (1. - light.a) * smoothstep(0., .2, light.a));
    return vec4(light.rgb / max(light.a, .01) * clamp(1. + (knob * .35 + lit * .6) * (1. - ash), .5, 1.5), 1.) * mix(body, light.a, smoothstep(0., .6, ash));
  }
  float lump = (big.g - .5) * .6 + (big.r - HEAD) * .3 + (small.g - .5) * .42 + (small.r - HEAD) * .16 + (least.g - .5) * .16;
  float relief = (big.r - noiseBy(first + toSun.yzx * .06, step_ * 5.3).r) * .5 + (small.r - noiseBy(second + toSun * .05, step_ * 12.7).r) * .25;
  vec3 curtain = uEye + d * length(uFoot - uEye.xz) / max(length(d.xz), .2);
  vec2 drifted = leeOf(curtain);
  float fall = curtain.y + uTime * 22.;
  float left = drifted.x + curtain.y * SLANT;
  float streak = noiseBy(vec3(drifted.y * .006, left * .0067, fall * .0008), pixel * .007).g * .6 + noiseBy(vec3(drifted.y * .019, left * .021, fall * .0021 + .3), pixel * .02).g * .4 - .5;
  float deep = -log(1. - min(light.a, .995));
  deep *= mix(exp(lump * mix(4.2, 2., light.a)), clamp(1. + streak * 1.5, .3, 1.8), ash);
  float cover = 1. - exp(-deep);
  float shade = mix(clamp(1. + lump * .5 + relief * 1.1, .5, 1.5), 1., ash);
  return vec4(light.rgb / max(light.a, .01) * shade, 1.) * cover;
}
vec4 smoothed(vec2 cell, vec2 part) {
  vec2 corner = floor(cell) - .5;
  vec3 row = vec3(1. / (2. - part.x), 2.5, 4.) + corner.x;
  vec3 column = vec3(1. / (2. - part.y), 2.5, 4.) + corner.y;
  vec3 across = vec3(2. - part.x, 2., part.x) * .25;
  vec3 up = vec3(2. - part.y, 2., part.y) * .25;
  vec4 light = vec4(0.);
  for (int tap = 0; tap < 9; tap++)
    light += texture(uLight, vec2(row[tap % 3], column[tap / 3]) * uTexel) * across[tap % 3] * up[tap / 3];
  return light;
}
const float OVER_LAND = 28.;
const float SUMMIT = 1000.;
float landAlong(vec3 d) {
  float drop = max(-d.y, .1);
  float far = (uEye.y - SUMMIT) / drop;
  for (int i = 0; i < 4; i++)
    far = (uEye.y - OVER_LAND - landAt(inBox((uEye.xz + d.xz * far) * METRE)) / METRE) / drop;
  return far;
}
void main() {
  vec2 at = vAt * .5 + .5;
  vec4 end = uRays * vec4(vAt, 1., 1.);
  vec3 d = normalize(end.xyz / end.w);
  if (uMoved > 0.) {
    at = drawnAt(uEye + d * 1e6);
    at = drawnAt(uEye + d * metresOf(texture(uFar, at).rg));
  }
  vec2 cell = at / uTexel - .5;
  vec2 part = fract(cell);
  vec4 light = smoothed(cell, part);
  float far = 0.;
  float ash = 0.;
  float whole = 1e-6;
  float open_ = 0.;
  vec2 sits = at / uTexel;
  ivec2 home = ivec2(floor(sits));
  vec2 off = fract(sits) - .5;
  vec2 pulls[3] = vec2[3](.5 * (.5 - off) * (.5 - off), .75 - off * off, .5 * (.5 + off) * (.5 + off));
  ivec2 most = textureSize(uFar, 0) - 1;
  for (int tap = 0; tap < 9; tap++) {
    ivec2 nook = ivec2(tap % 3, tap / 3);
    vec4 texel = texelFetch(uFar, clamp(home + nook - 1, ivec2(0), most), 0);
    float near = pulls[nook.x].x * pulls[nook.y].y;
    far += (texel.r + texel.g / 255.) * near * texel.b;
    ash += texel.a * near * texel.b;
    whole += near * texel.b;
    open_ += near * step(.002, texel.a + texel.b);
  }
  if (open_ < .999 && open_ > .001) {
    light = vec4(0.);
    for (int tap = 0; tap < 9; tap++) {
      ivec2 nook = ivec2(tap % 3, tap / 3);
      ivec2 place = clamp(home + nook - 1, ivec2(0), most);
      vec4 texel = texelFetch(uFar, place, 0);
      light += texelFetch(uLight, place, 0) * pulls[nook.x].x * pulls[nook.y].y * step(.002, texel.a + texel.b);
    }
    light /= open_;
  }
  if (light.a < .004) discard;
  ash /= whole;
  far = whole > 1e-5 ? metresOf(vec2(far / whole, 0.)) : 1e6;
  float pixel = far * length(dFdx(d));
  vec2 beyond = max(abs(at - .5) - .5, 0.);
  light *= smoothstep(.16, .04, max(beyond.x, beyond.y));
  light = uCrisp > 0. ? crisped(light, texture(uLight, at), uEye + d * far, pixel) : frayed(light, d, far, pixel, ash);
  if (light.a < .004) discard;
  far = far * .995 - 3.;
  if (uCrisp < .5) far -= min(70., far * .08) * smoothstep(-.3, -.75, gasPlace(uEye + d * far).coat) * (1. - ash);
  float yields = uYield * smoothstep(.2, .4, -d.y);
  if (yields > 0.) far = mix(far, max(far, landAlong(d)), yields);
  float deep = far * METRE * dot(d, uAhead);
  vec4 clip = uLens * vec4(0., 0., -deep, 1.);
  gl_FragDepth = clamp(clip.z / clip.w * .5 + .5, 0., 1.);
  gl_FragColor = vec4(light.rgb, light.a) * uAmount;
}
`;
