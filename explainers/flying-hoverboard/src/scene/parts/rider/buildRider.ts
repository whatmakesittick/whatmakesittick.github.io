import { Group, Mesh, Object3D } from 'three';
import type { BufferGeometry } from 'three';
import type { FigureData } from '@core/figure';
import { PartBuilder } from '@core/figure/body/partBuilder';
import { RestFrame, attachToJoint } from '@core/figure/body/restFrame';
import { runPaced, yieldToMain } from '@core/scene/pacing';
import type { Steps } from '@core/scene/pacing';
import { ResourceTracker } from '@core/scene/resources';
import type { AssemblyResources } from '../../assembly';
import { decodeRider } from './figure/decode';
import { limbBlockers } from './garments/blockers';
import { riderFields, sharesAt } from './garments/fields';
import { jacketMesh, jacketSteps } from './garments/jacket';
import { applyJacketPaint } from './garments/jacketShader';
import { linerSteps } from './garments/liner';
import { trouserMesh, trouserSteps } from './garments/trousers';
import { RIDER_FINISHES } from './finishes';
import type { RiderFinish } from './finishes';
import type { Rider } from './index';
import { Boot } from './gear/boot';
import { gloveSteps } from './gear/glove';
import { HelmetShape, helmetGeometries } from './gear/helmet';
import { applyMirror } from './gear/lens';
import { RiderFigure } from './rider';
import { flightAt } from '../../../model/flight';
import { PREFIX, SIDES } from './stance/measure';
import type { StancePose } from './stance/pose';
import { RiderRig } from './stance/riderRig';

export const RIDER_PART = 'rider';
const HEAD_JOINT = 'c_head';
const HEAD_TOP = 'c_head_null';
const REST_STANCE = flightAt(0, 75, 'all').stance;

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
  const root = new Group();
  root.name = RIDER_PART;
  const moving: Mesh[] = [];
  const liner = yield* linerSteps(figure, fields);
  moving.push(builder.mesh(liner.geometry, RIDER_PART, 'body', root));
  yield;
  const shell = yield* jacketSteps(figure, frame, fields);
  yield;
  const jacket = jacketMesh(figure, shell, fields);
  const jacketCloth = applyJacketPaint(builder.material(RIDER_PART, 'jacket'));
  moving.push(new Mesh(builder.track(jacket.geometry), jacketCloth));
  yield;
  const trousers = trouserMesh(figure, yield* trouserSteps(figure, fields), fields);
  moving.push(builder.mesh(trousers.geometry, RIDER_PART, 'trousers', root));
  yield;
  const gloves = yield* gloveSteps(figure, fields);
  moving.push(builder.mesh(gloves.cuffs.geometry, RIDER_PART, 'gloves', root));
  const hands = SIDES.map((side) => {
    const hand = new Group();
    builder.mesh(gloves.hands[side], RIDER_PART, 'gloves', hand);
    root.add(hand);
    return attachToJoint(figure, frame, `${PREFIX[side]}_wrist`, hand);
  });
  yield;
  const first = rig.pose(REST_STANCE);
  const meshes = {
    upper: (geometry: BufferGeometry, parent: Group) => {
      const upper = builder.mesh(geometry, RIDER_PART, 'bootUpper', parent);
      moving.push(upper);
      return upper;
    },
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
  const gear = helmetGeometries(helmet);
  builder.mesh(gear.helmet, RIDER_PART, 'helmet', head);
  builder.mesh(gear.strap, RIDER_PART, 'strap', head);
  builder.mesh(gear.trim, RIDER_PART, 'goggleFrame', head);
  head.add(new Mesh(builder.track(gear.lens), applyMirror(builder.material(RIDER_PART, 'lens'))));
  root.add(head);
  root.add(...moving.filter((mesh) => !mesh.parent));
  moving.forEach((mesh) => {
    mesh.frustumCulled = false;
  });
  const unseen = builder.material(RIDER_PART, 'blocker');
  unseen.colorWrite = false;
  unseen.depthWrite = false;
  const blockers = limbBlockers(frame).map(({ joint, geometry }) => {
    const blocker = builder.mesh(geometry, RIDER_PART, 'blocker', root);
    return attachToJoint(figure, frame, joint, blocker);
  });
  const followers = [
    ...blockers,
    attachToJoint(figure, frame, HEAD_JOINT, head),
    () => liner.update(),
    () => jacket.update(),
    () => trousers.update(),
    () => gloves.cuffs.update(),
    ...hands,
  ];
  const rider = new RiderFigure({
    root,
    headAnchor,
    rig,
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
