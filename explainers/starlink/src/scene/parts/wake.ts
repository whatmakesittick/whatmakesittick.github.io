import { Mesh, PlaneGeometry } from 'three';
import type { Group, IUniform } from 'three';
import { namedGroup } from '@core/scene/parts';
import { BEACON, DECK_UNITS_PER_METRE, VESSEL } from '../../model/layout';
import { MEDIA } from '../../theme';
import { LAYERS } from '../constants';
import { GLOWING, shaded } from './context';
import type { PartContext } from './context';
import { BEACON_GLSL, Glow } from './glow';
import { f } from './glsl';

const SIZE = { length: 44, width: 16 } as const;
const BOW_AT = 10;
const HEADING = Math.PI / 4;
const LIFT = 0.05;

const VERTEX = /* glsl */ `
varying vec2 vSpot;
void main() {
  vSpot = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

const FRAGMENT = /* glsl */ `
uniform float uPresence;
varying vec2 vSpot;
float rough(vec2 p) {
  return sin(p.x * 1.9 + sin(p.y * 2.7) * 1.3) * sin(p.y * 2.3 + sin(p.x * 1.3) * 1.7);
}
void main() {
  float behind = ${f(BOW_AT)} - vSpot.x;
  float side = abs(vSpot.y);
  float fade = smoothstep(0., 1.5, behind) * pow(max(1. - behind / ${f(SIZE.length)}, 0.), 1.6);
  float arm = behind * .19 + 1.3;
  float crests = exp(-pow((side - arm) / (.35 + behind * .022), 2.)) * (.6 + .4 * rough(vSpot * 1.4));
  crests += .45 * exp(-pow((side - arm * .72) / (.3 + behind * .02), 2.)) * (.55 + .45 * rough(vSpot * 1.1 + 4.));
  float churned = smoothstep(9., 13., behind) * exp(-pow(side / (.8 + behind * .035), 2.));
  churned *= .55 + .3 * rough(vSpot * 2.6);
  float lamp = exp(-dot(vSpot * vec2(.16, .34), vSpot * vec2(.16, .34)));
  vec3 light = vec3(.34, .46, .60) * (crests * .55 + churned * .6) * fade + vec3(1., .52, .2) * lamp * .3;
  gl_FragColor = vec4(light * uPresence, 1.);
  #include <colorspace_fragment>
}
`;

export function buildVessel(context: PartContext, presence: IUniform<number>): Group {
  const group = namedGroup('vessel');
  const { length, width } = SIZE;
  const plane = new PlaneGeometry(length + 6, width, 1, 1)
    .rotateX(-Math.PI / 2)
    .translate(BOW_AT + 3 - (length + 6) / 2, LIFT, 0);
  const material = shaded(
    context,
    'boat',
    { uPresence: presence },
    {
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      ...GLOWING,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -40,
    },
  );
  const wake = new Mesh(context.tracker.track(plane), material);
  wake.rotation.y = HEADING;
  wake.scale.setScalar(DECK_UNITS_PER_METRE);
  wake.renderOrder = LAYERS.wake;
  wake.raycast = () => undefined;
  const beacon = new Glow(
    context,
    'boat',
    { color: MEDIA.radio, leastPx: BEACON.haloPx, order: LAYERS.glow, fragment: BEACON_GLSL },
    presence,
  );
  beacon.brightness = 0.55;
  beacon.mesh.position.y = VESSEL.length / 5;
  group.add(wake, beacon.mesh);
  return group;
}
