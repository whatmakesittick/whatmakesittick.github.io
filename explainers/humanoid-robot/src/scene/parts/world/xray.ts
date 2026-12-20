import { MathUtils, Vector3 } from 'three';
import type { BufferGeometry, Camera, IUniform, Material } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import type { Point } from '../../../ids';
import { filled } from './shapes';

export const ZONE = { right: 0, left: 1, crossbar: 2, none: -1 } as const;
export type Zone = (typeof ZONE)[keyof typeof ZONE];
export type Segment = readonly [from: Point, to: Point];
export interface Reach {
  readonly axes: readonly Segment[];
  readonly blocks: boolean;
}
export type ZoneReach = Readonly<Record<Exclude<Zone, -1>, Reach>>;

const ATTRIBUTE = 'fixtureZone';
const NEAR = { inside: 0.45, outside: 0.75 } as const;
const AHEAD = { clear: 0.25, edge: 0.05 } as const;
const CLOSE = { inside: 3.8, outside: 4.8 } as const;
const FRAMED = { inside: 0.75, outside: 1.05 } as const;
const SNAP = { from: 0.2, to: 0.8 } as const;
const SAMPLES = 9;
const ZONE_COUNT = 3;

const VERTEX_HEAD = /* glsl */ `
attribute float ${ATTRIBUTE};
uniform vec3 uFixtureFade;
varying float vFixtureFade;
`;
const VERTEX_BODY = /* glsl */ `
vFixtureFade = dot(uFixtureFade, vec3(equal(vec3(${ATTRIBUTE}), vec3(0.0, 1.0, 2.0))));
`;
export const DITHER = /* glsl */ `
float worldDither(vec2 pixel) {
  return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
}
`;
const FRAGMENT_HEAD = `varying float vFixtureFade;\n${DITHER}`;
const FRAGMENT_BODY = 'if (worldDither(gl_FragCoord.xy) < vFixtureFade) discard;';

export function inject(source: string, anchor: string, addition: string): string {
  return source.replace(anchor, `${anchor}\n${addition}`);
}

export function tagZone(geometry: BufferGeometry, zone: Zone): BufferGeometry {
  return filled(geometry, ATTRIBUTE, [zone]);
}

const eye = new Vector3();
const forward = new Vector3();
const from = new Vector3();
const along = new Vector3();
const sample = new Vector3();
const screen = new Vector3();
const nearest = new Vector3();
const point = new Vector3();

function closestShare(target: Vector3): number {
  const length = along.lengthSq();
  return length > 0
    ? MathUtils.clamp(sample.subVectors(target, from).dot(along) / length, 0, 1)
    : 0;
}

function fadeAt(at: Vector3, camera: Camera, distance: number): number {
  const depth = sample.subVectors(at, eye).dot(forward);
  if (depth <= 0) return 0;
  screen.copy(at).project(camera);
  const edge = Math.max(Math.abs(screen.x), Math.abs(screen.y));
  const framed = 1 - MathUtils.smoothstep(edge, FRAMED.inside, FRAMED.outside);
  const ahead = 1 - MathUtils.smoothstep(depth, distance - AHEAD.clear, distance - AHEAD.edge);
  return framed * ahead;
}

function segmentFade([a, b]: Segment, camera: Camera, distance: number): number {
  from.set(...a);
  along.set(...b).sub(from);
  nearest.copy(from).addScaledVector(along, closestShare(eye));
  const near = 1 - MathUtils.smoothstep(nearest.distanceTo(eye), NEAR.inside, NEAR.outside);
  const close = 1 - MathUtils.smoothstep(distance, CLOSE.inside, CLOSE.outside);
  if (close <= 0) return near;
  let hidden = fadeAt(nearest, camera, distance);
  for (let i = 0; i < SAMPLES; i += 1) {
    point.copy(from).addScaledVector(along, i / (SAMPLES - 1));
    hidden = Math.max(hidden, fadeAt(point, camera, distance));
  }
  return Math.max(near, hidden * close);
}

export class FixtureXray {
  private readonly fade: IUniform<Vector3> = { value: new Vector3() };
  private readonly reach: ZoneReach;
  private distance = Number.POSITIVE_INFINITY;

  constructor(reach: ZoneReach) {
    this.reach = reach;
  }

  patch<M extends Material>(material: M): M {
    return chainShaderPatch(material, 'fixture-xray', (shader) => {
      shader.uniforms.uFixtureFade = this.fade;
      shader.vertexShader = inject(shader.vertexShader, '#include <common>', VERTEX_HEAD);
      shader.vertexShader = inject(shader.vertexShader, '#include <begin_vertex>', VERTEX_BODY);
      shader.fragmentShader = inject(shader.fragmentShader, '#include <common>', FRAGMENT_HEAD);
      shader.fragmentShader = inject(
        shader.fragmentShader,
        '#include <clipping_planes_fragment>',
        FRAGMENT_BODY,
      );
    });
  }

  setDistance(distance: number): void {
    this.distance = distance;
  }

  follow(camera: Camera): void {
    eye.setFromMatrixPosition(camera.matrixWorld);
    camera.getWorldDirection(forward);
    for (let zone = 0; zone < ZONE_COUNT; zone += 1) {
      const { axes, blocks } = this.reach[zone as Exclude<Zone, -1>];
      const distance = blocks ? this.distance : Number.POSITIVE_INFINITY;
      const amount = axes.reduce(
        (most, segment) => Math.max(most, segmentFade(segment, camera, distance)),
        0,
      );
      this.fade.value.setComponent(zone, MathUtils.smoothstep(amount, SNAP.from, SNAP.to));
    }
  }
}
