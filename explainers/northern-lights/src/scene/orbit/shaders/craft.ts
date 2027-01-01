export const CRAFT_VERTEX = /* glsl */ `
attribute vec4 aAt;
uniform vec3 uEye;
uniform float uPixel;
uniform vec2 uView;
varying vec2 vAt;
varying float vKind;
varying float vFine;
void main() {
  vAt = position.xy;
  vKind = aAt.w;
  vec3 up = normalize(aAt.xyz);
  vec3 toEye = normalize(uEye - aAt.xyz);
  vec3 along = normalize(cross(up, toEye));
  vec3 top = cross(toEye, along);
  float size = max(uView.y * mix(.046, .05, aAt.w), mix(17., 19., aAt.w));
  vFine = 1. / size;
  vec3 place = aAt.xyz + (along * position.x + top * position.y) * size * distance(uEye, aAt.xyz) * uPixel;
  vec4 here = projectionMatrix * viewMatrix * vec4(place, 1.);
  gl_Position = vec4(here.xy, 0., here.w);
}
`;

export const CRAFT_FRAGMENT = /* glsl */ `
uniform float uShown;
varying vec2 vAt;
varying float vKind;
varying float vFine;
float stick(vec2 at, vec2 from, vec2 to, float wide) {
  vec2 way = to - from;
  float share = clamp(dot(at - from, way) / dot(way, way), 0., 1.);
  return length(at - from - way * share) - wide;
}
float box(vec2 at, vec2 middle, vec2 half_) {
  vec2 away = abs(at - middle) - half_;
  return max(away.x, away.y);
}
float corner(vec2 at, vec2 a, vec2 b, vec2 c) {
  vec2 ab = b - a, bc = c - b, ca = a - c;
  float side = sign(ab.x * bc.y - ab.y * bc.x);
  float first = side * dot(at - a, normalize(vec2(ab.y, -ab.x)));
  float second = side * dot(at - b, normalize(vec2(bc.y, -bc.x)));
  float third = side * dot(at - c, normalize(vec2(ca.y, -ca.x)));
  return max(first, max(second, third));
}
float shape(float away) { return smoothstep(vFine * .7, -vFine * .7, away); }
void paint(inout vec4 all, vec3 light, float cover) { all = vec4(mix(all.rgb, light, cover), max(all.a, cover)); }
vec4 airliner(vec2 at) {
  vec4 all = vec4(0.);
  vec3 body = vec3(.62, .72, .84);
  paint(all, body * .55, shape(corner(at, vec2(-.02, -.02), vec2(.22, -.02), vec2(-.2, .3))));
  float nose = smoothstep(.45, .95, at.x);
  float hull = stick(at, vec2(-.8, .03), vec2(.82, 0.), .1 - .045 * nose - .05 * smoothstep(-.35, -.95, at.x));
  paint(all, mix(body, vec3(.95, .98, 1.), smoothstep(-.06, .09, at.y)), shape(hull));
  paint(all, body * 1.1, shape(corner(at, vec2(-.9, .42), vec2(-.52, .07), vec2(-.86, .05))));
  paint(all, body * .8, shape(corner(at, vec2(.2, -.05), vec2(-.12, -.05), vec2(-.42, -.36))));
  paint(all, body * .6, shape(stick(at, vec2(-.06, -.19), vec2(.1, -.19), .045)));
  float rows = smoothstep(.5, .25, abs(fract(at.x * 9.) - .5)) * step(abs(at.x), .66);
  paint(all, vec3(1., .82, .45), rows * shape(abs(at.y - .025) - .024));
  paint(all, vec3(1., .2, .14), shape(length(at - vec2(-.41, -.35)) - .06));
  return all;
}
vec4 station(vec2 at) {
  vec4 all = vec4(0.);
  vec3 grey = vec3(.75, .8, .88);
  vec2 folded = vec2(abs(at.x), at.y);
  for (int wing = 0; wing < 2; wing += 1) {
    float x = wing == 0 ? .86 : .56;
    float panel = min(box(folded, vec2(x, .33), vec2(.105, .27)), box(folded, vec2(x, -.33), vec2(.105, .27)));
    float grid = .78 + .22 * step(.2, fract((at.y - .06) * 11.)) * step(.08, abs(folded.x - x) / .105);
    vec3 copper = mix(vec3(.72, .38, .12), vec3(1., .72, .3), smoothstep(-.6, .6, at.y + at.x * .4));
    paint(all, copper * grid, shape(panel));
  }
  paint(all, grey * .85, shape(box(folded, vec2(.27, -.2), vec2(.06, .15))));
  paint(all, grey, shape(box(at, vec2(0.), vec2(.95, .026))));
  paint(all, vec3(.93, .95, 1.), shape(stick(at, vec2(0., -.26), vec2(0., .24), .065)));
  paint(all, vec3(.86, .9, .97), shape(stick(at, vec2(-.17, .1), vec2(.17, .1), .055)));
  return all;
}
void main() {
  vec4 all = vKind > .5 ? station(vAt) : airliner(vAt);
  gl_FragColor = vec4(all.rgb * all.rgb, 1.);
  #include <colorspace_fragment>
  gl_FragColor.a = all.a * uShown;
}
`;
