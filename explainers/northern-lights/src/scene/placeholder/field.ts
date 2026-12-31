import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Points,
  PointsMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import type { ColorRepresentation, Line } from 'three';
import { wrapInto } from '@core/math';
import { seededRandom } from '@core/random';
import type { Steps } from '@core/scene/pacing';
import { PROBE_IDS } from '../../ids';
import type { AssemblyState, Vec2 } from '../../ids';
import {
  EARTH_KM,
  FEET,
  PROBES,
  bendTail,
  dipoleOf,
  edgeRe,
  footLines,
  placeAt,
  plasmoidLoops,
} from '../../model';
import type { FieldLine, FieldShape } from '../../model';
import { FIELD } from '../../theme';
import { fieldToStage } from '../stage';
import type { World, WorldResources } from '../worlds';
import { Anchors, lines, path, rootNamed, setPath, worldOf } from './shared';

const EDGE_TURN = 2.35;
const EDGE_STEPS = 60;
const PARTICLES = 900;
const WIND = { from: -24, long: 64, high: 22 } as const;
const WIND_LINES = [-13, -15.5, -18, -20.5] as const;
const WIND_LINE_HIGH = 14;
const ARROW = 0.7;
const RING_STEPS = 48;

const LINE_COLORS: Readonly<Record<FieldLine['end'], string>> = {
  earth: FIELD.closed,
  edge: FIELD.open,
  loop: FIELD.jet,
};

function shellPoint(noseRe: number, angle: number): Vector3 {
  const reach = edgeRe(noseRe, angle);
  return fieldToStage([reach * Math.cos(angle), reach * Math.sin(angle)]);
}

function shell(noseRe: number): Vector3[] {
  return Array.from({ length: EDGE_STEPS + 1 }, (_, step) =>
    shellPoint(noseRe, ((step / EDGE_STEPS) * 2 - 1) * EDGE_TURN),
  );
}

function windLines(south: boolean, travelRe: number): Vector3[] {
  const way = south ? -1 : 1;
  return WIND_LINES.flatMap((start) => {
    const x = start - 2.5 + wrapInto(travelRe, 2.5);
    const tip = new Vector3(x, way * 4, 0);
    return [
      new Vector3(x, -WIND_LINE_HIGH, 0),
      new Vector3(x, WIND_LINE_HIGH, 0),
      tip,
      tip.clone().add(new Vector3(ARROW, -way * ARROW * 1.6, 0)),
      tip,
      tip.clone().add(new Vector3(-ARROW, -way * ARROW * 1.6, 0)),
    ];
  });
}

class LinePool {
  private readonly pool: Line[] = [];
  private readonly add: (line: Line) => void;

  constructor(add: (line: Line) => void) {
    this.add = add;
  }

  show(shown: readonly FieldLine[], noseRe: number): void {
    shown.forEach((line, index) => {
      if (!this.pool[index]) {
        this.pool[index] = path([], FIELD.closed, 0.85);
        this.add(this.pool[index]);
      }
      const points = line.points.map((point) => fieldToStage(bendTail(point, noseRe)));
      setPath(this.pool[index], points);
      (this.pool[index].material as MeshBasicMaterial).color.set(LINE_COLORS[line.end]);
    });
    this.pool.forEach((line, index) => {
      line.visible = index < shown.length;
    });
  }
}

function ringOfLight(edge: number): Vector3[] {
  return [edge, -edge].flatMap((latitude) =>
    Array.from({ length: RING_STEPS * 2 }, (_, index) => {
      const turnDeg = (Math.ceil(index / 2) / RING_STEPS) * 360;
      const { latitude: dipole } = dipoleOf(placeAt({ latitude: Math.abs(latitude), turnDeg }));
      const height = Math.sin((dipole * Math.PI) / 180) * Math.sign(latitude);
      const flat = Math.sqrt(1 - height ** 2);
      const turn = (turnDeg * Math.PI) / 180;
      const [x, z] = [flat * Math.cos(turn), flat * Math.sin(turn)];
      const [sunward, north] = bendTail([x, height], 10);
      return fieldToStage([sunward, north], z).multiplyScalar(1.03);
    }),
  );
}

function ball(radius: number, color: ColorRepresentation): Mesh<SphereGeometry, MeshBasicMaterial> {
  return new Mesh(new SphereGeometry(radius, 16, 12), new MeshBasicMaterial({ color }));
}

export function* composeField(_resources: WorldResources, first: AssemblyState): Steps<World> {
  const root = rootNamed('field');
  const anchors = new Anchors('field', root);
  const sun = new DirectionalLight('#ffffff', 3);
  sun.position.set(-20, 4, 4);
  const earth = new Mesh(
    new SphereGeometry(1, 32, 24),
    new MeshLambertMaterial({ color: FIELD.day, emissive: FIELD.night }),
  );
  root.add(sun, new AmbientLight('#ffffff', 0.2), earth);
  PROBE_IDS.forEach((id) => {
    const [x, y, z] = PROBES[id];
    const probe = ball(0.16, FIELD.probe);
    probe.position.copy(fieldToStage([x, z], y));
    root.add(probe);
    anchors.put(id, probe.position);
  });
  yield;

  const pool = new LinePool((line) => root.add(line));
  const edge = path(shell(10), FIELD.edge, 0.7);
  const shock = path(shell(13), FIELD.shock, 0.7);
  const wind = lines([], FIELD.windLine, 0.7);
  const glow = lines(ringOfLight(first.ring.edge), '#5cf0a0');
  const snap = ball(0.45, FIELD.snap);
  const jet = ball(0.7, FIELD.jet);
  root.add(edge, shock, wind, glow, snap, jet);
  yield;

  const random = seededRandom(9);
  const starts = Array.from({ length: PARTICLES }, () => [
    random() * WIND.long,
    (random() * 2 - 1) * WIND.high,
    (random() * 2 - 1) * 6,
  ]);
  const places = new BufferAttribute(new Float32Array(PARTICLES * 3), 3);
  const cloud = new Points(
    new BufferGeometry().setAttribute('position', places),
    new PointsMaterial({ color: FIELD.windParticle, size: 1.6, sizeAttenuation: false }),
  );
  cloud.frustumCulled = false;
  root.add(cloud);

  const blow = ({ noseRe, travelKm }: AssemblyState['wind']): void => {
    starts.forEach(([start, high, aside], index) => {
      const x = WIND.from + wrapInto(start + travelKm / EARTH_KM, WIND.long);
      const angle = Math.atan2(Math.hypot(high, aside), -x);
      const reach = Math.hypot(x, high, aside);
      const out = Math.max(1, (edgeRe(noseRe, Math.min(angle, EDGE_TURN + 0.4)) * 1.03) / reach);
      places.setXYZ(index, x, high * (out > 1 ? out * 1.2 : 1), aside * out);
    });
    places.needsUpdate = true;
  };

  let drawn: FieldShape | null = null;
  const show = (state: AssemblyState): void => {
    const { tail, burst, ring, wind: flow } = state;
    const { noseRe, shockRe, south, travelKm } = flow;
    const shape: FieldShape = { ...tail, noseRe };
    const changed =
      !drawn ||
      (Object.keys(shape) as (keyof FieldShape)[]).some((key) => shape[key] !== drawn?.[key]);
    if (changed && state.lines) {
      const shown = FEET.flatMap((foot): readonly FieldLine[] => footLines(foot, shape));
      pool.show([...shown, ...plasmoidLoops(shape)], noseRe);
      setPath(edge, shell(noseRe));
      setPath(shock, shell(shockRe));
      drawn = shape;
    }
    setPath(wind, windLines(south, travelKm / EARTH_KM));
    setPath(glow, ringOfLight(ring.edge));
    (glow.material as MeshBasicMaterial).color = new Color('#5cf0a0').multiplyScalar(
      Math.min(1, 0.25 + burst.kilorayleigh * state.capture.gain * 0.5),
    );
    blow(flow);
    const squeeze = noseRe / 10.75;
    const bent = (point: Vec2) => fieldToStage(bendTail(point, noseRe));
    snap.position.copy(bent([-tail.xLineRe * squeeze, 0]));
    snap.visible = tail.cut > 0.002;
    jet.position.copy(bent([-tail.jetRe * squeeze, 0]));
    jet.visible = tail.jet > 0.05;
    anchors.put('reconnection', snap.position);
    anchors.put('jet', jet.position);
    anchors.put('plasmoid', bent([-tail.plasmoidRe * squeeze, 0]));
    anchors.put('solarWind', new Vector3(-16.5, 8, 0));
    anchors.put('imf', new Vector3(-15, south ? -9 : 9, 0));
    anchors.put('bowShock', shellPoint(shockRe, 0.8));
    anchors.put('magnetopause', shellPoint(noseRe, -1.1));
    anchors.put('magnetotail', bent([-26, 7]));
    anchors.put('earth', new Vector3(0, 1, 0));
  };
  show(first);
  yield;
  return worldOf(root, anchors, show);
}
