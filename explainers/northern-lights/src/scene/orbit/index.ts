import { Matrix3, Matrix4, Vector2, Vector3 } from 'three';
import type { Camera, PerspectiveCamera } from 'three';
import { toRadians } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { namedGroup } from '@core/scene/parts';
import { ResourceTracker } from '@core/scene/resources';
import type { AssemblyState, RingReading } from '../../ids';
import { SIDEREAL_DEG, SUN_LATITUDE_DEG, magneticOf, ringAt, sunAt } from '../../model';
import { NIGHT_EARTH } from '../../theme';
import { createAurora } from '../aurora';
import type { NightEarthImages } from '../geometry/nightEarthData';
import { siteOn } from '../stage';
import type { World, WorldResources } from '../worlds';
import { buildAnchors } from './anchors';
import { EASE_S, FILM, HEM } from './constants';
import type { OrbitContext, Shared } from './context';
import { Glide, nearestTurn } from './easing';
import { fieldLines } from './parts/fieldLines';
import { buildGlobe, globePictures } from './parts/globe';
import { buildHeights } from './parts/heights';
import { buildPins } from './parts/pins';
import { buildStars } from './parts/stars';
import { Strokes } from './parts/strokes';
import { upload } from './parts/upload';

const FIELD_LINE = { wide: 0.75, power: 0.6 } as const;
const UPRIGHT = new Vector3(0, 1, 0);
const lens = new Matrix3();

function follow({ shared, renderer }: OrbitContext, camera: Camera): void {
  const { uView, uEye, uClip, uBack, uPixel } = shared;
  renderer.getDrawingBufferSize(uView.value);
  uEye.value.setFromMatrixPosition(camera.matrixWorld);
  uClip.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const [across, up, aside, over] = [0, 5, 8, 9].map((at) => camera.projectionMatrix.elements[at]);
  uBack.value
    .setFromMatrix4(camera.matrixWorld)
    .multiply(lens.set(1 / across, 0, aside / across, 0, 1 / up, over / up, 0, 0, -1));
  uPixel.value = 2 / (camera.projectionMatrix.elements[5] * uView.value.y);
}

function folded(state: AssemblyState, share: number): AssemblyState {
  if (share === 0) return state;
  const arcs = state.arcs.map((arc) => ({ ...arc, fold: arc.fold + HEM.fold * share }));
  return { ...state, arcs, unit: state.unit + HEM.nudge * share };
}

export function* composeOrbit(
  resources: WorldResources,
  first: AssemblyState,
  images: NightEarthImages,
): Steps<World> {
  const { renderer, stillness } = resources;
  const tracker = new ResourceTracker();
  const aurora = tracker.track(yield* createAurora(resources, first));
  yield;
  const shared: Shared = {
    uView: { value: new Vector2(1, 1) },
    uEye: { value: new Vector3() },
    uClip: { value: new Matrix4() },
    uBack: { value: new Matrix3() },
    uPixel: { value: 1 },
    uPicture: { value: aurora.picture },
  };
  const context: OrbitContext = { ...resources, tracker, shared };
  const pictures = globePictures(context, images);
  yield* upload(context, [pictures.land, pictures.lights, pictures.nearLights]);
  const root = namedGroup('orbit');
  const globe = buildGlobe(context, aurora, pictures, images);
  const stars = buildStars(context);
  yield;
  const heights = buildHeights(context);
  const pins = buildPins(context);
  const lines = new Strokes(context, 'fieldLines', NIGHT_EARTH.scale, FIELD_LINE.wide);
  root.add(globe.mesh, stars, lines.mesh, heights.group, pins.mesh);
  const anchors = buildAnchors(root);
  yield;

  const kp = new Glide(first.ring.kp, EASE_S.ring, stillness);
  const midnight = new Glide(first.ring.midnightDeg, EASE_S.turn, stillness);
  const storm = new Glide(first.ring.night ? 0 : 1, EASE_S.ring, stillness);
  const lined = new Glide(first.lines ? 1 : 0, EASE_S.lines, stillness);
  const filmOf = ({ view }: AssemblyState) =>
    FILM[view === 'ring' || view === 'curtain' ? view : 'bay'];
  const film = filmOf(first).map((value) => new Glide(value, EASE_S.film, stillness));
  const hem = new Glide(first.view === 'curtain' ? 1 : 0, EASE_S.film, stillness);
  const pure = new Glide(first.light.energyKeV === null ? 0 : 1, EASE_S.light, stillness);
  const glides = [kp, midnight, storm, lined, hem, pure, ...film];
  let state = first;

  const shownRing = (): RingReading => {
    const { city, turned } = state.ring;
    const midnightDeg = midnight.value;
    const { turnDeg } = magneticOf({ latitude: -SUN_LATITUDE_DEG, longitude: midnightDeg });
    return {
      ...ringAt({ kp: kp.value, city, turned }),
      night: storm.value < 0.5,
      midnightDeg,
      midnightTurnDeg: turnDeg,
    };
  };

  const draw = (): void => {
    const ring = shownRing();
    const shown = folded({ ...state, ring }, hem.value);
    aurora.setState(shown);
    globe.uShown.value = Math.abs(storm.value * 2 - 1);
    globe.uPure.value = pure.value;
    globe.uFilm.value.fromArray(film.map(({ value }) => value));
    globe.uSun.value.copy(siteOn(sunAt(ring)));
    const passed = state.place.siderealDeg - SIDEREAL_DEG;
    const turned = ring.midnightDeg - first.ring.midnightDeg;
    stars.quaternion.setFromAxisAngle(UPRIGHT, toRadians(turned - passed));
    heights.group.visible = state.view === 'curtain';
    pins.mesh.visible = state.view !== 'curtain';
    pins.show(ring.city, state.view === 'bay');
    lines.uShown.value = lined.value * FIELD_LINE.power;
    lines.mesh.visible = lined.value > 0;
    if (lined.value > 0) lines.lay(fieldLines(shown));
    anchors.place(state);
  };

  const setState = (next: AssemblyState): void => {
    state = next;
    kp.aim(next.ring.kp);
    midnight.aim(nearestTurn(next.ring.midnightDeg, midnight.value));
    storm.aim(next.ring.night ? 0 : 1);
    lined.aim(next.lines ? 1 : 0);
    pure.aim(next.light.energyKeV === null ? 0 : 1);
    hem.aim(next.view === 'curtain' ? 1 : 0);
    filmOf(next).forEach((value, index) => film[index].aim(value));
    draw();
  };
  setState(first);

  globe.mesh.onBeforeRender = (_renderer, _scene, camera) => {
    follow(context, camera);
    aurora.draw(renderer, camera as PerspectiveCamera, root.matrixWorld);
    const { width, height } = aurora.picture.image as Record<'width' | 'height', number>;
    globe.uPictureSize.value.set(width, height);
  };
  return {
    root,
    setState,
    update(deltaSeconds) {
      const moves = glides.filter((glide) => glide.advance(deltaSeconds)).length > 0;
      if (moves) draw();
      const isLively = !stillness && state.playing;
      const relit = aurora.advance(isLively ? deltaSeconds : 0);
      return moves || relit || isLively;
    },
    labelAnchors: () => anchors.map,
    warmUp(compile) {
      aurora.warmUp(renderer, compile);
      root.traverse((object) => {
        if ('material' in object) compile(object);
      });
    },
    dispose() {
      root.removeFromParent();
      tracker.dispose();
    },
  };
}
