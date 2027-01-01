import { CircleGeometry, Group, Mesh, PlaneGeometry, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { lerp, smoothstep } from '@core/math';
import type { AssemblyState } from '../../ids';
import { PIPE_CLOSE_UP } from '../../model';
import { FADE_S, LAYERS } from '../constants';
import type { Cover } from '../labelRoom';
import type { PipeAnchor } from '../pose';
import {
  CLOSE_UP_FRAGMENT,
  CLOSE_UP_VERTEX,
  POINTER_FRAGMENT,
  POINTER_VERTEX,
} from '../shaders/closeUpShader';
import { named, shaded, unpicked } from './context';
import type { PartContext, SceneUnit, Shading, Uniforms } from './context';
import { Easing } from './easing';

const SIDES = 96;
const RING = 0.17;
const ON_FACE = 0.02;
const RIM_PX = { left: -3, right: 3, top: -3, bottom: 3 } as const;
const LIFTED = { from: -30, to: -1 } as const;
const RISE = { slow: 0.05, fast: 1.1, lap: 640 } as const;

export interface CloseUp extends SceneUnit {
  readonly root: Group;
  covers(): readonly Cover[];
}

export function buildCloseUp(context: PartContext, pipe: PipeAnchor): CloseUp {
  const { air, tracker, stillness } = context;
  const { offset, radius } = PIPE_CLOSE_UP;
  const [east, up, south] = offset;
  const root = new Group();
  const uShare = { value: 0 };
  const uTorn = { value: 0 };
  const uRise = { value: 0 };
  const tearing = new Easing(FADE_S.torn, stillness);
  const drawn = (geometry: BufferGeometry, uniforms: Uniforms, shading: Shading): Mesh => {
    const mesh = unpicked(
      new Mesh(
        tracker.track(geometry),
        shaded(context, UNDIMMED_GROUP, uniforms, {
          transparent: true,
          depthTest: false,
          ...shading,
        }),
      ),
    );
    mesh.renderOrder = LAYERS.marks;
    root.add(mesh);
    return mesh;
  };
  const long = east - radius;
  const pointer = drawn(
    new PlaneGeometry(long + RING * 1.2, radius).translate((long - RING * 1.2) / 2, 0, 0),
    { uFrom: { value: RING }, uSlope: { value: up / east } },
    { vertexShader: POINTER_VERTEX, fragmentShader: POINTER_FRAGMENT },
  );
  pointer.name = 'pointer';
  pointer.position.z = ON_FACE;
  const pane = drawn(
    new CircleGeometry(1, SIDES),
    { uShare, uTorn, uRise, uRadius: { value: radius } },
    { vertexShader: CLOSE_UP_VERTEX, fragmentShader: CLOSE_UP_FRAGMENT },
  );
  pane.name = 'closeUp';
  pane.position.set(east, up, south);
  pipe.object.add(root);
  named(context, 'closeUp', root, [east, up + radius, south]);
  let share = 0;
  const ride = () => {
    const { x, y, z } = pipe.object.position;
    root.position.y = air.liftAt(x, z) * smoothstep(y, LIFTED.from, LIFTED.to);
  };
  const covers = [{ at: new Vector3(), radius, aroundPx: RIM_PX }];
  return {
    root,
    covers() {
      if (!root.visible) return [];
      pane.getWorldPosition(covers[0].at);
      return covers;
    },
    setState({ froth }: AssemblyState) {
      root.visible = froth !== null;
      if (!froth) return;
      pipe.goTo(froth.depthM);
      share = froth.share;
      uShare.value = share;
      tearing.aim(froth.torn ? 1 : 0);
      uTorn.value = tearing.value;
      ride();
    },
    update(deltaSeconds) {
      const tears = tearing.advance(deltaSeconds);
      uTorn.value = tearing.value;
      const glides = pipe.update(deltaSeconds);
      ride();
      return glides || tears;
    },
    run(deltaSeconds) {
      uRise.value = (uRise.value + deltaSeconds * lerp(RISE.slow, RISE.fast, share)) % RISE.lap;
    },
  };
}
