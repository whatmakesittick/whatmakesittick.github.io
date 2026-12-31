import { f, toneOf } from './glsl';

export const LINE_VERTEX = /* glsl */ `
#define NEAREST 1.
attribute vec3 aFoot, aTop;
uniform float uFocal, uDots;
varying float vAside;
varying float vUp;
void main() {
  mat4 lens = projectionMatrix * viewMatrix;
  vec4 low = lens * vec4(aFoot, 1.), high = lens * vec4(aTop, 1.);
  vAside = position.x * REACH;
  vUp = position.y;
  gl_Position = vec4(0., 0., 0., -1.);
  if (low.w < NEAREST) return;
  if (high.w < NEAREST) high = mix(low, high, (low.w - NEAREST) / (low.w - high.w));
  vec2 pixels = uFocal * vec2(1. / projectionMatrix[0][0], 1. / projectionMatrix[1][1]);
  vec2 way = normalize((high.xy / high.w - low.xy / low.w) * pixels);
  vec4 clip = position.y > .5 ? high : low;
  clip.xy += vec2(way.y, -way.x) * vAside * uDots / pixels * clip.w;
  gl_Position = clip;
}
`;

export const LINE_FRAGMENT = /* glsl */ `
uniform float uLines, uDots;
varying float vAside;
varying float vUp;
void main() {
  float away = abs(vAside) * uDots;
  float core = smoothstep(WIDE * uDots + .5, WIDE * uDots - .5, away);
  float shade = SHADE * smoothstep(REACH * uDots, 0., away);
  float cover = max(core, shade) * uLines * smoothstep(1., .5, vUp) * smoothstep(0., .008, vUp);
  gl_FragColor = vec4(TONE * core, cover);
  #include <colorspace_fragment>
}
`;

const LINE = { reach: 4.5, wide: 0.85, shade: 0.55 } as const;

export const lineDefines = (tone: string): Record<string, string> => ({
  REACH: f(LINE.reach),
  WIDE: f(LINE.wide),
  SHADE: f(LINE.shade),
  TONE: toneOf(tone),
});
