import { STANDPOINT } from '../../../model';
import { FLOOR_M, TERRACE } from '../constants';
import { f } from './glsl';

export const TOWER = { base: 5.5, top: 4.75, bodyM: 23.6, drum: 2.7, heightM: 32 } as const;
export const HOUSE = { half: [9.5, 11.5], heightM: 6, ahead: [1.5, -18.5], turn: 0.1 } as const;

const { azimuthDeg, distanceM, baseM } = STANDPOINT.lighthouse;
const turn = (azimuthDeg * Math.PI) / 180;
export const TOWER_AT = [Math.sin(turn) * distanceM, baseM, -Math.cos(turn) * distanceM] as const;

const { east, west, north, south, wall } = TERRACE;

export const SHADE_GLSL = /* glsl */ `
uniform float uSoft;
const vec3 TOWER = vec3(${TOWER_AT.map(f).join(', ')});
const vec3 HOUSE = TOWER + vec3(${f(HOUSE.ahead[0])}, 0., ${f(HOUSE.ahead[1])});
const mat2 LAID = mat2(${f(Math.cos(TERRACE.turn))}, ${f(Math.sin(TERRACE.turn))}, ${f(-Math.sin(TERRACE.turn))}, ${f(Math.cos(TERRACE.turn))});
const vec2 WALLS = vec2(${f(east)}, ${f(south)});
const float WEST = ${f(west)};
const float NORTH = ${f(north)};
const float WALL_TOP = ${f(FLOOR_M + wall.height)};
float towerShade(vec3 at) {
  float flat_ = length(uSun.xz);
  vec2 ray = uSun.xz / flat_;
  vec2 to = TOWER.xz - at.xz;
  float run = dot(to, ray);
  float y = at.y + run * uSun.y / flat_ - TOWER.y;
  float wide = y < ${f(TOWER.bodyM)} ? mix(${f(TOWER.base)}, ${f(TOWER.top)}, max(y, 0.) / ${f(TOWER.bodyM)}) : ${f(TOWER.drum)};
  float soft = .06 + run * uSoft;
  float aside = abs(to.x * ray.y - to.y * ray.x);
  float hit = 1. - smoothstep(wide - soft, wide + soft, aside);
  return hit * step(6.2, run) * (1. - smoothstep(${f(TOWER.heightM)} - soft, ${f(TOWER.heightM)} + soft, y));
}
float houseShade(vec3 at) {
  mat2 turned = mat2(${f(Math.cos(HOUSE.turn))}, ${f(Math.sin(HOUSE.turn))}, ${f(-Math.sin(HOUSE.turn))}, ${f(Math.cos(HOUSE.turn))});
  vec2 p = turned * (at.xz - HOUSE.xz);
  vec3 from = vec3(p.x, at.y - HOUSE.y, p.y);
  vec2 s = turned * uSun.xz;
  vec3 ray = vec3(s.x, uSun.y, s.y);
  vec3 half_ = vec3(${f(HOUSE.half[0])}, ${f(HOUSE.heightM)}, ${f(HOUSE.half[1])});
  vec3 a = (-half_ - from) / ray;
  vec3 b = (half_ - from) / ray;
  vec3 low = min(a, b);
  vec3 high = max(a, b);
  float enter = max(max(low.x, low.y), low.z);
  float leave = min(min(high.x, high.y), high.z);
  return smoothstep(0., .25 + max(leave, 0.) * uSoft * 2., leave - max(enter, .4));
}
float wallShade(vec3 at) {
  vec2 p = LAID * at.xz;
  vec2 s = LAID * uSun.xz;
  vec2 to = WALLS - p;
  if (min(to.x, to.y) < -.02 || p.x < -WEST - .02 || p.y < -NORTH - .02) return 0.;
  vec2 run = to / max(s, vec2(1e-4));
  vec2 over = at.y + run * uSun.y - WALL_TOP;
  vec2 soft = .004 + run * uSoft;
  vec2 hit = (1. - smoothstep(-soft, soft, over)) * step(0., s) * step(.02, to);
  return max(hit.x, hit.y);
}
float sunReaches(vec3 at) { return (1. - towerShade(at)) * (1. - houseShade(at)) * (1. - wallShade(at)); }
`;
