import { HalfFloatType, Object3D, PerspectiveCamera, WebGLRenderTarget } from 'three';
import type { WebGLRenderer } from 'three';
import { Pace, inSteps } from '@core/scene/pace';
import type { Steps } from '@core/scene/pacing';
import { namedGroup } from '@core/scene/parts';
import { regionFromSpec } from '@core/scene/regions';
import { compileHidden } from '@core/scene/warmUp';
import { PART_IDS } from '../ids';
import type { AssemblyState } from '../ids';
import { coverBox, markPlace, regionBox, subvortexAt } from '../model';
import type { Assembly, AssemblyResources, Surroundings } from './assembly';
import { Eased } from './easing';
import { FLAT, landOf } from './geometry/land';
import { loadPictures } from './geometry/pictures';
import { landUniforms, loadColours, loadGrids, raiseLand } from './geometry/prairie';
import { Clouds } from './parts/clouds';
import type { Quality } from './parts/clouds';
import { buildDroplets } from './parts/droplets';
import { buildGround } from './parts/ground';
import { buildSky } from './parts/sky';
import { Streams, firstAir } from './parts/streams';
import { compileGently, untilDrawn } from './linking';
import { ladderless, skyStateOf } from './skyOf';
import { buildThings } from './things';

const EASING_S = 0.4;
const STILL_TIME_S = 100;
const LONGEST_FRAME_S = 0.1;
const REHEARSAL = { from: [0, 400, 6000], pixels: [32, 20] } as const;

function qualityOf({ software, small }: AssemblyResources): Quality {
  if (software) return 'software';
  return small ? 'small' : 'full';
}

export async function prairieSurroundings(): Promise<Surroundings> {
  try {
    const grids = await loadGrids();
    return { landAt: landOf(grids), grids };
  } catch (error) {
    console.warn('The heights of the land could not be loaded', error);
    return { landAt: landOf(FLAT), grids: FLAT };
  }
}

export function* composeTornado(
  resources: AssemblyResources,
  { landAt, grids }: Surroundings,
  first: AssemblyState,
): Steps<Assembly> {
  const { stillness, film } = resources;
  const quality = qualityOf(resources);
  const root = namedGroup('tornado');
  const sky = new Eased(skyStateOf(first, stillness), stillness ? 0 : EASING_S);
  const land = landUniforms();
  raiseLand(land, grids);
  yield;
  const clouds = new Clouds(quality, sky.now, land);
  clouds.update(STILL_TIME_S, STILL_TIME_S);
  yield;
  const paths = yield* firstAir(sky.now);
  const streams = new Streams(quality, sky.now, paths, clouds.shared, stillness);
  yield;
  const ground = buildGround(quality, clouds.shared, landAt, stillness);
  yield;
  const backdrop = buildSky(clouds.shared);
  const droplets = buildDroplets();
  const things = yield* buildThings({
    quality,
    stillness,
    landAt,
    shared: clouds.shared,
    land: ground.land,
  });
  yield;
  const marks = namedGroup('marks');
  const anchors = new Map(PART_IDS.map((part) => [part, new Object3D()]));
  marks.add(...anchors.values());
  root.add(
    backdrop.mesh,
    ground.root,
    clouds.mesh,
    streams.mesh,
    ...things.map((thing) => thing.root),
    marks,
    droplets.mesh,
  );
  const pace = new Pace(inSteps([clouds, film, clouds, clouds, film]));
  let state = first;

  const drawSky = () => {
    clouds.take(sky.now, sky.ahead.storm.glass);
    streams.take(sky.now);
  };
  const takeState = (next: AssemblyState) => {
    state = next;
    sky.aim(skyStateOf(next, stillness));
    clouds.ride(next.ride);
    droplets.take(next.ride);
    const shown = ladderless(next);
    things.forEach((thing) => thing.take(shown));
    anchors.forEach((anchor, part) => anchor.position.set(...markPlace(part, next, landAt)));
  };
  const compile = async (renderer: WebGLRenderer, object: Object3D) => {
    const camera = new PerspectiveCamera();
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(clouds.picture);
    const compiled = renderer.compileAsync(object, camera);
    renderer.setRenderTarget(before);
    await compiled;
  };
  const rehearse = async (renderer: WebGLRenderer) => {
    const camera = new PerspectiveCamera();
    camera.position.set(...REHEARSAL.from);
    camera.updateMatrixWorld();
    const small = new WebGLRenderTarget(...REHEARSAL.pixels, { type: HalfFloatType });
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(small);
    renderer.render(root, camera);
    renderer.setRenderTarget(before);
    await untilDrawn(renderer);
    small.dispose();
  };
  takeState(first);
  drawSky();

  return {
    root,
    landAt,
    setState: takeState,
    update(deltaSeconds, _cameraDistance, airMoves) {
      const passed = Math.min(deltaSeconds, LONGEST_FRAME_S);
      const isRunning = airMoves && !stillness;
      if (!stillness) pace.watch(deltaSeconds);
      const isEasing = sky.update(passed);
      if (isEasing) drawSky();
      const stormSeconds = isRunning ? passed * state.pace.storm : 0;
      const tornadoSeconds = isRunning ? passed * state.pace.tornado : 0;
      clouds.update(stormSeconds, tornadoSeconds);
      if (state.tornado.split > 0) {
        anchors.get('subvortex')?.position.set(...subvortexAt(state, clouds.turned));
      }
      const isPainting = ground.update(passed);
      const isFlowing = streams.update(passed);
      const moving = things.filter((thing) => thing.update(stormSeconds, tornadoSeconds, passed));
      return (
        isRunning || isEasing || isPainting || isFlowing || moving.length > 0 || clouds.isUnfinished
      );
    },
    labelAnchors: () => anchors,
    region: (id, shape) => regionFromSpec(regionBox({ ...state, view: id }, shape, landAt)),
    cover() {
      const box = coverBox(state, landAt);
      return box && regionFromSpec(box);
    },
    async prepare(renderer) {
      const seen = [backdrop.mesh, ground.root, clouds.mesh, ...things.map(({ root: own }) => own)];
      await compileGently(renderer, [
        ...clouds.compiling(renderer),
        ...seen.map((object) => () => compile(renderer, object)),
      ]);
      await rehearse(renderer);
    },
    async furnish(renderer) {
      const [colours, pictures] = await Promise.all([loadColours(), loadPictures()]);
      await ground.paint({ colours, pictures }, renderer);
    },
    redraw: () => clouds.forget(),
    warmUp: (compileOne) => compileHidden(root, compileOne),
    dispose() {
      root.removeFromParent();
      things.forEach((thing) => thing.dispose());
      [clouds, streams, ground, backdrop, droplets].forEach((part) => part.dispose());
      Object.values(land).forEach(({ value }) => value.dispose());
    },
  };
}
