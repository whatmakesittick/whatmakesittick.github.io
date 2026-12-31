import { Vector2 } from 'three';
import type { Color, Matrix4, PerspectiveCamera, Texture } from 'three';
import { clamp, lerp, smoothstep, wrapInto } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { AssemblyState } from '../../ids';
import { ARC_COUNT, CHANNELS, COLOURS, PATCH_ARC } from '../../model';
import type { ChannelValues } from '../../model';
import type { Compile, MapRenderer, WorldResources } from '../worlds';
import { buildBand } from './band';
import { FAINTEST, FOOT_KM, PROFILES, SMEAR_UNITS } from './constants';
import { FORMS } from './forms';
import { HEART_FIELDS, Hearts } from './light';
import { columnAt, easedLook, scaled } from './look';
import { buildPass } from './pass';
import { buildGlow, picture } from './passes';
import { emptyPath, glowAt, layPath, reachOf, shareAt } from './path';
import { blendStrip, emptyStrip, layPatches, layRays, packRays } from './rays';
import { RING_KEV, RING_STRANDS, layRing, layRingRays, leanOfDipole, ringLight } from './ring';
import { ARC_LEAN, STRANDS, STRIDE, emptyTrack, trackOf, writeTrack } from './strands';
import { buildTable } from './table';

export { FOOT_KM, HEART_FIELDS, STRIDE };
export { AURORA_FILM } from './shaders/film';
export { ORIGIN_KM } from './strands';

export interface Aurora {
  readonly picture: Texture;
  readonly glow: Texture;
  setState(state: AssemblyState): boolean;
  advance(deltaSeconds: number, shimmers: boolean): boolean;
  draw(renderer: MapRenderer, camera: PerspectiveCamera, toEarth: Matrix4): void;
  readonly hearts: Pick<Hearts, 'places' | 'count'>;
  toneOfHeart(heart: number, into: Color): Color;
  readonly points: Float32Array;
  pointAt(alongKm: number): number;
  resize(width: number, height: number): void;
  warmUp(renderer: MapRenderer, compile: Compile): void;
  dispose(): void;
}

export type AuroraResources = Pick<WorldResources, 'software' | 'small' | 'stillness'>;

const KEEN_COLUMNS = 1.6;
const TALLEST = 1.7;
const SHIMMER_WRAP_S = 600;
const PRIMARIES = 3;
const BAND_SHARE = 0.01;
const PINK_KR = { from: 8, full: 90 } as const;

const ringKey = ({ ring }: AssemblyState): string => [ring.kp, ring.midnightDeg].join();

const pathKey = (state: AssemblyState): string =>
  [
    state.unit,
    state.burst.kilorayleigh,
    state.arcs[0].fold,
    state.capture.smear,
    state.sight === 'orbit' && [state.ring.night, ringKey(state)],
  ].join();

export function* createAurora(
  { software, small, stillness }: AuroraResources,
  first: AssemblyState,
): Steps<Aurora> {
  const tracker = new ResourceTracker();
  const count = PROFILES[software ? 'software' : small ? 'small' : 'full'];
  const table = buildTable();
  tracker.track(table.texture);
  yield;

  const strandCount = STRANDS.length + RING_STRANDS.length;
  const veil = (count.core - 1) / count.every + 1;
  const pointsFor = ({ fine }: { readonly fine: boolean }) => (fine ? count.core : veil);
  const most =
    STRANDS.reduce(
      (sum, strand) => sum + (strand.fine && !software ? count.moments : 1) * pointsFor(strand),
      0,
    ) +
    RING_STRANDS.length * count.ring;
  const pass = buildPass(tracker, table.texture, {
    points: most,
    strands: strandCount,
    columns: count.rays,
    leastPx: count.leastPx,
  });
  const { uniforms } = pass;
  const band = buildBand(tracker, uniforms);
  pass.scene.add(band.mesh);
  const target = tracker.track(picture());
  const glow = buildGlow(tracker, target.texture);
  yield;

  const look = easedLook(first, stillness);
  const hearts = new Hearts(most);
  const path = emptyPath(count.core);
  const tracks = { core: emptyTrack(count.core), veil: emptyTrack(veil) };
  const strips = Array.from({ length: ARC_COUNT }, () => emptyStrip(count.rays));
  const spare = emptyStrip(count.rays);
  const ringTracks = RING_STRANDS.map(() => emptyTrack(count.ring));
  let state = first;
  let laid = '';
  let laidRing = '';
  let spoiled = true;
  let size = { width: 0, height: 0 };
  let weights: ChannelValues = [0, 0, 0, 0];

  const layStrips = (moments: readonly number[]): void => {
    const { arcs, burst } = state;
    arcs.forEach((arc, index) => {
      if (index === PATCH_ARC || arc.weight < FAINTEST) return;
      const reach = reachOf(FORMS[index], arc, burst);
      moments.forEach((unit, moment) => {
        layRays(spare, reach, burst, unit, arc.seed);
        blendStrip(strips[index], spare, 1 / (moment + 1));
      });
    });
  };

  const layArcs = (moments: readonly number[]): number => {
    const { arcs, burst, unit } = state;
    let held = '';
    let start = 0;
    STRANDS.forEach((strand, index) => {
      const arc = arcs[strand.arc];
      const form = FORMS[strand.arc];
      if (arc.weight * strand.light < FAINTEST) return;
      const reach = reachOf(form, arc, burst);
      if (strand.arc === PATCH_ARC) {
        layPatches(spare, reach, burst.patch, unit, arc.seed + index);
        packRays(spare, pass.rays, index);
      } else packRays(strips[strand.arc], pass.rays, index);
      const track = strand.fine ? tracks.core : tracks.veil;
      const every = strand.fine ? 1 : count.every;
      const times = strand.fine && !software ? moments : [unit];
      const lightAt = (place: number) =>
        (arc.weight *
          strand.light *
          glowAt(form, arc, path.along[place * every] / reach.gain, unit)) /
        times.length;
      times.forEach((time) => {
        const key = `${strand.arc} ${time}`;
        if (held !== key) layPath(form, arc, burst, time, path);
        held = key;
        trackOf(path, strand.aside, track);
        const end = writeTrack(track, index, () => ARC_LEAN, lightAt, pass.points, start);
        hearts.gather(pass.points, start, end, columnAt(arc.energyKeV * strand.energy));
        start = end;
      });
    });
    return start;
  };

  const layRings = (from: number): number => {
    const { ring } = state;
    const fresh = laidRing !== ringKey(state);
    laidRing = ringKey(state);
    if (fresh) band.lay(ring);
    if (ring.night) return from;
    return RING_STRANDS.reduce((start, strand, index) => {
      const track = ringTracks[index];
      if (fresh) layRing(ring, index, track);
      layRingRays(spare, index);
      const row = STRANDS.length + index;
      packRays(spare, pass.rays, row);
      const leanAt = (place: number) => leanOfDipole(track.north[place]);
      return writeTrack(track, row, leanAt, () => strand.light, pass.points, start);
    }, from);
  };

  const apply = (): void => {
    const now = look.now();
    const { arcs, burst, ring } = state;
    const exposed = burst.kilorayleigh * Math.exp(now.capture);
    weights = scaled(now.weights, exposed);
    table.setPurity(now.purity);
    uniforms.uLift.value = (1 - now.purity) * (Math.min(...now.weights) / Math.max(...now.weights));
    const { elements } = uniforms.uTints.value;
    CHANNELS.forEach((channel, index) => {
      for (let part = 0; part < PRIMARIES; part += 1) {
        elements[index * 4 + part] = COLOURS[channel][part] * weights[index];
      }
    });
    const set = (
      index: number,
      keV: number,
      { thickKm, rays, hem, level }: Record<'thickKm' | 'rays' | 'hem' | 'level', number>,
    ) => {
      const column = lerp(columnAt(keV), now.column, now.purity);
      const keen = KEEN_COLUMNS * burst.ray * rays * (1 - now.purity);
      const { low, high } = table.spanOf(column - keen, column + keen);
      uniforms.uStrands.value[index].set(thickKm, column, rays, keen);
      const top = FOOT_KM + (high - FOOT_KM) * lerp(1, TALLEST, rays);
      uniforms.uReach.value[index].set(low, top, level, lerp(hem, 1, now.purity));
    };
    const pink = smoothstep(burst.kilorayleigh, PINK_KR.from, PINK_KR.full);
    STRANDS.forEach((strand, index) =>
      set(index, arcs[strand.arc].energyKeV * strand.energy, {
        ...strand,
        hem: strand.hem * pink,
        level: 1,
      }),
    );
    const level = ringLight(ring) / exposed;
    const ringColumn = lerp(columnAt(RING_KEV), now.column, now.purity);
    table.toneOf(ringColumn, weights, band.tone).multiplyScalar(level * BAND_SHARE);
    band.mesh.visible = state.sight === 'orbit' && state.view !== 'curtain';
    RING_STRANDS.forEach(({ thickKm }, index) =>
      set(STRANDS.length + index, RING_KEV, { thickKm, rays: 0, hem: 1, level }),
    );
    spoiled = true;
  };

  const lay = (): void => {
    const { unit, sight, ring, capture } = state;
    const moments =
      capture.smear > 0
        ? Array.from(
            { length: count.moments },
            (_, index) => unit - (SMEAR_UNITS * capture.smear * index) / (count.moments - 1),
          )
        : [unit];
    const inOrbit = sight === 'orbit';
    hearts.count = 0;
    layStrips(moments);
    const arcs = inOrbit && !ring.night ? 0 : layArcs(moments);
    pass.show(inOrbit ? layRings(arcs) : arcs);
  };

  const resize = (width: number, height: number): void => {
    const { share } = count;
    const next = { width: Math.ceil(width / share), height: Math.ceil(height / share) };
    if (next.width === size.width && next.height === size.height) return;
    size = next;
    target.setSize(next.width, next.height);
    glow.resize(next.width, next.height);
    uniforms.uSize.value.set(next.width, next.height);
    spoiled = true;
  };

  const setState = (next: AssemblyState): boolean => {
    state = next;
    look.aim(next);
    const key = pathKey(next);
    const moved = key !== laid;
    if (moved) lay();
    laid = key;
    apply();
    return moved;
  };
  setState(first);
  yield;

  const drawn = new Vector2();
  const seen = { clip: uniforms.uClip.value.clone(), eye: uniforms.uEye.value.clone() };
  const into = (renderer: MapRenderer, run: () => void) => {
    const before = renderer.getRenderTarget();
    run();
    renderer.setRenderTarget(before);
  };
  return {
    picture: target.texture,
    glow: glow.texture,
    setState,
    advance(deltaSeconds, shimmers) {
      const { uShimmer } = uniforms;
      if (shimmers) uShimmer.value = wrapInto(uShimmer.value + deltaSeconds, SHIMMER_WRAP_S);
      const easing = look.advance(deltaSeconds);
      if (easing) apply();
      spoiled ||= shimmers;
      return easing;
    },
    draw(renderer, camera, toEarth) {
      const { x, y } = renderer.getDrawingBufferSize(drawn);
      resize(x, y);
      pass.aim(camera, toEarth, size.height);
      const still = seen.clip.equals(uniforms.uClip.value) && seen.eye.equals(uniforms.uEye.value);
      if (still && !spoiled) return;
      spoiled = false;
      seen.clip.copy(uniforms.uClip.value);
      seen.eye.copy(uniforms.uEye.value);
      into(renderer, () => {
        renderer.setRenderTarget(target);
        renderer.render(pass.scene, camera);
        glow.draw(renderer);
      });
    },
    hearts,
    toneOfHeart: (heart, into) =>
      table.toneOf(hearts.places[heart * HEART_FIELDS + 4], weights, into),
    points: pass.points,
    pointAt(alongKm) {
      const reach = reachOf(FORMS[0], state.arcs[0], state.burst);
      return clamp(shareAt(reach, alongKm), 0, 1) * (count.core - 1);
    },
    resize,
    warmUp(renderer, compile) {
      into(renderer, () => {
        renderer.setRenderTarget(target);
        [pass.mesh, band.mesh, ...glow.meshes].forEach(compile);
      });
    },
    dispose: () => tracker.dispose(),
  };
}
