import { MAGMA } from '../../theme';
import { AIR_GLSL, DICE_GLSL, FIRE_GLSL, shown } from './glsl';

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
varying vec2 vSlope;
${BEND_GLSL}
${SHELL_GLSL}

vec3 wallTone(vec2 way, float along) {
  vec4 broad = texture(uNoise, vec3(way * .21, along * .021));
  vec4 fine = texture(uNoise, vec3(way * .63 + broad.ga * .1, along * .06));
  float flow = texture(uNoise, vec3(way * .9, along * .012 + .3)).a;
  float seams = pow(1. - fine.b, 3.);
  float streams = smoothstep(.44, .7, broad.g + (flow - .5) * .45);
  float heat = .1 + .16 * fine.g + .75 * streams + .8 * seams * (.35 + .65 * broad.g);
  float glows = mix(-.12, .16, smoothstep(0., 30., uTravel));
  return fireTone(heat + mix(glows, -.05, uTorn));
}

vec3 bubbleOver(vec3 tone, vec4 bead, float fade) {
  float r = length(bead.xy);
  if (r > 1. || fade <= 0.) return tone;
  float deep = sqrt(1. - r * r);
  float rim = smoothstep(.62, .98, r);
  vec3 hollow = mix(tone * .55 + fireTone(.42) * .35, fireTone(1.25), rim * .85);
  float side = dot(bead.xy / max(r, .01), vec2(.5, -.8));
  hollow += vec3(1., .72, .36) * .5 * smoothstep(.2, .9, side) * smoothstep(.2, .85, r);
  hollow += vec3(1., .95, .85) * .9 * smoothstep(.24, .08, length(bead.xy + vec2(.32, -.36)));
  float edge = smoothstep(1., .94, r);
  return mix(tone, hollow, edge * fade * (.72 + .2 * deep));
}

vec3 dropOver(vec3 tone, vec4 bead, float fade) {
  float r = length(bead.xy * vec2(1.25, 1.));
  float body = smoothstep(1., .55, r);
  float heat = mix(.8, 1.35, bead.w) * mix(.8, 1.1, smoothstep(1., 0., r));
  return mix(tone, fireTone(heat), body * fade) + vec3(1., .3, .06) * exp(-r * r * 1.4) * .22 * fade;
}

void main() {
  float steep = max(length(vSlope), 1e-3);
  vec2 way = vSlope / steep;
  vec2 here = bendAt(uTravel);
  float t = 1. / steep;
  vec2 away = vec2(0.);
  for (int i = 0; i < 4; i++) {
    away = bendAt(uTravel + min(t, 60.)) - here;
    float across = dot(away, way);
    float off = dot(away, vec2(-way.y, way.x));
    t = (across + sqrt(max(1. - off * off, .02))) / steep;
  }
  t = clamp(t, 0., 90.);
  if (t > uAhead) discard;
  vec2 wall = vSlope * t - (bendAt(uTravel + t) - here);
  float along = uTravel + t;
  vec3 melt = fireTone(mix(.52, .9, smoothstep(0., 34., uTravel)) + .5 * (texture(uNoise, vec3(way * .15, uTravel * .02 - t * .01)).g - .5));
  vec3 gas = mix(${shown(MAGMA.gas)} * 1.4, fireTone(.36), texture(uNoise, vec3(way * .3, along * .03)).g);
  vec3 haze = mix(melt, gas, uTorn);
  float thick = mix(.085, .05, uTorn);
  vec3 tone = mix(haze, wallTone(wall, along), exp(-t * thick));
  tone += fireTone(1.) * .45 * smoothstep(4., 0., uAhead - t);
  vec2 slope = vSlope - (bendAt(uTravel + min(t, 12.) * .5) - here) / max(min(t, 12.) * .5, .5);
  float foam = 1. - uTorn;
  float grown = smoothstep(0., .72, uShare);
  for (int shell = 3; shell >= 0; shell--) {
    float ring = .16 + .2 * float(shell);
    float seed = float(shell) + 1.;
    vec4 bead = beadsAt(slope, ring, seed, 1. + .06 * float(3 - shell), .25 + .75 * grown, 1.);
    if (bead.z < min(t, uAhead)) {
      float near = exp(-bead.z * .16) * smoothstep(.25, .7, bead.z);
      tone = bubbleOver(tone, bead, foam * step(bead.w, grown * 1.5) * near);
    }
    vec4 drop = beadsAt(slope, ring, seed + 7., .8 + .12 * float(shell), .55, 4.5);
    if (drop.z < min(t, uAhead)) {
      float near = exp(-drop.z * .07) * smoothstep(.2, .8, drop.z);
      tone = dropOver(tone, drop, uTorn * step(drop.w, .8) * near);
    }
  }
  tone *= 1. - .45 * smoothstep(.5, 2., steep);
  gl_FragColor = vec4(tone, 1.);
}
`;
