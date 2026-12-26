import { BufferAttribute, BufferGeometry, Mesh, Points, Vector3 } from 'three';
import type { Group, IUniform, Object3D } from 'three';
import { lerp, toRadians } from '@core/math';
import { anchorAt, namedGroup } from '@core/scene/parts';
import { MS_PER_SECOND } from '../../model/clock';
import { HEIGHT_SLIDER, groundAngleRad, positionOf } from '../../model/coverage';
import {
  SATELLITE,
  footprintRadius,
  ladderFrameHeight,
  ladderSatelliteSpan,
  lowOrbitLabelDeg,
} from '../../model/layout';
import {
  EARTH_RADIUS,
  GEO_HEIGHT_KM,
  LIGHT_KM_PER_MS,
  ORBIT_HEIGHT,
  toUnits,
} from '../../model/scale';
import { MEDIA, MESSAGE, NET } from '../../theme';
import { LAYERS, LINE_LIFT } from '../constants';
import { satelliteGeometry } from '../geometry/satellite';
import { Cone } from './cone';
import { GLOWING, shaded } from './context';
import type { PartContext } from './context';
import { craftMaterial } from './craft';
import { FLARE_GLSL, Glow } from './glow';
import { f, toneOf } from './glsl';
import { GroundCircle } from './groundCircle';
import { EARTH_MIDDLE, FIXED_ATTITUDE } from './places';
import { Thread } from './thread';

const UNITS_PER_SECOND = toUnits(LIGHT_KM_PER_MS * MS_PER_SECOND);
const PULSE_EVERY_S = 1.28;
const PULSE_GAP = UNITS_PER_SECOND * PULSE_EVERY_S;
const PULSES = Math.ceil((2 * toUnits(GEO_HEIGHT_KM)) / PULSE_GAP) + 1;
const LIFT_SHARE = 1 / 400;
const RING_STEPS = 200;
const LOW_ORBIT = { corePx: 1.3, haloPx: 6, haze: 0.3, order: LAYERS.circles } as const;
const LOW_ORBIT_LEVEL = 0.62;
const BEAM = { corePx: 1.2, haloPx: 6, haze: 0.25, order: LAYERS.links } as const;
const BEAM_LEVEL = 0.35;
const CONE = { low: 0.58, far: 0.4, tip: 0.012 } as const;
const GLINT = { color: '#ffd9a0', px: 46, level: 0.6 } as const;

const PULSE_VERTEX = /* glsl */ `
attribute float aIndex;
uniform float uTime;
uniform float uHeight;
uniform float uPixel;
uniform float uDensity;
varying vec3 vTone;
void main() {
  float way = (mod(uTime, ${f(PULSE_EVERY_S)}) / ${f(PULSE_EVERY_S)} + aIndex) * ${f(PULSE_GAP)};
  float rising = step(way, uHeight);
  float height = mix(2. * uHeight - way, way, rising);
  vec4 seen = modelViewMatrix * vec4(0., height, 0., 1.);
  float unit = uPixel * -seen.z;
  seen.x += mix(2.8, -2.8, rising) * unit;
  vTone = mix(${toneOf(MESSAGE.answer)}, ${toneOf(MESSAGE.question)}, rising);
  gl_PointSize = clamp(${f(PULSE_GAP)} / unit * .8, 5.5, 20.) * uDensity;
  gl_Position = projectionMatrix * seen;
  if (way > 2. * uHeight || height < 0.) gl_Position = vec4(2., 2., 2., 1.);
}
`;

const PULSE_FRAGMENT = /* glsl */ `
uniform float uPresence;
varying vec3 vTone;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float core = smoothstep(.46, .26, r);
  float halo = pow(max(1. - r, 0.), 2.4);
  gl_FragColor = vec4((mix(vTone, vec3(1.), core * .4) * core + vTone * halo * .4) * uPresence, 1.);
  #include <colorspace_fragment>
}
`;

export class Ladder {
  readonly group: Group = namedGroup('ladder');
  private readonly satellite: Mesh;
  private readonly glint: Glow;
  private readonly cone: Cone;
  private readonly area: GroundCircle;
  private readonly line: Thread;
  private readonly pulses: Points;
  private readonly height: IUniform<number> = { value: 0 };
  private readonly labels: Readonly<Record<'area' | 'lowOrbit', Object3D>>;
  private readonly presence: IUniform<number>;

  constructor(context: PartContext, presence: IUniform<number>) {
    this.presence = presence;
    const { group } = this;
    const shape = context.tracker.track(satelliteGeometry());
    this.satellite = new Mesh(shape, craftMaterial(context, 'ladderSatellite'));
    this.satellite.quaternion.copy(FIXED_ATTITUDE);
    this.glint = new Glow(
      context,
      'ladderSatellite',
      { color: GLINT.color, leastPx: GLINT.px, order: LAYERS.glow, fragment: FLARE_GLSL },
      presence,
    );
    this.glint.brightness = GLINT.level;
    this.cone = new Cone(context, 'area', { color: MEDIA.radio, fades: [0.02, 0.1] }, presence);
    this.area = new GroundCircle(context, 'area', NET.inView, presence);
    this.area.mesh.position.copy(EARTH_MIDDLE);
    const ring = new Thread(
      context,
      'lowOrbit',
      RING_STEPS,
      { color: NET.point, ...LOW_ORBIT },
      presence,
    ).circle();
    ring.brightness = LOW_ORBIT_LEVEL;
    ring.mesh.rotation.x = Math.PI / 2;
    ring.mesh.position.copy(EARTH_MIDDLE);
    ring.mesh.scale.setScalar(EARTH_RADIUS + ORBIT_HEIGHT);
    this.line = new Thread(context, 'radio', 1, { color: MEDIA.radio, ...BEAM }, presence);
    this.line.brightness = BEAM_LEVEL;
    this.pulses = this.buildPulses(context);
    group.add(
      this.satellite,
      this.glint.mesh,
      this.cone.mesh,
      this.area.mesh,
      ring.mesh,
      this.line.mesh,
      this.pulses,
    );
    this.labels = { area: anchorAt(group, 0, 0, 0), lowOrbit: anchorAt(group, 0, 0, 0) };
    context.anchors.set('ladderSatellite', anchorAt(this.satellite, 0, 0, 0));
    context.anchors.set('area', this.labels.area);
    context.anchors.set('lowOrbit', this.labels.lowOrbit);
  }

  set beams(isOn: boolean) {
    this.line.mesh.visible = isOn;
    this.pulses.visible = isOn;
  }

  climbTo(heightKm: number): void {
    const height = toUnits(heightKm);
    const angle = groundAngleRad(heightKm);
    const radius = footprintRadius(heightKm);
    const ground = EARTH_RADIUS * (Math.cos(angle) - 1);
    const top = new Vector3(0, height, 0);
    this.height.value = height;
    this.satellite.position.copy(top);
    this.glint.mesh.position.copy(top);
    this.satellite.scale.setScalar(
      Math.max((ladderSatelliteSpan(heightKm) / SATELLITE.spanM) * this.presence.value, 1e-5),
    );
    this.cone.stretch(top, new Vector3(0, ground, 0), radius * CONE.tip, radius);
    this.cone.brightness = lerp(CONE.low, CONE.far, positionOf(heightKm) / HEIGHT_SLIDER.max);
    this.area.angle = angle;
    this.area.lift = LINE_LIFT + ladderFrameHeight(heightKm) * LIFT_SHARE;
    this.line.straight(new Vector3(), top);
    this.labels.area.position.set(radius, ground, 0);
    const label = toRadians(lowOrbitLabelDeg(heightKm));
    const reach = EARTH_RADIUS + ORBIT_HEIGHT;
    this.labels.lowOrbit.position
      .set(Math.sin(label) * reach, Math.cos(label) * reach, 0)
      .add(EARTH_MIDDLE);
  }

  private buildPulses(context: PartContext): Points {
    const geometry = context.tracker.track(new BufferGeometry());
    const indices = Float32Array.from({ length: PULSES }, (_, index) => index);
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(PULSES * 3), 3));
    geometry.setAttribute('aIndex', new BufferAttribute(indices, 1));
    const material = shaded(
      context,
      'radio',
      { uHeight: this.height, uPresence: this.presence },
      { vertexShader: PULSE_VERTEX, fragmentShader: PULSE_FRAGMENT, ...GLOWING },
    );
    const points = new Points(geometry, material);
    points.renderOrder = LAYERS.trails;
    points.frustumCulled = false;
    points.raycast = () => undefined;
    return points;
  }
}
