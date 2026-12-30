import { BOOSTER, GROUND_BELOW_ENGINES, LAUNCHER } from '../../model/scale';
import { LIGHTNING_PLACES } from '../constants';
import { f } from './glsl';

const { tower, deck } = LAUNCHER;
const half = tower.side / 2;
const TOP_OF_ROCKET = GROUND_BELOW_ENGINES + 98;
const masts = LIGHTNING_PLACES.map(
  ([x, z]) => `  seen *= poleShade(p, vec2(${f(x)}, ${f(z)}), 0., 180., 2.2, unit, .55);`,
).join('\n');

export const SHADE_GLSL = /* glsl */ `
uniform float uRocketUp;
float poleShade(vec3 p, vec2 at, float low, float high, float radius, float unit, float strength) {
  vec2 away = at - p.xz;
  vec2 flat_ = uSun.xz;
  float span = max(length(flat_), .001);
  vec2 way = flat_ / span;
  float along = dot(away, way);
  if (along < 0.) return 1.;
  float rise = p.y + along * uSun.y / span;
  float side = abs(away.x * way.y - away.y * way.x);
  float soft = .35 + along * .005 + unit * .7;
  float up = smoothstep(low - soft, low + soft, rise) * (1. - smoothstep(high - soft, high + soft, rise));
  return 1. - strength * up * (1. - smoothstep(radius - soft, radius + soft, side)) * min(1., 2. * radius / max(unit, .01));
}
float siteShade(vec3 p, float unit) {
  if (uSun.y < .01) return 1.;
  float seen = 1.;
  seen *= poleShade(p, vec2(${f(tower.x)}, ${f(tower.z)}), 0., ${f(tower.top)}, ${f(half)}, unit, .72);
  float base = uRocketUp;
  seen *= poleShade(p, vec2(0.), base + ${f(GROUND_BELOW_ENGINES)}, base + ${f(TOP_OF_ROCKET - 25)}, 4.2, unit, 1.);
  seen *= poleShade(p, vec2(0.), base + ${f(TOP_OF_ROCKET - 26)}, base + ${f(TOP_OF_ROCKET)}, 1.6, unit, 1.);
  seen *= poleShade(p, vec2(${f(-BOOSTER.offset)}, 0.), base + 16., base + 70., 1.85, unit, 1.);
  seen *= poleShade(p, vec2(${f(BOOSTER.offset)}, 0.), base + 16., base + 70., 1.85, unit, 1.);
  seen *= poleShade(p, vec2(0.), 0., ${f(deck.top)}, ${f(deck.length / 2)}, unit, 1.);
${masts}
  return seen;
}
`;
