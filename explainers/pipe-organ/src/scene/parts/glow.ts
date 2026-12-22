import { CylinderGeometry, PlaneGeometry, Sprite, SpriteMaterial } from 'three';
import type { Group, Mesh, Object3D } from 'three';
import { registered, meshOf } from '@core/scene/meshes';
import type { AssemblyState, PartId, PipeSpeech } from '../../ids';
import { THEME } from '../../theme';
import { namedGroup } from './context';
import type { PartContext, SceneUnit } from './context';
import { keyPipes, mouthY, topY } from './pipeTable';
import type { RankPipe } from './pipeTable';
import { GLOW_BLENDING, shimmer, soundRings } from './shaders';
import type { WaveMaterial } from './shaders';

const MIN_GLOW_M = 0.09;
const GLOW_DIAMETERS = 3.4;
const RING_DIAMETERS = 5;
const MIN_RING_M = 0.13;
const FLICKER = 0.35;

interface Voice {
  root: Group;
  glow: Sprite;
  rings: Mesh;
  column: Mesh;
  ringsLook: WaveMaterial;
  columnLook: WaveMaterial;
  size: number;
  level: number;
  noise: number;
}

function voiceOf(context: PartContext, pipe: RankPipe, geometries: Geometries): Voice {
  const { stop } = pipe;
  const glowLook = registered(
    context,
    stop,
    new SpriteMaterial({
      map: context.textures.glow,
      color: THEME.wave,
      transparent: true,
      depthWrite: false,
      blending: GLOW_BLENDING,
    }),
  );
  const ringsLook = registered(context, stop, soundRings());
  const columnLook = registered(context, stop, shimmer());
  const glow = new Sprite(glowLook);
  const rings = meshOf(context, geometries.plane, ringsLook);
  const column = meshOf(context, geometries.column, columnLook);
  [glow, rings, column].forEach((object) => (object.renderOrder = 3));
  const root = namedGroup(`voice:${stop}:${pipe.rank}`, glow, rings, column);
  return { root, glow, rings, column, ringsLook, columnLook, size: 0, level: 0, noise: 0 };
}

interface Geometries {
  plane: PlaneGeometry;
  column: CylinderGeometry;
}

function place(voice: Voice, pipe: RankPipe): void {
  const reed = pipe.stop === 'trumpet8';
  const flute = pipe.stop === 'gedackt8';
  const front = pipe.z + pipe.diameterM / 2;
  const sound = reed ? topY(pipe) : mouthY(pipe) + pipe.diameterM * 0.1;
  voice.size = Math.max(pipe.diameterM * GLOW_DIAMETERS, MIN_GLOW_M);
  voice.glow.position.set(pipe.x, sound, front + 0.012);
  const ring = Math.max(pipe.diameterM * RING_DIAMETERS, MIN_RING_M);
  voice.rings.position.set(pipe.x, sound, front + 0.006);
  voice.rings.scale.set(ring, ring, 1);
  const wrap = pipe.diameterM * (flute ? 1.5 : 1.14);
  voice.column.position.set(pipe.x, mouthY(pipe), pipe.z);
  voice.column.scale.set(wrap, pipe.lengthM, wrap);
  voice.columnLook.uniforms.uStopped.value = flute ? 1 : 0;
}

function tune(voice: Voice, { level, noise }: PipeSpeech, seconds: number): void {
  voice.level = level;
  voice.noise = noise;
  voice.root.visible = level > 0 || noise > 0;
  const heard = Math.max(level, noise * 0.4);
  const flicker = 1 + noise * FLICKER * Math.sin(seconds * 41) * Math.sin(seconds * 17);
  const breathe = 1 + 0.08 * level * Math.sin(seconds * 8);
  const size = voice.size * (0.6 + 0.4 * heard) * flicker * breathe;
  voice.glow.scale.set(size, size, 1);
  voice.glow.material.opacity = Math.min(1, heard * 0.85);
  voice.ringsLook.uniforms.uLevel.value = level;
  voice.ringsLook.uniforms.uTime.value = seconds;
  voice.columnLook.uniforms.uLevel.value = level;
  voice.columnLook.uniforms.uTime.value = seconds;
}

export function buildGlow(context: PartContext): SceneUnit {
  const root = namedGroup('glow');
  const geometries: Geometries = {
    plane: new PlaneGeometry(1, 1),
    column: new CylinderGeometry(0.5, 0.5, 1, 20, 1, true).translate(0, 0.5, 0),
  };
  const voices = keyPipes(60).map((pipe) => voiceOf(context, pipe, geometries));
  voices.forEach((voice) => root.add(voice.root));
  let shownNote = -1;
  let pipes: readonly PipeSpeech[] = [];
  let time = 0;
  const refresh = () => pipes.forEach((pipe, index) => tune(voices[index], pipe, time));
  return {
    root,
    anchors: new Map<PartId, Object3D>(),
    setState(state: AssemblyState) {
      if (state.note !== shownNote) {
        shownNote = state.note;
        keyPipes(state.note).forEach((pipe, index) => place(voices[index], pipe));
      }
      pipes = state.pipes;
      refresh();
    },
    animate(seconds) {
      time = seconds;
      refresh();
    },
  };
}
