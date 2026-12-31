import {
  AddEquation,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Points,
  Vector3,
} from 'three';
import type { Camera, Object3D, PerspectiveCamera } from 'three';
import { clamp, lerp, wrapInto } from '@core/math';
import { STRUCTURE_GROUP, UNDIMMED_GROUP } from '@core/scene/materials';
import { registered } from '@core/scene/meshes';
import type { Steps } from '@core/scene/pacing';
import { anchorAt, namedGroup } from '@core/scene/parts';
import { ResourceTracker } from '@core/scene/resources';
import type { AssemblyState, PartId } from '../../ids';
import { WORLD_PARTS } from '../../ids';
import { CROWN, EYE_M, POLARIS, VEGA, siteAt } from '../../model';
import { SKY } from '../../theme';
import { createAurora } from '../aurora';
import type { StarCatalogue } from '../geometry/starData';
import { auroraPlace, azel, earthToGround, skyToGround, starOn } from '../stage';
import type { GroundWorld, MapRenderer, WorldResources } from '../worlds';
import { CLOCK_WRAP_S, EASE_S, LAYERS, SHRINK, STARS_M } from './constants';
import { noiseTile } from './geometry/noise';
import { landGeometry, reliefOf } from './geometry/relief';
import { Solids } from './geometry/solids';
import { exposeLand, groundUniforms, lightLand } from './lighting';
import { addBoulders } from './parts/boulders';
import { WINDOW_FRONT, addCabin, cabinPlace } from './parts/cabin';
import { drawn, shaded } from './parts/context';
import type { GroundContext } from './parts/context';
import { starPoints } from './parts/stars';
import { forest, treeCards } from './parts/trees';
import { addTripod } from './parts/tripod';
import { DOME_FRAGMENT, DOME_VERTEX } from './shaders/dome';
import { LAND_FRAGMENT, LAND_VERTEX } from './shaders/land';
import { SOLID_FRAGMENT, SOLID_VERTEX } from './shaders/solid';
import { STARS_FRAGMENT, STARS_VERTEX } from './shaders/stars';
import { TREE_FRAGMENT, TREE_VERTEX } from './shaders/tree';

const EYE = new Vector3(0, EYE_M, 0);
const COVER = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]);
const RAYS = { count: 25, apart: 22, low: 100, high: 420 } as const;
const MARKS = { arc: [0, 112], rays: [34, 175], patch: [-40, 112], fieldLine: [55, 260] } as const;
const TAPS = { full: 9, plain: 6 } as const;

function covering(): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(COVER, 3));
  return geometry;
}

export function* composeGround(
  { renderer, materials, software, small, stillness }: WorldResources,
  first: AssemblyState,
): Steps<GroundWorld> {
  const tracker = new ResourceTracker();
  const aurora = yield* createAurora({ software, stillness }, first);
  tracker.track(aurora);
  yield;
  const noise = yield* noiseTile();
  tracker.track(noise.texture);
  yield;
  const uniforms = groundUniforms();
  uniforms.uPicture.value = aurora.picture;
  uniforms.uGlow.value = aurora.glow;
  uniforms.uNoise.value = noise.texture;
  const relief = reliefOf(noise);
  const plain = software || small;
  const context: GroundContext = { materials, tracker, uniforms, noise, relief, plain };
  const root = namedGroup('ground');
  const door = new Vector3(...WINDOW_FRONT).applyMatrix4(cabinPlace(relief));
  uniforms.uDoor.value.set(door.x, door.z);

  const land = drawn(
    context,
    'land',
    yield* landGeometry(relief, plain),
    shaded(context, UNDIMMED_GROUP, {
      vertexShader: LAND_VERTEX,
      fragmentShader: LAND_FRAGMENT,
      defines: { TAPS: plain ? TAPS.plain : TAPS.full },
    }),
    LAYERS.land,
  );
  yield;
  const solids = new Solids();
  addCabin(solids, relief);
  yield;
  addTripod(solids, relief);
  addBoulders(solids, noise, relief);
  yield;
  const things = drawn(
    context,
    'things',
    solids.build(),
    shaded(context, STRUCTURE_GROUP, {
      vertexShader: SOLID_VERTEX,
      fragmentShader: SOLID_FRAGMENT,
    }),
    LAYERS.solids,
  );
  yield;
  const trees = drawn(
    context,
    'trees',
    treeCards(forest(relief), relief),
    shaded(context, UNDIMMED_GROUP, { vertexShader: TREE_VERTEX, fragmentShader: TREE_FRAGMENT }),
    LAYERS.trees,
  );
  yield;
  const dome = drawn(
    context,
    'dome',
    covering(),
    shaded(context, UNDIMMED_GROUP, {
      vertexShader: DOME_VERTEX,
      fragmentShader: DOME_FRAGMENT,
      depthWrite: false,
      defines: software ? { COARSE: 1 } : {},
    }),
    LAYERS.dome,
  );
  const sky = new Group();
  const starMaterial = shaded(context, UNDIMMED_GROUP, {
    vertexShader: STARS_VERTEX,
    fragmentShader: STARS_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    blendEquation: AddEquation,
  });
  const lineMaterial = registered(
    context,
    'fieldLine',
    new LineBasicMaterial({
      color: SKY.fieldLine,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const lineShape = tracker.track(new BufferGeometry());
  lineShape.setAttribute('position', new BufferAttribute(new Float32Array(RAYS.count * 6), 3));
  const lines = new LineSegments(lineShape, lineMaterial);
  lines.frustumCulled = false;
  lines.renderOrder = LAYERS.lines;
  root.add(land, things, trees, dome, sky, lines);
  const anchors = new Map<PartId, Object3D>(
    WORLD_PARTS.ground.map((part) => [part, anchorAt(root, 0, 0, 0)]),
  );
  yield;

  let state = first;
  let stand = first.place.standKm;
  let eye = first.capture.mode === 'eye' ? 1 : 0;
  let shownLines = first.lines ? 1 : 0;
  let seconds = 0;
  const toEarth = new Matrix4();
  const onGround = new Matrix4();
  const far = (east: number, north: number, km: number, into: Vector3) =>
    into
      .copy(auroraPlace(east, north, km))
      .applyMatrix4(onGround)
      .multiplyScalar(SHRINK);
  const point = new Vector3();
  const put = (part: PartId, at: Vector3) => anchors.get(part)?.position.copy(at);

  const placeAll = (): void => {
    onGround.copy(earthToGround(siteAt(stand)));
    toEarth.copy(onGround).invert();
    lightLand(uniforms, aurora, toEarth, EYE);
    const places = lineShape.getAttribute('position') as BufferAttribute;
    for (let index = 0; index < RAYS.count; index += 1) {
      const east = (index - (RAYS.count - 1) / 2) * RAYS.apart;
      places.setXYZ(index * 2, ...far(east, state.arcs[0].northKm, RAYS.low, point).toArray());
      places.setXYZ(index * 2 + 1, ...far(east, state.arcs[0].northKm, RAYS.high, point).toArray());
    }
    places.needsUpdate = true;
    put('arc', far(MARKS.arc[0], state.arcs[0].northKm, MARKS.arc[1], point));
    put('rays', far(MARKS.rays[0], state.arcs[0].northKm, MARKS.rays[1], point));
    put('patch', far(MARKS.patch[0], state.arcs[5].northKm, MARKS.patch[1], point));
    put('fieldLine', far(MARKS.fieldLine[0], state.arcs[0].northKm, MARKS.fieldLine[1], point));
    put('corona', azel(CROWN.azimuthDeg, CROWN.heightDeg).multiplyScalar(STARS_M).add(EYE));
    const turn = skyToGround(state.place.siderealDeg);
    sky.quaternion.setFromRotationMatrix(turn);
    put('polaris', starOn(POLARIS).applyMatrix4(turn).multiplyScalar(STARS_M));
    put('vega', starOn(VEGA).applyMatrix4(turn).multiplyScalar(STARS_M));
  };
  const showEased = (): void => {
    exposeLand(uniforms, state, eye);
    lineMaterial.opacity = 0.34 * shownLines;
    lines.visible = shownLines > 0;
  };
  const wanted = () => ({
    stand: state.place.standKm,
    eye: state.capture.mode === 'eye' ? 1 : 0,
    lines: state.lines ? 1 : 0,
  });
  const setState = (next: AssemblyState): void => {
    state = next;
    aurora.setState(next);
    if (stillness) ({ stand, eye, lines: shownLines } = wanted());
    placeAll();
    showEased();
  };
  setState(first);

  const lens = new Matrix4();
  const prepare = (by: unknown, _scene: unknown, camera: Camera): void => {
    const view = camera as PerspectiveCamera;
    lens.copy(view.matrixWorldInverse).setPosition(0, 0, 0);
    uniforms.uLens.value.multiplyMatrices(view.projectionMatrix, lens);
    uniforms.uLensBack.value.copy(uniforms.uLens.value).invert();
    aurora.draw(renderer, view, toEarth);
    const { width, height } = aurora.picture.image as { width: number; height: number };
    uniforms.uPictureSize.value.set(width, height);
    void by;
  };
  [land, things, trees, dome].forEach((mesh) => {
    mesh.onBeforeRender = prepare;
  });
  const ambient = !stillness;
  return {
    root,
    setState,
    update(deltaSeconds) {
      const goal = wanted();
      const near = (now: number, to: number, step: number) => now + clamp(to - now, -step, step);
      const before = [stand, eye, shownLines];
      const away = Math.abs(goal.stand - stand);
      stand =
        away < 0.5
          ? goal.stand
          : lerp(stand, goal.stand, Math.min(1, (deltaSeconds * 4) / EASE_S.stand));
      eye = near(eye, goal.eye, deltaSeconds / EASE_S.eye);
      shownLines = near(shownLines, goal.lines, deltaSeconds / EASE_S.lines);
      const eased = [stand, eye, shownLines].some((now, index) => now !== before[index]);
      const lively = ambient && state.playing;
      const relit = lively || eased ? aurora.advance(deltaSeconds) : aurora.advance(0);
      if (eased || relit) {
        placeAll();
        showEased();
      }
      if (lively) seconds = wrapInto(seconds + deltaSeconds, CLOCK_WRAP_S);
      uniforms.uTime.value = seconds;
      uniforms.uTwinkle.value = lively ? 1 : 0;
      return eased || relit || lively;
    },
    labelAnchors: () => anchors,
    warmUp(compile) {
      aurora.warmUp(renderer as MapRenderer, compile);
      root.traverse((object) => {
        if ('material' in object) compile(object);
      });
    },
    dispose() {
      root.removeFromParent();
      tracker.dispose();
    },
    *dress(stars: StarCatalogue) {
      const points: Points = starPoints(stars, starMaterial);
      points.renderOrder = LAYERS.stars;
      tracker.track(points.geometry);
      sky.add(points);
      yield;
    },
  };
}
