import { PointLight } from 'three';
import type { Object3D } from 'three';
import { lerp, smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import type { AssemblyState, PartId } from '../../../ids';
import { THEME } from '../../../theme';
import { namedGroup } from '../context';
import type { PartContext, SceneUnit, ViewInfo } from '../context';
import { FLAME, LIGHTS } from './constants';
import { Dust } from './dust';
import { pastReadings, readJet } from './jet';
import type { Jet } from './jet';
import { Plume } from './plume';
import { Sheet } from './sheet';

function light(name: keyof typeof LIGHTS): PointLight {
  const lamp = new PointLight(THEME.flame, 0, LIGHTS[name].distance, LIGHTS[name].decay);
  lamp.name = `${name}Light`;
  return lamp;
}

class Flame implements SceneUnit {
  readonly root = namedGroup('flame');
  readonly anchors: ReadonlyMap<PartId, Object3D>;
  private readonly plume: Plume;
  private readonly sheet: Sheet;
  private readonly dust: Dust;
  private readonly lamps = { plume: light('plume'), impact: light('impact') };

  constructor(plume: Plume, sheet: Sheet, dust: Dust) {
    this.plume = plume;
    this.sheet = sheet;
    this.dust = dust;
    this.anchors = new Map([['plume', plume.anchor]]);
    this.root.add(plume.root, sheet.mesh, dust.mesh, this.lamps.plume, this.lamps.impact);
  }

  setState(state: AssemblyState): void {
    const { vehicle } = state.run;
    const past = vehicle.visible ? pastReadings(state) : [vehicle];
    const jets = past.map(readJet);
    const [jet] = jets;
    this.plume.setState(vehicle, jet, past);
    const burning = this.plume.burning;
    this.sheet.setState(jet, burning);
    this.dust.setSources(jets, burning ? jet.strength : 0);
    this.light(jet, burning);
  }

  update(_deltaSeconds: number, view: ViewInfo): boolean {
    this.plume.time.value = view.seconds % FLAME.timeWrap;
    this.plume.look(view.camera);
    const drifting = this.dust.layout(view.seconds);
    return view.playing && (this.plume.burning || drifting);
  }

  private light(jet: Jet, burning: boolean): void {
    const { plume, impact } = this.lamps;
    const [x, y, z] = jet.root;
    const drop = Math.min(LIGHTS.plume.drop, jet.gap / 2);
    plume.position.set(x + Math.sin(jet.tilt) * drop, y - Math.cos(jet.tilt) * drop, z);
    const [close, open] = LIGHTS.plume.nearGap;
    const near = lerp(LIGHTS.plume.nearShare, 1, smoothstep(jet.gap, close, open));
    plume.intensity = burning
      ? LIGHTS.plume.intensity * jet.thrust ** LIGHTS.plume.power * near
      : 0;
    impact.position.set(jet.hit[0], jet.hit[1] + LIGHTS.impact.rise, jet.hit[2]);
    impact.intensity = burning ? LIGHTS.impact.intensity * jet.strength : 0;
  }
}

export function* buildFlame(context: PartContext): Steps<SceneUnit> {
  const plume = new Plume(context);
  yield;
  const sheet = new Sheet(context, plume.time);
  const dust = new Dust(context, plume.time);
  return new Flame(plume, sheet, dust);
}
