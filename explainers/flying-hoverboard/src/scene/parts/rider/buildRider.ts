import { Group, Mesh, Object3D } from 'three';
import type { BufferGeometry } from 'three';
import type { FigureData } from '@core/figure';
import { FigureBody } from '@core/figure/body/figureBody';
import type { PartRule } from '@core/figure/body/figureBody';
import { PartBuilder } from '@core/figure/body/partBuilder';
import { RestFrame, attachToJoint } from '@core/figure/body/restFrame';
import { runPaced, yieldToMain } from '@core/scene/pacing';
import type { Steps } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { AssemblyResources } from '../../assembly';
import { decodeRider } from './figure/decode';
import { clothFields } from './garments/cloth';
import { CHANNELS, riderFields, sharesAt } from './garments/fields';
import { ClothSmoother } from './garments/smooth';
import { Jacket, jacketPaint, jacketSteps } from './garments/jacket';
import { applyJacketPaint } from './garments/jacketShader';
import { GARMENT_COLORS, RIDER_ATTRIBUTES, applyCloth, applyGarments } from './garments/paint';
import { RIDER_FINISHES } from './finishes';
import type { RiderFinish } from './finishes';
import type { Rider } from './index';
import { Boot } from './gear/boot';
import { HelmetShape, goggleGeometries, shellGeometry } from './gear/helmet';
import { RiderFigure } from './rider';
import { stanceAt } from '../../../model/flight';
import { SIDES } from './stance/measure';
import type { StancePose } from './stance/pose';
import { RiderRig } from './stance/riderRig';

export const RIDER_PART = 'rider';
const PART_RULES: readonly PartRule[] = [[/./, RIDER_PART]];
const HEAD_JOINT = 'c_head';
const HEAD_TOP = 'c_head_null';
const REST_STANCE = stanceAt(1, [0, 0]);

type RiderBuilder = PartBuilder<typeof RIDER_PART, RiderFinish>;

function* build(data: FigureData, resources: AssemblyResources): Steps<Rider> {
  const tracker = new ResourceTracker();
  const builder: RiderBuilder = new PartBuilder(
    { materials: resources.materials, tracker },
    RIDER_FINISHES,
  );
  const figure = decodeRider(data);
  yield;
  figure.pose(figure.createParameters());
  const frame = new RestFrame(figure);
  const rig = new RiderRig(figure, frame);
  yield;
  const fields = riderFields(figure, frame);
  yield;
  const headCentre = frame.joint(HEAD_JOINT).lerp(frame.joint(HEAD_TOP), 0.5);
  const headShare = Float32Array.from(
    { length: figure.vertexCount },
    (_, v) => sharesAt(fields, v).head,
  );
  const helmet = new HelmetShape(figure, headShare, headCentre);
  yield;
  const cloth = clothFields(figure, fields);
  yield;
  const smoother = new ClothSmoother(figure, cloth.smooth);
  yield;
  const root = new Group();
  root.name = RIDER_PART;
  const body = new FigureBody({
    figure,
    toRig: rig.toBoard,
    partRules: PART_RULES,
    attributes: [
      { name: RIDER_ATTRIBUTES.distances, data: fields.garments, itemSize: CHANNELS },
      { name: RIDER_ATTRIBUTES.extents, data: fields.extents, itemSize: CHANNELS },
      { name: RIDER_ATTRIBUTES.lift, data: cloth.lift, itemSize: 1 },
    ],
    track: (item) => builder.track(item),
    materialOf: () =>
      applyGarments(
        applyCloth(builder.material(RIDER_PART, 'body')),
        builder.swatches(RIDER_PART, GARMENT_COLORS),
      ),
  });
  root.add(body.mesh);
  yield;
  const shell = yield* jacketSteps(figure, frame, fields);
  yield;
  const jacket = new Jacket(
    figure,
    shell.patch,
    shell.joints,
    jacketPaint(shell.patch, fields, shell.jacket),
  );
  root.add(
    new Mesh(
      builder.track(jacket.geometry),
      applyJacketPaint(builder.material(RIDER_PART, 'jacket')),
    ),
  );
  yield;
  const first = rig.pose(REST_STANCE);
  const meshes = {
    upper: (geometry: BufferGeometry, parent: Group) =>
      builder.mesh(geometry, RIDER_PART, 'bootUpper', parent),
    sole: (geometry: BufferGeometry, parent: Group) =>
      builder.mesh(geometry, RIDER_PART, 'bootSole', parent),
  };
  const boots = SIDES.map((side) => new Boot(rig.body.foot, first, side, meshes));
  boots.forEach((boot) => root.add(boot.group));
  yield;
  const head = new Group();
  head.name = 'head';
  const headAnchor = new Object3D();
  headAnchor.position.copy(helmet.centre);
  head.add(headAnchor);
  builder.mesh(shellGeometry(helmet), RIDER_PART, 'helmet', head);
  const goggles = goggleGeometries(helmet);
  builder.mesh(goggles.strap, RIDER_PART, 'strap', head);
  builder.mesh(goggles.frame, RIDER_PART, 'goggleFrame', head);
  builder.mesh(goggles.lens, RIDER_PART, 'lens', head);
  root.add(head);
  const followers = [
    attachToJoint(figure, frame, HEAD_JOINT, head, rig.toBoard),
    () => jacket.update(),
  ];
  const rider = new RiderFigure({
    root,
    headAnchor,
    rig,
    body,
    smoother,
    followers,
    fitters: boots.map((boot) => (pose: StancePose) => boot.fit(pose)),
    tracker,
  });
  rider.setStance(REST_STANCE);
  return rider;
}

export async function buildRider(resources: AssemblyResources): Promise<Rider> {
  const { riderData } = await import('./figure/rider.data');
  await yieldToMain();
  return runPaced(build(riderData, resources));
}
