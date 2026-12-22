import { Color, CylinderGeometry, Matrix4, Object3D, PlaneGeometry, Vector3 } from 'three';
import type { BufferGeometry, InstancedMesh, Mesh } from 'three';
import { lerp, smoothstep } from '@core/math';
import { meshOf } from '@core/scene/meshes';
import type { VehicleId, VehicleReading } from '../../../ids';
import { THEME } from '../../../theme';
import { ENGINE_POINTS } from '../../../model/enginePoints';
import { BELL_EXIT_Y } from '../../constants';
import { applyVehiclePose } from '../../pose';
import { instancedOf, namedGroup } from '../context';
import type { PartContext } from '../context';
import { FLAME, FLAME_COLOURS, GLOW, RENDER_ORDER } from './constants';
import { EXIT_RADIUS } from './jet';
import type { Jet } from './jet';
import { glowMaterial, value } from './materials';
import type { Flow, Uniforms } from './materials';
import { afterglowAt } from './schedule';
import type { Schedule } from './schedule';
import {
  CORE_FRAGMENT,
  CORE_VERTEX,
  ENVELOPE_FRAGMENT,
  ENVELOPE_VERTEX,
  GLOW_FRAGMENT,
  GLOW_VERTEX,
} from './shaders';

const MAX_ENGINES = ENGINE_POINTS.booster.length;
const { segments } = FLAME;

function cone(radial: number, length: number): BufferGeometry {
  return new CylinderGeometry(1, 1, 1, radial, length, true).translate(0, -0.5, 0);
}

function shown(mesh: Object3D): Object3D {
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  return mesh;
}

export interface Fire {
  time: number;
  schedule: Schedule;
  flash: number;
  rate: number;
}

const CORE_TONES: Readonly<Record<VehicleId, Color>> = {
  booster: new Color(FLAME_COLOURS.core),
  ship: new Color(FLAME_COLOURS.methane),
};

export class Plume {
  readonly root = namedGroup('plume');
  readonly anchor = new Object3D();
  ember = 0;
  private readonly push = value(0);
  private readonly flash = value(0);
  private readonly methane = value(0);
  private readonly coreTone = value(new Color(FLAME_COLOURS.core));
  private readonly bend = value(0);
  private readonly see = value(1);
  private readonly spot = new Vector3();
  private readonly core = {
    uLength: value(0),
    uExit: value(0),
    uSpread: value(0),
    uGain: value<number>(FLAME.coreGain),
  };
  private readonly envelope = {
    uLength: value(0),
    uRadius: value(0),
    uGain: value(0),
    uHead: value<number>(FLAME.headShare),
  };
  private readonly trail = {
    uLength: value(0),
    uGain: value(0),
    uHead: value<number>(FLAME.column.head),
    uPush: value(0),
  };
  private readonly share = value(1);
  private readonly cores: InstancedMesh;
  private readonly glows: InstancedMesh;
  private readonly sheath: Mesh;
  private readonly column: Mesh;
  private readonly matrix = new Matrix4();
  private readonly heat = new Color();

  constructor(context: PartContext, flow: Flow) {
    const flame = value(new Color(THEME.flame));
    const hot = value(new Color(FLAME_COLOURS.hot));
    const motion = {
      ...flow,
      uPush: this.push,
      uBend: this.bend,
      uSee: this.see,
      uFlash: this.flash,
      uMethane: this.methane,
    };
    this.cores = instancedOf(
      context,
      cone(segments.coreRadial, segments.coreLength),
      glowMaterial(
        context,
        {
          ...motion,
          ...this.core,
          uThroat: value(new Color(FLAME_COLOURS.throat)),
          uCore: this.coreTone,
          uTail: value(new Color(FLAME_COLOURS.tail)),
        },
        CORE_VERTEX,
        CORE_FRAGMENT,
        'cover',
      ),
      MAX_ENGINES,
    );
    const tones = { uFlame: flame, uPink: value(new Color(FLAME_COLOURS.pink)), uHot: hot };
    const sheath = (uniforms: Uniforms) =>
      meshOf(
        context,
        cone(segments.envelopeRadial, segments.envelopeLength),
        glowMaterial(
          context,
          { ...motion, ...tones, ...uniforms },
          ENVELOPE_VERTEX,
          ENVELOPE_FRAGMENT,
          'cover',
        ),
      );
    this.sheath = sheath(this.envelope);
    this.column = sheath({ ...this.envelope, ...this.trail });
    this.glows = instancedOf(
      context,
      new PlaneGeometry(1, 1),
      glowMaterial(
        context,
        {
          uShare: this.share,
          uSee: this.see,
          uFlash: this.flash,
          uFlame: flame,
          uHot: hot,
          uEmber: value(new Color(FLAME_COLOURS.ember)),
        },
        GLOW_VERTEX,
        GLOW_FRAGMENT,
      ),
      MAX_ENGINES + 1,
    );
    [this.cores, this.glows].forEach((mesh) => mesh.setColorAt(0, this.heat));
    this.cores.renderOrder = RENDER_ORDER.flame;
    this.sheath.renderOrder = RENDER_ORDER.flame;
    this.column.renderOrder = RENDER_ORDER.flame;
    this.glows.renderOrder = RENDER_ORDER.glow;
    this.sheath.add(this.anchor);
    this.root.add(...[this.cores, this.sheath, this.column, this.glows].map(shown));
  }

  get burning(): boolean {
    return this.root.visible && this.cores.count > 0;
  }

  look(camera: Vector3): void {
    const tilt = this.root.rotation.z;
    const toward = this.spot.copy(this.root.position).sub(camera).normalize();
    const along = Math.cos(tilt) * toward.y - Math.sin(tilt) * toward.x;
    const [from, full] = FLAME.seeFrom;
    this.see.value = 1 - FLAME.seeThrough * smoothstep(along, from, full);
  }

  setState(vehicle: VehicleReading, jet: Jet, fire: Fire): void {
    applyVehiclePose(this.root, vehicle);
    const lit = this.placeEngines(vehicle, fire);
    this.root.visible = vehicle.visible && this.glows.count > 0;
    this.cores.visible = lit > 0;
    this.sheath.visible = lit > 0;
    this.column.visible = lit > 0 && jet.push > FLAME.column.shown;
    this.flash.value = fire.flash;
    if (lit === 0) return;
    const push = jet.push;
    const methane = vehicle.id === 'ship' ? 1 : 0;
    const [few, many] = FLAME.mergeFrom;
    const merge = smoothstep(lit, few, many);
    this.push.value = push;
    this.methane.value = methane;
    this.bend.value = Math.max(-1, Math.min(1, jet.bend - fire.rate * FLAME.sweep));
    this.core.uLength.value = Math.min(
      jet.length,
      jet.reach *
        lerp(FLAME.coreShare, FLAME.methaneCore, methane) *
        lerp(1, FLAME.pushCoreShare, push),
    );
    this.core.uExit.value = EXIT_RADIUS[vehicle.id];
    this.core.uSpread.value = lerp(FLAME.coreSpread, FLAME.pushSpread, push);
    this.core.uGain.value =
      FLAME.coreGain * Math.sqrt(FLAME.referenceEngines / Math.max(lit, FLAME.referenceEngines));
    this.coreTone.value.copy(CORE_TONES[vehicle.id]);
    this.envelope.uLength.value = jet.length;
    const gain =
      FLAME.envelopeGain *
      Math.min(1, jet.thrust) *
      Math.max(1, jet.thrust / FLAME.referenceEngines) ** FLAME.thrustPower;
    this.envelope.uGain.value = gain * (1 + push);
    this.envelope.uHead.value =
      FLAME.headShare + FLAME.pushHead * push + FLAME.split * (1 - merge) * (1 - push);
    this.envelope.uRadius.value *= lerp(FLAME.splitWidth, 1, merge);
    this.trail.uLength.value = jet.length;
    this.trail.uGain.value = gain * push * FLAME.column.gain;
    this.share.value = 1 / Math.sqrt(lit);
    this.anchor.position.y = lerp(-jet.length * FLAME.anchorShare, -FLAME.bowlAnchor, push);
    this.addHalo(jet, gain);
  }

  private addHalo(jet: Jet, gain: number): void {
    const { x, z } = this.sheath.position;
    this.matrix.makeTranslation(x, this.anchor.position.y, z);
    this.glows.setMatrixAt(this.glows.count, this.matrix);
    const size = jet.length * GLOW.halo * Math.sqrt(gain);
    this.glows.setColorAt(this.glows.count++, this.heat.setRGB(Math.min(1, jet.thrust), 0, size));
  }

  private placeEngines(vehicle: VehicleReading, fire: Fire): number {
    const points = ENGINE_POINTS[vehicle.id];
    this.ember = 0;
    let lit = 0;
    let glowing = 0;
    let thrust = 0;
    let centreX = 0;
    let centreZ = 0;
    points.forEach(([x, z], index) => {
      const heat = vehicle.throttles[index] ?? 0;
      const after = afterglowAt(fire.schedule, index, fire.time);
      this.ember = Math.max(this.ember, after);
      if (heat > FLAME.lit) {
        this.matrix.makeTranslation(x, BELL_EXIT_Y, z);
        this.cores.setMatrixAt(lit, this.matrix);
        this.cores.setColorAt(lit++, this.heat.setRGB(heat, 0, 0));
        thrust += heat;
        centreX += x * heat;
        centreZ += z * heat;
      }
      if (heat <= FLAME.lit && after <= FLAME.lit) return;
      this.matrix.makeTranslation(x, BELL_EXIT_Y - GLOW.drop * heat, z);
      this.glows.setMatrixAt(glowing, this.matrix);
      this.glows.setColorAt(glowing++, this.heat.setRGB(heat, after, 0));
    });
    this.cores.count = lit;
    this.glows.count = glowing;
    [this.cores, this.glows].forEach((mesh) => {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
    if (lit > 0) this.fitSheath(points, vehicle, centreX / thrust, centreZ / thrust);
    return lit;
  }

  private fitSheath(
    points: readonly (readonly [number, number])[],
    vehicle: VehicleReading,
    centreX: number,
    centreZ: number,
  ): void {
    let radius = 0;
    points.forEach(([x, z], index) => {
      if ((vehicle.throttles[index] ?? 0) > FLAME.lit)
        radius = Math.max(radius, Math.hypot(x - centreX, z - centreZ));
    });
    this.sheath.position.set(centreX, BELL_EXIT_Y, centreZ);
    this.column.position.copy(this.sheath.position);
    this.envelope.uRadius.value = radius + EXIT_RADIUS[vehicle.id];
  }
}
