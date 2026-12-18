import { DISTRICTS, districtPivot } from './districts';
import type { District, Kind } from './districts';
import { MARINA_PATH, MARINA_WIDTH, PROMENADE_M, ROAD_WIDTH, VMR_SITE } from './geography';
import { MAP } from './groundMap';

const KIND_CODE: Readonly<Record<Kind, number>> = { villa: 0, ware: 1, mid: 2, skyline: 3 };
const f = (value: number): string => value.toFixed(3);

function districtCase(district: District): string {
  const { x, z, block, kind } = district;
  const angle = district.angle ?? 0;
  const [px, pz] = districtPivot(district);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const turn = angle
    ? `q = vec2(${f(px)}, ${f(pz)}) + mat2(${f(c)}, ${f(s)}, ${f(-s)}, ${f(c)}) * (p - vec2(${f(px)}, ${f(pz)}));`
    : 'q = p;';
  return `${turn}
if (q.x > ${f(x[0])} && q.x < ${f(x[1])} && q.y > ${f(z[0])} && q.y < ${f(z[1])}) return vec4(q - vec2(${f(x[0])}, ${f(z[0])}), ${f(block)}, ${f(KIND_CODE[kind])});`;
}

const STREET_HALF = ROAD_WIDTH.street / 2;
const QUAY_LAMP_M = 22;
const ROUTE_END_M = 34;
const MARINA_REACH_M = 120;

function marinaSegments(): string {
  let along = 0;
  return MARINA_PATH.slice(1)
    .map(([bx, bz], i) => {
      const [ax, az] = MARINA_PATH[i];
      const line = `quaySeg(p, vec2(${f(ax)}, ${f(az)}), vec2(${f(bx)}, ${f(bz)}), ${f(along)}, best);`;
      along += Math.hypot(bx - ax, bz - az);
      return line;
    })
    .join('\n');
}

const xs = MARINA_PATH.map(([x]) => x);
const zs = MARINA_PATH.map(([, z]) => z);
const MARINA_BOX = [
  Math.min(...xs) - MARINA_REACH_M,
  Math.min(...zs) - MARINA_REACH_M,
  Math.max(...xs) + MARINA_REACH_M,
  Math.max(...zs) + MARINA_REACH_M,
].map(f);

export const GROUND_DETAIL = /* glsl */ `
const vec3 PAINT = vec3(0.62, 0.6, 0.55);
const vec3 KERB = vec3(0.46, 0.44, 0.4);
const vec3 PAVE = vec3(0.34, 0.31, 0.27);
const vec3 HEAD = vec3(1.0, 0.9, 0.74);
const vec3 TAIL = vec3(1.0, 0.08, 0.03);
const vec3 LAMP = vec3(1.0, 0.62, 0.3);
const vec3 LEAF = vec3(0.07, 0.13, 0.05);
vec4 district(vec2 p) {
vec2 q;
${DISTRICTS.filter((district) => !district.far)
  .map(districtCase)
  .join('\n')}
return vec4(0.0, 0.0, 0.0, -1.0);
}
float mark(float d, float w, float fw) {
return 1.0 - smoothstep(w - fw, w + fw, abs(d));
}
float box2(vec2 q, vec2 h, float r) {
vec2 e = abs(q) - h + r;
return length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - r;
}
vec3 carTone(float h) {
return h < 0.3 ? vec3(0.78, 0.78, 0.76) : h < 0.5 ? vec3(0.45, 0.47, 0.5) : h < 0.7 ? vec3(0.035, 0.038, 0.042)
: h < 0.8 ? vec3(0.4, 0.05, 0.04) : h < 0.9 ? vec3(0.06, 0.13, 0.26) : vec3(0.62, 0.58, 0.5);
}
float tree(vec2 q, float r, float fw) {
float d = length(q) - r * (0.85 + 0.15 * noise2(q * 2.2 + r));
return 1.0 - smoothstep(-fw, fw, d);
}
void sunShade(inout vec3 c, vec2 q, float r, float fw) {
vec2 away = -normalize(uSun.xz + vec2(1e-5)) * r * 1.4;
c *= 1.0 - 0.55 * uShadow * tree(q - away, r, fw * 3.0 + 0.4);
}
void highway(float along, float across, float halfW, float lanes, float fw, float detail, float far, inout vec3 land, inout float paved, inout vec3 road, inout vec3 glow) {
float a = abs(across);
float side = across < 0.0 ? -1.0 : 1.0;
float laneW = 3.6;
float inner = halfW - lanes * laneW - 1.0;
float edge = 1.0 - smoothstep(halfW - fw, halfW + fw, a);
float walk = (1.0 - edge) * (1.0 - smoothstep(halfW + 4.5 - fw, halfW + 4.5 + fw, a));
float kerb = mark(a - halfW - 0.2, 0.2, fw);
vec3 tiles = PAVE * (0.88 + 0.12 * step(0.5, fract(along / 1.2)) * step(0.5, fract(a / 1.2 + 0.25)));
land = mix(land, mix(tiles, KERB, kerb), walk * detail);
float verge = smoothstep(halfW + 4.4, halfW + 5.0, a) * (1.0 - smoothstep(halfW + 14.0, halfW + 19.0, a + 3.0 * noise2(vec2(along * 0.05, 1.0))));
land = mix(land, mix(uGreen, uSand, 0.25) * (0.85 + 0.3 * noise2(vec2(along, a) * 0.6)), verge * detail * 0.9);
paved = mix(paved, edge, detail);
float lane = (a - inner) / laneW;
float k = floor(lane + 0.5);
float dl = (lane - k) * laneW;
float solid = k < 0.5 || k > lanes - 0.5 ? 1.0 : step(fract(along / 12.0), 0.25);
float paint = mark(dl, 0.09, fw) * solid * step(-0.1, lane) * step(lane, lanes + 0.1);
vec3 surface = uAsphalt * (0.8 + 0.4 * noise2(vec2(along * 0.15, a * 0.9)));
float lf = fract(lane) * laneW;
surface *= 1.0 - 0.18 * max(mark(lf - 0.95, 0.35, fw), mark(lf - 2.65, 0.35, fw)) * step(0.0, lane);
vec3 median = mix(KERB, mix(uSand, uGreen, 0.5) * 0.8, step(0.35, inner - a));
surface = a < inner ? median : mix(surface, PAINT, paint);
float li = floor(lane);
float cellLen = 16.0;
float s = (along - side * uTime * (24.0 - li * 2.0)) / cellLen + li * 0.37 + side * 0.21;
float h = hash12(vec2(floor(s), li + side * 9.0));
float present = step(h, 0.45) * step(0.0, lane) * step(li, lanes - 1.0);
float fx = (fract(s) - 0.5) * cellLen * side;
float fz = (fract(lane) - 0.5) * laneW;
float body = box2(vec2(fx, fz), vec2(2.25, 0.9), 0.45);
float car = present * (1.0 - smoothstep(-fw, fw, body)) * (1.0 - uBlur);
float glass = (step(0.3, fx) * step(fx, 1.2) + step(-1.8, fx) * step(fx, -1.3)) * step(abs(fz), 0.72);
vec3 paintC = carTone(fract(h * 7.31));
float shade = present * (1.0 - smoothstep(-0.2, 0.9, body - 0.3)) * (1.0 - uBlur);
surface *= 1.0 - 0.55 * shade;
surface = mix(surface, mix(paintC * (0.85 + 0.3 * step(-1.3, fx) * step(fx, 0.3)), vec3(0.015, 0.02, 0.026), glass), car);
road = mix(road, surface, detail);
float head = smoothstep(0.2, 0.06, length(vec2(fx - 2.18, abs(fz) - 0.62)));
float tail = smoothstep(0.18, 0.05, length(vec2(fx + 2.22, abs(fz) - 0.64)));
float beam = smoothstep(2.2, 3.4, fx) * exp(-(fx - 2.3) / 4.0) * smoothstep(0.6 + (fx - 2.3) * 0.3, 0.0, abs(fz)) * (1.0 - car);
vec3 nearGlow = HEAD * present * (1.0 - uBlur) * (head * 7.0 + beam * 0.14) + TAIL * present * (1.0 - uBlur) * (tail * 5.0 + exp(-max(-fx - 2.3, 0.0) / 0.7) * smoothstep(-2.0, -2.4, fx) * smoothstep(1.0, 0.2, abs(fz)) * 0.12);
float w = fwidth(along / cellLen);
float dotShape = smoothstep(0.1, 0.03, abs(fract(s) - 0.5)) * smoothstep(0.22, 0.08, abs(fract(lane) - 0.5));
float m = mix(present * dotShape, 0.025, clamp(max(smoothstep(0.04, 0.25, w), uBlur), 0.0, 1.0));
vec3 tone = side > 0.0 ? vec3(1.0, 0.86, 0.66) : vec3(1.0, 0.16, 0.08);
vec3 farGlow = tone * m * 9.0 * step(0.0, lane) * step(lane, lanes);
glow += uNight * mix(farGlow, nearGlow, detail * (1.0 - uBlur));
float ld = (fract(along / 34.0) - 0.5) * 34.0;
float la = a - inner - laneW * 1.3;
float pool = exp(-(ld * ld) / 40.0 - (la * la) / 22.0);
glow += uNight * LAMP * 0.2 * mix(pool, 0.26, far) * edge;
}
void plots(vec2 p, vec2 cellPos, vec2 m, float block, float kind, float a, float along, float fw, float detail, float b, inout vec3 land, inout vec3 glow) {
float open = detail * (1.0 - smoothstep(0.2, 0.6, b));
if (kind < 0.5) {
float plot = block * 0.5;
vec2 pid = floor(m / plot) + cellPos * 2.0;
vec2 pl = mod(m, plot) - plot * 0.5;
float h = hash12(pid + 3.1);
float h2 = hash12(pid + 7.7);
float inside = step(max(abs(pl.x), abs(pl.y)), plot * 0.5 - 2.2);
vec3 lawn = mix(uGreen * (0.95 + 0.25 * noise2(pl * 0.7 + pid)), uSand * 0.95, step(0.72, h));
vec3 garden = mix(uSand * 1.05, lawn, inside);
float sx = h < 0.5 ? -1.0 : 1.0;
vec2 pc = vec2(sx * (plot * 0.5 - 5.0), (h2 - 0.5) * plot * 0.35);
vec2 ph = vec2(1.7, 3.6 + 1.2 * h2);
float poolD = box2(pl - pc, ph, 0.3);
float coping = 1.0 - smoothstep(-fw, fw, poolD - 0.45);
float water = (1.0 - smoothstep(-fw, fw, poolD)) * step(0.35, fract(h * 5.3));
vec3 pool = vec3(0.03, 0.36, 0.44) * (0.85 + 0.3 * noise2(pl * 3.0 + uTime * 0.4));
garden = mix(garden, PAVE * 1.35, coping * step(0.35, fract(h * 5.3)));
garden = mix(garden, pool, water);
glow += uNight * water * vec3(0.05, 0.42, 0.5) * 0.45;
for (int i = 0; i < 2; i += 1) {
float t = hash12(pid + float(i) * 5.3);
vec2 tc = vec2(-sx * (plot * 0.5 - 4.0), (t - 0.5) * plot * 0.7);
tc = i == 0 ? tc : vec2((t - 0.5) * plot * 0.6, (h2 < 0.5 ? -1.0 : 1.0) * (plot * 0.5 - 4.0));
float r = 1.6 + 1.0 * t;
sunShade(garden, pl - tc, r, fw);
float leaf = tree(pl - tc, r, fw) * inside;
vec3 crown = LEAF * (0.8 + 0.5 * dot(normalize(pl - tc + 1e-4), normalize(uSun.xz + 1e-5)) * length(pl - tc) / r);
garden = mix(garden, crown, leaf);
}
vec2 centre = p + (floor(m / plot) * plot + plot * 0.5 - m);
float flatHouse = step(0.55, texture2D(uMain, (centre - vec2(${f(MAP.x0)}, ${f(MAP.z0)})) / ${f(MAP.size)}).b);
vec2 hh = plot * vec2(0.22 + 0.06 * h, 0.2 + 0.06 * h2);
float house = box2(pl, hh, 0.2);
vec2 drop = -normalize(uSun.xz + vec2(1e-5)) * 5.0;
garden *= 1.0 - 0.5 * uShadow * flatHouse * (1.0 - smoothstep(-0.5, 1.5, box2(pl + drop * 0.5, hh + abs(drop) * 0.5, 0.5)));
float roofE = -house;
vec3 roof = mix(uUrban, vec3(0.8, 0.76, 0.7), 0.6) * (0.85 + 0.25 * (1.0 - smoothstep(0.3, 0.7, roofE)) - 0.1 * step(0.7, roofE) * step(roofE, 1.3));
roof = mix(roof, vec3(0.36, 0.13, 0.06), step(fract(h * 11.3), 0.25) * step(0.8, roofE));
garden = mix(garden, roof, flatHouse * (1.0 - smoothstep(-fw, fw, house)));
land = mix(land, garden, detail * mix(1.0 - smoothstep(0.2, 0.6, b), 1.0, flatHouse));
} else if (kind < 1.5) {
vec3 apron = mix(uUrban, PAVE, 0.4) * (0.9 + 0.15 * noise2(m * 0.35));
float joints = max(mark(fract(m.x / 6.0) - 0.5, 0.004, fw / 6.0), mark(fract(m.y / 6.0) - 0.5, 0.004, fw / 6.0));
apron *= 1.0 - 0.12 * joints;
float bays = step(hash12(cellPos + 1.3), 0.65) * step(a, 12.5);
float bay = max(mark(fract(along / 2.7) - 0.5, 0.025, fw / 2.7) * step(a, 12.3), mark(a - 12.4, 0.07, fw));
apron = mix(apron, PAINT, bay * bays);
land = mix(land, apron, open);
float lp = (fract(along / 24.0) - 0.5) * 24.0;
float flood = exp(-(lp * lp) / 40.0 - (a - 10.5) * (a - 10.5) / 26.0);
glow += uNight * LAMP * 0.3 * mix(flood, 0.12, 1.0 - detail) * step(hash12(cellPos + 4.2), 0.8);
} else {
vec3 apron = mix(uUrban, PAVE, 0.3) * (0.9 + 0.15 * noise2(m * 0.5));
float verge = step(a, 9.5);
apron = mix(apron, mix(uGreen, uSand, 0.4) * 0.9, verge);
land = mix(land, apron, open);
}
}
float streetLamp(float along, float across) {
float ls = mod(floor(along / 26.0), 2.0) < 1.0 ? -1.0 : 1.0;
float ld = (fract(along / 26.0) - 0.5) * 26.0;
float la = across - ls * 2.6;
return exp(-(ld * ld + la * la) / 9.0);
}
void streets(vec4 dc, vec2 p, float fw, float detail, float far, float g, float b, inout vec3 land, inout float paved, inout vec3 road, inout vec3 glow) {
float block = dc.z;
vec2 m = mod(dc.xy, block);
vec2 cellPos = floor(dc.xy / block);
vec2 d2 = min(m, block - m);
bool alongZ = d2.x < d2.y;
float across = alongZ ? (m.x > block * 0.5 ? m.x - block : m.x) : (m.y > block * 0.5 ? m.y - block : m.y);
float along = alongZ ? dc.y : dc.x;
float a = abs(across);
float halfW = ${f(STREET_HALF)};
float street = 1.0 - smoothstep(halfW - fw, halfW + fw, a);
paved = mix(paved, max(street, smoothstep(0.55, 0.85, g)), detail);
vec3 asphalt = uAsphalt * (0.8 + 0.4 * noise2(p * 0.3));
asphalt = mix(asphalt, PAINT, mark(across, 0.07, fw) * step(fract(along / 9.0), 0.45) * 0.8);
road = mix(road, asphalt, detail);
float walk = step(halfW, a) * (1.0 - smoothstep(7.0 - fw, 7.0 + fw, a));
float kerb = mark(a - halfW - 0.15, 0.15, fw);
vec3 tiles = PAVE * (0.9 + 0.1 * step(0.5, fract(along / 1.5)));
land = mix(land, mix(tiles, KERB, kerb), walk * detail);
if (dc.w < 0.5 || dc.w > 1.5) {
float tl = (fract(along / 11.0) - 0.5) * 11.0;
vec2 tq = vec2(tl, a - 6.0);
float keep = step(hash12(vec2(floor(along / 11.0), cellPos.x + cellPos.y * 7.0)), 0.7);
vec3 c = land;
sunShade(c, tq, 1.8, fw);
land = mix(land, c, detail * keep);
land = mix(land, LEAF * (0.9 + 0.4 * tq.x / 2.0), tree(tq, 1.8, fw) * keep * detail);
}
if (a > 7.0) plots(p, cellPos, m, block, dc.w, a, along, fw, detail, b, land, glow);
vec2 offs = vec2(m.x > block * 0.5 ? m.x - block : m.x, m.y > block * 0.5 ? m.y - block : m.y);
float pool = streetLamp(dc.y, offs.x) + streetLamp(dc.x, offs.y);
glow += uNight * LAMP * 0.3 * mix(pool, 0.12 * smoothstep(0.2, 0.5, g), far);
}
void quaySeg(vec2 p, vec2 a, vec2 b, float start, inout vec2 best) {
vec2 pa = p - a;
vec2 ba = b - a;
float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
float d = length(pa - ba * h);
if (d < best.x) best = vec2(d, start + h * length(ba));
}
void promenade(vec2 p, float fw, float detail, inout vec3 land, inout float paved, inout vec3 glow, inout float wet, inout float quay) {
if (detail <= 0.0 || p.x < ${MARINA_BOX[0]} || p.y < ${MARINA_BOX[1]} || p.x > ${MARINA_BOX[2]} || p.y > ${MARINA_BOX[3]}) return;
vec2 best = vec2(1e5, 0.0);
${marinaSegments()}
float d = best.x - ${f(MARINA_WIDTH / 2)};
quay *= 1.0 - detail;
if (d > ${f(PROMENADE_M + 8)}) return;
float walk = smoothstep(-fw, fw, d) * (1.0 - smoothstep(${f(PROMENADE_M)} - fw, ${f(PROMENADE_M)} + fw, d));
vec2 t = vec2(best.y, d) / vec2(1.6, 1.1);
float joint = max(mark(fract(t.x) - 0.5, 0.03, fw / 1.6), mark(fract(t.y) - 0.5, 0.03, fw / 1.1));
vec3 stone = mix(uSand, vec3(0.9, 0.87, 0.8), 0.55) * (0.94 + 0.06 * hash12(floor(t))) * (1.0 - 0.1 * joint);
stone = mix(stone, PAVE * 1.25, step(${f(PROMENADE_M / 2)}, d) * mark(fract(best.y / 9.0) - 0.5, 0.06, fw / 9.0));
stone = mix(stone, vec3(0.95, 0.93, 0.88), mark(d - 0.35, 0.35, fw));
stone = mix(stone, KERB, mark(d - ${f(PROMENADE_M)} + 0.2, 0.2, fw));
land = mix(land, stone, walk * detail);
paved *= 1.0 - walk * detail;
wet = mix(wet, 1.0 - smoothstep(-fw, fw, d), detail);
float la = (fract(best.y / ${f(QUAY_LAMP_M)}) - 0.5) * ${f(QUAY_LAMP_M)};
glow += uNight * LAMP * 0.3 * walk * exp(-(la * la + (d - 3.0) * (d - 3.0)) / 9.0) * detail;
}
void groundDetail(vec2 p, float fw, float g, float b, inout vec3 land, inout float paved, inout vec3 road, inout vec3 glow, inout float wet, inout float quay) {
float detail = 1.0 - smoothstep(0.45, 1.8, fw);
float far = smoothstep(0.6, 2.5, fw);
promenade(p, fw, detail, land, paved, glow, wet, quay);
float szrA = p.y - szrZ(p.x);
if (abs(szrA) < ${f(ROAD_WIDTH.szr / 2 + 20)}) {
highway(p.x, szrA, ${f(ROAD_WIDTH.szr / 2)}, 4.0, fw, detail, far, land, paved, road, glow);
} else if (p.x > 0.0 && p.x < ${f(VMR_SITE.x - ROUTE_END_M)} && abs(p.y) < ${f(ROAD_WIDTH.route / 2 + 20)}) {
highway(p.x, p.y, ${f(ROAD_WIDTH.route / 2)}, 4.0, fw, detail, far, land, paved, road, glow);
} else {
vec4 dc = district(p);
if (dc.w >= 0.0 && dc.w < 2.5) streets(dc, p, fw, detail, far, g, b, land, paved, road, glow);
}
}
`;
