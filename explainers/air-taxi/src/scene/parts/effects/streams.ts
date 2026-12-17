import { Color, Group, Mesh, Object3D, ShaderMaterial, Vector3 } from 'three';
import type { IUniform } from 'three';
import { smoothstep, toRadians } from '@core/math';
import type { FlightReading } from '../../../ids';
import { STATION_IDS } from '../../../ids';
import { thrustAlongAxis } from '../../../model/forces';
import { STATIONS } from '../../../model/layout';
import { PROPELLER_RADIUS_M } from '../../../model/scale';
import { owned } from '../context';
import type { PartContext } from '../context';
import type { DiscFrame } from '../types';
import { trackViewport } from './arrows';
import type { ViewportUniform } from './arrows';
import { RENDER_ORDER, STREAM, WING_STREAM } from './constants';
import type { EffectsPalette } from './palette';
import { discLines, ribbonGeometry, wingLines } from './ribbons';
import { DISC_STREAM_VERTEX, STREAM_FRAGMENT, WING_STREAM_VERTEX } from './streamShaders';
import { discFlow, discThrust, emptyFlow, freeStreamMs, streamTimeScale } from './streamPhysics';

const DISCS = 6;
const AIRFLOW_ANCHOR_INDEX = 2;
const ANCHOR_DROP_M = 2;
const WING_THREAD = 0.12;
const DISC_THREAD = 0.05;
const CRUISE_STREAM_SHARE = 0.15;
const WING_WIDTH_PX = 4.2;

function fragmentUniforms(viewport: ViewportUniform, period: number, duty: number, thread: number) {
  return {
    uViewport: viewport,
    uWidthPx: { value: STREAM.widthPx },
    uColor: { value: new Color() },
    uAlpha: { value: 1 },
    uClock: { value: 0 },
    uTimeScale: { value: 1 },
    uPeriod: { value: period },
    uDuty: { value: duty },
    uThread: { value: thread },
  };
}

export class AirStreams {
  readonly group = new Group();
  readonly anchor = new Object3D();
  private readonly disc: Mesh;
  private readonly wing: Mesh;
  private readonly discUniforms: Record<string, IUniform>;
  private readonly wingUniforms: Record<string, IUniform>;
  private readonly centres = Array.from({ length: DISCS }, () => new Vector3());
  private readonly axes = Array.from({ length: DISCS }, () => new Vector3(0, 1, 0));
  private readonly perps = Array.from({ length: DISCS }, () => new Vector3());
  private readonly flows = Array.from({ length: DISCS }, () => new Vector3(1, 1, 0));
  private readonly flow = emptyFlow();
  private clock = 0;

  constructor(context: PartContext, viewport: ViewportUniform, software: boolean, share: number) {
    const lines = software ? Math.round(STREAM.linesPerDisc * share) : STREAM.linesPerDisc;
    this.discUniforms = {
      ...fragmentUniforms(viewport, STREAM.periodS, STREAM.duty, DISC_THREAD),
      uCentre: { value: this.centres },
      uAxis: { value: this.axes },
      uPerp: { value: this.perps },
      uFlow: { value: this.flows },
      uTurn: { value: STATION_IDS.map((id) => STATIONS[id].turn) },
      uSwirl: { value: STREAM.swirlPerM },
      uRadius: { value: PROPELLER_RADIUS_M },
      uUpstream: { value: STREAM.upstreamM },
      uDownstream: { value: STREAM.downstreamM },
      uGround: { value: -100 },
      uGroundLift: { value: STREAM.groundLiftM },
      uMaxTime: { value: STREAM.maxTimeS },
    };
    this.wingUniforms = {
      ...fragmentUniforms(viewport, WING_STREAM.periodS, WING_STREAM.duty, WING_THREAD),
      uBend: { value: 0 },
      uAhead: { value: WING_STREAM.aheadChords },
      uBehind: { value: WING_STREAM.behindChords },
      uLead: { value: 0 },
      uVisualSpeed: { value: WING_STREAM.visualSpeedMs },
      uStrength: { value: 0 },
      uWidthPx: { value: WING_WIDTH_PX },
    };
    const geometry = (lineSet: Parameters<typeof ribbonGeometry>[0], segments: number) =>
      context.tracker.track(ribbonGeometry(lineSet, segments));
    this.disc = this.mesh(
      context,
      geometry({ line: discLines(lines) }, STREAM.segments),
      this.discUniforms,
      DISC_STREAM_VERTEX,
      viewport,
    );
    const stations = software ? WING_STREAM.stations.slice(-1) : WING_STREAM.stations;
    this.wing = this.mesh(
      context,
      geometry(wingLines(stations), WING_STREAM.segments),
      this.wingUniforms,
      WING_STREAM_VERTEX,
      viewport,
    );
    this.group.add(this.disc, this.wing, this.anchor);
  }

  restyle(palette: EffectsPalette): void {
    [this.discUniforms, this.wingUniforms].forEach((uniforms) => {
      uniforms.uColor.value.copy(palette.air);
      uniforms.uAlpha.value = palette.airAlpha;
    });
  }

  update(
    flight: FlightReading,
    discs: readonly DiscFrame[],
    groundY: number,
    deltaSeconds: number,
    playing: boolean,
  ): boolean {
    const speed = freeStreamMs(flight.knots);
    const thrust = thrustAlongAxis(flight.forces.propUp, flight.tiltEffective);
    let live = 0;
    for (let index = 0; index < DISCS && index < discs.length; index += 1) {
      const frame = discs[index];
      const rpm = frame.stopped ? 0 : frame.rpm;
      const flow = discFlow(frame.axis, speed, discThrust(frame.share, thrust), rpm, this.flow);
      this.centres[index].set(...frame.centre);
      this.axes[index].set(...frame.axis);
      this.perps[index].set(...flow.perp);
      const busy = Math.min(1, CRUISE_STREAM_SHARE + discThrust(frame.share, thrust));
      this.flows[index].set(flow.axial, flow.induced, flow.strength * busy);
      live = Math.max(live, flow.strength);
    }
    this.discUniforms.uGround.value = groundY;
    this.discUniforms.uTimeScale.value = 1 / streamTimeScale(speed);
    this.disc.visible = live > 0;
    const wingStrength = smoothstep(flight.wingShare, WING_STREAM.minWing, WING_STREAM.fullWing);
    this.wingUniforms.uStrength.value = wingStrength;
    this.wingUniforms.uBend.value = toRadians(WING_STREAM.bendDeg) * flight.wingShare;
    this.wingUniforms.uLead.value = WING_STREAM.topLead * flight.wingShare;
    this.wing.visible = wingStrength > 0;
    this.placeAnchor(discs[AIRFLOW_ANCHOR_INDEX]);
    const moving = playing && (this.disc.visible || this.wing.visible);
    if (moving) this.advance(deltaSeconds);
    return moving;
  }

  private advance(deltaSeconds: number): void {
    this.clock += deltaSeconds;
    this.discUniforms.uClock.value = this.clock;
    this.wingUniforms.uClock.value = this.clock;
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

  private mesh(
    context: PartContext,
    geometry: Mesh['geometry'],
    uniforms: Record<string, IUniform>,
    vertexShader: string,
    viewport: ViewportUniform,
  ): Mesh {
    const material = owned(
      context,
      'airflow',
      new ShaderMaterial({
        uniforms,
        vertexShader,
        fragmentShader: STREAM_FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    );
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = RENDER_ORDER.streams;
    trackViewport(mesh, viewport);
    return mesh;
  }
}
