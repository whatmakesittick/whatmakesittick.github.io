import {
  BufferGeometry,
  CircleGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  RingGeometry,
} from 'three';
import { FULL_TURN } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import type { SunReading, SunView } from '../../ids';
import { atAngle, beadsAt, diamondOf, rimRadius } from '../../model';
import type { RimProfile } from '../../model';
import { SUN } from '../../theme';
import type { SunWorld, WorldResources } from '../worlds';
import { PlaceholderKit } from './shared';

const MOST_BEADS = 12;
const BEAD_SIZE = 0.02;
const RIM_STEPS = 1440;
const PINK_RIM = 1.0036;
const PROMINENCE_ANGLE = 1.4;

function moonGeometry(profile: RimProfile): BufferGeometry {
  const positions = [0, 0, 0];
  const index: number[] = [];
  for (let step = 0; step <= RIM_STEPS; step += 1) {
    const angle = (step / RIM_STEPS) * FULL_TURN;
    const [right, up] = atAngle(angle);
    const radius = rimRadius(profile, 1, angle);
    positions.push(right * radius, up * radius, 0);
    if (step > 0) index.push(0, step, step + 1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  return geometry;
}

export function* composeSun(
  _resources: WorldResources,
  first: SunReading,
  firstView: SunView,
  profile: RimProfile,
): Steps<SunWorld> {
  const kit = new PlaceholderKit('sun');
  const inDark = new Group();
  kit.root.add(inDark);
  const corona = new Mesh(new RingGeometry(1, 1.9, 96), kit.colour(SUN.corona, 0.3));
  const pinkRim = new Mesh(new RingGeometry(1, PINK_RIM, 256), kit.colour(SUN.pink));
  const prominence = new Mesh(new CircleGeometry(0.05, 24), kit.colour(SUN.prominence));
  const [right, up] = atAngle(PROMINENCE_ANGLE);
  prominence.position.set(right * 1.03, up * 1.03, 0.001);
  inDark.add(corona, pinkRim, prominence);
  kit.anchor('corona', corona, 1.1, 1.1, 0);
  kit.anchor('streamer', corona, -1.4, 0.8, 0);
  kit.anchor('prominence', prominence);
  const pinkAnchor = kit.anchor('pinkRim', pinkRim);
  const faceColour = kit.colour(SUN.face);
  const face = new Mesh(new CircleGeometry(1, 256), faceColour);
  face.position.z = 0.002;
  kit.root.add(face);
  kit.anchor('sunDisc', kit.root, 0.7, 0.7, 0.01);
  yield;
  const moon = new Mesh(moonGeometry(profile), kit.colour(SUN.moon));
  kit.root.add(moon);
  kit.anchor('moonDisc', moon, -0.5, -0.5, 0);
  const outline = new Mesh(new RingGeometry(0.998, 1.002, 256), kit.colour(SUN.filter, 0.6));
  outline.position.z = 0.02;
  kit.root.add(outline);
  const beadColour = kit.colour(SUN.bead);
  const beadMeshes = Array.from({ length: MOST_BEADS }, () => kit.ball(BEAD_SIZE, beadColour));
  const brightest = new Group();
  kit.root.add(brightest);
  kit.anchor('bead', brightest);
  kit.anchor('diamond', brightest);

  const setState = (reading: SunReading, view: SunView) => {
    const { look, zenithAngle, contacts, filter } = reading;
    const [x, y] = look.offset;
    moon.position.set(x, y, 0.01);
    moon.rotation.z = -zenithAngle;
    moon.scale.setScalar(look.ratio);
    faceColour.color.set(filter ? SUN.filter : SUN.face);
    const thin = !filter && view !== 'disc';
    const beads = thin ? [...beadsAt(profile, look, zenithAngle)] : [];
    beads.sort((a, b) => b.light - a.light);
    beadMeshes.forEach((mesh, index) => {
      const bead = beads.at(index);
      mesh.visible = bead !== undefined;
      if (!bead) return;
      mesh.position.set(bead.at[0], bead.at[1], 0.03);
      mesh.scale.setScalar(diamondOf(beads) ? 3 : 0.4 + Math.min(1, bead.light * 200));
    });
    if (beads.length > 0) brightest.position.set(beads[0].at[0], beads[0].at[1], 0.03);
    inDark.visible = thin || look.dark;
    brightest.visible = beads.length > 0;
    const near = atAngle(contacts?.second ?? 0);
    pinkAnchor.position.set(near[0], near[1], 0);
    outline.visible = reading.outline;
  };
  setState(first, firstView);
  return {
    root: kit.root,
    setState,
    update: () => false,
    labelAnchors: () => kit.anchors,
    warmUp: (compile) => kit.compile(compile),
    dispose: () => kit.dispose(),
  };
}
