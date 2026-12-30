import { glslFloat } from '@core/scene/shaderPatch';
import { CORONA_MAP } from '../constants';
import { SOURCE_SURFACE, WAVES } from '../field';
import { NOISE } from './noise';

export const CORONA_SCALE = 5;

export const CORONA_FRAGMENT = `
varying vec2 vAt;
uniform vec3 uWaves[${WAVES * 2}];
uniform vec2 uNeutral[4];
const float turn = 6.2831853;
const float source = ${glslFloat(SOURCE_SURFACE, 2)};
${NOISE}
float flux(int layer, float r, float angle) {
  float sum = 0.;
  for (int i = 0; i < ${WAVES}; i++) {
    vec3 wave = uWaves[layer * ${WAVES} + i];
    float back = pow(source, -2. * wave.y);
    sum += wave.x * (pow(r, -wave.y) + back * pow(r, wave.y)) / (1. + back) * sin(wave.y * angle - wave.z);
  }
  return sum;
}
float layer(int index, float r, float angle) {
  vec2 top = uNeutral[index * 2], low = uNeutral[index * 2 + 1];
  float toTop = mod(angle - top.x + turn * 1.5, turn) - turn * .5;
  float toLow = mod(angle - low.x + turn * 1.5, turn) - turn * .5;
  bool nearTop = abs(toTop) < abs(toLow);
  float off = nearTop ? toTop : toLow;
  float wide = .95, share = abs(off) / wide, inside = max(0., 1. - share * share);
  float pull = 1. - exp(-.95 * max(0., r / 1.5 - 1.));
  float drawn = wide * pow(share, 1. - .72 * pull * inside * inside);
  float from = (nearTop ? top.x : low.x) + sign(off) * drawn;
  float line = flux(index, min(r, source), from);
  float closed = max(line - top.y, low.y - line);
  float along = log(r), seed = float(index) * 17.;
  float fine = .5 * noise(vec2(line * 11., along * 1.3 + seed))
    + .6 * noise(vec2(line * 29. + 7., along * 1.3 + seed))
    + .8 * noise(vec2(line * 75. + 3., along * 1.6 + seed))
    + .7 * noise(vec2(line * 190., along * 2. + seed))
    + .5 * noise(vec2(line * 430., along * 2.4 + seed)) - 1.55;
  float ray = exp(-7. * abs(2. * noise(vec2(line * 60., along * .9 + seed + 9.)) - 1.));
  float loops = smoothstep(-.01, .05, closed);
  float outside = max(0., -closed);
  float base = .1 + .4 * exp(-outside * 2.) / (.6 + .4 * r) + (.55 + .3 * min(r, 4.)) * exp(-outside * 11. * r);
  return base * (exp(fine * (1.3 - .7 * loops)) + .7 * ray * (1. - loops));
}
void main() {
  float r = 1. / (1. - vAt.y * ${glslFloat(1 - 1 / CORONA_MAP.reach, 6)});
  float angle = vAt.x * turn;
  float light = layer(0, r, angle) + .5 * layer(1, r, angle);
  gl_FragColor = vec4(sqrt(light / ${glslFloat(CORONA_SCALE, 1)}) + (hash(gl_FragCoord.xy) - .5) / 255.);
}
`;
