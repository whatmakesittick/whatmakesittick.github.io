const RIBBON = /* glsl */ `
uniform vec2 uViewport;
uniform float uWidthPx;
varying float vTime;
varying float vFade;
varying float vAcross;
varying float vPhase;
vec4 ribbon(vec3 here, vec3 ahead) {
  vec3 point = (modelViewMatrix * vec4(here, 1.0)).xyz;
  vec3 next = (modelViewMatrix * vec4(ahead, 1.0)).xyz;
  vec3 tangent = next - point;
  vec3 side = cross(tangent, normalize(-point));
  float size = length(side);
  side = size > 1e-6 ? side / size : vec3(0.0, 1.0, 0.0);
  float mpp = 2.0 * max(-point.z, 0.01) / (projectionMatrix[1][1] * max(uViewport.y, 1.0));
  vAcross = position.x;
  return projectionMatrix * vec4(point + side * position.x * uWidthPx * mpp, 1.0);
}
`;

export const DISC_STREAM_VERTEX = /* glsl */ `
#define DISCS 6
uniform vec3 uCentre[DISCS];
uniform vec3 uAxis[DISCS];
uniform vec3 uPerp[DISCS];
uniform vec3 uFlow[DISCS];
uniform float uTurn[DISCS];
uniform float uSwirl;
uniform float uRadius;
uniform float uUpstream;
uniform float uDownstream;
uniform float uGround;
uniform float uGroundLift;
uniform float uMaxTime;
attribute vec4 aLine;
${RIBBON}
float flowTime(float a, vec3 flow) {
  float x = a / uRadius;
  float c = flow.x + 2.0 * flow.y;
  float rise = log((c * exp(2.0 * x) + flow.x) / (c + flow.x)) / (2.0 * c);
  float fall = log((c + flow.x * exp(-2.0 * x)) / (c + flow.x)) / (2.0 * flow.x);
  return uRadius * (rise - fall);
}
float contraction(float a, vec3 flow) {
  return sqrt((flow.x + flow.y) / (flow.x + flow.y * (1.0 + tanh(a / uRadius))));
}
vec3 pathPoint(float a, vec3 centre, vec3 axis, vec3 perp, vec3 flow, vec3 radial) {
  float time = flowTime(a, flow);
  vec3 point = centre - axis * a + radial * (uRadius * aLine.z * contraction(a, flow)) + perp * time;
  float floorY = uGround + uGroundLift;
  float excess = max(0.0, floorY + 0.5 - point.y);
  vec2 outward = point.xz - centre.xz;
  float reach = length(outward);
  outward = reach > 1e-3 ? outward / reach : normalize(radial.xz + vec2(1e-4));
  point.y += excess - 0.5 * (1.0 - exp(-excess / 0.5));
  point.xz += outward * excess * 1.15;
  return point;
}
void main() {
  int disc = int(aLine.x + 0.5);
  vec3 centre = uCentre[disc];
  vec3 axis = uAxis[disc];
  vec3 perp = uPerp[disc];
  vec3 flow = uFlow[disc];
  vec3 helper = abs(axis.y) > 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  vec3 across = normalize(cross(axis, helper));
  float a = mix(-uUpstream, uDownstream, position.y);
  float twist = aLine.y + uTurn[disc] * uSwirl * max(a, 0.0);
  float twistAhead = twist + uTurn[disc] * uSwirl * 0.04 * step(0.0, a);
  vec3 radial = cos(twist) * across + sin(twist) * cross(axis, across);
  vec3 radialAhead = cos(twistAhead) * across + sin(twistAhead) * cross(axis, across);
  vec3 here = pathPoint(a, centre, axis, perp, flow, radial);
  vec3 ahead = pathPoint(a + 0.04, centre, axis, perp, flow, radialAhead);
  vTime = flowTime(a, flow);
  vPhase = aLine.w;
  float ends = smoothstep(0.0, 0.22, position.y) * smoothstep(1.0, 0.72, position.y);
  vFade = flow.z * ends * (1.0 - smoothstep(0.65 * uMaxTime, uMaxTime, vTime));
  gl_Position = ribbon(here, ahead);
}
`;

export const WING_STREAM_VERTEX = /* glsl */ `
uniform float uBend;
uniform float uAhead;
uniform float uBehind;
uniform float uLead;
uniform float uVisualSpeed;
uniform float uStrength;
attribute vec4 aLine;
attribute vec4 aWing;
${RIBBON}
float softplus(float x) {
  return log(1.0 + exp(x));
}
vec4 wingPoint(float s) {
  float leading = aWing.x;
  float chord = aWing.y;
  float offset = aLine.y;
  float side = sign(offset);
  float start = leading + uAhead * chord;
  float x = start - s * (uAhead + uBehind) * chord;
  float xi = (leading - x) / chord;
  float near = exp(-abs(offset) / (0.9 * chord));
  float camber = side > 0.0 ? 1.3 : 0.7;
  float thick = side * near * camber * 1.25 * aWing.w * exp(-pow((xi - 0.3) / 0.45, 2.0));
  float bend = tan(uBend) * chord * mix(1.0, near, 0.4);
  float lift = bend * (0.35 * exp(-pow((xi + 0.1) / 0.5, 2.0)) - softplus(3.0 * (xi - 0.6)) / 3.0);
  float lead = uLead * near * chord * smoothstep(-0.2, 1.1, xi) * (side > 0.0 ? 1.0 : -0.5);
  float time = (start - x - lead) / uVisualSpeed;
  return vec4(x, aWing.z + offset + thick + lift, aLine.x, time);
}
void main() {
  vec4 here = wingPoint(position.y);
  vec4 ahead = wingPoint(position.y + 0.01);
  vTime = here.w;
  vPhase = aLine.w;
  vFade = uStrength * smoothstep(0.0, 0.16, position.y) * smoothstep(1.0, 0.7, position.y);
  gl_Position = ribbon(here.xyz, ahead.xyz);
}
`;

export const STREAM_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uAlpha;
uniform float uClock;
uniform float uTimeScale;
uniform float uPeriod;
uniform float uDuty;
uniform float uThread;
varying float vTime;
varying float vFade;
varying float vAcross;
varying float vPhase;
void main() {
  float cycle = fract((uClock - vTime * uTimeScale) / uPeriod + vPhase);
  float comet = smoothstep(0.0, 0.1, cycle) * pow(1.0 - smoothstep(0.0, uDuty, cycle), 1.4);
  float width = 0.4 + 0.6 * comet;
  float profile = exp(-2.6 * pow(vAcross / width, 2.0));
  float alpha = max(comet, uThread) * profile * vFade * uAlpha;
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(uColor * (0.9 + 0.25 * comet), alpha);
  #include <colorspace_fragment>
}
`;
