import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry, Group } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smoothstep } from '@core/math';
import type { MaterialFinish } from '@core/scene/materials';
import { finishMesh } from '@core/scene/meshes';
import { namedGroup } from '@core/scene/parts';
import type { KitReading, PartId } from '../../ids';
import { ARGO_DEEPEST_M } from '../../model/kit';
import {
  ARGO_AT,
  BEFORE_GLASS,
  BEHIND_GLASS_Z,
  BUOY_LONS_E,
  SATELLITE_Y,
} from '../../model/layout';
import { HALF_WIDTH, depthToY, lonToX } from '../../model/scale';
import { MARKERS } from '../../theme';
import { LAYERS } from '../constants';
import { surfaceYAt } from '../drawnOcean';
import type { DrawnOcean } from '../drawnOcean';
import { FINISHES } from '../finishes';
import { shaded } from './context';
import type { PartContext } from './context';
import { OCEAN_GLSL } from './fields';
import { buildMooring } from './mooring';

const MOORING_FOOT_M = 500;
const BUOY_BEADS_M = [50, 130, 220] as const;
const BEAM = { back: -6.6, front: -0.05, width: 0.09 } as const;
const SATELLITE_Z = -2.4;
const SATELLITE_TILT = 0.24;
const ARGO_Z = 0.17;
const ARGO_X = lonToX(ARGO_AT[0]);
const ARGO_LIES = 0.27;
const BUOY_BOB = 0.014;

const SKY_VERTEX = /* glsl */ `
attribute vec2 aBeam;
varying vec2 vBeam;
void main() {
  vBeam = aBeam;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;

const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
uniform float uFade;
varying vec2 vBeam;
void main() {
  float sides = 1. - smoothstep(.72, 1., abs(vBeam.x));
  float rays = .8 + .2 * sin(vBeam.x * 24.);
  float light = mix(.05, .32, vBeam.y * vBeam.y) * sides * rays * uFade;
  gl_FragColor = vec4(dimmed(uColour) * light, 1.);
  #include <colorspace_fragment>
}
`;

const TRACK_VERTEX = /* glsl */ `
${OCEAN_GLSL}
uniform float uTrack;
varying vec2 vUv;
void main() {
  vUv = position.xy * 2.;
  float z = mix(${BEAM.back.toFixed(2)}, ${BEAM.front.toFixed(2)}, position.y + .5);
  vec3 at = vec3(uTrack + position.x * 2. * ${BEAM.width.toFixed(2)}, 0., z);
  at.y = surfaceY(at.x, z) + .035;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.);
}
`;

const TRACK_FRAGMENT = /* glsl */ `
${OCEAN_GLSL}
uniform vec3 uColour;
uniform float uOver;
varying vec2 vUv;
void main() {
  float light = exp(-vUv.x * vUv.x * 40.) + exp(-vUv.x * vUv.x * 5.) * .3;
  light *= (1. - smoothstep(.86, 1., abs(vUv.y))) * uOver * uFade;
  gl_FragColor = vec4(dimmed(uColour) * light, 1.);
  #include <colorspace_fragment>
}
`;

const GLOWS = {
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
  side: DoubleSide,
};

function joined(parts: readonly BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts.map((part) => (part.index ? part.toNonIndexed() : part)));
  parts.forEach((part) => part.dispose());
  return merged;
}

export interface Buoys {
  readonly root: Group;
  set(ocean: DrawnOcean, clock: number, share: number): void;
}

export function buildBuoys(context: PartContext): Buoys {
  const root = namedGroup('buoys');
  const xs = BUOY_LONS_E.map(lonToX);
  const many = (geometry: BufferGeometry, finish: MaterialFinish) => {
    const mesh = new InstancedMesh(
      context.tracker.track(geometry),
      context.materials.get('buoys', finish),
      xs.length,
    );
    mesh.frustumCulled = false;
    context.tracker.track(mesh);
    root.add(mesh);
    return mesh;
  };
  const hull = joined([
    new TorusGeometry(0.13, 0.062, 10, 24).rotateX(Math.PI / 2),
    new CylinderGeometry(0.1, 0.1, 0.05, 16),
  ]);
  const leg = (turn: number) =>
    new CylinderGeometry(0.009, 0.009, 0.36, 5)
      .translate(0, 0.18, 0)
      .rotateZ(0.23)
      .translate(0.085, 0.03, 0)
      .rotateY(turn);
  const mast = joined([
    ...[0, 1, 2].map((index) => leg((index * Math.PI * 2) / 3)),
    new CylinderGeometry(0.034, 0.034, 0.05, 12).translate(0, 0.39, 0),
    new BoxGeometry(0.1, 0.012, 0.012).translate(0, 0.44, 0),
    new CylinderGeometry(0.006, 0.006, 0.14, 5).translate(0, 0.47, 0),
    new SphereGeometry(0.017, 8, 6).translate(0.05, 0.455, 0),
  ]);
  const meshes = [many(hull, FINISHES.buoy), many(mast, FINISHES.mast)];
  root.add(
    buildMooring(context, 'buoys', {
      xs,
      z: BEFORE_GLASS,
      foot: depthToY(MOORING_FOOT_M) - 0.14,
      beadsM: BUOY_BEADS_M,
      beadSize: 0.036,
      dotted: false,
      color: '#ffe9ad',
      opacity: 0.85,
    }),
  );
  const matrix = new Matrix4();
  const place = new Vector3();
  const turn = new Quaternion();
  const axis = new Vector3(0.5, 0, 1).normalize();
  const size = new Vector3();
  return {
    root,
    set(ocean, clock, share) {
      size.setScalar(Math.max(share, 0.001));
      BUOY_LONS_E.forEach((lonE, index) => {
        const beat = clock * 1.3 + index * 2.1;
        place.set(xs[index], surfaceYAt(ocean, lonE) + Math.sin(beat) * BUOY_BOB, BEHIND_GLASS_Z);
        turn.setFromAxisAngle(axis, Math.sin(beat * 0.7) * 0.07);
        matrix.compose(place, turn, size);
        meshes.forEach((mesh) => mesh.setMatrixAt(index, matrix));
      });
      meshes.forEach((mesh) => {
        mesh.instanceMatrix.needsUpdate = true;
      });
    },
  };
}

export interface Argo {
  readonly root: Group;
  readonly body: Group;
  set(kit: KitReading, ocean: DrawnOcean, share: number): void;
}

export function buildArgo(context: PartContext): Argo {
  const root = namedGroup('argo');
  const body = namedGroup('argoBody', root);
  const add = (geometry: BufferGeometry, finish: MaterialFinish) =>
    body.add(finishMesh(context, geometry, 'argo', finish));
  add(new CylinderGeometry(0.052, 0.052, 0.36, 20), FINISHES.argo);
  add(
    joined([
      new CylinderGeometry(0.053, 0.044, 0.05, 20).translate(0, -0.2, 0),
      new CylinderGeometry(0.044, 0.053, 0.03, 20).translate(0, 0.195, 0),
      new TorusGeometry(0.066, 0.01, 6, 20).rotateX(Math.PI / 2).translate(0, 0.12, 0),
    ]),
    FINISHES.dark,
  );
  add(new CylinderGeometry(0.006, 0.006, 0.24, 6).translate(0, 0.32, 0), FINISHES.mast);
  root.add(
    buildMooring(context, 'argo', {
      xs: [ARGO_X],
      z: ARGO_Z - 0.07,
      foot: depthToY(ARGO_DEEPEST_M),
      beadsM: [0, 0, 0],
      beadSize: 0,
      dotted: true,
      color: MARKERS.argo,
      opacity: 0.5,
    }),
  );
  return {
    root,
    body,
    set({ argoDepthM }, ocean, share) {
      const top = surfaceYAt(ocean, ARGO_AT[0]) - ARGO_LIES;
      body.position.set(ARGO_X, Math.min(top, depthToY(argoDepthM)), ARGO_Z);
      body.scale.setScalar(Math.max(share, 0.001));
    },
  };
}

export interface Satellite {
  readonly body: Group;
  readonly track: Mesh;
  set(kit: KitReading, share: number): void;
}

function fanGeometry(): BufferGeometry {
  const height = SATELLITE_Y;
  const back = BEAM.back - SATELLITE_Z;
  const front = BEAM.front - SATELLITE_Z;
  const fan = new PlaneGeometry(1, 1, 12, 1);
  const position = fan.getAttribute('position');
  const beams = new Float32Array(position.count * 2);
  for (let index = 0; index < position.count; index += 1) {
    const across = position.getX(index) * 2;
    const down = position.getY(index) > 0 ? 0 : 1;
    beams.set([across, 1 - down], index * 2);
    const z = down === 0 ? across * 0.05 : back + ((across + 1) / 2) * (front - back);
    position.setXYZ(index, 0, down === 0 ? -0.2 : -height, z);
  }
  fan.setAttribute('aBeam', new BufferAttribute(beams, 2));
  return fan;
}

export function buildSatellite(context: PartContext): Satellite {
  const body = namedGroup('satellite');
  const craft = namedGroup('craft', body);
  const part: PartId = 'satellite';
  const add = (geometry: BufferGeometry, finish: MaterialFinish) =>
    craft.add(finishMesh(context, geometry, part, finish));
  add(new BoxGeometry(0.34, 0.3, 0.3), FINISHES.gold);
  add(
    joined([
      new ConeGeometry(0.17, 0.1, 24, 1, true).translate(0, -0.2, 0),
      new CylinderGeometry(0.012, 0.012, 0.14, 6).translate(0, -0.26, 0),
      new BoxGeometry(0.03, 0.03, 1.02),
    ]),
    FINISHES.mast,
  );
  const wing = (side: number) =>
    [0, 1, 2].map((index) =>
      new BoxGeometry(0.44, 0.014, 0.28).translate(0, 0, side * (0.36 + index * 0.31)),
    );
  add(joined([...wing(1), ...wing(-1)]), FINISHES.panel);
  craft.rotation.set(0, Math.PI / 2 - 0.35, SATELLITE_TILT);
  const colour = { value: new Color('#bfe9ff') };
  const fan = new Mesh(
    context.tracker.track(fanGeometry()),
    shaded(
      context,
      part,
      { uColour: colour },
      {
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        ...GLOWS,
      },
    ),
  );
  fan.renderOrder = LAYERS.glow;
  body.add(fan);
  const track = { value: 0 };
  const over = { value: 0 };
  const line = new Mesh(
    context.tracker.track(new PlaneGeometry(1, 1, 1, 40)),
    shaded(
      context,
      part,
      { uColour: colour, uTrack: track, uOver: over },
      {
        vertexShader: TRACK_VERTEX,
        fragmentShader: TRACK_FRAGMENT,
        ...GLOWS,
      },
    ),
  );
  line.name = 'satelliteTrack';
  line.frustumCulled = false;
  line.renderOrder = LAYERS.glow;
  return {
    body,
    track: line,
    set({ satelliteX }, share) {
      body.position.set(satelliteX, SATELLITE_Y, SATELLITE_Z);
      body.scale.setScalar(Math.max(share, 0.001));
      track.value = satelliteX;
      over.value = 1 - smoothstep(Math.abs(satelliteX), HALF_WIDTH - 0.6, HALF_WIDTH);
    },
  };
}
