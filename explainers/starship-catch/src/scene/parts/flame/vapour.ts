import { Color, CylinderGeometry, Matrix4, PlaneGeometry, Vector3 } from 'three';
import type { IUniform, Mesh, Object3D } from 'three';
import { lerp, smoothstep } from '@core/math';
import { meshOf } from '@core/scene/meshes';
import type { VehicleReading } from '../../../ids';
import { applyVehiclePose } from '../../pose';
import { instancedOf, namedGroup } from '../context';
import type { PartContext } from '../context';
import { RENDER_ORDER, VAPOUR } from './constants';
import { glowMaterial, value } from './materials';
import type { Flow } from './materials';
import { COLLAR_VERTEX, STREAK_VERTEX, VAPOUR_FRAGMENT } from './shaders';

const { collar, streak } = VAPOUR;

export function vapourAt(vehicle: VehicleReading): readonly [number, number] {
  const height = vehicle.catchCentre[1];
  const [sea, lapse, tropopause, gas] = VAPOUR.soundAt;
  const mach = vehicle.speed / (gas * Math.sqrt(sea - lapse * Math.min(height, tropopause)));
  const [centre, width] = VAPOUR.transonic;
  const transonic = Math.exp(-(((mach - centre) / width) ** 2));
  const [wet, dry, floor] = VAPOUR.humid;
  const humid = 1 - floor * smoothstep(height, wet, dry);
  const [density, scale] = VAPOUR.air;
  const pressure = (density * Math.exp(-height / scale) * vehicle.speed ** 2) / 2000;
  const [low, high] = VAPOUR.pressure;
  const loaded = smoothstep(pressure, low, high);
  return [humid * transonic, humid * lerp(transonic, loaded, VAPOUR.streakShare)];
}

function loose(mesh: Object3D): Object3D {
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  mesh.renderOrder = RENDER_ORDER.dust;
  return mesh;
}

export class Vapour {
  readonly root = namedGroup('vapour');
  shown = false;
  private readonly cone = value(0);
  private readonly trail = value(0);
  private readonly wind = value(new Vector3(0, 1, 0));

  constructor(context: PartContext, flow: Flow) {
    const shared = { ...flow, uWind: this.wind, uTone: value(new Color(VAPOUR.tone)) };
    const shell = new CylinderGeometry(1, 1, 1, collar.radial, collar.rings, true).translate(
      0,
      0.5,
      0,
    );
    const material = (strength: IUniform<number>, vertex: string) =>
      glowMaterial(context, { ...shared, uStrength: strength }, vertex, VAPOUR_FRAGMENT, 'smoke');
    const ring: Mesh = meshOf(context, shell, material(this.cone, COLLAR_VERTEX));
    const ribbon = new PlaneGeometry(1, 1, 1, streak.segments).translate(0, 0.5, 0);
    const streaks = instancedOf(
      context,
      ribbon,
      material(this.trail, STREAK_VERTEX),
      VAPOUR.fins.length,
    );
    const matrix = new Matrix4();
    VAPOUR.fins.forEach(([x, y, z], index) =>
      streaks.setMatrixAt(index, matrix.makeTranslation(x, y, z)),
    );
    this.root.add(loose(ring), loose(streaks));
    this.root.visible = false;
  }

  setState(past: readonly VehicleReading[]): void {
    const [vehicle, before] = past;
    const [cone, trail] = before && vehicle.id === 'booster' ? vapourAt(vehicle) : [0, 0];
    this.shown = Math.max(cone, trail) > VAPOUR.shown;
    applyVehiclePose(this.root, vehicle);
    this.root.visible = this.shown && vehicle.visible;
    if (!this.root.visible) return;
    this.cone.value = cone;
    this.trail.value = trail;
    const airX = before.catchCentre[0] - vehicle.catchCentre[0];
    const airY = before.catchCentre[1] - vehicle.catchCentre[1];
    const cos = Math.cos(vehicle.tilt);
    const sin = Math.sin(vehicle.tilt);
    this.wind.value.set(airX * cos + airY * sin, airY * cos - airX * sin, 0).normalize();
  }
}
