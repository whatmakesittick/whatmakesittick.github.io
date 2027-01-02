import { LAND_GLSL } from '../../geometry/land';
import { THING_LIGHT_GLSL } from '../lightShader';
import { MOUND_GLSL } from './rubble';

export const PLANK_VERTEX = /* glsl */ `
${LAND_GLSL}
${MOUND_GLSL}
attribute vec4 aPlace;
attribute vec4 aTurn;
attribute vec4 aSize;
attribute vec4 aSeed;
attribute vec4 aTone;
uniform highp sampler2D uPlaces;
uniform float uLevel;
uniform float uSwept;
uniform float uHeap;
uniform float uTime;
uniform float uStirs;
varying vec3 vP;
varying vec3 vN;
varying vec3 vAt;
varying vec3 vHouse;
varying vec3 vTone;
varying vec3 vSize;
varying vec4 vKind;
varying vec3 vRest;
varying float vDeep;
vec4 joined(vec4 a, vec4 b) {
  return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz));
}
vec3 spun(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec4 about(vec3 axis, float angle) { return vec4(axis * sin(angle * .5), cos(angle * .5)); }
vec4 lying(vec3 size, vec4 seed) {
  vec4 down = size.y <= min(size.x, size.z) ? vec4(0., 0., 0., 1.) : size.x < size.z ? about(vec3(0., 0., 1.), 1.5708) : about(vec3(1., 0., 0.), 1.5708);
  float long_ = max(size.x, max(size.y, size.z));
  float rough = .5 / (1. + long_ * 1.3);
  vec4 wild = joined(about(vec3(1., 0., 0.), (seed.y - .5) * rough * 2.), about(vec3(0., 0., 1.), (seed.x - .5) * rough));
  return joined(about(vec3(0., 1., 0.), seed.z * 37.), joined(wild, down));
}
void main() {
  int piece = int(aPlace.w + .5);
  vec4 place = texelFetch(uPlaces, ivec2(piece, 0), 0);
  vec4 turn = texelFetch(uPlaces, ivec2(piece, 1), 0);
  float strain = texelFetch(uPlaces, ivec2(piece, 2), 0).x;
  bool litter = aSeed.w > 1.5;
  float share = litter ? 0. : place.w;
  vec3 size = aSize.xyz;
  if (litter) size *= smoothstep(aSeed.x * .7, aSeed.x * .7 + .3, place.w) * (1. - uSwept * smoothstep(26., 14., length(aPlace.xyz)) * step(.14 * smoothstep(8., 12., length(aPlace.xyz)), fract(aSeed.y * 7.)));
  vec4 own = joined(turn, aTurn);
  if (!litter && share > 0. && share < 1.) own = joined(about(normalize(aSeed.zxy - .5 + vec3(.01, .02, .03)), (aSeed.y - .3) * 9. * share * (1. - share) * aSeed.w), own);
  vec3 at = (litter ? vec3(0.) : place.xyz) + spun(turn, aPlace.xyz);
  float thin = min(size.x, min(size.y, size.z));
  float apart = smoothstep(.12, 1., share) * min(aSeed.w, 1.);
  if (apart > 0.) {
    vec2 thrown = (aSeed.xz - .5) * mix(1.6, 7., aSeed.y * aSeed.y);
    vec3 rests = vec3(at.x + thrown.x, thin * .5 + .01, at.z + thrown.y);
    vec4 flat_ = lying(size, aSeed);
    if (dot(own, flat_) < 0.) flat_ = -flat_;
    own = normalize(mix(own, flat_, apart));
    at = mix(at, rests, vec3(apart, apart * apart, apart));
  }
  float mound = moundAt(at.xz) * uHeap * (1. - uSwept);
  float lifted = fract(aSeed.y * 3.7);
  at.y += mound * lifted * (litter ? 1. : apart);
  vDeep = (1. - lifted) * smoothstep(.05, .6, mound) * (litter ? 1. : apart);
  vec3 v = position * size;
  if (strain > 0. && int(aSize.w + .5) == 3) {
    float flap = strain * (.5 + .5 * sin(uTime * (17. + 9. * aSeed.x) + aSeed.y * 40.)) * uStirs;
    v.y += (position.z * sign(aPlace.z + place.z) + .5) * .07 * flap * step(.35, aSeed.z);
  }
  vec3 q = at + spun(own, v);
  vec3 n = spun(own, normal);
  vec2 spot = outOfHouse(q.xz);
  float follow = smoothstep(.1, .8, max(share, litter ? 1. : 0.));
  float here = follow > 0. ? gradedLandAt(outOfHouse(at.xz), roadAt(outOfHouse(at.xz))) : uLevel;
  vP = vec3(spot.x, mix(uLevel, here, follow) + q.y, spot.y);
  vN = vec3(n.x * HOUSE_TURN.x + n.z * HOUSE_TURN.y, n.y, n.z * HOUSE_TURN.x - n.x * HOUSE_TURN.y);
  vAt = v;
  vHouse = q;
  vSize = size;
  vTone = aTone.rgb;
  vRest = aPlace.xyz + spun(aTurn, v) + texelFetch(uPlaces, ivec2(piece, 2), 0).yzw;
  vKind = vec4(aSize.w, aTone.w, max(apart, litter ? 1. : 0.), aSeed.x);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}
`;

export const PLANK_FRAGMENT = /* glsl */ `
${THING_LIGHT_GLSL}
uniform vec4 uOpen;
uniform float uTorn;
uniform float uSwept;
varying vec3 vP;
varying vec3 vN;
varying vec3 vAt;
varying vec3 vHouse;
varying vec3 vTone;
varying vec3 vSize;
varying vec4 vKind;
varying vec3 vRest;
varying float vDeep;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 alongGrain() {
  vec3 at = vAt;
  if (vSize.x >= vSize.y && vSize.x >= vSize.z) return at.yzx;
  return vSize.y >= vSize.z ? at.zxy : at;
}
float soft(float edge, float value) { float w = max(fwidth(value), 1e-4); return smoothstep(edge - w, edge + w, value); }
void main() {
  int stuff = int(vKind.x + .5);
  bool inside = vKind.y > .5 && vKind.y < 1.5;
  if (vKind.y > 1.5 && 5.3 - vRest.y < abs(vRest.z) * .5833 + .02) discard;
  float apart = vKind.z;
  float seed = vKind.w;
  float bare = 1. - uOpen.y;
  if (stuff == 11 && apart < .05) {
    float rag = texture(uNoise, vRest * vec3(.34, .5, .34)).g + .3 * (texture(uNoise, vRest * 1.7).b - .5);
    if (rag < uTorn * .62) discard;
  }
  if (stuff == 5 && inside && bare > .1 && apart < .5) {
    float hole = texture(uNoise, vRest * .075 + .2).g + .12 * (texture(uNoise, vRest * .6).g - .5) - .3 * smoothstep(1.4, 2.9, vRest.y);
    if (hole < .3 * bare) discard;
  }
  if (stuff == 6) {
    vec3 side = abs(vAt) / vSize;
    float rim = max(min(side.x, side.y), min(max(side.x, side.y), side.z));
    if (rim + (texture(uNoise, vAt * 2.3 + seed).b - .5) * .5 > .47) discard;
  }
  vec3 n = normalize(vN);
  vec3 to = vP - cameraPosition;
  float far = length(to);
  vec3 d = to / far;
  float close = smoothstep(90., 25., far);
  vec3 tone = vTone;
  float gloss = 0.;
  float open_ = 1.;
  vec4 cloudy = texture(uNoise, vHouse * .11 + seed);
  vec4 fine = texture(uNoise, vHouse * .9 + seed * 3.);
  if (stuff == 0) {
    float up = vAt.y / vSize.y + .5;
    open_ *= 1. - .62 * smoothstep(.72, .97, up) * (1. - apart);
    tone *= .93 + .1 * seed + .06 * (fine.g - .5);
    tone *= mix(vec3(1.), vec3(.72, .66, .55), (1. - apart) * smoothstep(1.1, .2, vHouse.y) * (.25 + .5 * cloudy.g));
    tone *= 1. - .25 * smoothstep(.52, .7, texture(uNoise, vHouse * vec3(.7, .06, .7)).g) * (1. - apart);
  } else if (stuff == 1) {
    vec3 g = alongGrain();
    float grain = texture(uNoise, vec3(g.xy * 3.1, g.z * .16) + seed * 7.).g;
    tone *= .62 + .72 * grain + .2 * (seed - .5);
  } else if (stuff == 2) {
    vec4 chips = texture(uNoise, vAt * vec3(2.3, 2.3, 2.3) + seed);
    tone *= .68 + .5 * chips.b + .3 * (chips.r - .4);
    tone *= 1. - .3 * smoothstep(.55, .7, cloudy.g);
  } else if (stuff == 3) {
    float across = vHouse.x / .33 + seed * 5.;
    if (apart > .05) across = vAt.x / .33 + seed * 5.;
    float tab = fract(across);
    float down = clamp(vAt.z * sign(vHouse.z) / vSize.z + .5, 0., 1.);
    float slot = 1. - soft(.035, min(tab, 1. - tab));
    tone *= .78 + .42 * hash(vec2(floor(across), seed * 91.));
    tone *= 1. - .6 * slot * smoothstep(.1, .3, down) * close;
    tone *= .86 + .3 * texture(uNoise, vAt * 7. + seed).b;
    tone *= 1. - .22 * smoothstep(.5, .75, texture(uNoise, vHouse * vec3(.5, .1, .1)).g);
    open_ *= mix(.72, 1., smoothstep(.28, .5, down));
  } else if (stuff == 4) {
    vec3 ripple = (texture(uNoise, vHouse * .16 + seed * .2).gbr - .5) * .02;
    vec3 back = reflect(d, normalize(n + ripple * (1. - apart)));
    float facing = max(dot(-d, n), 0.);
    float shine = .1 + .9 * pow(1. - facing, 4.);
    vec3 room = vec3(.012, .014, .015);
    gl_FragColor = vec4(seen(room + mirrored(vP, back, 0.) * shine, vP), 1.);
    return;
  } else if (stuff == 5) {
    tone *= .9 + .16 * cloudy.g;
    tone = mix(tone, tone * vec3(.74, .69, .6), smoothstep(.45, .7, fine.g) * (.25 + .6 * apart));
    float splash = texture(uNoise, vHouse * .21).g + .3 * (texture(uNoise, vHouse * 1.3).g - .5) + .14 * smoothstep(1.4, 0., vHouse.y);
    tone = mix(tone, vec3(.16, .125, .085), smoothstep(.46, .74, splash) * .62 * bare * (1. - apart * .5));
  } else if (stuff == 6) {
    tone *= .55 + .85 * texture(uNoise, vAt * 2.1 + seed).r;
    n = normalize(n + (texture(uNoise, vAt * 1.7 + seed).gbr - .5) * 1.6);
  } else if (stuff == 7) {
    tone *= .88 + .2 * fine.g + .3 * (cloudy.g - .5);
    tone *= 1. - .12 * smoothstep(.4, .75, texture(uNoise, vHouse * .05 + .6).g);
  } else if (stuff == 8) {
    vec2 q = abs(vN.y) > .7 ? vAt.xz : vec2(vAt.x + vAt.z, vAt.y);
    float row = floor(q.y / .075);
    vec2 cell = vec2(q.x / .21 + .5 * mod(row, 2.), q.y / .075);
    vec2 off = fract(cell);
    float joint = max(step(.95, off.x), step(.86, off.y));
    tone *= .65 + .6 * hash(floor(cell) + seed);
    tone = mix(tone, vec3(.36, .34, .31), joint * close);
  } else if (stuff == 9) {
    gloss = .45;
    tone *= .9 + .2 * cloudy.g;
  } else if (stuff == 10) {
    gloss = .06;
    tone *= .92 + .14 * cloudy.g;
    if (inside) tone *= 1. - .34 * bare * smoothstep(.5, .72, texture(uNoise, vHouse * .33).g + .12 * smoothstep(1.2, 0., vHouse.y));
  } else if (stuff == 11) {
    tone *= .7 + .6 * cloudy.g;
  } else if (stuff == 12) {
    vec2 cell = fract(vHouse.xz / .33);
    tone *= 1. - .3 * step(.94, max(cell.x, cell.y)) * close;
    tone *= .9 + .2 * cloudy.g;
  } else {
    tone *= .75 + .5 * fine.g;
  }
  if (stuff > 11 && vHouse.y < .32 && apart < .05) {
    float left_ = texture(uNoise, vHouse * .31 + .4).g + .35 * (fine.g - .5);
    if (left_ < uSwept * 1.2) discard;
    float mud = texture(uNoise, vHouse * .19).g + .3 * (fine.g - .5);
    tone = mix(tone * mix(1., .62, bare), vec3(.15, .115, .08), smoothstep(.36, .62, mud) * .85 * bare);
  }
  float covered = uOpen.x * (1. - apart);
  if (inside) {
    open_ *= mix(1., .05, covered);
    open_ *= mix(1., .4 + .6 * smoothstep(.1, 2.6, vHouse.y), uOpen.y * (1. - apart));
  } else {
    float eaves = smoothstep(1.5, 2.85, vHouse.y) * step(vHouse.y, 2.9) * step(abs(vHouse.z), 4.5);
    open_ *= 1. - .5 * eaves * covered * step(abs(vHouse.x), 6.3);
    open_ *= mix(1., .6 + .4 * smoothstep(0., .7, vHouse.y), 1. - apart);
  }
  open_ *= mix(1., .5 + .5 * smoothstep(0., .35, vHouse.y), apart);
  open_ *= 1. - .78 * vDeep;
  vec3 light = thingLight(vP, n, open_);
  vec3 shown = tone * light;
  if (gloss > 0.) {
    vec3 back = reflect(d, n);
    shown = mix(shown, mirrored(vP, back, .5) * open_, gloss * (.15 + .85 * pow(1. - max(dot(-d, n), 0.), 4.)));
  }
  gl_FragColor = vec4(seen(shown, vP), 1.);
}
`;
