import {
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  PlaneGeometry,
  Points,
  QuadraticBezierCurve3,
  RingGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp } from '@core/math';
import { UNDIMMED_GROUP } from '@core/scene/materials';
import { namedGroup } from '@core/scene/parts';
import {
  BLOCK,
  CUT_Z,
  LEVEL_URAD,
  MOMENTS,
  NEAR_ZONE_RADIUS,
  VENTS,
  blockEdgeM,
  downwindPoint,
  toMetres,
} from '../../model';
import type { AssemblyState, CameraView, Point } from '../../ids';
import { DRAWING } from '../../theme';
import { watchesTheGround } from '../cameraViews';
import { LAYERS } from '../constants';
import {
  DOT_FRAGMENT,
  DOT_VERTEX,
  DRAPED_VERTEX,
  FLAT_FRAGMENT,
  FLAT_VERTEX,
  LEVEL_FRAGMENT,
  LEVEL_VERTEX,
  RING_FRAGMENT,
} from '../shaders/markShader';
import { displayTone, named, shaded, unpicked } from './context';
import type { PartContext, SceneUnit } from './context';
import { buildPieces } from './pieces';
import { moveTo } from './riders';
import type { Riders } from './riders';

const MARK = { radius: 1.1, thick: 0.13, reach: 1.6 } as const;
const PIECE_AT = 3.8;
const EDGE_ARROW = 2.4;
const ARC = { dots: 17, high: 9, sizePx: 6 } as const;

function arrowGeometry(): BufferGeometry {
  const shaft = new CylinderGeometry(0.09, 0.09, 1.1, 12).translate(0, 0.55, 0);
  const head = new ConeGeometry(0.3, 0.62, 16).translate(0, 1.5, 0);
  const merged = mergeGeometries([shaft, head]);
  shaft.dispose();
  head.dispose();
  return merged;
}

export interface Marks extends SceneUnit {
  readonly root: Group;
}

export function buildFallout(context: PartContext, riders: Riders): Marks {
  const { tracker } = context;
  const root = namedGroup('falloutMarks');
  const see = { transparent: true, depthWrite: false } as const;
  const ringOf = (radius: number, thick: number, reach: number, tone: string, dashes: number) => {
    const mesh = unpicked(
      new Mesh(
        tracker.track(
          new RingGeometry(radius - reach, radius + reach, 160, 2).rotateX(-Math.PI / 2),
        ),
        shaded(
          context,
          UNDIMMED_GROUP,
          {
            uTone: { value: displayTone(tone) },
            uShare: { value: 0.85 },
            uRadius: { value: radius },
            uThick: { value: thick },
            uDashes: { value: dashes },
            uOver: { value: 0.08 },
          },
          { ...see, vertexShader: DRAPED_VERTEX, fragmentShader: RING_FRAGMENT },
        ),
      ),
    );
    mesh.renderOrder = LAYERS.marks;
    root.add(mesh);
    return mesh;
  };
  const flat = (geometry: BufferGeometry, tone: string): Mesh => {
    const mesh = unpicked(
      new Mesh(
        tracker.track(geometry),
        shaded(
          context,
          UNDIMMED_GROUP,
          { uTone: { value: displayTone(tone) }, uShare: { value: 1 } },
          { vertexShader: FLAT_VERTEX, fragmentShader: FLAT_FRAGMENT },
        ),
      ),
    );
    root.add(mesh);
    return mesh;
  };
  ringOf(NEAR_ZONE_RADIUS, 0.07, 0.6, DRAWING.line, 120);
  const landing = new Group();
  const mark = ringOf(MARK.radius, MARK.thick, MARK.radius * 0.9, DRAWING.mark, 0);
  landing.add(mark);
  root.add(landing);
  const piece = buildPieces(context);
  const arrow = flat(
    arrowGeometry()
      .rotateZ(-Math.PI / 2)
      .scale(EDGE_ARROW, EDGE_ARROW, EDGE_ARROW),
    DRAWING.mark,
  );
  const arcPlaces = new BufferAttribute(new Float32Array(ARC.dots * 3), 3);
  const arc = unpicked(
    new Points(
      tracker.track(new BufferGeometry().setAttribute('position', arcPlaces)),
      shaded(
        context,
        UNDIMMED_GROUP,
        {
          uTone: { value: displayTone(DRAWING.line) },
          uShare: { value: 0.8 },
          uSize: { value: ARC.sizePx },
        },
        { ...see, vertexShader: DOT_VERTEX, fragmentShader: DOT_FRAGMENT },
      ),
    ),
  );
  arc.renderOrder = LAYERS.marks;
  root.add(arc);
  const near = riders.stand(named(context, 'nearZone', root));
  const lands = riders.stand(new Group());
  root.add(lands);
  named(context, 'landing', lands, [0, 0.3, 0]);
  const edge = riders.stand(new Group(), 1);
  root.add(edge);
  const outward = { trade: 'pahala', southwest: 'hilo' } as const;
  const signs = {
    trade: named(context, outward.trade, edge),
    southwest: named(context, outward.southwest, edge),
  };
  edge.add(arrow);
  const falls = riders.stand(new Group(), PIECE_AT);
  falls.add(piece.root);
  root.add(falls);
  const drawArc = (to: Vector3) => {
    const from = new Vector3(VENTS.south[0], ARC.high, VENTS.south[2]);
    const over = new Vector3()
      .addVectors(from, to)
      .multiplyScalar(0.5)
      .setY(ARC.high * 1.5);
    new QuadraticBezierCurve3(from, over, to)
      .getPoints(ARC.dots - 1)
      .forEach(({ x, y, z }, index) => arcPlaces.setXYZ(index, x, y, z));
    arcPlaces.needsUpdate = true;
  };
  return {
    root,
    setState({ piece: falling, wind }: AssemblyState) {
      root.visible = falling !== null;
      if (!falling) return;
      const { onBlock, landsM, kind } = falling;
      lands.visible = onBlock;
      landing.visible = onBlock;
      edge.visible = !onBlock;
      signs.trade.visible = wind === 'trade';
      signs.southwest.visible = wind === 'southwest';
      const at = downwindPoint(wind, onBlock ? landsM : blockEdgeM(wind));
      moveTo(landing, at);
      moveTo(lands, at);
      moveTo(falls, at);
      moveTo(edge, at);
      moveTo(near, downwindPoint(wind, toMetres(NEAR_ZONE_RADIUS)));
      edge.rotation.y = -Math.atan2(at[2], at[0]);
      piece.show(kind);
      drawArc(new Vector3(at[0], PIECE_AT, at[2]));
    },
  };
}

const LEVEL_VIEWS: readonly CameraView[] = ['depths', 'upper'];
const LEVEL = { reach: 0.5, thick: 0.045, dash: 1.1, steps: 220, before: 0.03, fill: 0.5 } as const;

function buildLevel(context: PartContext): Mesh {
  const wide = BLOCK.east - BLOCK.west;
  const strip = new PlaneGeometry(wide, LEVEL.reach * 2, LEVEL.steps, 1);
  strip.translate((BLOCK.east + BLOCK.west) / 2, 0, CUT_Z + LEVEL.before);
  const mesh = unpicked(
    new Mesh(
      context.tracker.track(strip),
      shaded(
        context,
        UNDIMMED_GROUP,
        {
          uTone: { value: displayTone(DRAWING.line) },
          uShare: { value: 0.75 },
          uFill: { value: LEVEL.fill },
          uThick: { value: LEVEL.thick },
          uDash: { value: LEVEL.dash },
        },
        {
          transparent: true,
          depthWrite: false,
          depthTest: false,
          vertexShader: LEVEL_VERTEX,
          fragmentShader: LEVEL_FRAGMENT,
        },
      ),
    ),
  );
  mesh.name = 'oldLevel';
  mesh.renderOrder = LAYERS.marks;
  return mesh;
}

const GROWS = { from: 0.35, to: 1.7 } as const;
const AT_THE_CUT: Point = [5.4, 0, -0.9];
const ARROWS_AT = [
  [2, 7.2],
  [15, -13.6],
  [28.2, -1],
] as const;

export function buildSwelling(context: PartContext, riders: Riders): Marks {
  const { tracker } = context;
  const root = namedGroup('swelling');
  const geometry = tracker.track(arrowGeometry());
  const material = shaded(
    context,
    UNDIMMED_GROUP,
    { uTone: { value: displayTone(DRAWING.arrow) }, uShare: { value: 1 } },
    { vertexShader: FLAT_VERTEX, fragmentShader: FLAT_FRAGMENT },
  );
  const places = ARROWS_AT.map(([x, z]): Point => [x, 0, z]);
  const arrows = places.map((place) => {
    const post = riders.stand(new Group(), 0.1);
    moveTo(post, place);
    const arrow = unpicked(new Mesh(geometry, material));
    post.add(arrow);
    root.add(post);
    return arrow;
  });
  const [nearest, across] = arrows;
  const label = named(context, 'groundLift', across, [0, 1, 0]);
  const level = buildLevel(context);
  root.add(level);
  return {
    root,
    setState({ show, phase, minutes, tilt, look, view }: AssemblyState) {
      root.visible = show.ground;
      (watchesTheGround({ view, phase }) ? nearest : across).add(label);
      level.visible = look === 'cut' && LEVEL_VIEWS.includes(view);
      const rests = phase === 'overflow';
      const sinks = phase === 'fountain' || (phase === 'stop' && minutes < MOMENTS.out);
      if (nearest.parent) moveTo(nearest.parent, look === 'cut' ? AT_THE_CUT : places[0]);
      arrows.forEach((arrow) => {
        arrow.rotation.x = sinks ? Math.PI : 0;
        arrow.scale.y = sinks ? 1 : lerp(GROWS.from, GROWS.to, clamp(tilt / LEVEL_URAD, 0, 1));
        arrow.position.y = sinks ? 1.9 : 0;
        arrow.visible = !rests && (look === 'whole' || view === 'upper' || arrow !== nearest);
      });
      label.visible = nearest.visible;
    },
  };
}
