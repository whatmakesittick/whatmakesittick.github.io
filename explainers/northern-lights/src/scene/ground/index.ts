import { Matrix4, Vector2, Vector3 } from 'three';
import type { Camera, Object3D, PerspectiveCamera } from 'three';
import { clamp, lerp, smoothstep, wrapInto } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { namedGroup } from '@core/scene/parts';
import { ResourceTracker } from '@core/scene/resources';
import type { AssemblyState } from '../../ids';
import { siteAt } from '../../model';
import { createAurora } from '../aurora';
import type { Aurora } from '../aurora';
import { auroraPlace, earthToGround, skyToGround } from '../stage';
import type { GroundWorld, MapRenderer, WorldResources } from '../worlds';
import {
  CLOCK_WRAP_S,
  DOTS,
  EYE,
  FIELD_LINES,
  RED_TOPS,
  SHARP,
  SHRINK,
  UPRIGHT,
} from './constants';
import { eased, sameShown, wantedOf } from './easing';
import { noiseTile } from './geometry/noise';
import { reliefOf } from './geometry/relief';
import { exposeLand, groundUniforms, lightLand } from './lighting';
import type { GroundUniforms } from './lighting';
import { PIPE_TOP, WINDOW_FRONT, cabinPlace } from './parts/cabin';
import type { GroundContext } from './parts/context';
import { buildLines } from './parts/lines';
import type { FarPlace } from './parts/lines';
import { buildMarks } from './parts/marks';
import { buildMirror } from './parts/mirror';
import type { Mirror } from './parts/mirror';
import { buildSmoke } from './parts/smoke';
import { buildStars } from './parts/stars';
import { buildDome, buildLand, buildThings, buildTrees } from './parts/surfaces';
import { onCurtain } from './skyLight';

function* prepareContext(
  { materials, software, small }: WorldResources,
  tracker: ResourceTracker,
  aurora: Aurora,
): Steps<GroundContext> {
  const noise = yield* noiseTile(software ? SHARP.software : SHARP.full);
  tracker.track(noise.texture);
  const uniforms = groundUniforms();
  uniforms.uPicture.value = aurora.picture;
  uniforms.uGlow.value = aurora.glow;
  uniforms.uNoise.value = noise.texture;
  return { materials, tracker, uniforms, noise, relief: reliefOf(noise), software, small };
}

const redTopsAt = (standKm: number): number =>
  lerp(RED_TOPS.near, RED_TOPS.far, smoothstep(standKm, RED_TOPS.fromKm, RED_TOPS.fullKm));

function follow(
  uniforms: GroundUniforms,
  aurora: Aurora,
  mirror: Mirror,
  renderer: MapRenderer,
  toEarth: Matrix4,
): (first: unknown, second: unknown, camera: Camera) => void {
  const lens = new Matrix4();
  const drawing = new Vector2();
  return (_renderer, _scene, camera) => {
    const { matrixWorldInverse, projectionMatrix } = camera;
    lens.copy(matrixWorldInverse).setPosition(0, 0, 0);
    uniforms.uLens.value.multiplyMatrices(projectionMatrix, lens);
    uniforms.uLensBack.value.copy(uniforms.uLens.value).invert();
    const right = uniforms.uRight.value.setFromMatrixColumn(camera.matrixWorld, 0);
    const ahead = uniforms.uAhead.value.setFromMatrixColumn(camera.matrixWorld, 2).negate();
    uniforms.uShift.value = UPRIGHT.most * smoothstep(ahead.y, UPRIGHT.none, UPRIGHT.from);
    right.setY(0).normalize();
    aurora.draw(renderer, camera as PerspectiveCamera, toEarth);
    mirror.draw(renderer);
    const { width, height } = aurora.picture.image as { width: number; height: number };
    uniforms.uPictureSize.value.set(width, height);
    const { y } = renderer.getDrawingBufferSize(drawing);
    uniforms.uFocal.value = (projectionMatrix.elements[5] * y) / 2;
    uniforms.uDots.value = clamp(y / DOTS.high, 1, DOTS.most);
  };
}

export function* composeGround(
  resources: WorldResources,
  first: AssemblyState,
): Steps<GroundWorld> {
  const { renderer, stillness } = resources;
  const tracker = new ResourceTracker();
  const aurora = tracker.track(yield* createAurora(resources, first));
  yield;
  const context = yield* prepareContext(resources, tracker, aurora);
  const { uniforms, relief } = context;
  yield;
  const land = yield* buildLand(context);
  yield;
  const things = yield* buildThings(context);
  yield;
  const trees = buildTrees(context);
  yield;
  const cabin = cabinPlace(relief);
  const door = new Vector3(...WINDOW_FRONT).applyMatrix4(cabin);
  uniforms.uDoor.value.set(door.x, door.z);
  const dome = buildDome(context);
  const stars = buildStars(context);
  const lines = buildLines(context);
  const smoke = buildSmoke(context, new Vector3(...PIPE_TOP).applyMatrix4(cabin));
  const root = namedGroup('ground');
  root.add(land, things, trees, dome, stars.root, lines.mesh, smoke);
  const mirror = buildMirror(context);
  const marks = buildMarks(root);
  yield;

  let state = first;
  let shown = wantedOf(first);
  let seconds = 0;
  const [toEarth, onGround] = [new Matrix4(), new Matrix4()];
  const seen = (place: Vector3) => place.applyMatrix4(onGround).multiplyScalar(SHRINK);
  const far: FarPlace = (alongKm, heightKm, into) =>
    seen(onCurtain(aurora, alongKm, heightKm, into));
  const places = {
    onCurtain: far,
    inTheSky: (...at: Parameters<typeof auroraPlace>) => seen(auroraPlace(...at)),
  };

  const arrange = (): void => {
    onGround.copy(earthToGround(siteAt(shown.standKm)));
    toEarth.copy(onGround).invert();
    lightLand(uniforms, aurora, toEarth, EYE);
    exposeLand(uniforms, state, shown.eye);
    const skyTurn = skyToGround(state.place.siderealDeg);
    stars.root.quaternion.setFromRotationMatrix(skyTurn);
    lines.mesh.visible = shown.lines > 0;
    if (lines.mesh.visible) lines.lay(far);
    uniforms.uLines.value = shown.lines;
    uniforms.uHush.value = 1 - FIELD_LINES.hush * shown.lines;
    uniforms.uTops.value = redTopsAt(shown.standKm);
    marks.place(state.arcs, places, skyTurn);
  };
  const setState = (next: AssemblyState): void => {
    state = next;
    aurora.setState(next);
    if (stillness) shown = wantedOf(next);
    arrange();
  };
  setState(first);

  const prepare = follow(uniforms, aurora, mirror, renderer, toEarth);
  [land, things, trees, dome].forEach((mesh) => {
    mesh.onBeforeRender = prepare;
  });
  return {
    root,
    setState,
    update(deltaSeconds) {
      const before = shown;
      shown = eased(shown, wantedOf(state), deltaSeconds);
      const lively = !stillness && state.playing;
      const relit = aurora.advance(lively ? deltaSeconds : 0);
      const moved = relit || !sameShown(before, shown);
      if (moved) arrange();
      if (lively) seconds = wrapInto(seconds + deltaSeconds, CLOCK_WRAP_S);
      uniforms.uTime.value = seconds;
      uniforms.uTwinkle.value = lively ? 1 : 0;
      return moved || lively;
    },
    labelAnchors: () => marks.anchors,
    warmUp(compile) {
      aurora.warmUp(renderer, compile);
      compile(mirror.mesh);
      root.traverse((object: Object3D) => {
        if ('material' in object) compile(object);
      });
    },
    dispose() {
      root.removeFromParent();
      tracker.dispose();
    },
    *dress(catalogue) {
      stars.dress(catalogue);
      yield;
    },
  };
}
