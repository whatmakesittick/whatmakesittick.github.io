import {
  FUSELAGE_STATIONS,
  GEAR_SEGMENTS,
  INBOARD_NACELLE,
  V_TAIL,
  WING,
} from '../../../model/layout';
import { PROPELLER_RADIUS_M } from '../../../model/scale';

const float = (value: number): string => value.toFixed(4);

const NOSE = FUSELAGE_STATIONS[0];
const TAIL = FUSELAGE_STATIONS[FUSELAGE_STATIONS.length - 1];
const FUSELAGE_SPANS = FUSELAGE_STATIONS.slice(1)
  .map((back, index) => {
    const front = FUSELAGE_STATIONS[index];
    const share = `(p.x - ${float(back.x)}) / ${float(front.x - back.x)}`;
    return `if (p.x <= ${float(front.x)} && p.x >= ${float(back.x)}) halfWidth = mix(${float(back.halfWidth)}, ${float(front.halfWidth)}, ${share});`;
  })
  .join('\n  ');
const [NOSE_WHEEL, MAIN_WHEEL] = GEAR_SEGMENTS.map(({ to }) => to);

export const SHADOW_VERTEX = /* glsl */ `
varying vec2 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const SHADOW_FRAGMENT = /* glsl */ `
#define PODS 6
uniform vec2 uAircraft;
uniform vec2 uOffset;
uniform float uSoft;
uniform float uSunOpacity;
uniform float uAmbientOpacity;
uniform float uAmbientScale;
uniform float uContact;
uniform vec4 uPods[PODS];
uniform float uPodRadius[PODS];
uniform vec4 uDiscs[PODS];
uniform vec3 uColor;
varying vec2 vWorld;

float capsule(vec2 p, vec2 a, vec2 b, float r) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h) - r;
}

float fuselage(vec2 p) {
  float halfWidth = 0.0;
  ${FUSELAGE_SPANS}
  return max(abs(p.y) - halfWidth, max(${float(TAIL.x)} - p.x, p.x - ${float(NOSE.x)}));
}

float trapezoid(vec2 p, float z0, float z1, vec2 lead, vec2 trail) {
  float share = clamp((abs(p.y) - z0) / (z1 - z0), 0.0, 1.0);
  float front = mix(lead.x, lead.y, share);
  float back = mix(trail.x, trail.y, share);
  return max(max(z0 - abs(p.y), abs(p.y) - z1), max(back - p.x, p.x - front));
}

float silhouette(vec2 p) {
  float shape = fuselage(p);
  shape = min(shape, trapezoid(p, 0.0, ${float(WING.tipZ)},
    vec2(${float(WING.rootLeadingEdge)}, ${float(WING.tipLeadingEdge)}),
    vec2(${float(WING.trailingEdge)}, ${float(WING.trailingEdge)})));
  shape = min(shape, trapezoid(p, ${float(V_TAIL.rootZ)}, ${float(V_TAIL.tipZ)},
    vec2(${float(V_TAIL.rootLeadingEdge)}, ${float(V_TAIL.tipLeadingEdge)}),
    vec2(${float(V_TAIL.rootTrailingEdge)}, ${float(V_TAIL.tipTrailingEdge)})));
  vec2 nacelle = vec2(${float(INBOARD_NACELLE.back)}, ${float(INBOARD_NACELLE.front)});
  shape = min(shape, capsule(vec2(p.x, abs(p.y)), vec2(nacelle.x, ${float(INBOARD_NACELLE.z)}),
    vec2(nacelle.y, ${float(INBOARD_NACELLE.z)}), ${float(INBOARD_NACELLE.radius)}));
  for (int i = 0; i < PODS; i++) {
    shape = min(shape, capsule(p, uPods[i].xy, uPods[i].zw, uPodRadius[i]));
  }
  return shape;
}

float discs(vec2 p) {
  float cover = 0.0;
  for (int i = 0; i < PODS; i++) {
    vec2 q = (p - uDiscs[i].xy) / vec2(max(uDiscs[i].z, 0.06), ${float(PROPELLER_RADIUS_M)});
    float edge = (length(q) - 1.0) * min(uDiscs[i].z, ${float(PROPELLER_RADIUS_M)});
    cover = max(cover, uDiscs[i].w * smoothstep(uSoft, -uSoft, edge));
  }
  return cover;
}

float contact(vec2 p) {
  vec2 nose = p - vec2(${float(NOSE_WHEEL[0])}, ${float(NOSE_WHEEL[2])});
  vec2 main = vec2(p.x - ${float(MAIN_WHEEL[0])}, abs(p.y) - ${float(Math.abs(MAIN_WHEEL[2]))});
  float spot = exp(-dot(nose, nose) / 0.09) + exp(-dot(main, main) / 0.09);
  return uContact * spot;
}

void main() {
  vec2 below = vWorld - uAircraft;
  vec2 shifted = below - uOffset;
  float sun = 0.0;
  if (uSunOpacity > 0.001) {
    float solid = smoothstep(uSoft, -uSoft, silhouette(shifted));
    sun = uSunOpacity * max(solid, discs(shifted));
  }
  vec2 wide = below / (vec2(6.4, 7.6) * uAmbientScale);
  vec2 core = below / (vec2(3.6, 1.8) * uAmbientScale);
  float ambient = uAmbientOpacity * (0.55 * exp(-2.2 * dot(wide, wide)) + 0.45 * exp(-2.0 * dot(core, core)));
  float alpha = 1.0 - (1.0 - sun) * (1.0 - ambient) * (1.0 - contact(below));
  if (alpha < 0.003) discard;
  gl_FragColor = vec4(uColor, alpha);
  #include <colorspace_fragment>
}
`;
