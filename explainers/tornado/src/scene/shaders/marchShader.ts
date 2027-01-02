import { LAND_GLSL } from '../geometry/land';
import { AIR_GLSL, AXIS_GLSL, FIELD_GLSL, LIT_GLSL, SKY_GLSL } from './fieldShader';

export const MARCH_FRAGMENT = /* glsl */ `
layout(location = 0) out vec4 outLight;
layout(location = 1) out vec4 outFar;
${LAND_GLSL}
${SKY_GLSL}
${FIELD_GLSL}
${LIT_GLSL}
${AIR_GLSL}
uniform mat4 uRays;
uniform vec3 uEye;
uniform vec2 uWhole;
uniform vec2 uOffset;
uniform float uStride;
uniform float uSpread;
uniform float uFrame;
uniform int uSteps;
uniform float uProbe;
uniform float uInside;
uniform vec4 uFlash;
uniform float uFlashWide;
uniform float uCurtain;
float speck(vec2 at) { return fract(52.9829189 * fract(dot(at, vec2(.06711056, .00583715)))); }
float forward(float c, float g) { return (1. - g * g) / pow(1. + g * g - 2. * g * c, 1.5); }
const vec3 DIRTY_TONE = vec3(.4, .38, .37);
const vec3 DUSK_CLOUD = vec3(.26, .4, .6);
const vec3 BOUNCE = vec3(.15, .17, .135);
const vec3 LOWSKY = vec3(.4, .55, .74);
const vec3 HIGHSKY = vec3(.3, .46, .8);
const vec3 DEEP_TONE = vec3(.74, .88, 1.08);
const vec3 RAIN_TONE = vec3(.72, .84, 1.);
const vec3 SHOWER_TONE = vec3(.36, .46, .6);
const vec3 GREY_TONE = vec3(.95, .74, .58);
const vec3 CURTAIN_TONE = vec3(.2, .33, .55);
const vec3 DUST_TONE = vec3(.44, .355, .265);
const vec3 RIM_TONE = vec3(.62, .92, 1.25);
const vec3 LOW_LIGHT = vec3(-.8, -.12, .58);
const int SEARCH = 3;
const float THICK = .075;
const float RAIN_STRIDE = 1500.;
const float SOFT_SKIN = .032;
const float RIM = 110.;
const float CLEAR_GLASS = .85;
const float LONG_STEPS = 14.;
uniform vec2 uRims;
uniform float uThread;
const vec2 THREAD_TONE = vec2(.08, .16);
const float THREAD_LOSS = 14.;
const float THREAD_BASE = .68;
const float SHADED = .34;
const float LUMPY = 900.;
const float SEEN_FUNNEL = .1;
const float SEEN_INSIDE = .4;
const float WIDE_DUST = 500.;
const vec2 DUST_STRIDE = vec2(.16, .36);
const int GROUND_TRIES = 16;
const float FAR_GROUND = 30000.;
const float PAST_EDGE = 7.;
const float STARTS = .86;
const float WELL_BEFORE = .7;
float groundAhead(vec3 d) {
  float t = 2.;
  float gap = 0.;
  for (int i = 0; i < GROUND_TRIES; i++) {
    vec3 p = uEye + d * t;
    gap = p.y - landAt(p.xz);
    if (gap < .05 + t * .0004) return t;
    t += max(gap / max(-d.y + .04, .02), 0.);
  }
  return gap > .1 + t * .0005 ? t + gap / max(-d.y, 1e-6) : t;
}
vec3 airLight(vec4 lit, float crease, float own) {
  float nook = mix(mix(.55, .4, own), mix(1.2, 1.3, own), smoothstep(.2, .8, crease));
  return (HIGHSKY * lit.g * .62 + LOWSKY * lit.b * .24 + BOUNCE * lit.a * mix(.22, .6, own)) * nook;
}
vec3 ceilingLight(vec3 p) {
  vec2 off = p.xz - shaftAxis(p.y);
  float torn = noiseAt(vec3(p.xz / 900. + uTime * vec2(.03, .011), .2), 0.).g;
  float racing = noiseAt(vec3(p.zx / 420. - uTime * vec2(.05, .02), .7), 0.).r;
  float open_ = smoothstep(1.05, .5, length(off) / shaftRadius(p.y) + (torn - .5) * .5);
  float deepIn = 1. + 1.3 * smoothstep(1300., 2200., uCeiling.x);
  return vec3(.9, .96, 1.02) * uCeiling.y * deepIn * mix(.3, 1., open_) * (.5 + .9 * racing);
}
vec3 wallLight(vec3 p, float crease) {
  float tube = shaftRadius(p.y);
  float drop = (uCeiling.x - p.y) / (tube * 3.2);
  float fall = 1. / (1. + .5 * drop + drop * drop * .32);
  vec3 tone = mix(vec3(.62, .68, .74), vec3(.95, .98, 1.), fall);
  float fold = smoothstep(.22, .8, crease);
  vec3 own = tone * uCeiling.y * (fall * mix(.1, 1.6, fold) + .05 * mix(.5, 1.4, fold));
  float top = smoothstep(.55 * tube, 0., uCeiling.x - p.y);
  return top > 0. ? mix(own, ceilingLight(p), top * .85) : own;
}
float pathLight(float depth) { return .74 * exp(-depth) + .2 * exp(-depth * .28) + .06 * exp(-depth * .07); }
const float WALL_RIM = .0035;
float wallRim(vec3 p) {
  float away = length(p.xz - uAxis.zw) / uWall.x;
  if (away > 1.15) return 0.;
  float above = (p.y - uUp.x + uWall.y * smoothstep(1.12, .62, away)) / 55.;
  return WALL_RIM * exp(-above * above) * mix(.16, 1., smoothstep(.62, .95, away)) * smoothstep(1.15, 1.05, away);
}
void main() {
  vec2 at = (floor(gl_FragCoord.xy) * uStride + uOffset + .5) / uWhole * 2. - 1.;
  vec4 end = uRays * vec4(at, 1., 1.);
  vec3 d = normalize(end.xyz / end.w);
  vec3 a = (BOX_FROM - uEye) / d;
  vec3 b = (BOX_FROM + BOX_SIZE - uEye) / d;
  vec3 near = min(a, b);
  vec3 past = max(a, b);
  float t = max(max(max(near.x, near.y), near.z), 0.);
  float last = min(min(past.x, past.y), past.z);
  outLight = vec4(0.);
  outFar = vec4(0., 0., 0., 1.);
  float first = 0.;
  bool low = d.y < .012 && uEye.y < 3000.;
  if (low) {
    float hit = groundAhead(normalize(d + vec3(0., PAST_EDGE * uSpread, 0.)));
    last = min(last, hit + 6. + (.05 + hit * .0004) / max(-d.y, .003));
    low = hit < FAR_GROUND;
    if (low) outFar.r = DAMP_REACH * .001;
  }
  float damp = dampAhead(uEye, d);
  float veil = uDamp.x > 0. ? 1. - clearAir(damp) : 0.;
  if (last <= t) return;
  float jitter = speck(floor(gl_FragCoord.xy) + uFrame * 5.588238);
  float facing = dot(d, uSun);
  float glint = .72 + .28 * (.6 * forward(facing, .55) + .4 * forward(facing, -.2));
  vec3 light = vec3(0.);
  float clear = 1.;
  float sum = 0.;
  float weight = 0.;
  float dark = 0.;
  float used = 0.;
  float pace = 400.;
  t += jitter * 20.;
  float outer = t;
  float inner = t;
  int search = 0;
  float wetFrom = t;
  float wetThere = 0.;
  bool within = false;
  Field field = Field(1e4, 70., .5, 0., 0., 0., 0., 1e4, 1., 0.);
  float freeTo = -1.;
  for (int i = 0; i < uSteps; i++) {
    if (t >= last) break;
    used += 1.;
    vec3 p = uEye + d * t;
    if (uInside > 0. && p.y > uCeiling.x) {
      t = min(t, max((uCeiling.x - uEye.y) / max(d.y, .05), 0.));
      light += clear * ceilingLight(uEye + d * t);
      sum += clear * t;
      weight += clear;
      clear = 0.;
      break;
    }
    if (uGlass > CLEAR_GLASS && uInside < .5 && t < uRims.x) {
      float apart = length(p.xz - uAxis.zw) - uFunnel.y * 2.2 - uDust.y * 4. - 300.;
      if (apart > 100.) {
        t += min(apart, uRims.x - t);
        continue;
      }
    }
    float grain = t * uSpread;
    if (t >= freeTo || search > 0 || uGlass > 0.) {
      if (uInside > 0.) field = tubeAt(p, d, grain * .7);
      else field = fieldAt(p, grain * .7, d.y);
      freeTo = field.gap > 0. ? t + field.stride : t;
    } else if (p.y < uUp.x) {
      field.rain = stormAt(p).b;
    }
    float edge = max(field.edge, grain * 1.6);
    bool solid = field.gap <= 0.;
    if (search > 0) {
      if (solid) inner = t;
      else outer = t;
      search -= 1;
      t = search > 0 ? mix(outer, inner, .5) : inner;
      within = true;
      continue;
    }
    if (solid && !within && t - outer > edge * .25 && (uGlass < PLAIN.y || field.skin > 0.)) {
      inner = t;
      t = mix(outer, inner, .5);
      search = SEARCH;
      continue;
    }
    within = solid;
    outer = t;
    bool dusty = uDust.x > 0. && uInside < .5 && length(p.xz - uAxis.xy) < uDust.y * 8. + 1000.;
    vec3 above = p;
    if (dusty) above.y -= landNear(p.xz);
    float dust = dusty ? dustAt(above, grain * .7, true) : 0.;
    float rain = field.rain > .004 ? rainAt(p, field.rain, max(grain, pace * .4)) : 0.;
    float deep = -field.gap / edge;
    float stride = solid && uGlass < .5 ? max(edge * .28, grain * .8) * (1. + LONG_STEPS * uGlass * (1. - field.skin)) * (1. + 1.5 * clamp(deep - 1., 0., 3.)) * (1. + 1.4 * (1. - clear)) : freeTo - t + grain * .6 + max(edge * .25, min(t * .016, 140.));
    if (dusty) {
      float shell = dustShell(above);
      float through = uDust.z * (dust > .0006 ? DUST_STRIDE.x : DUST_STRIDE.y);
      if (above.y < uDust.z * .34) through = min(through, uDust.z * .1 / max(abs(d.y), .22));
      through *= clamp(uDust.y / WIDE_DUST, 1., 5.);
      stride = min(stride, shell > 0. ? shell * .9 + 3. + grain : through + grain * .6);
    }
    if (uGlass > 0.) {
      field.rim -= (noiseAt(ASKEW * p / 5200., .01).r - .46) * LUMPY * (1. - field.skin) * (1. - field.ice);
      if (t >= uRims.x) stride = mix(stride, max(abs(field.rim) * .6, RIM * mix(2.4, .5, smoothstep(uRims.x, uRims.y * .7, t))) + grain, smoothstep(0., .5, uGlass));
    }
    if (p.y < uUp.x) stride = min(stride, RAIN_STRIDE);
    if (rain > 0.) stride = min(stride, clamp(.3 / rain, 260., 900.));
    float late = max(used / float(uSteps) - .45, 0.) / .55;
    if (!solid) stride = max(stride * (1. + 9. * late * late), (last - t) * late * late * late * late * .35);
    stride = min(stride * (.85 + .3 * jitter), last - t + .5);
    pace = stride;
    float wetHere = rain;
    rain = .5 * (wetHere + wetThere) * max(t - wetFrom, 0.) / stride;
    wetFrom = t;
    wetThere = wetHere;
    float loss = clamp(deep, 0., 1.) * mix(1., uBody, field.skin) * mix(mix(THICK, SOFT_SKIN, max(field.skin, step(p.y, uUp.x + 200.) * .6)) * clamp(34. / edge, 1., 3.), .0016, field.ice) * min(1., 90. / grain) * (1. + THREAD_LOSS * uThread * field.skin);
    float rim = 0.;
    if (uGlass > 0.) {
      loss *= mix(exp(-9. * uGlass) * (1. - uGlass), mix(1., uInside > .5 ? SEEN_INSIDE : SEEN_FUNNEL, uGlass), field.skin);
      rain *= 1. - mix(.7, .15, uGathered) * uGlass;
      if (t < uRims.x && uInside < .5) rain *= 1. - smoothstep(.4, CLEAR_GLASS, uGlass);
      float wide = RIM * mix(1., .25, field.skin);
      float shell = exp(-field.rim * field.rim / (wide * wide));
      float slope = shell > .004 ? clamp(abs(stormAt(p + d * 260.).r * 1000. - stormAt(p - d * 260.).r * 1000.) / 520., 0., 1.) : 1.;
      rim = shell * .0015 * uGlass * smoothstep(uRims.x, uRims.y, t) * mix(.06, 1., pow(1. - slope, 3.)) * (1. - .5 * field.ice) * mix(1., .42, uGathered);
      if (uGathered > 0.) rim += uGathered * uGlass * wallRim(p);
      if (uInside < .5 && p.y < uFunnel.w && p.y > uFunnel.z && field.gap < 200.) {
        float round_ = radiusAt(p.y);
        float skinned_ = (length(p.xz - axisAt(p.y)) - round_ * .92) / (round_ * .16 + 6.);
        rim += uGlass * uBody * smoothstep(1., .7, p.y / uFunnel.w) * exp(-skinned_ * skinned_) * .5 / (round_ + 25.);
      }
    }
    float whole = loss + dust + rain + rim;
    if (whole * stride > .0006) {
      vec4 lit = litAt(p);
      float depth = lit.r;
      float shade = 0.;
      if (loss > dust + rain) {
        float dim = smoothstep(.8, 3., depth) * (1. - field.skin);
        vec3 way = normalize(mix(uSun, LOW_LIGHT, dim));
        float reach = max(mix(edge * 1.6, 24., field.skin), grain * 2.);
        int taps = clear < .2 || uInside > 0. || (uGlass > PLAIN.y && field.skin <= 0.) ? 0 : clear < .6 ? 1 : 2;
        for (int tap = 0; tap < taps; tap++) {
          float far = tap == 0 ? reach : reach * 3.6;
          float gap = fieldAt(p + way * far, tap == 0 ? grain * 1.6 : grain * 3., 0.).gap;
          shade += tap == 0 ? clamp(-gap / (edge * 1.5), 0., 1.) * 1.1 : clamp(-gap / (edge * 3.), 0., 1.) * 1.7;
        }
        shade *= mix(1., .35, field.ice) * mix(1. - smoothstep(PLAIN.x, PLAIN.y, uGlass), 1., field.skin);
        depth *= mix(1., .35, field.skin);
        lit.b *= mix(1., mix(1.3, .5, clamp(shade * .5, 0., 1.)), dim);
      } else if (dust > rain) {
        shade = length(p.xz - uAxis.xy) < uDust.y * 1.3 ? dustAt(above + uSun * uDust.z * .28, grain * 3., false) * 200. : .3;
        depth *= .3;
      }
      float sun = pathLight(depth + shade) * mix(1., .78, (1. - field.skin) * smoothstep(900., 200., p.y - uUp.x));
      vec3 air = airLight(lit, field.crease, field.skin);
      if (field.skin > 0. && loss > 0.) {
        float sunward = dot(normalize(p.xz - axisAt(p.y)), normalize(uSun.xz));
        float dirty = smoothstep(260., 560., uFunnel.x) * field.skin * (1. - .85 * field.pale);
        air *= mix(vec3(1.), DIRTY_TONE, dirty);
        sun *= 1. - .8 * dirty;
        air *= mix(1., SHADED + (1.1 - SHADED) * smoothstep(-1., .7, sunward), field.skin);
        sun *= mix(1., SHADED + (1. - SHADED) * smoothstep(-.8, .3, sunward), field.skin);
        sun *= mix(1., THREAD_TONE.x, uThread * field.skin);
        air *= mix(1., THREAD_TONE.y, uThread * field.skin);
      }
      air *= 1. - THREAD_BASE * uThread * smoothstep(uUp.x + 700., uUp.x - 60., p.y) * (1. - field.skin) * step(rain + dust, loss);
      vec3 warmth = mix(SUN_TONE, DEEP_TONE, smoothstep(.4, 3., depth + shade));
      vec3 white = warmth * sun * glint * 1.16 * mix(1., mix(.72, 1.12, smoothstep(.3, .7, field.crease)), field.skin) + air;
      white *= 1. - .32 * smoothstep(5000., 13000., uEye.y);
      if (uInside > 0.) white = wallLight(p, field.crease);
      if (uFlash.w > 0.) {
        vec3 gap = p - uFlash.xyz;
        white += vec3(.72, .8, 1.) * mix(.35, 1.5, field.crease) * uFlash.w * exp(-dot(gap, gap) / (uFlashWide * uFlashWide));
      }
      vec3 own = white * loss + white * DUST_TONE * dust + (warmth * sun * .8 * glint + air * .9) * mix(mix(mix(SHOWER_TONE, RAIN_TONE, uForm.x), CURTAIN_TONE, uCurtain), GREY_TONE, uGathered) * rain;
      vec3 tone = (own * mix(vec3(1.), DUSK_CLOUD, uGlass) + RIM_TONE * rim) / whole;
      float take = 1. - exp(-whole * stride);
      light += clear * take * tone;
      sum += clear * take * t;
      weight += clear * take;
      dark += clear * take * field.skin * uThread;
      clear *= 1. - take;
      if (first <= 0. && clear < STARTS) first = t;
      if (clear < .02) {
        clear = 0.;
        break;
      }
    }
    t += stride;
  }
  bool spent = uGlass < .1 && clear > .05 && used > float(uSteps) - 1.5;
  if (spent && uEye.y + d.y * t < uUp.x) t = d.y > 0. ? max(t, (uUp.x + 60. - uEye.y) / d.y) : last;
  if (spent && uInside > 0.) {
    t = max(t, min((uCeiling.x - uEye.y) / max(d.y, .05), last));
    light += clear * ceilingLight(uEye + d * t);
    sum += clear * t;
    weight += clear;
    clear = 0.;
    spent = false;
  }
  Field met = Field(1e4, 0., .5, 0., 0., 0., 0., 0., 0., 0.);
  if (spent && t < last) met = fieldAt(uEye + d * t, t * uSpread, d.y);
  if (met.gap < 400.) {
    vec4 lit = litAt(uEye + d * t);
    light += clear * (SUN_TONE * pathLight(lit.r + 2.5) * glint * .8 + airLight(lit, met.crease - .05, 0.));
    sum += clear * t;
    weight += clear;
    clear = 0.;
  }
  if (uProbe > 0.) {
    outLight = vec4(vec3(used / 128.), 1.);
    outFar = vec4(.001, 0., 0., 1.);
    return;
  }
  float cover = min((1. - clear) * 1.02, 1.);
  float far = cover > .002 ? sum / max(weight, 1e-4) : DAMP_REACH;
  vec3 tone = light / max(1. - clear, 1e-4);
  float behind = 0.;
  if (uInside > 0. && cover > .5) {
    outLight = vec4(mix(vec3(.16, .172, .184) * uCeiling.y * mix(1., 4.6, smoothstep(1200., 4500., far)), tone, exp(-far / 2600.)) * cover, cover);
  } else {
    vec3 seen = throughAir(tone, uEye, d, far * (1. - .75 * dark / max(weight, 1e-4))) * cover;
    behind = low ? 0. : veil * (1. - cover);
    if (behind > 0.) seen += airAhead(uEye, d, damp) * behind;
    outLight = vec4(seen, cover + behind);
  }
  if (outLight.a < .002) return;
  if (first <= 0. && low && cover > .002) {
    float land = groundAhead(normalize(d - vec3(0., PAST_EDGE * uSpread, 0.)));
    first = far < land * WELL_BEFORE ? far : DAMP_REACH;
  }
  outFar = vec4((behind > cover ? DAMP_REACH : first > 0. ? first : far) * .001, 0., 0., 1.);
}
`;

export const RESOLVE_FRAGMENT = /* glsl */ `
layout(location = 0) out vec4 outLight;
layout(location = 1) out vec4 outFar;
uniform sampler2D uNew;
uniform sampler2D uNewFar;
uniform sampler2D uOld;
uniform sampler2D uOldFar;
uniform mat4 uRays;
uniform mat4 uDrawn;
uniform vec3 uEye;
uniform vec2 uWhole;
uniform vec2 uOffset;
${AXIS_GLSL}
uniform vec4 uUp;
uniform vec4 uTower;
uniform float uTowerTurn;
uniform float uMeso;
uniform float uStride;
uniform float uCount;
uniform float uNews;
uniform float uPassed;
uniform float uStormPassed;
uniform float uMoved;
uniform float uShifted;
uniform float uFrame;
const float EVEN_SHARE = .035;
const float NEW_SHARE = .2;
const float NEARNESS = .8;
const float NEWS_SHARE = .6;
vec2 drawnAt(vec3 p) {
  vec4 clip = uDrawn * vec4(p, 1.);
  return clip.xy / max(clip.w, 1e-3) * .5 + .5;
}
void main() {
  ivec2 here = ivec2(gl_FragCoord.xy);
  ivec2 stride = ivec2(int(uStride));
  ivec2 cell = here / stride;
  ivec2 sub = here - cell * stride;
  ivec2 most = textureSize(uNew, 0) - 1;
  cell = min(cell, most);
  vec2 soft = ((vec2(here) - uOffset) / uStride + .5) / vec2(textureSize(uNew, 0));
  vec4 rough = texture(uNew, soft);
  ivec2 corner = ivec2(floor(soft * vec2(most + 1) - .5));
  float roughFar = 0.;
  for (int n = 0; n < 4; n++) {
    float tap = texelFetch(uNewFar, clamp(corner + ivec2(n & 1, n >> 1), ivec2(0), most), 0).r;
    if (tap > 0. && (roughFar <= 0. || tap < roughFar)) roughFar = tap;
  }
  bool mine = sub == ivec2(uOffset);
  float freshFar = texelFetch(uNewFar, cell, 0).r;
  if (uCount < .5) {
    outLight = rough;
    outFar = vec4(roughFar, 0., 0., 1.);
    return;
  }
  vec2 at = gl_FragCoord.xy / uWhole;
  vec4 old = texelFetch(uOld, here, 0);
  float oldFar = texelFetch(uOldFar, here, 0).r;
  float lively = 0.;
  if (uMoved > 0. || uPassed > 0.) {
    vec4 end = uRays * vec4(at * 2. - 1., 1., 1.);
    vec3 d = normalize(end.xyz / end.w);
    float far = roughFar > 0. ? roughFar * 1000. : 1e6;
    vec3 p = uEye + d * far;
    float radius = max(radiusAt(p.y), 30.);
    vec2 off = p.xz - axisAt(p.y);
    float r = length(off);
    float near = smoothstep(2.2, 1.2, r / max(radius, 120.)) * step(p.y, uFunnel.w + 200.);
    float turn = mix(uStormPassed * uMeso * smoothstep(5000., 2500., r) * step(p.y, uUp.x + 400.), uPassed * whirlAt(r, radius), near);
    vec2 was = vec2(off.x * cos(turn) - off.y * sin(turn), off.x * sin(turn) + off.y * cos(turn));
    p.xz += was - off;
    vec2 tower = uTower.xy + uTower.zw * uUp.z * max(p.y - uUp.x, 0.);
    vec2 round_ = p.xz - tower;
    float circling = uStormPassed * uTowerTurn * smoothstep(5200., 3900., length(round_)) * smoothstep(uUp.x, uUp.x + 500., p.y);
    vec2 came = vec2(round_.x * cos(circling) - round_.y * sin(circling), round_.x * sin(circling) + round_.y * cos(circling));
    p.xz = tower + came;
    turn += circling;
    p.y -= uPassed * uWhirl.z * .35 * near;
    vec2 then = uMoved > 0. || turn != 0. ? drawnAt(p) : at;
    if (any(lessThan(then, vec2(0.))) || any(greaterThan(then, vec2(1.)))) {
      outLight = rough;
      outFar = vec4(roughFar, 0., 0., 1.);
      return;
    }
    lively = clamp(length((then - at) * uWhole) * .1, 0., .5);
    old = texture(uOld, then);
    oldFar = texture(uOldFar, then).r;
    vec2 loose = fract(vec2(52.9829189, 41.7320141) * fract(dot(vec2(here) + uFrame * 5.588238, vec2(.06711056, .00583715))));
    ivec2 middle = ivec2(floor(soft * vec2(most + 1) - .5 + loose));
    vec4 low = vec4(1e3);
    vec4 high = vec4(-1e3);
    for (int n = 0; n < 9; n++) {
      vec4 tap = texelFetch(uNew, clamp(middle + ivec2(n % 3, n / 3) - 1, ivec2(0), most), 0);
      low = min(low, tap);
      high = max(high, tap);
    }
    vec4 room = (high - low) * .6 + .012;
    old = clamp(old, rough - room, rough + room);
  }
  float share = mine ? max(1. / (floor(uCount / (uStride * uStride)) + 1.), .05) : 0.;
  if (uPassed > 0. || uMoved > 0.) {
    vec2 off = abs(mod(vec2(sub) - uOffset + uStride * .5, uStride) - uStride * .5);
    share = max(mix(EVEN_SHARE, NEW_SHARE, exp(-dot(off, off) * NEARNESS)), lively);
  }
  outLight = mix(old, rough, max(share, uNews * NEWS_SHARE));
  float keptFar = mine && freshFar > 0. ? freshFar : oldFar > 0. ? oldFar : roughFar;
  outFar = vec4(uShifted > 0. && roughFar > 0. ? roughFar : keptFar, 0., 0., 1.);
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
uniform sampler2D uOld;
uniform sampler2D uOldFar;
uniform mat4 uRays;
uniform mat4 uLens;
uniform vec3 uAhead;
uniform vec2 uWhole;
uniform float uAmount;
varying vec2 vAt;
const float LEAST_FAR = 80.;
const float LAID_NEAR = .95;
const float LAID_FAR = .9;
vec4 sharp(vec2 at) {
  vec2 cell = at * uWhole - .5;
  vec2 f = fract(cell);
  vec2 corner = floor(cell) + .5;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f));
  vec2 w1 = 1. + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (.5 + f * (2. - 1.5 * f));
  vec2 w3 = f * f * (-.5 + .5 * f);
  vec2 w12 = w1 + w2;
  vec2 mid = (corner + w2 / w12) / uWhole;
  vec2 low = (corner - 1.) / uWhole;
  vec2 high = (corner + 2.) / uWhole;
  vec4 sum = texture2D(uOld, mid) * w12.x * w12.y;
  sum += texture2D(uOld, vec2(mid.x, low.y)) * w12.x * w0.y;
  sum += texture2D(uOld, vec2(low.x, mid.y)) * w0.x * w12.y;
  sum += texture2D(uOld, vec2(high.x, mid.y)) * w3.x * w12.y;
  sum += texture2D(uOld, vec2(mid.x, high.y)) * w12.x * w3.y;
  float whole = w12.x * w12.y + w12.x * w0.y + w0.x * w12.y + w3.x * w12.y + w12.x * w3.y;
  return max(sum / whole, 0.);
}
vec4 without(vec4 light, vec2 at, vec2 aside) {
  vec4 a = texture2D(uOld, at - aside);
  vec4 b = texture2D(uOld, at + aside);
  return clamp(light, min(a, b), max(a, b));
}
vec4 withoutDots(vec4 light, vec2 at) {
  vec2 texel = 1. / uWhole;
  return without(without(light, at, vec2(texel.x, 0.)), at, vec2(0., texel.y));
}
void main() {
  vec2 at = vAt * .5 + .5;
  vec4 light = withoutDots(sharp(at), at);
  light.a = min(light.a, 1.);
  if (light.a < .003) discard;
  vec4 end = uRays * vec4(vAt, 1., 1.);
  vec3 d = normalize(end.xyz / end.w);
  float far = texture2D(uOldFar, at).r * 1000.;
  far = max(far * mix(LAID_NEAR, LAID_FAR, smoothstep(600., 2600., far)) - 2., LEAST_FAR);
  vec4 clip = uLens * vec4(0., 0., -far * dot(d, uAhead), 1.);
  gl_FragDepth = clamp(clip.z / clip.w * .5 + .5, 0., .99999);
  gl_FragColor = light * uAmount;
}
`;
