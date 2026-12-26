import { Color, Euler, Mesh, Quaternion, Vector3 } from 'three';
import type { Group, IUniform } from 'three';
import { lerp, smoothstep } from '@core/math';
import { finishMesh } from '@core/scene/meshes';
import { anchorAt, namedGroup } from '@core/scene/parts';
import type { LifeReading, Point } from '../../ids';
import { STAGES } from '../../model/clock';
import { LIFE_SATELLITE_SPAN, SATELLITE } from '../../model/layout';
import { readLife } from '../../model/life';
import { toUnits } from '../../model/scale';
import { LAYERS } from '../constants';
import { FINISHES } from '../finishes';
import { busGeometry, engineGeometry, wingsGeometry } from '../geometry/satellite';
import { scrapGeometry } from '../geometry/scrap';
import { Cone } from './cone';
import type { PartContext } from './context';
import { craftMaterial } from './craft';
import { Glow } from './glow';
import { AirStreaks, Sparks } from './heat';
import { Launch } from './launch';
import { attitude, vector } from './places';
import { Thread } from './thread';

const SCALE = LIFE_SATELLITE_SPAN / SATELLITE.spanM;
const FLYING = attitude([0.925, -0.243, 0.292], [-0.15, 0.47, 0.87]);
const PLUME_WAY: Point = [-0.88, -0.38, 0.28];
const PLUME = {
  outer: '#7a78ff',
  inner: '#cdd2ff',
  length: 0.62,
  core: 0.34,
  from: 0.016,
  to: 0.1,
  coreTo: 0.03,
} as const;
const PLUME_LEVELS = { outer: 0.75, inner: 0.9 } as const;
const ENGINE = { size: 2.3, nozzle: 0.47, edge: SATELLITE.bodyWidthM / 2 } as const;
const WING_LABEL: Point = [9.4, 0.2, 0];
const TRAIL = { corePx: 2.2, haloPx: 12, haze: 0.6, order: LAYERS.trails, tailed: true } as const;
const TRAIL_STEPS = 48;
const TRAIL_TONES = { climb: new Color('#8d95ff'), fall: new Color('#ff8a3c') } as const;
const TRAIL_FROM = { climb: 0.2, fall: 0.34 } as const;
const HEAT = { px: 26, size: 1.15, tumble: 2.6 } as const;
const SCRAP = { size: 0.15, from: -2, to: 2, aside: -0.1, turns: 5.2 } as const;
const ENGINE_LABEL_ALONG = 0.16;
const TUMBLE_AXIS = new Vector3(0.4, 0.3, 0.86).normalize();
const SCRAP_AXIS = new Vector3(0.3, 0.35, 0.89).normalize();
const SCRAP_LIES = new Quaternion().setFromEuler(new Euler(0.35, -2.2, 1.05, 'ZXY'));
const BACK_STEP = 0.02;

const EMBER_GLSL = /* glsl */ `
  float core = exp(-r * r * 26.);
  float halo = pow(1. - r, 2.6);
  light = vec3(1., .74, .38) * core * .9 + uColour * halo * .8;
  light *= .94 + .06 * sin(uTime * 31.) * sin(uTime * 17.);
  cover = halo * .8;
`;

const ION_GLSL = /* glsl */ `
  float core = exp(-r * r * 30.);
  light = mix(uColour, vec3(1.), core * .7) * (core + pow(1. - r, 3.) * .5);
`;

function phaseOf({ stage }: LifeReading, share: number): number {
  const { start, end } = STAGES[stage];
  return lerp(start, end, share);
}

function placeOf({ x, heightKm, aside }: LifeReading, into: Vector3): Vector3 {
  return into.set(x, toUnits(heightKm) + aside, 0);
}

export class Life {
  readonly group: Group = namedGroup('life');
  private readonly launch: Launch;
  private readonly craft: Group;
  private readonly body: Group;
  private readonly debris: Group;
  private readonly plume: readonly [outer: Cone, inner: Cone];
  private readonly ion: Glow;
  private readonly ember: Glow;
  private readonly emberHome: Group;
  private readonly sparks: Sparks;
  private readonly streaks: AirStreaks;
  private readonly trail: Thread;
  private readonly unfold: IUniform<number> = { value: 1 };
  private readonly heat: IUniform<number> = { value: 0 };
  private readonly presence: IUniform<number>;
  private readonly nozzle = new Vector3();
  private readonly tone = new Color();

  constructor(context: PartContext, presence: IUniform<number>) {
    this.presence = presence;
    this.launch = new Launch(context);
    this.craft = namedGroup('craft', this.group);
    this.body = namedGroup('body', this.craft);
    this.body.scale.setScalar(SCALE);
    this.body.quaternion.copy(FLYING);
    const { tracker, anchors } = context;
    const wings = new Mesh(
      tracker.track(wingsGeometry()),
      craftMaterial(context, 'wings', { unfold: this.unfold, gold: 0, heat: this.heat }),
    );
    wings.frustumCulled = false;
    const bus = new Mesh(
      tracker.track(busGeometry()),
      craftMaterial(context, 'wings', { gold: 0, heat: this.heat }),
    );
    this.body.add(wings, bus, this.buildEngine(context));
    const plume = (color: string) =>
      new Cone(context, 'engine', { color, fades: [0.01, 0.97] }, presence);
    this.plume = [plume(PLUME.outer), plume(PLUME.inner)];
    this.ion = new Glow(
      context,
      'engine',
      { color: PLUME.inner, leastPx: 16, size: 0.13, order: LAYERS.glow, fragment: ION_GLSL },
      presence,
    );
    this.ion.mesh.position.copy(this.nozzle);
    this.streaks = new AirStreaks(context, presence);
    this.emberHome = namedGroup('ember', this.craft);
    this.ember = new Glow(
      context,
      'glow',
      {
        color: '#ff7a2e',
        leastPx: HEAT.px,
        size: HEAT.size,
        order: LAYERS.glow,
        fragment: EMBER_GLSL,
      },
      presence,
    );
    this.sparks = new Sparks(context, presence);
    this.emberHome.add(this.ember.mesh, this.sparks.points);
    this.craft.add(
      ...this.plume.map(({ mesh }) => mesh),
      this.ion.mesh,
      this.streaks.lines,
      this.emberHome,
    );
    this.trail = new Thread(
      context,
      'engine',
      TRAIL_STEPS,
      { color: PLUME.outer, ...TRAIL },
      presence,
    );
    this.debris = namedGroup('debris');
    this.debris.scale.setScalar(SCRAP.size);
    this.debris.add(finishMesh(context, scrapGeometry(), 'debris', FINISHES.debris));
    this.group.add(this.launch.group, this.trail.mesh, this.debris);
    anchors.set('wings', anchorAt(this.body, ...WING_LABEL));
    const inThePlume = vector(PLUME_WAY)
      .normalize()
      .multiplyScalar(ENGINE_LABEL_ALONG)
      .add(this.nozzle);
    anchors.set('engine', anchorAt(this.craft, ...inThePlume.toArray()));
    anchors.set('debris', anchorAt(this.debris, 0, 0, 0));
    anchors.set('glow', anchorAt(this.emberHome, 0, 0, 0));
  }

  show(life: LifeReading): void {
    const { stage, share, heightKm, thrust, air, heat, burnt, unfold } = life;
    const isLaunch = stage === 'launch';
    const present = smoothstep(this.presence.value);
    this.launch.group.visible = isLaunch;
    this.craft.visible = !isLaunch && burnt < 1;
    this.debris.visible = stage === 'dodge';
    this.trail.mesh.visible = false;
    if (isLaunch) {
      this.launch.group.position.y = toUnits(heightKm);
      this.launch.show(life.spread, present);
      return;
    }
    this.unfold.value = unfold;
    this.heat.value = heat;
    placeOf(life, this.craft.position);
    this.body.scale.setScalar(Math.max(SCALE * present * (1 - burnt), 1e-6));
    this.body.quaternion.setFromAxisAngle(TUMBLE_AXIS, HEAT.tumble * heat ** 1.5).multiply(FLYING);
    this.showPlume(thrust);
    this.streaks.brightness = air * 0.3;
    this.emberHome.visible = heat > 0;
    this.ember.brightness = heat * (1 - burnt);
    this.sparks.brightness = heat * (1 - burnt);
    this.showTrail(life, share);
    this.debris.position.set(
      lerp(SCRAP.from, SCRAP.to, life.debris),
      toUnits(heightKm) + SCRAP.aside,
      0,
    );
    this.debris.quaternion
      .setFromAxisAngle(SCRAP_AXIS, (life.debris - 0.5) * SCRAP.turns)
      .multiply(SCRAP_LIES);
  }

  private buildEngine(context: PartContext): Mesh {
    const engine = finishMesh(context, engineGeometry(), 'engine', FINISHES.engine);
    const way = vector(PLUME_WAY).normalize().applyQuaternion(FLYING.clone().invert());
    engine.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), way);
    engine.position.set(way.x, 0, way.z).multiplyScalar(ENGINE.edge / Math.abs(way.z));
    engine.scale.setScalar(ENGINE.size);
    this.nozzle
      .copy(engine.position)
      .addScaledVector(way, ENGINE.nozzle * ENGINE.size)
      .multiplyScalar(SCALE)
      .applyQuaternion(FLYING);
    return engine;
  }

  private showPlume(thrust: number): void {
    const way = vector(PLUME_WAY).normalize();
    const [outer, inner] = this.plume;
    const reach = (length: number) =>
      way
        .clone()
        .multiplyScalar(length * lerp(0.35, 1, thrust))
        .add(this.nozzle);
    outer.stretch(this.nozzle, reach(PLUME.length), PLUME.from, PLUME.to);
    inner.stretch(this.nozzle, reach(PLUME.core), PLUME.from * 0.7, PLUME.coreTo);
    outer.brightness = PLUME_LEVELS.outer * thrust;
    inner.brightness = PLUME_LEVELS.inner * thrust;
    this.ion.brightness = thrust;
  }

  private showTrail(life: LifeReading, share: number): void {
    const { stage, heat, burnt } = life;
    const isFall = stage === 'fall';
    if (stage !== 'climb' && !isFall) return;
    const start = isFall ? Math.max(0, share - TRAIL_FROM.fall) : TRAIL_FROM.climb;
    const from = phaseOf(life, start);
    const now = phaseOf(life, share);
    this.trail.draw((step, into) => placeOf(readLife(lerp(from, now, step)), into));
    this.tone.copy(TRAIL_TONES.climb).lerp(TRAIL_TONES.fall, isFall ? Math.min(1, heat * 4) : 0);
    this.trail.tint(this.tone);
    const strength = isFall ? lerp(0.12, 1.4, heat) * (1 - 0.85 * burnt) : 0.75;
    this.trail.brightness = share > start ? strength : 0;
    if (!isFall) return;
    const before = placeOf(readLife(phaseOf(life, Math.max(0, share - BACK_STEP))), new Vector3());
    this.sparks.back.subVectors(before, this.craft.position);
    if (this.sparks.back.lengthSq() > 0) this.sparks.back.normalize();
  }
}
