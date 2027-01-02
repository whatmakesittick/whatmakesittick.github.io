import { HAZE_M } from '../constants';
import { BOX_GLSL } from './bakeShader';
import { f } from './text';

export const VORTICES = 4;
export const RING_SHARE = 1.02;

export const SKY_GLSL = /* glsl */ `
uniform vec3 uSun;
const float HAZE = ${f(HAZE_M)};
const vec3 SUN_TONE = vec3(1., .925, .8);
const vec3 ZENITH = vec3(.085, .2, .5);
const vec3 HORIZON = vec3(.62, .73, .84);
const vec3 DUSK_ZENITH = vec3(.011, .03, .085);
const vec3 DUSK_HORIZON = vec3(.1, .2, .36);
const vec3 DUSK_LIGHT = vec3(.075, .13, .35);
const float THIN_AIR = 2600.;
const float HIGH_AIR = .1;
uniform float uGlass;
vec3 duskLight() { return mix(vec3(1.), DUSK_LIGHT, uGlass); }
vec3 skyAt(vec3 d) {
  float up = max(d.y, 0.);
  float glint = max(dot(d, uSun), 0.);
  vec3 tone = mix(HORIZON, ZENITH, 1. - exp(-up * 3.3));
  tone = mix(tone, vec3(1.02, 1.01, .97), exp(-up * 12.) * .6);
  tone += SUN_TONE * (.16 * pow(glint, 6.) + .5 * pow(glint, 90.));
  return uGlass > 0. ? mix(tone, mix(DUSK_HORIZON, DUSK_ZENITH, 1. - exp(-up * 4.2)), uGlass) : tone;
}
float hazeReach(float low, float high, float far) {
  float from = max(low, 0.);
  float rise = max(high, 0.) - from;
  float thick = exp(-from / THIN_AIR);
  float mean = abs(rise) < 8. ? thick : THIN_AIR * (thick - exp(-(from + rise) / THIN_AIR)) / rise;
  return far * mix(HIGH_AIR, 1., mean);
}
vec3 hazed(vec3 tone, vec3 eye, vec3 d, float far) {
  vec3 air = skyAt(normalize(vec3(d.x, max(d.y, .015), d.z)));
  return mix(air * .86, tone, exp(-hazeReach(eye.y, eye.y + d.y * far, far) / HAZE));
}
`;

export const LIT_GLSL = /* glsl */ `
uniform highp sampler3D uLit;
const float LEAST_LOW_LIGHT = .2;
vec4 litAt(vec3 p) {
  vec4 lit = textureLod(uLit, (p - BOX_FROM) / BOX_SIZE, 0.);
  return vec4(lit.rg, max(lit.b, LEAST_LOW_LIGHT), lit.a);
}
`;

export const AIR_GLSL = /* glsl */ `
uniform vec2 uDamp;
const float DAMP_REACH = 13000.;
const float DAMP_TOP = 2400.;
vec4 airLitAt(vec3 p) {
  vec3 off = (p - BOX_FROM) / BOX_SIZE;
  float inside = smoothstep(0., .05, min(min(off.x, off.z), min(1. - off.x, 1. - off.z)));
  return mix(vec4(0., 1., 1., 1.), litAt(p), inside);
}
vec3 airTone(vec4 lit) {
  return SUN_TONE * exp(-lit.r) * .8 + vec3(.47, .54, .66) * lit.b * .5 + vec3(.34, .44, .58) * lit.g * .2;
}
float dampAhead(vec3 eye, vec3 d) { return d.y > 0. ? min(DAMP_REACH, max(DAMP_TOP - eye.y, 0.) / d.y) : DAMP_REACH; }
float clearAir(float far) { return exp(-min(far, DAMP_REACH) * uDamp.x); }
vec3 airAhead(vec3 eye, vec3 d, float far) {
  float reach = min(far, DAMP_REACH);
  vec3 sum = vec3(0.);
  float whole = 0.;
  for (int i = 0; i < 3; i++) {
    float t = reach * (float(i) + .5) / 3.;
    float weight = exp(-t * uDamp.x);
    vec3 p = eye + d * t;
    sum += airTone(airLitAt(vec3(p.x, clamp(p.y, 60., 2500.), p.z))) * weight;
    whole += weight;
  }
  return sum / whole * duskLight();
}
vec3 throughAir(vec3 tone, vec3 eye, vec3 d, float far) {
  vec3 near = uDamp.x > 0. ? mix(airAhead(eye, d, far), tone, clearAir(far)) : tone;
  return hazed(near, eye, d, max(far - DAMP_REACH * uDamp.y, 0.));
}
`;

export const AXIS_GLSL = /* glsl */ `
uniform vec4 uFunnel;
uniform vec4 uAxis;
uniform vec4 uBend;
uniform vec4 uWhirl;
uniform vec2 uBreak;
uniform float uLeastWide;
vec2 axisAt(float y) {
  float u = clamp(y / uFunnel.w, 0., 1.);
  vec2 straight = mix(uAxis.xy, uAxis.zw, u * u * (1.6 - .6 * u));
  vec2 wave = vec2(sin(y * .0071 + 1.3), cos(y * .0093)) * sin(u * 3.1416);
  return straight + uBend.xy * sin(u * 3.1416) + wave * uBend.z * 70.;
}
float radiusAt(float y) {
  float u = clamp(y / uFunnel.w, 0., 1.);
  float flare = smoothstep(.66, 1., u);
  float r = uFunnel.x + (uFunnel.y - uFunnel.x) * (.55 * u + .45 * pow(u, 2.4)) + uFunnel.y * 1.15 * flare * flare * (1. - uBend.z);
  float tip = uFunnel.z;
  float whole = smoothstep(uBreak.y, uBreak.y + 140., abs(y - uBreak.x));
  return max(r, uLeastWide) * sqrt(smoothstep(tip - 5., tip + 170. + max(tip, 0.) * .5, y) * whole);
}
float whirlAt(float r, float radius) { return uWhirl.z / max(r, max(max(radius * .8, uWhirl.y), 40.)); }
`;

export const FIELD_GLSL = /* glsl */ `
${BOX_GLSL}
${AXIS_GLSL}
uniform highp sampler3D uNoise;
uniform highp sampler3D uStorm;
uniform vec4 uTower;
uniform vec4 uUp;
uniform vec4 uDust;
uniform vec4 uWall;
uniform vec2 uCeiling;
uniform vec2 uShaft;
uniform float uCore;
uniform float uTime;
uniform float uStormTime;
uniform float uSpin;
uniform float uBody;
uniform float uTurn;
uniform float uLowTurn;
uniform float uRise;
uniform float uWetness;
uniform vec4 uForm;
uniform float uGathered;
const mat3 ASKEW = mat3(.74, .48, -.47, -.35, .87, .34, .57, -.09, .81);
const mat3 ACROSS = mat3(.36, -.8, .48, .48, .6, .64, -.8, 0., .6);
const float BULGE = 640.;
const vec2 MEAN = vec2(0., .5);
const float CYCLE = 5.;
const float HANG = 300.;
const vec2 GIANT = vec2(260., 520.);
const float SECTOR = 6.28319 / ${f(VORTICES)};
const vec2 TAIL = vec2(.77, -.64);
const float TAIL_LONG = 3000.;
const vec2 PLAIN = vec2(.12, .45);
struct Field {
  float gap;
  float edge;
  float crease;
  float ice;
  float rain;
  float dust;
  float skin;
  float rim;
  float stride;
  float pale;
};
vec4 noiseAt(vec3 at, float cells) { return textureLod(uNoise, at, max(log2(cells * 128.), 0.)); }
vec2 turned(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(v.x * c - v.y * s, v.x * s + v.y * c);
}
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.) / k;
  return min(a, b) - h * h * k * .25;
}
vec4 stormAt(vec3 p) { return textureLod(uStorm, (p - BOX_FROM) / BOX_SIZE, 0.); }
vec2 domed(vec3 q, float grain, float calm) {
  vec4 big = noiseAt(ASKEW * q / 6400., grain / 6400.);
  vec4 small = noiseAt(ACROSS * q / 1650. + big.gar * .16, grain / 1650.);
  float out_ = (big.r - .46) * 1050. + (big.g - .5) * 500. + (small.r - .46) * 300.;
  float crease = big.r * .55 + small.r * .45;
  if (grain < 32.) {
    vec4 least = noiseAt(q.zxy / 430. + small.gar * .2, grain / 430.);
    out_ += (least.r - .46) * 84.;
    crease = crease * .8 + least.r * .2;
  }
  return vec2(out_ * calm, crease);
}
const vec2 BANDED = vec2(1500., 9500.);
const float BAND_HIGH = 1500.;
const float BAND_TURNS = 3.;
const float BAND_RISES = 1.5;
vec2 banded(vec2 round_, float y, float grain) {
  vec4 warp = noiseAt(vec3(round_ / 7000., y / 5200.).xzy, grain / 5200.);
  float high = y / BAND_HIGH + atan(round_.y, round_.x) * BAND_TURNS / 6.28319 + (warp.g - .5) * .55;
  float wave = sin(high * 6.28319);
  float ridge = sin(high * 6.28319 + .8 * wave);
  float own = 1.35 * smoothstep(.4, .53, warp.r);
  return vec2(ridge, ridge) * own * .5;
}
vec2 fibres(vec3 p, float grain) {
  vec2 wind = uTower.zw;
  vec3 q = vec3(dot(p.xz, wind) - uStormTime * 18., p.y * 2.2, dot(p.xz, vec2(-wind.y, wind.x)));
  vec4 big = noiseAt(q * vec3(.00005, .00016, .00013), grain * .00013);
  vec4 small = noiseAt(q * vec3(.00018, .0006, .00052) + big.gar * .2, grain * .0005);
  return vec2((big.g - .5) * 1500. + (small.g - .5) * 620., big.g);
}
vec2 spiralled(vec3 p, float grain) {
  vec2 rel = p.xz - uAxis.zw;
  float r = length(rel);
  vec2 q = turned(rel, uLowTurn - .8 * log(max(r, 260.) / 900.));
  vec4 big = noiseAt(vec3(q.x, p.y * 1.2, q.y) / 3100., grain / 3100.);
  vec4 small = noiseAt(vec3(q.y, p.y * 1.3, q.x) / 820. + big.gar * .18, grain / 820.);
  float least = grain < 24. ? noiseAt(vec3(q.x, p.y, q.y) / 230. + small.gar * .25, grain / 230.).g - .5 : 0.;
  float ragged = smoothstep(.55, 1., r / uWall.x) * smoothstep(2.1, 1.2, r / uWall.x) * smoothstep(1., 100., uWall.y);
  float out_ = (big.g - .5) * 380. + (small.g - .5) * mix(130., 420., ragged) + (small.r - .5) * mix(20., 110., ragged) + least * mix(26., 150., ragged);
  return vec2(out_ * mix(.14, 1., smoothstep(9000., 2600., r)), .47 + (small.g - .5) * mix(.8, 1.3, ragged) + least * mix(.3, .8, ragged));
}
vec2 skinned(vec3 p, vec2 off, float r, float radius, float grain) {
  float omega = whirlAt(r, radius);
  float sum = 0.;
  float crease = 0.;
  float whole = 0.;
  float girth = uFunnel.x + uFunnel.y;
  float size = clamp(girth * 1.7, 200., 3200.);
  float twist = 1.9 / max(girth, 240.);
  for (int phase = 0; phase < 2; phase++) {
    float clock = uTime / CYCLE + .5 * float(phase);
    float part = fract(clock);
    float share = 1. - abs(2. * part - 1.);
    float age = (part - .5) * CYCLE;
    float seed = floor(clock) * .37 + float(phase) * .5;
    vec2 q = turned(off, omega * age + p.y * twist);
    vec3 at = vec3(q.x, (p.y - age * uWhirl.z * .35) * .24, q.y);
    vec4 big = noiseAt(at / size + seed, grain / size);
    vec4 small = noiseAt(at.zxy * 3.75 / size + big.gar * .3 + seed, grain * 3.75 / size);
    float lead = smoothstep(.35, .65, share);
    float least = grain < 9. && lead > 0. ? noiseAt(at.yzx * 14. / size + small.gar * .35 + seed, grain * 14. / size).g - .5 : 0.;
    sum += share * ((big.g - .5) * 1.15 + (small.g - .5) * .5) + lead * least * .3;
    crease += share * (small.g * .34 + big.g * .36 + .15) + lead * least * .24;
    whole += share * share;
  }
  float even = 1. / sqrt(whole);
  return vec2(sum * even, .5 + (crease - .5) * even);
}
const float BEFORE_GIANT = 1.16;
float ringed(vec2 off, float y, float radius) {
  float giant = smoothstep(GIANT.x, GIANT.y, uFunnel.x);
  float turn = atan(off.y, off.x) + uSpin + y * .0022 * mix(1., .35, giant);
  float near = (fract(turn / SECTOR + .5) - .5) * SECTOR;
  float out_ = mix(${f(RING_SHARE)}, BEFORE_GIANT, giant) * uWhirl.x;
  vec2 to = length(off) * vec2(cos(near), sin(near)) - vec2(radius * out_, 0.);
  float girth = mix(.22, .36, smoothstep(0., uFunnel.w, y)) * mix(1., .42, giant);
  return length(to) - radius * mix(1., girth, smoothstep(0., .7, uWhirl.x));
}
const float SWEEP = 3.4;
float dustRim(float h) { return uDust.y * (.5 + .55 * exp(-h * 3.2) + .22 * h); }
float dustShell(vec3 p) {
  float r = length(p.xz - axisAt(max(p.y, 0.)));
  float h = clamp(p.y / uDust.z, 0., 2.);
  float body = max(r - dustRim(h) * 1.3, p.y - uDust.z * 1.95);
  return min(body, max(r - uDust.y * SWEEP, p.y - uDust.z * .34));
}
float puff(vec4 n) { return n.r * (1.6 - .6 * n.r) - .55; }
float dustAt(vec3 p, float grain, bool fine) {
  if (uDust.x <= 0. || p.y > uDust.z * 2.4 || p.y < -4.) return 0.;
  vec2 off = p.xz - axisAt(max(p.y, 0.));
  float r = length(off);
  float wide = uDust.y;
  if (r > wide * SWEEP) return 0.;
  float omega = uWhirl.z * 1.4 * uWhirl.y / (uWhirl.y * uWhirl.y + r * r);
  float h = max(p.y, 0.) / uDust.z;
  bool thickens = r < dustRim(h) * 2.15 && h < 1.9;
  if (!thickens && h > .7) return 0.;
  float lumps = 0.;
  float sway = 0.;
  float drawn = 0.;
  float whole = 0.;
  float size = uDust.z * 1.9;
  for (int phase = 0; phase < 2; phase++) {
    float clock = uTime / CYCLE + .5 * float(phase) + .25;
    float part = fract(clock);
    float share = 1. - abs(2. * part - 1.);
    float age = (part - .5) * CYCLE;
    float seed = floor(clock) * .41 + float(phase) * .5;
    vec2 q = turned(off, omega * age);
    q = turned(q, p.y * .006 + .7 * log(max(r, 20.) / wide));
    if (p.y < uDust.z * .34) {
      vec3 swept = vec3(q / max(r, 1.) * 1.3, log(max(r, 20.) / wide) * .35 + age * .05 + seed);
      drawn += (noiseAt(swept + vec3(0., 0., p.y * .004), .004).g - .5) * share;
    }
    whole += share * share;
    if (!thickens) continue;
    vec3 at = vec3(q.x, (p.y - age * 22.) * .55, q.y) / size;
    vec4 big = noiseAt(at + seed, grain / size);
    lumps += (puff(big) * .8 + (big.g - .5) * 1.5) * share;
    float lead = smoothstep(.35, .65, share);
    if (fine && lead > 0.) {
      vec4 small = noiseAt(at.zxy * 3.7 + big.gar * .3 + seed, grain * 3.7 / size);
      float here = puff(small) * .55 + (small.g - .5) * .8;
      if (grain < 5.) {
        vec4 least = noiseAt(at.yzx * 13. + small.gar * .3 + seed, grain * 13. / size);
        here += (least.g - .5) * .55 + puff(least) * .2;
      }
      lumps += here * lead;
    }
    sway += (big.g - .5) * share;
  }
  lumps /= sqrt(whole);
  drawn /= sqrt(whole);
  sway /= sqrt(whole);
  h *= 1. + sway * 1.1;
  float bent = r * (1. + sway * .95);
  float hole = smoothstep(.2, .7, r / max(uFunnel.x, 20.));
  float body = thickens ? (1. - smoothstep(.4, 1.2, bent / dustRim(h))) * hole * smoothstep(1.8, .2, h) : 0.;
  float low = exp(-max(p.y, 0.) / (uDust.z * mix(.07, .2, smoothstep(SWEEP, .8, r / wide)) * max(1. + drawn * 2., .3)));
  float streak = smoothstep(-.06, .22, drawn + lumps * .12) * smoothstep(SWEEP, 1., r / wide) * hole * low;
  float thick = clamp((body * 1.02 - .5 + lumps * 1.15) * 2.6, 0., 1.);
  return uDust.x * ((thick * thick * .034 + body * .0014) * smoothstep(0., .3, body) + streak * streak * .05);
}
float rainAt(vec3 p, float rain, float grain) {
  vec3 q = vec3(p.x - p.y * .2, p.y * .14 + uStormTime * 1.2, p.z + p.y * .06);
  float sheet = noiseAt(q / 5200., grain / 5200.).g;
  float streak = noiseAt(q.zyx * vec3(1., .3, 1.) / 1300. + .3, grain / 1300.).g;
  float drawn = 1. + .8 * uGathered;
  return rain * clamp(1. + ((sheet - .5) * 3. + (streak - .5) * 1.8) * drawn, .1, 2.6) * .0007 * uWetness;
}
Field fieldAt(vec3 p, float grain, float rise) {
  vec4 storm = stormAt(p);
  Field field = Field(0., 70., .5, storm.g, storm.b, 0., 0., 1e4, 0., 0.);
  float macro = storm.r * 1000.;
  float base = uUp.x;
  vec2 rel = p.xz - uAxis.zw;
  float away = length(rel);
  float bearing = atan(rel.y, rel.x);
  away *= 1. + .13 * sin(bearing * 2. + 1.1) + .09 * sin(bearing * 3. - .6 + uLowTurn);
  float stormGap = macro - mix(HANG, BULGE + storm.g * 500., smoothstep(-60., 500., p.y - base));
  float stormStride = max(stormGap, (base - HANG - p.y) / max(rise, .001));
  float drop = uWall.y * smoothstep(1.12, .62, away / uWall.x);
  float wall = max(base - drop - p.y, max((away - uWall.x) * .9, p.y - base - 650.));
  float out_ = clamp(dot(rel, TAIL), uWall.x * .5, uWall.x * .5 + TAIL_LONG);
  float thin = (out_ - uWall.x * .5) / TAIL_LONG;
  float tail = length(vec2(length(rel - TAIL * out_), (p.y - base + uWall.y * mix(.5, -.1, thin)) * 1.25)) - mix(330., 90., thin);
  wall = uWall.y > 1. ? smin(wall, tail, 260.) : 1e4;
  float wallGap = wall - 420.;
  float radius = radiusAt(p.y);
  vec2 off = p.xz - axisAt(p.y);
  float r = length(off);
  bool hangs = p.y > uFunnel.z - 20. && p.y < uFunnel.w + 300.;
  float funnel = hangs ? (r - radius) * .92 : 1e4;
  if (uWhirl.x > 0. && hangs) {
    float low = smoothstep(uFunnel.w * .62, uFunnel.w * .2, p.y);
    float small = ringed(off, p.y, max(radius, uFunnel.x));
    field.pale = smoothstep(40., -20., small) * smoothstep(GIANT.x, GIANT.y, uFunnel.x) * low;
    funnel = smin(mix(funnel, max(funnel, 30.) + 60., low * uWhirl.x * smoothstep(GIANT.y, GIANT.x, uFunnel.x)), small, 40.);
  }
  funnel = min(max(funnel, uBreak.y + 30. - abs(p.y - uBreak.x)), 1e4);
  float torn = mix(.07, .46, uBend.w * smoothstep(.45, .02, p.y / uFunnel.w));
  float rough = min(max(radius, 30.), 260.) * torn + 4.;
  float funnelGap = funnel - rough * 1.6;
  field.rim = smin(smin(macro, wall, 300.), funnel, 200.);
  float nearest = min(stormGap, min(wallGap, funnelGap));
  if (nearest > 0.) {
    field.gap = nearest;
    field.stride = max(min(stormStride, min(wallGap, funnelGap)), 1.);
    return field;
  }
  float gap = 1e5;
  float stride = min(stormStride > 0. ? stormStride : 1e5, funnelGap > 0. ? funnelGap : 1e5);
  float under = smoothstep(620., 40., p.y - base);
  if (stormGap <= 0. || wallGap <= 0.) {
    float detail = 1. - smoothstep(PLAIN.x, PLAIN.y, uGlass);
    vec2 tower = p.xz - uTower.xy;
    vec2 lumps = vec2(0.);
    if (detail > 0. && storm.g < .98 && under < .98) {
      float whirled = smoothstep(5200., 3900., length(tower));
      vec3 q = vec3(tower, p.y - uRise).xzy;
      if (whirled > 0.) {
        vec2 dome = domed(vec3(turned(tower, uTurn), q.y).xzy, grain, 1.) - MEAN;
        float share = uForm.x * smoothstep(uUp.x - 200., BANDED.x, p.y) * smoothstep(BANDED.y, BANDED.y * .6, p.y);
        if (share > 0.) {
          vec2 band = banded(turned(tower - uTower.zw * uUp.z * (p.y - uUp.x), uTurn), p.y - uRise * BAND_RISES, grain);
          dome = mix(dome, vec2(dome.x * .2 + band.x * 560., dome.y * .2 + band.y * 1.2), share);
        }
        lumps += dome * whirled;
      }
      if (whirled < 1.) lumps += (domed(q, grain, 1.) - MEAN) * (1. - whirled);
      lumps = lumps / sqrt(whirled * whirled + (1. - whirled) * (1. - whirled)) + MEAN;
    }
    vec2 low = detail > 0. && under > .02 ? spiralled(p, grain) : vec2(0.);
    vec2 shape = mix(lumps, low, under);
    if (detail > 0. && storm.g > .02 && under < .98) shape = mix(shape, fibres(p, grain), storm.g * (1. - under));
    shape = mix(MEAN, shape, detail);
    low *= detail;
    float body = macro - shape.x;
    float hung = wall - low.x * .75;
    gap = body;
    if (stormStride <= 0.) stride = min(stride, p.y < base ? max(body, 0.) / (max(rise, 0.) + mix(.55, 1.7, smoothstep(2.2, 1.5, away / uWall.x))) : body * .55);
    if (wallGap <= 0.) {
      gap = smin(body, hung, 220.);
      stride = min(stride, max(hung, 0.) * mix(.75, 1.6, smoothstep(.2, .05, abs(rise)) * smoothstep(0., -200., p.y - base + uWall.y)));
    } else {
      gap = min(gap, wallGap + 150.);
      stride = min(stride, wallGap + 150.);
    }
    field.crease = shape.y;
    field.ice = storm.g * (1. - .8 * under);
    field.edge = mix(mix(34., 85., under), 900., field.ice);
  }
  float hollow = (radius * uCore * smoothstep(28., 60., radius) - r) * .9;
  if (funnelGap <= 0.) {
    vec2 skin = skinned(p, off, r, radius, grain);
    float tube = funnel - skin.x * rough * 2.;
    float own = smoothstep(60., -60., tube - gap) * smoothstep(1., .62, p.y / uFunnel.w);
    field.crease = mix(field.crease, skin.y, own);
    field.edge = mix(field.edge, mix(26., 44., uBend.w * smoothstep(.5, .05, p.y / uFunnel.w)), own);
    field.skin = own * smoothstep(.92, .3, p.y / uFunnel.w);
    if (uLeastWide > 0.) field.skin = max(field.skin, smoothstep(40., -20., tube) * smoothstep(1.1, .95, p.y / uFunnel.w));
    hollow += skin.x * rough * 2.;
    field.edge = mix(field.edge, 12., own * smoothstep(.85, .65, r / max(radius, 30.)));
    field.edge = mix(field.edge, min(field.edge, radius * .4), own);
    stride = min(stride, tube * .8);
    gap = smin(gap, tube, 420. * smoothstep(.35, 1., p.y / uFunnel.w) + 8.);
  } else gap = min(gap, funnelGap + rough);
  if (p.y < uCeiling.x) gap = max(gap, mix(hollow, -1e4, smoothstep(.0, .25, uWhirl.x)));
  field.gap = gap;
  field.stride = max(stride, gap * .45);
  return field;
}
const float SHAFT = 560.;
vec2 shaftAxis(float y) {
  vec2 tower = uTower.xy + uTower.zw * uUp.z * max(y - uUp.x, 0.);
  vec2 high = mix(uAxis.zw, tower, smoothstep(800., 5000., y)) + uShaft;
  return mix(axisAt(y), high, smoothstep(uFunnel.w * .6, uFunnel.w * 1.6, y));
}
float shaftRadius(float y) { return max(mix(radiusAt(y), SHAFT, smoothstep(uFunnel.w * .95, uFunnel.w * 2.2, y)), 30.); }
Field tubeAt(vec3 p, vec3 d, float grain) {
  float radius = shaftRadius(p.y);
  vec2 axis = shaftAxis(p.y);
  vec2 off = p.xz - axis;
  float r = length(off);
  vec2 lean = (shaftAxis(p.y + 40.) - axis) / 40.;
  float core = radius * uCore;
  float fold = core * .34;
  Field field = Field(core - fold - r, 9., .5, 0., 0., 0., 1., 1e4, 0., 0.);
  float pace = max(length(d.xz - lean * d.y), .1);
  if (field.gap > 0.) {
    field.stride = field.gap * .85 / pace;
    return field;
  }
  vec2 skin = skinned(p, off, r, radius, grain);
  field.gap = core - r + skin.x * fold * 2.1;
  field.edge = 7.;
  field.crease = skin.y;
  field.stride = max(field.gap, 0.) * .55 / pace + 1.;
  return field;
}
`;
