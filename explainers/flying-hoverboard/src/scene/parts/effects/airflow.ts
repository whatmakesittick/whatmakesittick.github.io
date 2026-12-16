import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  ShaderMaterial,
} from 'three';
import type { IUniform } from 'three';
import { FULL_TURN, clamp, smoothstep } from '@core/math';
import type { AssemblyState } from '../../../ids';
import { PROP_AREA_M2 } from '../../../model/constants';
import { wakeSpeed } from '../../../model/hover';
import { MOTORS } from '../../../model/layout';
import type { BuildContext } from '../context';
import { FLOW, RENDER_ORDER } from './constants';
import type { EffectsLook } from './constants';
import { Fade } from './fade';
import type { BoardFrame } from './frame';
import { LINE_SAMPLES, flowLine, traceLine } from './streamlines';
import type { FlowInput } from './streamlines';

const VERTEX = /* glsl */ `
attribute vec3 aAlong;
attribute vec4 aFlow;
uniform float uTime;
uniform vec3 uSlow;
uniform vec3 uMid;
uniform vec3 uFast;
varying vec3 vColour;
varying float vAlpha;
varying float vDash;
varying float vSide;
void main() {
vec4 view = modelViewMatrix * vec4(position, 1.0);
vec3 along = (modelViewMatrix * vec4(aAlong, 0.0)).xyz;
vec3 side = cross(along, view.xyz);
side /= max(length(side), 1e-6);
view.xyz += side * aFlow.w * ${FLOW.width.toFixed(4)} * -view.z;
gl_Position = projectionMatrix * view;
float share = aFlow.y;
vColour = share < 0.5 ? mix(uSlow, uMid, share * 2.0) : mix(uMid, uFast, share * 2.0 - 1.0);
vAlpha = aFlow.z * mix(${FLOW.above.toFixed(2)}, 1.0, share);
vDash = aFlow.x * ${(1 / FLOW.dashTau).toFixed(2)} - uTime;
vSide = aFlow.w;
}
`;

const FRAGMENT = /* glsl */ `
uniform float uOpacity;
varying vec3 vColour;
varying float vAlpha;
varying float vDash;
varying float vSide;
void main() {
float cycle = fract(vDash);
float streak = smoothstep(0.3, 0.92, cycle) * (1.0 - smoothstep(0.94, 1.0, cycle));
float edge = 1.0 - vSide * vSide;
gl_FragColor = vec4(vColour, vAlpha * uOpacity * edge * mix(${FLOW.base.toFixed(2)}, 1.0, streak));
#include <colorspace_fragment>
}
`;

const XYZ = 3;
const FLOW_SIZE = 4;
const SIDES = [-1, 1];
const PROP_OFFSET = 0.37;
const ACTIVE_SHARE = 0.5;
const LINE_COUNT = MOTORS.length * FLOW.linesPerProp;
const VERTEX_COUNT = LINE_COUNT * LINE_SAMPLES * SIDES.length;

function ribbonIndex(): number[] {
  const index: number[] = [];
  for (let line = 0; line < LINE_COUNT; line++) {
    for (let sample = 0; sample < LINE_SAMPLES - 1; sample++) {
      const first = (line * LINE_SAMPLES + sample) * SIDES.length;
      index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
    }
  }
  return index;
}

function dynamic(size: number): BufferAttribute {
  return new BufferAttribute(new Float32Array(VERTEX_COUNT * size), size).setUsage(
    DynamicDrawUsage,
  );
}

function lineAngle(motor: number, line: number): number {
  return ((line + (motor % 2) / 2) / FLOW.linesPerProp + motor * PROP_OFFSET) * FULL_TURN;
}

const LINE_FADE = Float32Array.from({ length: LINE_SAMPLES }, (_, sample) => {
  const share = sample / (LINE_SAMPLES - 1);
  return smoothstep(share, 0, FLOW.fadeIn) * (1 - smoothstep(share, 1 - FLOW.fadeOut, 1));
});

export class Airflow {
  readonly mesh: Mesh;
  private readonly geometry = new BufferGeometry();
  private readonly position = dynamic(XYZ);
  private readonly along = dynamic(XYZ);
  private readonly flow = dynamic(FLOW_SIZE);
  private readonly line = flowLine();
  private readonly fade = new Fade();
  private readonly uniforms: Record<string, IUniform>;
  private spinning = false;

  constructor(context: BuildContext, look: EffectsLook) {
    this.geometry.setAttribute('position', this.position);
    this.geometry.setAttribute('aAlong', this.along);
    this.geometry.setAttribute('aFlow', this.flow);
    this.geometry.setIndex(ribbonIndex());
    context.tracker.track(this.geometry);
    this.uniforms = {
      uTime: { value: 0 },
      uSlow: { value: new Color(look.airSlow) },
      uMid: { value: new Color(look.airMid) },
      uFast: { value: new Color(look.airFast) },
      uOpacity: { value: 0 },
    };
    const material = context.tracker.track(
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    context.materials.register('wake', material);
    this.mesh = new Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = RENDER_ORDER.airflow;
    this.mesh.visible = false;
  }

  setState(
    state: AssemblyState,
    frame: BoardFrame,
    centre: readonly [number, number],
    ground: number,
  ): void {
    const { flight } = state;
    this.fade.aim(state.view.airflow);
    this.spinning = flight.thrustN > 0;
    this.show();
    if (!this.fade.visible) return;
    const induced = flight.motorThrustsN.map((thrust) => wakeSpeed(thrust, PROP_AREA_M2) / 2);
    const input: FlowInput = {
      board: frame.matrix,
      surfaceY: ground,
      speed: flight.speed,
      centre,
      induced,
    };
    const fastest = 2 * Math.max(...induced, 1);
    const mean = flight.motorThrustsN.reduce((sum, value) => sum + value, 0) / MOTORS.length;
    MOTORS.forEach((_, motor) => {
      const active = clamp(flight.motorThrustsN[motor] / Math.max(ACTIVE_SHARE * mean, 1), 0, 1);
      for (let line = 0; line < FLOW.linesPerProp; line++) {
        traceLine(input, motor, lineAngle(motor, line), this.line);
        this.writeLine(motor * FLOW.linesPerProp + line, fastest, active);
      }
    });
    [this.position, this.along, this.flow].forEach((attribute) => (attribute.needsUpdate = true));
  }

  update(deltaSeconds: number): boolean {
    const fading = this.fade.advance(deltaSeconds);
    this.show();
    if (!this.fade.visible || !this.spinning) return fading;
    const time = this.uniforms.uTime.value + (deltaSeconds * FLOW.slowMotion) / FLOW.dashTau;
    this.uniforms.uTime.value = time % 1;
    return true;
  }

  private show(): void {
    this.uniforms.uOpacity.value = this.fade.value * FLOW.opacity;
    this.mesh.visible = this.fade.value > 0;
  }

  private writeLine(lineIndex: number, fastest: number, active: number): void {
    const { positions, speeds, times } = this.line;
    const points = this.position.array;
    const along = this.along.array;
    const flow = this.flow.array;
    for (let sample = 0; sample < LINE_SAMPLES; sample++) {
      const here = sample * XYZ;
      const next = Math.min(sample + 1, LINE_SAMPLES - 1) * XYZ;
      const back = Math.max(sample - 1, 0) * XYZ;
      const share = clamp(speeds[sample] / fastest, 0, 1);
      const alpha = LINE_FADE[sample] * active;
      const first = (lineIndex * LINE_SAMPLES + sample) * SIDES.length;
      for (let side = 0; side < SIDES.length; side++) {
        const vertex = first + side;
        for (let axis = 0; axis < XYZ; axis++) {
          points[vertex * XYZ + axis] = positions[here + axis];
          along[vertex * XYZ + axis] = positions[next + axis] - positions[back + axis];
        }
        const at = vertex * FLOW_SIZE;
        flow[at] = times[sample];
        flow[at + 1] = share;
        flow[at + 2] = alpha;
        flow[at + 3] = SIDES[side];
      }
    }
  }
}
