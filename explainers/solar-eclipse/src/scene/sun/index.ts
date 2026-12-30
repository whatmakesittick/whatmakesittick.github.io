import { RGFormat, RedFormat } from 'three';
import { namedGroup } from '@core/scene/parts';
import type { Steps } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { SunReading, SunView } from '../../ids';
import type { RimProfile } from '../../model';
import type { SunWorld, WorldResources } from '../worlds';
import { SunAnchors } from './anchors';
import { bake } from './bake';
import { CORONA_MAP, FACE_MAP } from './constants';
import { fieldUniforms } from './field';
import { flameTexture } from './flames';
import { SunPicture } from './picture';
import { CORONA_FRAGMENT } from './shaders/corona';
import { FACES_FRAGMENT } from './shaders/faces';
import { surfaceUniforms } from './surface';

export function* composeSun(
  resources: WorldResources,
  first: SunReading,
  _firstView: SunView,
  rim: RimProfile,
): Steps<SunWorld> {
  const { renderer, software, small } = resources;
  const tracker = new ResourceTracker();
  const root = namedGroup('sun');
  const quality = small ? 'small' : 'full';
  const corona = tracker.track(
    yield* bake(renderer, {
      ...CORONA_MAP[software ? 'software' : quality],
      strips: CORONA_MAP.strips,
      format: RedFormat,
      fragmentShader: CORONA_FRAGMENT,
      uniforms: fieldUniforms(),
    }),
  );
  const side = FACE_MAP[software ? 'software' : 'full'];
  const faces = tracker.track(
    yield* bake(renderer, {
      width: side,
      height: side,
      strips: FACE_MAP.strips,
      format: RGFormat,
      fragmentShader: FACES_FRAGMENT,
      uniforms: surfaceUniforms(),
    }),
  );
  const flames = tracker.track(yield* flameTexture());
  const maps = { corona: corona.texture, faces: faces.texture, flames };
  const picture = tracker.track(new SunPicture(resources, maps, rim, first));
  root.add(picture.mesh);
  const anchors = new SunAnchors(root);
  anchors.setState(first, picture.brightest);
  return {
    root,
    setState(reading) {
      picture.setState(reading);
      anchors.setState(reading, picture.brightest);
    },
    update(deltaSeconds, cameraDistance) {
      picture.seenFrom(cameraDistance);
      return picture.update(deltaSeconds);
    },
    labelAnchors: () => anchors.map,
    warmUp: (compile) => compile(picture.mesh),
    dispose() {
      root.removeFromParent();
      tracker.dispose();
    },
  };
}
