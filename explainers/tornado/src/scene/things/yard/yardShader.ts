import { LAND_GLSL } from '../../geometry/land';
import { THING_LIGHT_GLSL } from '../lightShader';

export const YARD_VERTEX = /* glsl */ `
${LAND_GLSL}
varying vec3 vP;
varying vec2 vAt;
void main() {
  vAt = position.xz;
  vec2 spot = outOfHouse(vAt);
  vP = vec3(spot.x, gradedLandAt(spot, roadAt(spot)) + .012, spot.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}
`;

export const YARD_FRAGMENT = /* glsl */ `
${THING_LIGHT_GLSL}
${LAND_GLSL}
uniform vec4 uTruckAt;
uniform vec2 uStands;
uniform float uMess;
uniform float uScour;
uniform vec2 uBlows;
varying vec3 vP;
varying vec2 vAt;
float boxed(vec2 q, vec2 half_, float soft) {
  vec2 off = max(abs(q) - half_, 0.);
  return exp(-dot(off, off) / (soft * soft));
}
void main() {
  vec4 broad = texture(uNoise, vec3(vAt / 9., .31));
  vec4 fine = texture(uNoise, vec3(vAt / 1.3, .77));
  vec4 grit = texture(uNoise, vec3(vAt * 2.3, .53));
  vec3 tone = vec3(.16, .125, .09) * (.6 + .8 * fine.g);
  float drive = smoothstep(.25, -.25, driveAt(vAt) + (broad.g - .5) * .9 + (fine.g - .5) * .5);
  float stones = .55 + .9 * grit.b;
  float ruts = exp(-pow((abs(vAt.x + 4.2 - .35 * sin(vAt.y * .21)) - .8) / .3, 2.));
  vec3 gravel = mix(vec3(.27, .25, .22), vec3(.2, .165, .125), ruts * .6 + .3 * broad.b) * stones;
  tone = mix(tone, gravel, drive);
  float slab = slabAt(vAt);
  float bed = smoothstep(.95, .25, slab + (fine.g - .5) * .5) * step(0., slab);
  float path = smoothstep(.12, -.1, max(abs(vAt.x - 2.8 - .5 * sin(vAt.y * .3)) - .5, max(6.3 - vAt.y, vAt.y - 21.)) + (broad.b - .5) * .25);
  tone = mix(tone, vec3(.235, .225, .205) * (.7 + .5 * fine.b) * (.8 + .5 * grit.g), path);
  float cover = max(max(drive * .97, bed * .9), path * .95);
  float along = dot(vAt, uBlows);
  float aside = dot(vAt, vec2(-uBlows.y, uBlows.x));
  float lane = smoothstep(-9., 2., along) * smoothstep(64., 8., along) * smoothstep(1., .25, abs(aside) / (9. + .3 * max(along, 0.)));
  float flecks = texture(uNoise, vec3(vAt * 3.1, .13)).b + .3 * (fine.b - .5);
  float messy = smoothstep(.69 - .06 * uMess * lane, .73, flecks) * lane * uMess * mix(1., .45, uScour);
  vec3 scraps = mix(vec3(.25, .2, .14), vec3(.33, .31, .27), step(.5, fine.b));
  scraps = mix(scraps, vec3(.32, .21, .2), step(.66, grit.g));
  float streak = texture(uNoise, vec3(along * .035, aside * .42, .41)).g + .5 * (broad.g - .5) + .25 * (fine.g - .5);
  float soil = smoothstep(.62 - .34 * uScour, .74 - .22 * uScour, streak + .12 * lane) * uMess * mix(lane, 1., uScour * .5) * mix(.55, .93, uScour);
  soil *= 1. - step(slab, 0.);
  tone = mix(tone, vec3(.15, .112, .074) * (.55 + .9 * fine.g) * (.75 + .5 * grit.b), soil * (1. - cover));
  cover = max(cover, soil);
  tone = mix(tone, scraps, messy);
  cover = max(cover, messy);
  vec3 light = landLight(vP, vec3(0., 1., 0.), 0.);
  float shade = .62 * boxed(vAt, vec2(5.7, 3.9), 1.5) * uStands.x;
  shade = max(shade, .5 * boxed(vAt - vec2(2.7, 5.4), vec2(1.5, 1.), .7) * uStands.y);
  vec2 way = vec2(cos(uTruckAt.z), sin(uTruckAt.z));
  vec2 off = vAt - uTruckAt.xy;
  vec2 car = vec2(dot(off, vec2(way.x, -way.y)), dot(off, way.yx));
  shade = max(shade, .78 * boxed(car, vec2(.8, 2.4), .42) * uTruckAt.w);
  vec3 shown = seen(tone * light * (1. - shade), vP);
  float alpha = cover + (1. - cover) * shade;
  gl_FragColor = vec4(shown * cover, alpha);
}
`;
