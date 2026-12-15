import { Color, CylinderGeometry, Matrix4, Object3D, PlaneGeometry, Vector3 } from 'three';
import type { BufferGeometry, InstancedMesh, Mesh } from 'three';
import { lerp, smoothstep } from '@core/math';
import type { VehicleReading } from '../../../ids';
import { THEME } from '../../../theme';
import { BELL_EXIT_Y } from '../../constants';
import { applyVehiclePose } from '../../pose';
import { instancedOf, meshOf, namedGroup } from '../context';
import type { PartContext } from '../context';
import { AFTERGLOW, DUST, FLAME, FLAME_COLOURS, GLOW, RENDER_ORDER } from './constants';
import { ENGINE_POINTS, EXIT_RADIUS } from './jet';
import type { Jet } from './jet';
import { glowMaterial, value } from './materials';
import type { Uniforms } from './materials';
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

function afterglow(past: readonly VehicleReading[], index: number): number {
  let heat = 0;
  for (let lag = 1; lag <= AFTERGLOW.lags && lag < past.length; lag++) {
    const fade = 1 - (lag * DUST.lagStep) / AFTERGLOW.seconds;
    heat = Math.max(heat, (past[lag].throttles[index] ?? 0) * fade);
  }
  return heat;
}

export class Plume {
  readonly root = namedGroup('plume');
  readonly anchor = new Object3D();
  readonly time = value(0);
  private readonly push = value(0);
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

  constructor(context: PartContext) {
    const flame = value(new Color(THEME.flame));
    const hot = value(new Color(FLAME_COLOURS.hot));
    const motion = { uTime: this.time, uPush: this.push, uBend: this.bend, uSee: this.see };
    this.cores = instancedOf(
      context,
      cone(segments.coreRadial, segments.coreLength),
      glowMaterial(
        context,
        {
          ...motion,
          ...this.core,
          uThroat: value(new Color(FLAME_COLOURS.throat)),
          uCore: value(new Color(FLAME_COLOURS.core)),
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
        { uShare: this.share, uSee: this.see, uFlame: flame, uHot: hot },
        GLOW_VERTEX,
        GLOW_FRAGMENT,
      ),
      MAX_ENGINES,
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

  setState(vehicle: VehicleReading, jet: Jet, past: readonly VehicleReading[]): void {
    applyVehiclePose(this.root, vehicle);
    const lit = this.placeEngines(vehicle, past);
    this.root.visible = vehicle.visible && this.glows.count > 0;
    this.cores.visible = lit > 0;
    this.sheath.visible = lit > 0;
    this.column.visible = lit > 0 && jet.push > FLAME.column.shown;
    if (lit === 0) return;
    const push = jet.push;
    this.push.value = push;
    this.bend.value = jet.bend;
    this.core.uLength.value = Math.min(
      jet.length,
      jet.reach * FLAME.coreShare * lerp(1, FLAME.pushCoreShare, push),
    );
    this.core.uExit.value = EXIT_RADIUS[vehicle.id];
    this.core.uSpread.value = lerp(FLAME.coreSpread, FLAME.pushSpread, push);
    this.core.uGain.value =
      FLAME.coreGain * Math.sqrt(FLAME.referenceEngines / Math.max(lit, FLAME.referenceEngines));
    this.envelope.uLength.value = jet.length;
    const gain = FLAME.envelopeGain * Math.min(1, jet.thrust);
    this.envelope.uGain.value = gain * (1 + push);
    this.envelope.uHead.value = FLAME.headShare + FLAME.pushHead * push;
    this.trail.uLength.value = jet.length;
    this.trail.uGain.value = gain * push * FLAME.column.gain;
    this.share.value = 1 / Math.sqrt(lit);
    this.anchor.position.y = lerp(-jet.length * FLAME.anchorShare, -FLAME.bowlAnchor, push);
  }

  private placeEngines(vehicle: VehicleReading, past: readonly VehicleReading[]): number {
    const points = ENGINE_POINTS[vehicle.id];
    let lit = 0;
    let glowing = 0;
    let thrust = 0;
    let centreX = 0;
    let centreZ = 0;
    points.forEach(([x, z], index) => {
      const heat = vehicle.throttles[index] ?? 0;
      const after = afterglow(past, index);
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
