import {
  BackSide,
  BoxGeometry,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  Vector3,
} from 'three';
import { seededRandom } from '@core/random';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { AssemblyState } from '../../ids';
import { CABIN } from '../../model/scale';
import { LAYERS } from '../constants';
import { axisPoint } from '../pose';
import {
  HEAT,
  HEAT_FRAGMENT,
  HEAT_VERTEX,
  SPARK_FRAGMENT,
  SPARK_VERTEX,
} from '../shaders/heatShader';
import { GLOWING, level, shaded, unpicked, vector } from './context';
import type { PartContext, SceneUnit } from './context';

const STEPS = { full: 44, software: 18 } as const;
const SPARKS = 46;
const SPARK = 4;
const SEED = 122;
const LEAST = 0.004;
const SOFTENED = 0.6;
const FAINTEST = 0.03;
const FORWARD = new Vector3(1, 0, 0);

export interface Heat extends SceneUnit {
  readonly group: Group;
}

export function buildHeat(context: PartContext): Heat {
  const { tracker, software } = context;
  const group = new Group();
  group.name = 'heat';
  const uHeat = level(0);
  const uNoseWay = vector();
  const uAcross = vector();
  const { ahead, behind, wide } = HEAT;
  const box = new BoxGeometry(ahead + behind, wide * 2, wide * 2);
  box.translate((ahead - behind) / 2, 0, 0);
  const glow = unpicked(
    new Mesh(
      tracker.track(box),
      shaded(
        context,
        UNDIMMED_GROUP,
        { uHeat, uNoseWay, uAcross },
        {
          vertexShader: HEAT_VERTEX,
          fragmentShader: HEAT_FRAGMENT,
          ...GLOWING,
          side: BackSide,
          depthTest: false,
          defines: { HEAT_STEPS: software ? STEPS.software : STEPS.full },
        },
      ),
    ),
  );
  glow.renderOrder = LAYERS.glow;
  const random = seededRandom(SEED);
  const streaks = tracker.track(new InstancedBufferGeometry());
  const quad = new PlaneGeometry(1, 1);
  streaks.setIndex(quad.getIndex());
  streaks.setAttribute('position', quad.getAttribute('position'));
  const numbers = Float32Array.from({ length: SPARKS * SPARK }, () => random());
  streaks.setAttribute('aSpark', new InstancedBufferAttribute(numbers, SPARK));
  streaks.instanceCount = SPARKS;
  const sparks = unpicked(
    new Mesh(
      streaks,
      shaded(
        context,
        UNDIMMED_GROUP,
        { uHeat },
        { vertexShader: SPARK_VERTEX, fragmentShader: SPARK_FRAGMENT, ...GLOWING },
      ),
    ),
  );
  sparks.renderOrder = LAYERS.glow;
  group.add(glow, sparks);
  glow.onBeforeRender = (_renderer, _scene, camera) => {
    uAcross.value
      .copy(camera.position)
      .sub(group.position)
      .cross(way)
      .normalize()
      .applyQuaternion(turnBack);
  };
  const way = new Vector3();
  const turnBack = group.quaternion.clone();
  return {
    group,
    setState({ fire, pose, trail, map }: AssemblyState) {
      const strong = Math.max(0, fire.heat ** SOFTENED - FAINTEST);
      group.visible = map === null && strong > LEAST;
      if (!group.visible) return;
      uHeat.value = strong;
      group.position.set(...axisPoint(pose, CABIN.span[0]));
      const flown = trail.findLast((point) => point.flown);
      way
        .set(...(flown?.at ?? [-1, 0, 0]))
        .negate()
        .normalize();
      group.quaternion.setFromUnitVectors(FORWARD, way);
      turnBack.copy(group.quaternion).invert();
      uNoseWay.value.set(...pose.nose).applyQuaternion(turnBack);
    },
  };
}
