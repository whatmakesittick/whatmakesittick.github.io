import { AIR_GLSL, DICE_GLSL, FIRE_GLSL } from './glsl';

export const RUSH_VERTEX = /* glsl */ `
uniform float uWide;
varying vec2 vSlope;
void main() {
  vec4 far = inverse(projectionMatrix) * vec4(position.xy, 1., 1.);
  vSlope = far.xy / -far.z * uWide;
  gl_Position = vec4(position.xy, -.999, 1.);
}
`;

const BEND_GLSL = /* glsl */ `
vec2 bendAt(float along) {
  float straight = smoothstep(2., 34., uTravel + uAhead - along);
  return vec2(sin(along * .083) + .5 * sin(along * .19 + 1.), cos(along * .071 + .6) + .45 * sin(along * .163)) * 1.15 * straight;
}
`;

const SHELL_GLSL = /* glsl */ `
vec4 beadsAt(vec2 slope, float ring, float seed, float drift, float grow, float slim) {
  float steep = max(length(slope), 1e-3);
  float t = ring / steep;
  float along = uTravel * drift + t;
  float around = atan(slope.y, slope.x) / 6.2832 + seed * .37;
  float lanes = floor(ring * 9. + 2.);
  float long_ = 1.25 * slim;
  vec2 at = vec2(around * lanes, along / long_);
  float lane = floor(at.x);
  at.y += dice(vec2(mod(lane, lanes), seed)).x * 7.;
  vec2 cell = vec2(mod(lane, lanes), floor(at.y));
  vec4 r = dice(cell + seed * 19.7);
  vec2 q = fract(at) - .5;
  q -= (r.xy - .5) * .3;
  float arc = 6.2832 * ring / lanes;
  vec2 seen = vec2(q.x * arc, q.y * long_ * min(steep / slim, 1.));
  float size = arc * .5 * min(mix(.3, 1., r.z * r.z) * grow, .7);
  return vec4(seen / max(size, 1e-3), t, r.w);
}
`;

export const RUSH_FRAGMENT = /* glsl */ `
${AIR_GLSL}
${DICE_GLSL}
${FIRE_GLSL}
uniform float uTravel;
uniform float uAhead;
uniform float uShare;
uniform float uTorn;
uniform float uHung;
uniform sampler2D uCrust;
uniform sampler2D uMelt;
varying vec2 vSlope;
float grainy;
${BEND_GLSL}
${SHELL_GLSL}

float drawnHeat(vec2 way, float along) {
  vec4 broad = texture(uNoise, vec3(way * .21, along * .021));
  vec4 fine = texture(uNoise, vec3(way * .63 + broad.ga * .1, along * .06));
  float flow = texture(uNoise, vec3(way * .9, along * .012 + .3)).a;
  return .3 + .3 * fine.g + .5 * smoothstep(.44, .7, broad.g + (flow - .5) * .45) + .4 * pow(1. - fine.b, 3.);
}

float wallHeat(vec2 way, float along, float t) {
  float around = atan(way.y, way.x) / 6.2831853;
  float heat = .9;
  if (uHung < 1.) heat = drawnHeat(way, along);
  if (uHung <= 0.) return heat;
  float level = clamp(log2(max(t * max(1., t * .3) * grainy * 490., 1.)), 0., 7.);
  vec2 warp = (textureLod(uNoise, vec3(way * .3, along * .02), 0.).ga - .5) * .5;
  float melt = textureLod(uMelt, vec2(along * .115 + warp.x, around * 3. + warp.y), level).r;
  float fine = textureLod(uMelt, vec2(along * .31 + .3, around * 8. + warp.y * 2.), level + 1.4).r;
  float vein = textureLod(uCrust, vec2(along * .085 - warp.y, around * 2. + .3), level).r;
  float patches = smoothstep(.3, .75, textureLod(uNoise, vec3(way * .24, along * .017 + .4), 0.).g);
  float pictured_ = .33 + .62 * melt * melt * 1.5 + .28 * (fine - .5) + .32 * vein + .3 * (patches - .5);
  return mix(heat, pictured_, uHung);
}

vec3 wallTone(vec2 way, float along, float t) {
  float glows = mix(-.1, .1, smoothstep(0., 30., uTravel)) - .16 * uTorn;
  return fireTone(wallHeat(way, along, t) + glows);
}

vec3 bubbleOver(vec3 tone, vec4 bead, vec2 wall, float along, float t, float fade) {
  float r = length(bead.xy);
  if (r > 1. || fade <= 0.) return tone;
  vec3 through = wallTone(normalize(wall - bead.xy * .9), along - bead.y * 1.4, t * 3. + 24.) * .82;
  float rim = smoothstep(.7, .97, r);
  vec3 hollow = mix(through, tone * .22, rim * .85);
  float side = dot(bead.xy / max(r, .01), vec2(.5, -.8));
  hollow += fireTone(1.12) * .9 * smoothstep(.35, 1., side) * smoothstep(.5, .8, r) * smoothstep(1., .86, r);
  hollow += fireTone(1.3) * .7 * smoothstep(.14, .04, length(bead.xy + vec2(.34, -.38)));
  return mix(tone, hollow, smoothstep(1., .95, r) * fade);
}

vec3 dropOver(vec3 tone, vec4 bead, float fade) {
  float lumps = texture(uNoise, vec3(bead.xy * .12, bead.w * 7.)).a - .5;
  float r = length(bead.xy * vec2(1.25, 1.)) + lumps * .9;
  float heat = mix(.55, 1.15, bead.w) - .25 * smoothstep(.2, 1., r) + lumps * .5;
  return mix(tone, fireTone(heat), smoothstep(1., .8, r) * fade);
}

void main() {
  grainy = length(fwidth(vSlope));
  float steep = max(length(vSlope), 1e-3);
  vec2 way = vSlope / steep;
  vec2 here = bendAt(uTravel);
  float far = min(uAhead + .5, 90.);
  float t = .8 / (steep + .17);
  vec2 wall = vec2(0.);
  for (int i = 0; i < 26; i++) {
    wall = vSlope * t - (bendAt(uTravel + t) - here);
    float room = 1. - length(wall);
    if (room < .003 || t > far) break;
    t += room / (steep + .17);
  }
  if (t > uAhead) discard;
  float along = uTravel + t;
  vec3 melt = fireTone(mix(.5, .84, smoothstep(0., 34., uTravel)) + .5 * (texture(uNoise, vec3(way * .15, uTravel * .02 - t * .01)).g - .5));
  vec3 gas = fireTone(.34 + .5 * texture(uNoise, vec3(way * .3, along * .03)).g);
  vec3 haze = mix(melt, gas, uTorn);
  float thick = mix(.085, .05, uTorn);
  vec3 tone = mix(haze, wallTone(wall, along, t), exp(-t * thick));
  tone += fireTone(1.) * .3 * smoothstep(4., 0., uAhead - t);
  vec2 slope = vSlope - (bendAt(uTravel + min(t, 12.) * .5) - here) / max(min(t, 12.) * .5, .5);
  float foam = 1. - uTorn;
  float grown = smoothstep(0., .72, uShare);
  for (int shell = 3; shell >= 0; shell--) {
    float ring = .16 + .2 * float(shell);
    float seed = float(shell) + 1.;
    vec4 bead = beadsAt(slope, ring, seed, 1. + .06 * float(3 - shell), .25 + .75 * grown, 1.);
    if (bead.z < min(t, uAhead)) {
      float near = exp(-bead.z * .16) * smoothstep(.25, .7, bead.z);
      tone = bubbleOver(tone, bead, wall, along, t, foam * step(bead.w, grown * 1.5) * near);
    }
    if (uTorn <= 0.) continue;
    for (int size = 0; size < 3; size++) {
      float finer = 1. + float(size) * 1.7;
      vec4 drop = beadsAt(slope * finer, ring * finer, seed + 7. + float(size) * 5., .8 + .12 * float(shell), .5, 5.5);
      if (drop.z > min(t, uAhead)) continue;
      tone = dropOver(tone, drop, uTorn * step(drop.w, .8) * exp(-drop.z * .06) * smoothstep(.2, .8, drop.z));
    }
  }
  tone *= 1. - .45 * smoothstep(.5, 2., steep);
  gl_FragColor = vec4(tone, 1.);
}
`;
