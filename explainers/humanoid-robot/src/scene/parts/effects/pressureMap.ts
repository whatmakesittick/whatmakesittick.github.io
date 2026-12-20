import {
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { BufferAttribute, InterleavedBufferAttribute, Mesh } from 'three';
import { clamp } from '@core/math';
import type { Scheme } from '@core/theme';
import type { AssemblyState, Point, SegmentTransform } from '../../../ids';
import { BODY_WEIGHT_N } from '../../../model/scale';
import { schemeColors } from '../../../theme';
import { meshOf, owned } from '../context';
import type { PartContext } from '../context';
import { MARKER, RENDER_ORDER, SOLE } from './constants';
import type { ViewScale } from './constants';
import { GLOW_CORNERS, PRESSURE_FRAGMENT, PRESSURE_VERTEX } from './pressureShader';

type Attribute = BufferAttribute | InterleavedBufferAttribute;

const REACH = {
  x: SOLE.halfWidth + SOLE.halo,
  heel: SOLE.heelZ - SOLE.halo,
  toe: SOLE.toeZ + SOLE.halo,
} as const;
const MAP_CORNERS: readonly (readonly [number, number])[] = [
  [-REACH.x, REACH.heel],
  [REACH.x, REACH.heel],
  [REACH.x, REACH.toe],
  [-REACH.x, REACH.toe],
];
const QUAD = [0, 2, 1, 0, 3, 2] as const;
const CORNERS = MAP_CORNERS.length;
const PER_FOOT = 2 * CORNERS;
const FEET = 2;
const XYZ = 3;
const XZ = 2;
const MAP = { floor: 0.45, opacity: 0.9 } as const;
const HOT_LIFT: Readonly<Record<Scheme, number>> = { dark: 0.6, light: 0.3 };
const WHITE = new Color(1, 1, 1);
const FORWARD = new Vector3(0, 0, 1);

const forward = new Vector3();
const turn = new Quaternion();
const frame = { x: 0, z: 0, fx: 0, fz: 1 };

function placeFrame(toe: SegmentTransform): void {
  forward.copy(FORWARD).applyQuaternion(turn.set(...toe.quaternion));
  const reach = Math.hypot(forward.x, forward.z) || 1;
  frame.x = toe.position[0];
  frame.z = toe.position[2];
  frame.fx = forward.x / reach;
  frame.fz = forward.z / reach;
}

function soleGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  const perFoot = [...MAP_CORNERS, ...GLOW_CORNERS].flat();
  const kinds = [...MAP_CORNERS.map(() => 0), ...GLOW_CORNERS.map(() => 1)];
  const feet = Array.from({ length: FEET * 2 }, (_, quad) => quad * CORNERS);
  const vertices = FEET * PER_FOOT;
  const dynamic = (size: number) =>
    new Float32BufferAttribute(new Float32Array(vertices * size), size).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', dynamic(XYZ));
  geometry.setAttribute('heat', dynamic(XYZ));
  geometry.setAttribute('sole', new Float32BufferAttribute([...perFoot, ...perFoot], XZ));
  geometry.setAttribute('kind', new Float32BufferAttribute([...kinds, ...kinds], 1));
  geometry.setIndex(feet.flatMap((first) => QUAD.map((corner) => corner + first)));
  return geometry;
}

function mapMaterial(context: PartContext): ShaderMaterial {
  const cool = new Color(schemeColors(context.scheme).centreOfPressure);
  const material = new ShaderMaterial({
    vertexShader: PRESSURE_VERTEX,
    fragmentShader: PRESSURE_FRAGMENT,
    uniforms: {
      cool: { value: cool },
      hot: { value: cool.clone().lerp(WHITE, HOT_LIFT[context.scheme]) },
      opacity: { value: MAP.opacity },
      glow: { value: MARKER.glowMax },
    },
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  return owned(context, 'pressurePoint', material);
}

export class PressureMap {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;
  private readonly position: Attribute;
  private readonly heat: Attribute;

  constructor(context: PartContext) {
    const geometry = soleGeometry();
    this.position = geometry.getAttribute('position');
    this.heat = geometry.getAttribute('heat');
    this.material = mapMaterial(context);
    this.mesh = meshOf(context, geometry, this.material);
    this.mesh.renderOrder = RENDER_ORDER.map;
    this.mesh.frustumCulled = false;
  }

  setState({ reading }: AssemblyState): void {
    const { balance, skeleton } = reading;
    this.placeFoot(0, skeleton.leftToe, balance.copLeft, balance.groundLeft);
    this.placeFoot(1, skeleton.rightToe, balance.copRight, balance.groundRight);
    this.position.needsUpdate = true;
    this.heat.needsUpdate = true;
  }

  fade({ size, quiet }: ViewScale): void {
    this.material.uniforms.opacity.value = MAP.opacity * quiet;
    this.material.uniforms.glow.value = Math.min(MARKER.glow * size, MARKER.glowMax);
  }

  private placeFoot(foot: number, toe: SegmentTransform, cop: Point | null, force: number): void {
    placeFrame(toe);
    const load = cop ? MAP.floor + (1 - MAP.floor) * clamp(force / BODY_WEIGHT_N, 0, 1) : 0;
    const dx = cop ? cop[0] - frame.x : 0;
    const dz = cop ? cop[2] - frame.z : 0;
    const across = clamp(dx * frame.fz - dz * frame.fx, -SOLE.halfWidth, SOLE.halfWidth);
    const along = clamp(dx * frame.fx + dz * frame.fz + SOLE.hingeZ, SOLE.heelZ, SOLE.toeZ);
    const first = foot * PER_FOOT;
    MAP_CORNERS.forEach(([x, z], corner) => this.put(first + corner, x, z, across, along, load));
    GLOW_CORNERS.forEach((_, corner) =>
      this.put(first + CORNERS + corner, across, along, across, along, load),
    );
  }

  private put(vertex: number, x: number, z: number, ...heat: [number, number, number]): void {
    const ahead = z - SOLE.hingeZ;
    this.position.setXYZ(
      vertex,
      frame.x + frame.fz * x + frame.fx * ahead,
      SOLE.lift,
      frame.z - frame.fx * x + frame.fz * ahead,
    );
    this.heat.setXYZ(vertex, ...heat);
  }
}
