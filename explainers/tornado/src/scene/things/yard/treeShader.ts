import { THING_LIGHT_GLSL } from '../lightShader';

const BEND_GLSL = /* glsl */ `
uniform float uBend;
uniform float uStirs;
uniform float uStrip;
uniform vec2 uWind;
uniform sampler2D uTrees;
vec3 tipped(vec3 p, vec3 foot, float hinge, float angle) {
  vec3 q = p - foot;
  float up = q.y - hinge;
  if (up <= 0. || angle <= 0.) return p;
  float along = dot(q.xz, uWind);
  vec2 aside = q.xz - uWind * along;
  float c = cos(angle);
  float s = sin(angle);
  float far = along * c + up * s;
  return foot + vec3(aside.x + uWind.x * far, hinge + up * c - along * s, aside.y + uWind.y * far);
}
vec3 blown(vec3 p, float tree, float limber) {
  vec4 stand = texelFetch(uTrees, ivec2(int(tree), 0), 0);
  vec4 fate = texelFetch(uTrees, ivec2(int(tree), 1), 0);
  vec3 foot = stand.xyz;
  float up = clamp((p.y - foot.y) / stand.w, 0., 1.2);
  float gust = .72 + .28 * sin(uTime * 1.7 + tree * 2. + p.x * .12) * sin(uTime * .83 + tree);
  float lean = uBend * gust * (1. - fate.z);
  float push = lean * stand.w * (.26 * pow(up, 1.8) + .16 * limber * up);
  float shake = uStirs * limber * .11 * sin(uTime * (5. + 3. * limber) + dot(p, vec3(1.3, 2.1, 1.7)));
  p.xz += uWind * (push + shake);
  p.y -= push * push / stand.w * .62 - shake * .5;
  return tipped(p, foot, fate.x, fate.y);
}
`;

export const WOOD_VERTEX = /* glsl */ `
uniform float uTime;
${BEND_GLSL}
attribute vec3 aStem;
varying vec3 vP;
varying vec3 vN;
varying float vBare;
void main() {
  vec3 p = blown(position, aStem.x, aStem.y);
  vec3 q = blown(position + normal * .1, aStem.x, aStem.y);
  float gone = step(aStem.z, uStrip) * step(.05, aStem.y);
  vP = p;
  vN = normalize(q - p);
  vBare = uStrip;
  gl_Position = gone > .5 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(p, 1.);
}
`;

export const WOOD_FRAGMENT = /* glsl */ `
${THING_LIGHT_GLSL}
varying vec3 vP;
varying vec3 vN;
varying float vBare;
void main() {
  vec4 bark = texture(uNoise, vP * vec3(1.9, .35, 1.9));
  vec3 tone = mix(vec3(.085, .068, .052), vec3(.36, .27, .17), vBare * smoothstep(.2, .55, bark.g + .1));
  tone *= .55 + .9 * bark.b;
  gl_FragColor = vec4(seen(tone * thingLight(vP, normalize(vN), .8), vP), 1.);
}
`;

export const LEAF_VERTEX = /* glsl */ `
uniform float uTime;
${BEND_GLSL}
attribute vec4 aLeaf;
attribute vec4 aTwig;
uniform float uLeaves;
varying vec2 vAt;
varying vec3 vP;
varying vec3 vN;
varying float vSeed;
varying float vDeep;
void main() {
  float tree = aTwig.w;
  vec4 stand = texelFetch(uTrees, ivec2(int(tree), 0), 0);
  vec4 fate = texelFetch(uTrees, ivec2(int(tree), 1), 0);
  vec3 middle = blown(aLeaf.xyz, tree, .9);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float turn = aTwig.x * 6.283 + uStirs * .5 * sin(uTime * 6. + aTwig.y * 30.);
  vec2 at = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy;
  vec2 stretch = vec2(1. + .35 * uBend, 1. - .25 * uBend);
  vP = middle + (right * at.x * stretch.x + up * at.y * stretch.y) * aLeaf.w;
  vec3 heart = stand.xyz + vec3(0., stand.w * .62, 0.);
  vec3 out_ = aLeaf.xyz - heart;
  vec3 puff = vec3(sin(dot(aLeaf.xyz, vec3(1.1, .7, .9))), cos(dot(aLeaf.xyz, vec3(.8, 1.3, .6))), sin(dot(aLeaf.xyz, vec3(.6, .9, 1.4)) + 2.));
  vN = normalize(out_ / stand.w * 1.4 + vec3(0., .3, 0.) + puff * .28 + (right * at.x + up * at.y) * .3);
  vDeep = clamp(length(out_ * vec3(1., .8, 1.)) / (stand.w * .36), 0., 1.);
  vAt = position.xy;
  vSeed = aTwig.y;
  bool gone = aTwig.z > uLeaves || uStrip > aTwig.z * .5 + .02 && uStrip > 0.;
  gl_Position = gone ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(vP, 1.);
}
`;

export const LEAF_FRAGMENT = /* glsl */ `
${THING_LIGHT_GLSL}
varying vec2 vAt;
varying vec3 vP;
varying vec3 vN;
varying float vSeed;
varying float vDeep;
vec2 tossed(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
void main() {
  if (length(vAt) > 1.) discard;
  float kept = 0.;
  float cover = 0.;
  float tint = 0.;
  vec2 q = vAt * 5.2 + vSeed * 31.;
  float soft = clamp(length(fwidth(vAt)) * 5.2 * 1.1, .02, .5);
  vec2 base = floor(q);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 cell = base + vec2(float(i), float(j));
    vec2 toss = tossed(cell);
    vec2 off = q - cell - toss;
    float turn = toss.x * 6.283;
    off = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * off;
    float leaf = length(off * vec2(1.35, 2.7) + vec2(0., off.x * off.x));
    if (length((cell + toss - vSeed * 31.) / 5.2) > .7 + .25 * toss.x) continue;
    float covers = smoothstep(.82 + soft, .82 - soft, leaf);
    cover = max(cover, covers);
    if (covers * (toss.y + .2) <= kept) continue;
    kept = covers * (toss.y + .2);
    tint = toss.y + .25 * max(1. - leaf, 0.);
  }
  if (cover < LEAST_COVER) discard;
  float clump = texture(uNoise, vP * .16).g + .4 * (texture(uNoise, vP * .5).g - .5);
  vec3 tone = mix(vec3(.03, .042, .014), vec3(.098, .118, .04), tint);
  tone *= mix(vec3(.86, .95, 1.), vec3(1.18, 1.04, .8), smoothstep(.35, .65, clump));
  float open_ = mix(.16, 1., vDeep * vDeep) * mix(.5, 1.25, smoothstep(.34, .66, clump));
  vec3 d = normalize(vP - cameraPosition);
  vec3 light = thingLight(vP, normalize(vN), open_);
  float through = pow(max(dot(d, uSun), 0.), 2.) * .35;
  gl_FragColor = vec4(seen(tone * (light * (1. + through) + .04), vP), cover);
}
`;
