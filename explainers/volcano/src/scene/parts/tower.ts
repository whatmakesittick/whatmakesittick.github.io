import { DoubleSide, Mesh } from 'three';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import type { AssemblyState } from '../../ids';
import { TOWER } from '../../model';
import { FADE_S } from '../constants';
import { towerGeometry } from '../geometry/tower';
import { TOWER_FRAGMENT, TOWER_VERTEX } from '../shaders/towerShader';
import { named, shaded, unpicked } from './context';
import type { PartContext, SceneUnit } from './context';
import { Easing } from './easing';

const IN_FRONT = 2.8;
const LABEL_UP = 0.02;

export interface Tower extends SceneUnit {
  readonly mesh: Mesh;
}

export function buildTower(context: PartContext): Tower {
  const { tracker, stillness, quality } = context;
  const uShare = { value: 0 };
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    { uShare, uForward: { value: IN_FRONT } },
    {
      vertexShader: TOWER_VERTEX,
      fragmentShader: TOWER_FRAGMENT,
      side: DoubleSide,
      alphaToCoverage: quality !== 'software',
    },
  );
  const mesh = unpicked(new Mesh(tracker.track(towerGeometry()), material));
  mesh.name = 'tower';
  mesh.position.set(...TOWER.at);
  named(context, 'eiffel', mesh, [0, TOWER.height * LABEL_UP, 0]);
  const fade = new Easing(FADE_S.tower, stillness);
  let wanted = false;
  const place = () => {
    uShare.value = fade.value;
    mesh.visible = wanted || fade.value > 0;
  };
  return {
    mesh,
    setState({ tower }: AssemblyState) {
      wanted = tower;
      fade.aim(tower ? 1 : 0);
      place();
    },
    update(deltaSeconds) {
      const moving = fade.advance(deltaSeconds);
      place();
      return moving;
    },
  };
}
