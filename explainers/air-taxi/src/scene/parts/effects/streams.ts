import { Color, Group, Mesh, Object3D, ShaderMaterial, Vector3 } from 'three';
import type { IUniform } from 'three';
import { smoothstep, toRadians } from '@core/math';
import { registered } from '@core/scene/meshes';
import type { FlightReading } from '../../../ids';
import { thrustAlongAxis } from '../../../model/forces';
import { PROPELLER_RADIUS_M } from '../../../model/scale';
import type { PartContext } from '../context';
import type { DiscFrame } from '../types';
import { trackViewport } from './arrows';
import type { ViewportUniform } from './arrows';
import { AIR, RENDER_ORDER, WING_AIR } from './constants';
import type { EffectsPalette } from './palette';
import { ribbonGeometry, streamLines } from './ribbons';
import { STREAM_FRAGMENT, STREAM_VERTEX } from './streamShaders';
import {
  discFlow,
  discThrust,
  emptyFlow,
  freeStreamMs,
  streamReach,
  streamTimeScale,
} from './streamPhysics';

const DISCS = 6;
const AIRFLOW_ANCHOR_INDEX = 2;
const ANCHOR_DROP_M = 2;

const vectors = (): Vector3[] => Array.from({ length: DISCS }, () => new Vector3(0, 1, 0));

export class AirStreams {
  readonly group = new Group();
  readonly anchor = new Object3D();
  private readonly mesh: Mesh;
  private readonly uniforms: Record<string, IUniform>;
  private readonly centres = vectors();
  private readonly axes = vectors();
  private readonly perps = vectors();
  private readonly flows = vectors();
  private readonly wing = [0, 0, 0];
  private readonly flow = emptyFlow();
  private clock = 0;

  constructor(context: PartContext, viewport: ViewportUniform) {
    this.uniforms = {
      uViewport: viewport,
      uWidthPx: { value: 1 },
      uCentre: { value: this.centres },
      uAxis: { value: this.axes },
      uPerp: { value: this.perps },
      uFlow: { value: this.flows },
      uRadius: { value: PROPELLER_RADIUS_M },
      uReach: { value: [AIR.upstreamM, AIR.columnM] },
      uCalm: { value: 0 },
      uGround: { value: -100 },
      uTimeScale: { value: 1 },
      uSpeed: { value: AIR.minSpeedMs },
      uWing: { value: this.wing },
      uColor: { value: new Color() },
      uLook: { value: [1, 0, 0] },
      uClock: { value: 0 },
    };
    const material = registered(
      context,
      'airflow',
      new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: STREAM_VERTEX,
        fragmentShader: STREAM_FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    );
    const geometry = context.tracker.track(ribbonGeometry(streamLines(), AIR.segments));
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = RENDER_ORDER.streams;
    trackViewport(this.mesh, viewport);
    this.group.add(this.mesh, this.anchor);
  }

  restyle(palette: EffectsPalette): void {
    this.uniforms.uColor.value.copy(palette.air);
    const { alpha, glow, pulse, widthPx } = palette.airLook;
    this.uniforms.uWidthPx.value = widthPx;
    this.uniforms.uLook.value = [alpha, glow, pulse];
  }

  update(
    flight: FlightReading,
    discs: readonly DiscFrame[],
    groundY: number,
    deltaSeconds: number,
    playing: boolean,
    forces: boolean,
  ): boolean {
    const speed = freeStreamMs(flight.knots);
    const thrust = thrustAlongAxis(flight.forces.propUp, flight.tiltEffective);
    const hovering = 1 - smoothstep(flight.wingShare, AIR.handover.from, AIR.handover.to);
    let live = 0;
    let drop = Infinity;
    discs.slice(0, DISCS).forEach((frame, index) => {
      const share = discThrust(frame.share, thrust);
      const flow = discFlow(frame.axis, speed, share, frame.stopped ? 0 : frame.rpm, this.flow);
      const strength = flow.strength * Math.min(1, AIR.cruiseShare + share) * hovering;
      this.centres[index].set(...frame.centre);
      this.axes[index].set(...frame.axis);
      this.perps[index].set(...flow.perp);
      this.flows[index].set(flow.axial, flow.induced, strength);
      live = Math.max(live, strength);
      drop = Math.min(drop, frame.centre[1] - groundY);
    });
    const wingOn = smoothstep(flight.wingShare, WING_AIR.minWing, WING_AIR.fullWing);
    this.wing[0] = toRadians(WING_AIR.bendDeg) * flight.wingShare;
    this.wing[1] = WING_AIR.topLead * flight.wingShare;
    this.wing[2] = wingOn;
    this.uniforms.uGround.value = groundY;
    const calm = forces ? hovering : 0;
    this.uniforms.uReach.value[1] = streamReach(drop, calm);
    this.uniforms.uCalm.value = calm;
    this.uniforms.uTimeScale.value = 1 / streamTimeScale(speed);
    this.uniforms.uSpeed.value = Math.max(speed, AIR.minSpeedMs);
    this.mesh.visible = live > 0 || wingOn > 0;
    this.placeAnchor(discs[AIRFLOW_ANCHOR_INDEX]);
    const moving = playing && this.mesh.visible;
    if (moving) {
      this.clock += deltaSeconds;
      this.uniforms.uClock.value = this.clock;
    }
    return moving;
  }

  private placeAnchor(frame: DiscFrame | undefined): void {
    if (!frame) return;
    const [x, y, z] = frame.centre;
    const [ax, ay, az] = frame.axis;
    this.anchor.position.set(
      x - ax * ANCHOR_DROP_M,
      y - ay * ANCHOR_DROP_M,
      z - az * ANCHOR_DROP_M,
    );
  }
}
