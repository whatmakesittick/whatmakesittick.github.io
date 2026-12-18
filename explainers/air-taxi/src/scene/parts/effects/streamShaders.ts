export const STREAM_VERTEX = /* glsl */ `
#define DISCS 6
uniform vec2 uViewport;
uniform float uWidthPx;
uniform vec3 uCentre[DISCS];
uniform vec3 uAxis[DISCS];
uniform vec3 uPerp[DISCS];
uniform vec3 uFlow[DISCS];
uniform float uRadius;
uniform vec2 uReach;
uniform float uGround;
uniform float uTimeScale;
uniform float uSpeed;
uniform vec3 uWing;
attribute vec4 aLine;
attribute vec4 aWing;
varying float vTime;
varying float vFade;
varying float vAcross;
varying float vPhase;
varying float vSpread;
vec4 discPoint(float a) {
  int d = int(aLine.x + 0.5);
  vec3 c = uCentre[d];
  vec3 n = uAxis[d];
  vec3 f = uFlow[d];
  vec3 u = normalize(cross(n, abs(n.y) > 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0)));
  vec3 r = cos(aLine.y) * u + sin(aLine.y) * cross(n, u);
  float x = a / uRadius;
  float k = f.x + 2.0 * f.y;
  float t = uRadius * (log((k * exp(2.0 * x) + f.x) / (k + f.x)) / (2.0 * k) - log((k + f.x * exp(-2.0 * x)) / (k + f.x)) / (2.0 * f.x));
  float shrink = sqrt((f.x + f.y) / (f.x + f.y * (1.0 + tanh(max(x, -0.5)))));
  vec3 p = c - n * a + r * (uRadius * aLine.z * shrink) + uPerp[d] * t;
  float dip = max(0.0, uGround + 0.7 - p.y);
  vec2 away = p.xz - c.xz;
  away = length(away) > 0.001 ? normalize(away) : r.xz;
  p.y += dip - 0.7 * (1.0 - exp(-dip / 0.7));
  p.xz += away * dip * 1.3;
  vSpread = smoothstep(0.3, 3.0, dip);
  vFade = f.z * (1.0 - smoothstep(2.5, 5.0, length(uPerp[d]) * t));
  return vec4(p, t);
}
vec4 wingPoint(float s) {
  float c = aWing.y;
  float o = aLine.y;
  float top = step(0.0, o);
  float x = aWing.x + c * (2.6 - 8.6 * s);
  float xi = (aWing.x - x) / c;
  float near = exp(-abs(o) / (0.9 * c));
  float thick = sign(o) * near * mix(0.9, 1.6, top) * aWing.w * exp(-pow((xi - 0.3) / 0.45, 2.0));
  float lift = -tan(uWing.x) * c * mix(1.0, near, 0.4) * log(1.0 + exp(2.5 * (xi - 0.6))) / 2.5;
  float lead = uWing.y * near * c * smoothstep(-0.2, 1.1, xi) * mix(-0.5, 1.0, top);
  vSpread = 0.0;
  vFade = uWing.z;
  return vec4(x, aWing.z + o + thick + lift, aLine.x, (aWing.x + 2.6 * c - x - lead) / uSpeed);
}
void main() {
  float s = position.y;
  bool wing = aWing.y > 0.0;
  float a = mix(-uReach.x, uReach.y, s);
  vec4 ahead = wing ? wingPoint(s + 0.01) : discPoint(a + 0.05);
  vec4 here = wing ? wingPoint(s) : discPoint(a);
  vFade *= smoothstep(0.0, 0.12, s) * smoothstep(1.0, 0.72, s);
  vTime = here.w * uTimeScale;
  vPhase = aLine.w;
  vAcross = position.x;
  vec3 p = (modelViewMatrix * vec4(here.xyz, 1.0)).xyz;
  vec3 side = cross((modelViewMatrix * vec4(ahead.xyz, 1.0)).xyz - p, normalize(-p));
  float size = length(side);
  side = size > 1e-6 ? side / size : vec3(0.0, 1.0, 0.0);
  float mpp = 2.0 * max(-p.z, 0.01) / (projectionMatrix[1][1] * max(uViewport.y, 1.0));
  gl_Position = projectionMatrix * vec4(p + side * position.x * uWidthPx * (1.0 + 2.5 * vSpread) * mpp, 1.0);
}
`;

export const STREAM_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uLook;
uniform float uClock;
varying float vTime;
varying float vFade;
varying float vAcross;
varying float vPhase;
varying float vSpread;
void main() {
  float cycle = fract((uClock - vTime) / 1.2 + vPhase);
  float pulse = smoothstep(0.0, 0.05, cycle) * pow(max(0.0, 1.0 - cycle / 0.6), 2.0);
  float across = vAcross * vAcross;
  float body = exp(-10.0 * across) + uLook.y * exp(-2.5 * across);
  float alpha = (0.45 + 0.55 * pulse) * body * vFade * (1.0 - 0.65 * vSpread) * uLook.x;
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(uColor * (1.0 + uLook.z * pulse), alpha);
  #include <colorspace_fragment>
}
`;
