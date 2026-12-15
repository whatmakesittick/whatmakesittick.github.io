import {
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry } from 'three';
import type { AssemblyState, Point } from '../../../ids';
import { BOARD, MASS_HEIGHTS, RIDER } from '../../../model/layout';
import type { HoverboardColors } from '../../../theme';
import type { BuildContext } from '../context';
import { COM, RENDER_ORDER } from './constants';
import type { EffectsLook } from './constants';
import { Overlay } from './overlay';
import type { BoardFrame } from './frame';
import { systemCentre } from './forces';
import { overlayMaterial } from './overlayMaterial';

const GROUP = 'centreOfMass';
const BALL_WIDTH = 32;
const BALL_HEIGHT = 16;
const PLUMB_SIDES = 8;
const TRIANGLE = 3;
const XYZ = 3;
const HALF = 0.5;
const BALL_COUNT = 4;
const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);
const NO_TURN = new Quaternion();
const at = new Vector3();
const scale = new Vector3();
const fall = new Vector3();
const turn = new Quaternion();
const placed = new Matrix4();

export function quarteredBall(first: Color, second: Color): BufferGeometry {
  const ball = new SphereGeometry(1, BALL_WIDTH, BALL_HEIGHT).toNonIndexed();
  const position = ball.getAttribute('position');
  const colours: number[] = [];
  for (let start = 0; start < position.count; start += TRIANGLE) {
    let x = 0;
    let y = 0;
    let z = 0;
    for (let corner = start; corner < start + TRIANGLE; corner++) {
      x += position.getX(corner);
      y += position.getY(corner);
      z += position.getZ(corner);
    }
    const tone = x * y * z > 0 ? first : second;
    for (let corner = 0; corner < TRIANGLE; corner++) colours.push(tone.r, tone.g, tone.b);
  }
  ball.setAttribute('color', new Float32BufferAttribute(colours, XYZ));
  return ball;
}

export class CentreOfMassOverlay extends Overlay {
  private readonly balls: InstancedMesh;
  private readonly plumb: Mesh;

  constructor(context: BuildContext, look: EffectsLook, colours: HoverboardColors) {
    super();
    const tone = new Color(colours.centreOfMass);
    const ballMaterial = overlayMaterial(context, GROUP, {
      color: '#ffffff',
      emissive: '#ffffff',
      vertexColors: true,
    });
    const lineMaterial = overlayMaterial(context, GROUP, { color: tone, emissive: tone });
    this.materials = [ballMaterial, lineMaterial];
    const ball = context.tracker.track(quarteredBall(tone, new Color(look.quarter)));
    this.balls = new InstancedMesh(ball, ballMaterial, BALL_COUNT);
    const plumb = context.tracker.track(
      new CylinderGeometry(1, 1, 1, PLUMB_SIDES).translate(0, HALF, 0),
    );
    this.plumb = new Mesh(plumb, lineMaterial);
    [this.balls, this.plumb].forEach((mesh) => {
      mesh.renderOrder = RENDER_ORDER.overlay;
      mesh.frustumCulled = false;
    });
    this.object.add(this.balls, this.plumb);
  }

  setState(state: AssemblyState, frame: BoardFrame): void {
    if (!this.shown(state.view.centreOfMass)) return;
    const { flight } = state;
    const centre = systemCentre(flight, state.riderKg);
    const [shiftX, shiftZ] = flight.riderShift;
    const spots: readonly [Point, number][] = [
      [centre, COM.system],
      [[shiftX, RIDER.comY, shiftZ], COM.part],
      [[0, MASS_HEIGHTS.battery, 0], COM.part],
      [[0, MASS_HEIGHTS.board, 0], COM.part],
    ];
    spots.forEach(([spot, radius], index) => {
      this.balls.setMatrixAt(
        index,
        placed.compose(at.set(...spot), NO_TURN, scale.setScalar(radius)),
      );
    });
    this.balls.instanceMatrix.needsUpdate = true;
    this.anchor.position.set(...centre);
    fall.copy(DOWN).applyQuaternion(frame.inverse);
    const drop = (centre[1] - BOARD.deck.top) / Math.max(-fall.y, HALF);
    this.plumb.position.set(...centre).addScaledVector(fall, COM.system);
    this.plumb.quaternion.copy(turn.setFromUnitVectors(UP, fall));
    this.plumb.scale.set(COM.plumb, Math.max(drop - COM.system, 0), COM.plumb);
  }
}
