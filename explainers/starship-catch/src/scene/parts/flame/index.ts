import { Color, PointLight, Vector3 } from 'three';
import type { Object3D } from 'three';
import { lerp, smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import type { AssemblyState, PartId } from '../../../ids';
import { THEME } from '../../../theme';
import { namedGroup } from '../context';
import { FLAME_LIGHT } from '../flameLight';
import type { PartContext, SceneUnit, ViewInfo } from '../context';
import { DUST, FLAME, FLAME_COLOURS, IGNITION, LIGHTS, WORLD_LIGHT } from './constants';
import { Dust } from './dust';
import { pastReadings, readJet } from './jet';
import type { Jet } from './jet';
import { value } from './materials';
import type { Flow } from './materials';
import { noiseTexture } from './noise';
import { Plume } from './plume';
import type { Fire } from './plume';
import { SCHEDULES, flashAt, raisesDust } from './schedule';
import { Sheet } from './sheet';
import { Vapour } from './vapour';

function light(name: 'plume' | 'impact'): PointLight {
  const lamp = new PointLight(THEME.flame, 0, LIGHTS[name].distance, LIGHTS[name].decay);
  lamp.name = `${name}Light`;
  return lamp;
}

class Flame implements SceneUnit {
  readonly root = namedGroup('flame');
  readonly anchors: ReadonlyMap<PartId, Object3D>;
  private readonly flow: Flow;
  private readonly plume: Plume;
  private readonly sheet: Sheet;
  private readonly dust: Dust;
  private readonly vapour: Vapour;
  private readonly lamps = { plume: light('plume'), impact: light('impact') };
  private readonly fire: Fire = { time: 0, schedule: SCHEDULES.booster, flash: 0, rate: 0 };
  private readonly base = new Vector3();
  private readonly toward = new Vector3();
  private readonly tones = {
    flame: new Color(THEME.flame),
    ember: new Color(FLAME_COLOURS.ember),
    world: new Color(WORLD_LIGHT.tone),
  };

  constructor(flow: Flow, plume: Plume, sheet: Sheet, dust: Dust, vapour: Vapour) {
    this.flow = flow;
    this.plume = plume;
    this.sheet = sheet;
    this.dust = dust;
    this.vapour = vapour;
    this.anchors = new Map([['plume', plume.anchor]]);
    this.root.add(
      plume.root,
      sheet.mesh,
      dust.mesh,
      vapour.root,
      this.lamps.plume,
      this.lamps.impact,
    );
  }

  setState(state: AssemblyState): void {
    const { vehicle } = state.run;
    const schedule = SCHEDULES[vehicle.id];
    const count = raisesDust(schedule, vehicle.time) ? DUST.lags : 2;
    const past = vehicle.visible ? pastReadings(state.run, count) : [vehicle];
    const jets = past.map(readJet);
    const [jet] = jets;
    const { fire } = this;
    fire.time = vehicle.time;
    fire.schedule = schedule;
    fire.flash = flashAt(fire.schedule, fire.time);
    fire.rate = past.length > 1 ? (vehicle.tilt - past[1].tilt) / DUST.lagStep : 0;
    this.plume.setState(vehicle, jet, fire);
    const burning = this.plume.burning;
    this.sheet.setState(jet, burning);
    this.dust.setSources(jets, burning ? jet.strength : 0);
    this.dust.setCatch(vehicle, vehicle.visible && vehicle.caught ? fire.time : -1);
    this.vapour.setState(past);
    this.light(jet, burning);
  }

  update(_deltaSeconds: number, view: ViewInfo): boolean {
    this.flow.uTime.value = view.seconds % FLAME.timeWrap;
    this.plume.look(view.camera);
    this.place(view.camera);
    const drifting = this.dust.layout(view.seconds);
    return view.playing && (this.plume.burning || drifting || this.vapour.shown);
  }

  private place(camera: Vector3): void {
    const toward = this.toward.copy(camera).sub(this.base).setY(0);
    const reach = toward.length();
    const lamp = this.lamps.plume.position.copy(this.base);
    if (reach > 0) lamp.addScaledVector(toward, LIGHTS.plume.side / reach);
  }

  private light(jet: Jet, burning: boolean): void {
    const { plume, impact } = this.lamps;
    const [x, y, z] = jet.root;
    const drop = Math.min(LIGHTS.plume.drop, jet.gap / 2);
    this.base.set(x + Math.sin(jet.tilt) * drop, y - Math.cos(jet.tilt) * drop, z);
    const [close, open] = LIGHTS.plume.nearGap;
    const near = lerp(LIGHTS.plume.nearShare, 1, smoothstep(jet.gap, close, open));
    const boost = 1 + IGNITION.light * this.fire.flash;
    const ember = this.plume.ember;
    plume.intensity = burning
      ? LIGHTS.plume.intensity * jet.thrust ** LIGHTS.plume.power * near * boost
      : LIGHTS.plume.intensity * LIGHTS.plume.after * ember * ember;
    plume.color.copy(this.tones.flame).lerp(this.tones.ember, burning ? 0 : 1 - ember);
    impact.position.set(jet.hit[0], jet.hit[1] + LIGHTS.impact.rise, jet.hit[2]);
    impact.intensity = burning ? LIGHTS.impact.intensity * jet.strength * boost : 0;
    this.lightWorld(jet, burning);
  }

  private lightWorld(jet: Jet, burning: boolean): void {
    const { uFlameRoot, uFlameTip, uFlameTone } = FLAME_LIGHT;
    const [x, y, z] = jet.root;
    const glow = this.lamps.plume.intensity / LIGHTS.plume.intensity;
    const splash = this.lamps.impact.intensity / LIGHTS.impact.intensity;
    const reach = burning ? jet.length : 0;
    uFlameRoot.value.set(x, y, z, glow * WORLD_LIGHT.root);
    uFlameTip.value.set(
      x + Math.sin(jet.tilt) * reach,
      y - Math.cos(jet.tilt) * reach + (burning ? WORLD_LIGHT.lift : 0),
      z,
      burning ? glow * WORLD_LIGHT.tip + splash * WORLD_LIGHT.splash : 0,
    );
    uFlameTone.value
      .copy(this.tones.world)
      .lerp(this.tones.ember, burning ? 0 : 1 - this.plume.ember);
  }
}

export function* buildFlame(context: PartContext): Steps<SceneUnit> {
  const flow: Flow = { uTime: value(0), uNoise: value(noiseTexture(context)) };
  yield;
  const plume = new Plume(context, flow);
  yield;
  const sheet = new Sheet(context, flow);
  const dust = new Dust(context, flow);
  const vapour = new Vapour(context, flow);
  return new Flame(flow, plume, sheet, dust, vapour);
}
