import { Color, Group, Object3D, Quaternion, Vector3 } from 'three';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import type { AssemblyState, Point, RobotReading, SegmentTransform } from '../../../ids';
import { kneeLinkage } from '../../../model/knee';
import { BAY, PART } from '../../../model/layout';
import { BODY_WEIGHT_N } from '../../../model/scale';
import { schemeColors } from '../../../theme';
import { materialOf } from '../context';
import type { MaterialGroup, PartContext } from '../context';
import { arrowBatch } from './arrows';
import { glowFinish } from './constants';
import type { Effect } from './constants';

const WHITE = '#ffffff';
const FINISH = glowFinish(WHITE, 0.55, 0.45);
const BRIGHT_FINISH = glowFinish(WHITE, 1, 0.45);
const EMISSIVE_CHUNK = '#include <emissivemap_fragment>';
const TINTED_GLOW = `${EMISSIVE_CHUNK}
totalEmissiveRadiance *= vColor.rgb;`;
const LENGTH_PER_BODY_WEIGHT = 0.25;
const KNEE_M_PER_N = 1e-4;
const HAND_M_PER_N = 0.004;
const KNEE_BOLD = 1.6;
const HELD_PLACES = ['hand', 'path'];
const WEIGHED_PLACES = [...HELD_PLACES, 'falling'];
const PART_RADIUS_M = PART.housingDiameter / 2;
const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);

const origin = new Vector3();
const direction = new Vector3();
const axis = new Vector3();
const centre = new Vector3();
const shift = new Vector3();
const pin = new Vector3();
const frame = new Quaternion();

const perBodyWeight = (newtons: number) => (LENGTH_PER_BODY_WEIGHT * newtons) / BODY_WEIGHT_N;

function inFrame(out: Vector3, transform: SegmentTransform, local: Point): Vector3 {
  frame.set(...transform.quaternion);
  return out
    .set(...local)
    .applyQuaternion(frame)
    .add(shift.set(...transform.position));
}

export function forceArrows(context: PartContext): Effect & { readonly anchor: Object3D } {
  const colors = schemeColors(context.scheme);
  const batch = (group: MaterialGroup, capacity: number, bold = 1) =>
    arrowBatch(
      context,
      chainShaderPatch(
        materialOf(context, group, bold > 1 ? BRIGHT_FINISH : FINISH),
        'tintGlow',
        (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(EMISSIVE_CHUNK, TINTED_GLOW);
        },
      ),
      capacity,
      bold,
    );
  const ground = batch('groundForce', 3);
  const knee = batch('actuatorRod', 1, KNEE_BOLD);
  const hand = batch('fingertips', 3);
  const batches = [ground, knee, hand];
  const [push, weight, kneePush, squeezing] = [
    colors.groundForce,
    colors.centreOfMass,
    colors.kneePush,
    colors.squeeze,
  ].map((hex) => new Color(hex));
  const group = new Group();
  const anchor = new Object3D();
  batches.forEach(({ meshes }) => group.add(...meshes));
  group.add(anchor);
  let state: AssemblyState | null = null;

  const addGround = ({ balance, grip }: RobotReading, withWeight: boolean) => {
    let longest = 0;
    anchor.position.set(...balance.cop);
    [
      [balance.copLeft, balance.groundLeft] as const,
      [balance.copRight, balance.groundRight] as const,
    ].forEach(([cop, force]) => {
      if (!cop) return;
      const length = perBodyWeight(force);
      ground.add(origin.set(...cop), UP, length, push);
      if (length <= longest) return;
      longest = length;
      anchor.position.copy(origin).addScaledVector(UP, length);
    });
    if (!withWeight) return;
    const held = grip.holding ? grip.partWeight : 0;
    ground.add(origin.set(...balance.com), DOWN, perBodyWeight(BODY_WEIGHT_N + held), weight);
  };

  const addKnee = ({ skeleton, knee: reading }: RobotReading) => {
    const thigh = skeleton.rightThigh;
    const rodPin = inFrame(pin, thigh, kneeLinkage(reading.angle).rodPin);
    inFrame(origin, thigh, BAY.upperPin);
    direction.subVectors(rodPin, origin).normalize();
    const length = reading.pushLinkage * KNEE_M_PER_N;
    origin.copy(rodPin).addScaledVector(direction, -length);
    knee.add(origin, direction, length, kneePush);
  };

  const addHand = ({ fit, grip, skeleton }: RobotReading) => {
    if (!WEIGHED_PLACES.includes(fit.place)) return;
    centre.set(...fit.part.position);
    axis.copy(UP).applyQuaternion(frame.set(...fit.part.quaternion));
    if (HELD_PLACES.includes(fit.place)) {
      const thumb = origin.set(...skeleton.rightThumb3.position).sub(centre);
      const fingers = pin.set(...skeleton.rightMiddle2.position).sub(centre);
      const along = (thumb.dot(axis) + fingers.dot(axis)) / 2;
      const side = thumb.addScaledVector(axis, -thumb.dot(axis)).normalize();
      const length = grip.squeeze * HAND_M_PER_N;
      [1, -1].forEach((sign) => {
        direction.copy(side).multiplyScalar(-sign);
        pin
          .copy(centre)
          .addScaledVector(axis, along)
          .addScaledVector(side, sign * (PART_RADIUS_M + length));
        hand.add(pin, direction, length, squeezing);
      });
    }
    hand.add(origin.copy(centre), DOWN, grip.partWeight * HAND_M_PER_N, weight);
  };

  return {
    object: group,
    anchor,
    draw({ size }, next) {
      if (next) {
        state = next;
        group.visible = next.view.forces;
      }
      if (!state || !group.visible) return;
      batches.forEach((arrows) => arrows.begin(size));
      addGround(state.reading, !state.section);
      if (state.section) addKnee(state.reading);
      else addHand(state.reading);
      batches.forEach((arrows) => arrows.end());
    },
  };
}
