import { Color, Group, Object3D, Quaternion, Vector3 } from 'three';
import type { WebGLProgramParametersWithUniforms } from 'three';
import type { MaterialFinish } from '@core/scene/materials';
import { chainShaderPatch } from '@core/scene/shaderPatch';
import type { AssemblyState, Point, SegmentTransform, SkeletonTransforms } from '../../../ids';
import { kneeLinkage } from '../../../model/knee';
import { BAY, PART } from '../../../model/layout';
import { BODY_WEIGHT_N } from '../../../model/scale';
import { schemeColors } from '../../../theme';
import { materialOf } from '../context';
import type { MaterialGroup, PartContext } from '../context';
import { ArrowBatch } from './arrows';
import { ARROW_PER_M, FORCE_SCALE } from './constants';
import type { ArrowStyle } from './constants';

const FINISH = {
  color: '#ffffff',
  emissive: '#ffffff',
  emissiveIntensity: 0.55,
  roughness: 0.45,
  metalness: 0,
  transparent: true,
  depthTest: false,
  depthWrite: false,
} as const;
const BRIGHT_FINISH = { ...FINISH, emissiveIntensity: 1 } as const;
const EMISSIVE_CHUNK = '#include <emissivemap_fragment>';
const TINTED_GLOW = `${EMISSIVE_CHUNK}
#if defined( USE_COLOR )
totalEmissiveRadiance *= vColor.rgb;
#endif`;
const CAPACITY = { ground: 3, knee: 1, hand: 3 } as const;
const REVEALED = 0.5;
const HELD_PLACES = new Set(['hand', 'path']);
const WEIGHED_PLACES = new Set(['hand', 'path', 'falling']);
const PART_RADIUS_M = PART.housingDiameter / 2;
const DEGENERATE_M = 1e-4;
const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);
const PART_AXIS = new Vector3(0, 1, 0);

const origin = new Vector3();
const direction = new Vector3();
const axis = new Vector3();
const centre = new Vector3();
const shift = new Vector3();
const pin = new Vector3();
const frame = new Quaternion();
const style = { shaft: 0, head: 0, headLength: 0 };
const boldStyle = { shaft: 0, head: 0, headLength: 0 };
const KNEE_BOLD = 1.6;

function tintGlow(shader: WebGLProgramParametersWithUniforms): void {
  shader.fragmentShader = shader.fragmentShader.replace(EMISSIVE_CHUNK, TINTED_GLOW);
}

function batch(
  context: PartContext,
  group: MaterialGroup,
  capacity: number,
  finish: MaterialFinish = FINISH,
): ArrowBatch {
  const material = chainShaderPatch(materialOf(context, group, finish), 'tintGlow', tintGlow);
  return new ArrowBatch(context, material, capacity);
}

function inFrame(out: Vector3, transform: SegmentTransform, local: Point): Vector3 {
  frame.set(...transform.quaternion);
  return out
    .set(...local)
    .applyQuaternion(frame)
    .add(shift.set(...transform.position));
}

function scaledStyle(out: { -readonly [K in keyof ArrowStyle]: number }, size: number): ArrowStyle {
  out.shaft = ARROW_PER_M.shaft * size;
  out.head = ARROW_PER_M.head * size;
  out.headLength = ARROW_PER_M.headLength * size;
  return out;
}

export class ForceArrows {
  readonly group = new Group();
  readonly anchor = new Object3D();
  private readonly ground: ArrowBatch;
  private readonly knee: ArrowBatch;
  private readonly hand: ArrowBatch;
  private readonly tones: Readonly<Record<'push' | 'weight' | 'knee' | 'squeeze', Color>>;
  private state: AssemblyState | null = null;

  constructor(context: PartContext) {
    const colors = schemeColors(context.scheme);
    this.ground = batch(context, 'groundForce', CAPACITY.ground);
    this.knee = batch(context, 'actuatorRod', CAPACITY.knee, BRIGHT_FINISH);
    this.hand = batch(context, 'fingertips', CAPACITY.hand);
    this.tones = {
      push: new Color(colors.groundForce),
      weight: new Color(colors.centreOfMass),
      knee: new Color(colors.kneePush),
      squeeze: new Color(colors.squeeze),
    };
    [this.ground, this.knee, this.hand].forEach(({ shafts, heads }) =>
      this.group.add(shafts, heads),
    );
    this.group.add(this.anchor);
  }

  setState(state: AssemblyState, size: number): void {
    this.state = state;
    this.group.visible = state.view.forces;
    this.layout(size);
  }

  layout(size: number): void {
    if (!this.state || !this.group.visible) return;
    const arrowStyle = scaledStyle(style, size);
    [this.ground, this.knee, this.hand].forEach((arrows) => arrows.begin());
    this.addGround(this.state, arrowStyle);
    if (this.state.shell.share < REVEALED)
      this.addKnee(this.state, scaledStyle(boldStyle, size * KNEE_BOLD));
    else this.addHand(this.state, arrowStyle);
    [this.ground, this.knee, this.hand].forEach((arrows) => arrows.end());
  }

  private addGround({ reading }: AssemblyState, arrowStyle: ArrowStyle): void {
    const { balance, grip } = reading;
    const feet: readonly [Point | null, number][] = [
      [balance.copLeft, balance.groundLeft],
      [balance.copRight, balance.groundRight],
    ];
    let longest = 0;
    this.anchor.position.set(...balance.cop);
    feet.forEach(([cop, force]) => {
      if (!cop) return;
      const length = (FORCE_SCALE.perBodyWeight * force) / BODY_WEIGHT_N;
      this.ground.add(
        { origin: origin.set(...cop), direction: UP, length, tone: this.tones.push },
        arrowStyle,
      );
      if (length <= longest) return;
      longest = length;
      this.anchor.position.copy(origin).addScaledVector(UP, length);
    });
    const held = grip.holding ? grip.partWeight : 0;
    const weight = (FORCE_SCALE.perBodyWeight * (BODY_WEIGHT_N + held)) / BODY_WEIGHT_N;
    this.ground.add(
      {
        origin: origin.set(...balance.com),
        direction: DOWN,
        length: weight,
        tone: this.tones.weight,
      },
      arrowStyle,
    );
  }

  private addKnee({ reading }: AssemblyState, arrowStyle: ArrowStyle): void {
    const { knee, skeleton } = reading;
    const thigh = skeleton.rightThigh;
    const rodPin = inFrame(pin, thigh, kneeLinkage(knee.angle).rodPin);
    inFrame(origin, thigh, BAY.upperPin);
    direction.subVectors(rodPin, origin).normalize();
    const length = knee.pushLinkage * FORCE_SCALE.kneePerN;
    origin.copy(rodPin).addScaledVector(direction, -length);
    this.knee.add({ origin, direction, length, tone: this.tones.knee }, arrowStyle);
  }

  private addHand({ reading }: AssemblyState, arrowStyle: ArrowStyle): void {
    const { fit, grip, skeleton } = reading;
    if (!WEIGHED_PLACES.has(fit.place)) return;
    centre.set(...fit.part.position);
    axis.copy(PART_AXIS).applyQuaternion(frame.set(...fit.part.quaternion));
    if (HELD_PLACES.has(fit.place)) this.addSqueeze(skeleton, grip.squeeze, arrowStyle);
    const weight = grip.partWeight * FORCE_SCALE.handPerN;
    this.hand.add(
      { origin: origin.copy(centre), direction: DOWN, length: weight, tone: this.tones.weight },
      arrowStyle,
    );
  }

  private addSqueeze(skeleton: SkeletonTransforms, squeeze: number, arrowStyle: ArrowStyle): void {
    const thumb = origin.set(...skeleton.rightThumb3.position).sub(centre);
    const fingers = pin.set(...skeleton.rightMiddle2.position).sub(centre);
    const along = (thumb.dot(axis) + fingers.dot(axis)) / 2;
    const side = thumb.addScaledVector(axis, -thumb.dot(axis));
    if (side.length() < DEGENERATE_M) side.crossVectors(axis, UP);
    side.normalize();
    const length = squeeze * FORCE_SCALE.handPerN;
    [1, -1].forEach((sign) => {
      direction.copy(side).multiplyScalar(-sign);
      pin
        .copy(centre)
        .addScaledVector(axis, along)
        .addScaledVector(side, sign * (PART_RADIUS_M + length));
      this.hand.add({ origin: pin, direction, length, tone: this.tones.squeeze }, arrowStyle);
    });
  }
}
