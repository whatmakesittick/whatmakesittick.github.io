import { Color, FrontSide, Mesh, Vector3 } from 'three';
import type { Texture } from 'three';
import { AIR, SEA } from '../../theme';
import { KEY_DIRECTION, TOWERS } from '../constants';
import { seaGrid } from '../geometry/seaGrid';
import { shaded } from './context';
import type { PartContext } from './context';
import { NOISE_GLSL, OCEAN_GLSL } from './fields';

const VERTEX = /* glsl */ `
${OCEAN_GLSL}
varying vec3 vSpot;
varying vec3 vWorld;
varying vec2 vSlope;
varying vec3 vCarried;
void main() {
  vec4 water = waterAt(position.x);
  vSpot = position;
  vSpot.y = levelAt(water, position.z) + rippleAt(position.xz);
  float reach = .09;
  vSlope = (vec2(surfaceY(position.x + reach, position.z), surfaceY(position.x, position.z + reach)) - vSpot.y) / reach;
  vCarried = vec3(surfaceC(position.x, position.z), water.g * kelvinAcross(position.z), airAt(position.x).g);
  vec4 world = modelMatrix * vec4(vSpot, 1.);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
${OCEAN_GLSL}
${NOISE_GLSL}
uniform sampler2D uRipples;
uniform vec3 uPlain;
uniform vec3 uFoam;
uniform vec3 uRoom;
uniform vec3 uGlow;
uniform vec3 uKey;
uniform vec3 uCloud;
varying vec3 vSpot;
varying vec3 vWorld;
varying vec2 vSlope;
varying vec3 vCarried;

float cloudShade(vec2 at) {
  float shade = 0.;
  for (int i = 0; i < ${TOWERS}; i++) {
    vec4 tower = uStorms[i];
    vec2 off = (at - tower.xy - vec2(.25, .12)) / (tower.z * vec2(1.25, .95));
    shade = max(shade, tower.w * exp(-dot(off, off) * 1.15));
  }
  return shade;
}

vec3 skyAt(vec3 ray) {
  float back = smoothstep(.55, -1., ray.z);
  vec3 sky = mix(uRoom, uGlow * 1.3, exp(-max(ray.y, 0.) * 2.2) * (.3 + .7 * back));
  return sky;
}

void main() {
  float rough = galeAt(vSpot.xz) * smoothstep(.2, .55, noise2(vSpot.xz * vec2(1.1, 2.3) - vec2(uTime * .5, 0.)) + .35 * galeAt(vSpot.xz));
  float grain = max(length(dFdx(vSpot.xz)), length(dFdy(vSpot.xz)));
  float crisp = smoothstep(.16, .02, grain);
  float detail = mix(.22, 1., crisp);
  float specks = mix(.06, 1., smoothstep(.07, .012, grain));
  vec2 drift = vec2(-sign(vCarried.z) * -.008, .003) * uTime;
  vec3 broad = texture2D(uRipples, vSpot.xz * vec2(.19, .23) + drift).xyz * 2. - 1.;
  vec3 fine = (texture2D(uRipples, vSpot.zx * vec2(.61, .53) - drift * 2.3).xyz * 2. - 1.) * detail;
  vec3 tiny = (texture2D(uRipples, vSpot.xz * vec2(1.7, 1.9) + drift * 3.1).xyz * 2. - 1.) * specks;
  float wind = clamp(abs(vCarried.z) / 6., .25, 1.);
  vec2 chop = (broad.xy * .1 + fine.yx * .12 + tiny.xy * .1) * (.55 + .45 * wind + 1.4 * rough);
  vec3 normal = normalize(vec3(-(vSlope * 1.15 + chop) * uRelief, 1.).xzy);
  vec2 turned = mat2(.8, .6, -.6, .8) * vSpot.xz;
  vec2 shaken = turned * vec2(1.13, 2.05) + broad.xy * .35 - drift * 2.7;
  vec3 sparks = (texture2D(uRipples, shaken).xyz * 2. - 1.) * mix(.2, 1., crisp);
  vec3 sharp = normalize(normal + vec3(sparks.y, 0., sparks.x) * .32 + vec3(tiny.y, 0., tiny.x) * .16);
  vec3 view = normalize(cameraPosition - vWorld);

  vec3 water = mix(uPlain, temperatureColour(vCarried.x), uTemperature);
  float shade = cloudShade(vSpot.xz) * uRelief;
  float sun = max(dot(normal, uKey), 0.);
  float close = smoothstep(44., 12., distance(cameraPosition, vWorld));
  float crest = broad.z * .18 + fine.z * .34 + (tiny.z * .42 + sparks.z * .4) * mix(.35, 1., close);
  float body = smoothstep(-.75, .8, crest + (sun - .6) * 1.1);
  vec3 colour = water * mix(mix(vec3(.74, .77, .82), vec3(.56, .62, .7), crisp), vec3(1.14), body) * (1. - .6 * shade);
  colour += water * water * smoothstep(.1, .9, crest) * .3 * (1. - .7 * shade);
  colour += mix(water, vec3(.45, .95, .92), .6) * clamp(abs(vCarried.y) / 26., 0., 1.) * .16 * uRelief;

  vec3 ray = reflect(-view, sharp);
  ray.y = abs(ray.y);
  float fresnel = .04 + .6 * pow(1. - max(dot(sharp, view), .02), 4.);
  vec3 sky = mix(skyAt(ray), uCloud * .34, shade * .55);
  colour = mix(colour, sky, fresnel);
  vec3 bounced = reflect(-view, sharp);
  float path = smoothstep(.986, 1., dot(bounced, normalize(vec3(.5, .34, -.8))));
  path = max(path, smoothstep(.986, 1., dot(bounced, normalize(vec3(-.52, .36, -.78)))));
  float patches = smoothstep(.3, .75, noise2(vSpot.xz * vec2(.9, 1.5) + drift * 6.));
  path *= sqrt(path) * mix(.35, 1., patches) * mix(.22, 1., crisp) * mix(.5, 1., close) * (1. - shade) * uRelief;
  colour += mix(water, vec3(1., .97, .92), .7) * path * .72;

  float edge = smoothstep(.09, .0, -vSpot.z) * step(vSpot.x, 8.5);
  colour += water * edge * .22;
  colour = mix(colour, colour * vec3(.3, .34, .46) + vec3(.012, .02, .034), rough * .8);
  vec2 blown = vec2(vSpot.x * 1.5 - uTime * .9, vSpot.z * 6.5);
  float caps = smoothstep(.62, .8, noise2(blown) * .62 + noise2(blown * 2.7 + 9.) * .42) * rough;
  colour = mix(colour, uFoam, caps * .75 * uRelief);
  gl_FragColor = vec4(dimmed(max(colour, 0.)), 1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb += (grainAt(gl_FragCoord.xy) - .5) / 255.;
}
`;

export function buildSeaSurface(context: PartContext, ripples: Texture): Mesh {
  const material = shaded(
    context,
    'seaSurface',
    {
      uRipples: { value: ripples },
      uPlain: { value: new Color(SEA.plainWarm) },
      uFoam: { value: new Color(SEA.foam) },
      uRoom: { value: new Color(SEA.room) },
      uGlow: { value: new Color(SEA.roomGlow) },
      uCloud: { value: new Color(AIR.cloudShade) },
      uKey: { value: new Vector3(...KEY_DIRECTION).normalize() },
    },
    { vertexShader: VERTEX, fragmentShader: FRAGMENT, side: FrontSide },
  );
  const mesh = new Mesh(context.tracker.track(seaGrid(context.software ? 2 : 1)), material);
  mesh.frustumCulled = false;
  return mesh;
}
