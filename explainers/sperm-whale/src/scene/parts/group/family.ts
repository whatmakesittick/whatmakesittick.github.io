import { Group, Object3D } from 'three';
import type { BlowReading } from '../../../ids';
import { GROUP_LAYOUT, REST_SINK_M, anchorPosition } from '../../../model/layout';
import { BODY_LENGTH_M, HEAD_HEIGHT_M, bodyX } from '../../../model/scale';
import { BABYSITTER_REST, CALF_REST, GROUP_BLOWS, GROUP_HIDDEN_BELOW_M } from '../../constants';
import type { RestingMember } from '../../constants';
import { EULER_ORDER } from '../../pose';
import { Blow } from '../blow/blow';
import type { PartContext } from '../context';
import type { WhaleBody } from '../contracts';
import { groupBlowAt, restingPose } from './choreography';
import type { GroupBlowSchedule } from './choreography';

export type MemberId = 'calf' | 'babysitter';

interface MemberLook {
  readonly rest: RestingMember;
  readonly blow: GroupBlowSchedule & { readonly scale: number };
}

const MEMBERS: Readonly<Record<MemberId, MemberLook>> = {
  calf: { rest: CALF_REST, blow: GROUP_BLOWS.calf },
  babysitter: { rest: BABYSITTER_REST, blow: GROUP_BLOWS.babysitter },
};

const MEMBER_IDS = Object.keys(MEMBERS) as MemberId[];
const BLOW_PARTICLES = 420;
const LABEL_SHARE = 0.35;

export interface FamilyState {
  readonly units: number;
  readonly seconds: number;
  readonly depthM: number;
  readonly group: { readonly x: number; readonly z: number };
}

class Member {
  readonly carrier = new Group();
  readonly anchor = new Object3D();
  readonly blow: Blow;
  private readonly body: WhaleBody;
  private readonly look: MemberLook;
  private readonly size: number;
  private readonly layout: { readonly x: number; readonly z: number };

  constructor(context: PartContext, id: MemberId, body: WhaleBody) {
    this.body = body;
    this.look = MEMBERS[id];
    this.layout = GROUP_LAYOUT[id];
    this.size = body.lengthM / BODY_LENGTH_M;
    this.carrier.name = id;
    this.carrier.rotation.order = EULER_ORDER;
    this.carrier.add(body.root);
    this.anchor.name = `label-${id}`;
    this.anchor.position.set(bodyX(LABEL_SHARE, body.lengthM), (HEAD_HEIGHT_M / 2) * this.size, 0);
    this.carrier.add(this.anchor);
    this.blow = new Blow(context, `${id}-blow`, BLOW_PARTICLES, this.look.blow.scale);
    const [x, y, z] = anchorPosition('blowhole');
    this.blow.root.position.set(x * this.size, y * this.size, z * this.size);
    this.carrier.add(this.blow.root);
  }

  show(state: FamilyState, lifeSeconds: number): void {
    const pose = restingPose(this.look.rest, lifeSeconds, state.seconds);
    this.carrier.position.set(this.layout.x, this.look.rest.floatM + pose.heaveM, this.layout.z);
    this.carrier.rotation.set(pose.rollRad, -pose.yawRad, pose.pitchRad, EULER_ORDER);
    this.body.setBodyPose(pose.body);
    this.showBlow(groupBlowAt(state.units, this.look.blow));
  }

  private showBlow(reading: BlowReading | null): void {
    const blowY = this.carrier.position.y - REST_SINK_M + this.blow.root.position.y;
    this.blow.show(reading, -blowY);
  }
}

export class Family {
  readonly root = new Group();
  private readonly members: Readonly<Record<MemberId, Member>>;

  constructor(context: PartContext, bodies: Readonly<Record<MemberId, WhaleBody>>) {
    this.root.name = 'family';
    this.members = {
      calf: new Member(context, 'calf', bodies.calf),
      babysitter: new Member(context, 'babysitter', bodies.babysitter),
    };
    MEMBER_IDS.forEach((id) => this.root.add(this.members[id].carrier));
  }

  anchor(id: MemberId): Object3D {
    return this.members[id].anchor;
  }

  show(state: FamilyState, lifeSeconds: number): void {
    this.root.position.set(state.group.x, -REST_SINK_M, state.group.z);
    this.root.visible = state.depthM < GROUP_HIDDEN_BELOW_M;
    if (!this.root.visible) return;
    MEMBER_IDS.forEach((id) => this.members[id].show(state, lifeSeconds));
  }
}
