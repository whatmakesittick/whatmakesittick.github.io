import { EARTH_KM } from '../../../model';
import { LEFT_AT } from '../../shadowGlsl';
import { AIR, AIR_GLSL, FORWARD_GLSL } from './air';
import { f, vec3 } from './glsl';

export const COVER_VERTEX = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 1., 1.); }
`;

export const SKY_MAP_FRAGMENT = /* glsl */ `
uniform vec4 uSkyRows;
uniform vec3 uSun;
uniform vec3 uStand;
uniform vec3 uEast;
uniform vec3 uNorth;
uniform vec3 uUp;
${LEFT_AT}
${FORWARD_GLSL}
const float R_KM = ${f(EARTH_KM)};
const vec3 RAYLEIGH = ${vec3(AIR.rayleigh)};
const float HAZE = ${f(AIR.haze)};
const float SPREAD = .03;
float spreadLeft(vec3 point) {
  float pale = uShadow.z - point.z * uCones.x;
  float dark = uShadow.w - point.z * uCones.y;
  vec2 off = uShadow.xy - point.xy;
  return sunLeft((pale - dark) / (pale + dark), 2. * sqrt(dot(off, off) + SPREAD * SPREAD) / (pale + dark));
}
void main() {
  float row = gl_FragCoord.y - .5;
  float turn = (gl_FragCoord.x - .5) / uSkyRows.x * 2. * PI;
  bool near = row < uSkyRows.z - .5;
  float rise = near ? .006 : pow((row - uSkyRows.z) / (uSkyRows.y - 1.), 2.) * PI / 2.;
  vec3 way = vec3(sin(turn) * cos(rise), sin(rise), -cos(turn) * cos(rise));
  float up = R_KM * way.y;
  float reach = near ? pow(row / (uSkyRows.z - 1.), 2.) * 120. : sqrt(up * up + 2. * R_KM * ${f(AIR.topKm)}) - up;
  float c = dot(way, uSun);
  float blue = .0596831 * (1. + c * c);
  float soft = .75 * forward(c, .5) + .06;
  vec3 light = vec3(0.);
  float glare = 0.;
  vec3 depth = vec3(0.);
  float from = 0.;
  float day = smoothstep(0., .3, spreadLeft(uStand));
  float clear = smoothstep(0., .04, spreadLeft(uStand));
  float redder = mix(1.08, 1., day);
  float boost = mix(7., 1., smoothstep(0., .02, spreadLeft(uStand) - .004));
  for (int count = 1; count <= STEPS; count++) {
    float to = reach * pow(float(count) / float(STEPS), 2.1);
    float s = .5 * (from + to);
    float ds = to - from;
    float h = s * way.y + s * s * (1. - way.y * way.y) / (2. * R_KM);
    float air = exp(-h / ${f(AIR.rayleighKm)});
    float haze = exp(-h / ${f(AIR.hazeKm)});
    vec3 at = uStand + (uEast * way.x - uNorth * way.z + uUp * way.y) * (s / R_KM);
    float left = leftAt(at);
    float spread = spreadLeft(at);
    vec3 loss = (RAYLEIGH * air + HAZE * haze * vec3(.7, 1., 1.4)) * ds;
    vec3 seen = exp(-(depth + loss * .5) * redder);
    vec3 often = exp(-(depth + loss * .5) * mix(1.5, .3, day));
    vec3 sunny = exp(-(RAYLEIGH * air * ${f(AIR.rayleighKm)} + HAZE * haze * ${f(AIR.hazeKm)}) / max(uSun.y, .1));
    light += seen * sunny * left * boost * (RAYLEIGH * air * blue + HAZE * haze * soft) * ds;
    light += often * spread * mix(.075, 1., day) * (RAYLEIGH * air + HAZE * haze * .8 * day) * mix(vec3(1.), vec3(.8, 1., 1.05), day) * ds * .05;
    glare += seen.g * sunny.g * left * HAZE * haze * ds;
    depth += loss;
    from = to;
  }
  light = max(mix(vec3(dot(light, vec3(.25, .62, .13))), light, 1.05 + .15 * clear + .25 * day), 0.);
  light.g *= mix(.89, 1., clear);
  gl_FragColor = vec4(light, glare);
}
`;

export const AROUND_FRAGMENT = /* glsl */ `
${AIR_GLSL}
const vec3 GROUND = vec3(.24, .21, .16);
vec3 lightFrom(vec3 way) {
  vec3 sky = skyMap(vec3(way.x, abs(way.y), way.z)).rgb;
  if (way.y >= 0.) return sky;
  return GROUND * (uSunTone * uLeft * uSun.y / PI + sky * .8);
}
void main() {
  int side = int(gl_FragCoord.x);
  vec3 axis = side < 2 ? vec3(1., 0., 0.) : side < 4 ? vec3(0., 1., 0.) : vec3(0., 0., 1.);
  if (side % 2 == 1) axis = -axis;
  vec3 sum = vec3(0.);
  float weight = 0.;
  for (int count = 0; count < 220; count++) {
    float y = 1. - (float(count) + .5) / 110.;
    float turn = float(count) * 2.39996323;
    vec3 way = vec3(sqrt(1. - y * y) * vec2(cos(turn), sin(turn)), y).xzy;
    float share = max(dot(way, axis), 0.);
    sum += lightFrom(way) * share;
    weight += share;
  }
  sum /= weight;
  gl_FragColor = vec4(mix(vec3(dot(sum, vec3(.25, .62, .13))), sum, .62), 1.);
}
`;
