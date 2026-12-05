import type { RegionSpec } from '@core/scene/regions';
import type { BodyId, PartId, RegionId } from '../ids';
import { SHARE_FROM_SNOUT, bodyX } from './scale';
import type { ShareId } from './scale';

export const REST_SINK_M = 0.9;
export const WATERLINE_Y = 0;
export const SEA_FLOOR_M = 3000;

export const GROUP_LAYOUT = {
  calf: { x: 1.5, z: 5.5 },
  babysitter: { x: 3, z: 12 },
} as const;

export interface BodyAnchor {
  share: ShareId;
  y: number;
  z: number;
  views: readonly BodyId[];
}

const ALL_VIEWS: readonly BodyId[] = ['skin', 'organs', 'bones'];

export type BodyPartId = Exclude<PartId, 'calf' | 'babysitter' | 'squid'>;

export const BODY_ANCHORS: Readonly<Record<BodyPartId, BodyAnchor>> = {
  flukes: { share: 'flukes', y: 0, z: 0, views: ALL_VIEWS },
  flippers: { share: 'flippers', y: -0.55, z: -0.9, views: ALL_VIEWS },
  blowhole: { share: 'blowhole', y: 0.8, z: -0.35, views: ['skin', 'organs'] },
  lowerJaw: { share: 'lowerJaw', y: -0.7, z: 0, views: ALL_VIEWS },
  eye: { share: 'eye', y: -0.2, z: -0.72, views: ['skin', 'organs'] },
  spermacetiOrgan: { share: 'spermacetiOrgan', y: 0.4, z: 0, views: ['organs'] },
  junk: { share: 'junk', y: 0, z: 0, views: ['organs'] },
  phonicLips: { share: 'phonicLips', y: 0.38, z: 0.1, views: ['organs'] },
  airSacs: { share: 'airSacs', y: 0.35, z: 0, views: ['organs'] },
  skull: { share: 'skull', y: -0.2, z: 0, views: ['bones'] },
  lungs: { share: 'lungs', y: 0.1, z: 0, views: ['organs'] },
  ribcage: { share: 'ribcage', y: 0, z: 0.5, views: ['organs', 'bones'] },
  heart: { share: 'heart', y: -0.35, z: 0, views: ['organs'] },
  spine: { share: 'spine', y: 0.35, z: 0, views: ['bones'] },
};

export function anchorPosition(id: BodyPartId): [x: number, y: number, z: number] {
  const anchor = BODY_ANCHORS[id];
  return [bodyX(SHARE_FROM_SNOUT[anchor.share]), anchor.y, anchor.z];
}

export function partShown(id: PartId, body: BodyId): boolean {
  if (id === 'calf' || id === 'babysitter' || id === 'squid') return true;
  return BODY_ANCHORS[id].views.includes(body);
}

export const REGION_SPECS: Readonly<Record<RegionId, RegionSpec>> = {
  whale: { x: [-6.5, 6.5], y: [-1.6, 1.6], z: [-1.8, 1.8] },
  head: { x: [2, 6.5], y: [-1.5, 1.6], z: [-1.5, 1.5] },
  chest: { x: [-1, 3], y: [-1.6, 1.6], z: [-1.6, 1.6] },
  group: { x: [-6, 12], y: [-8, 4], z: [-6, 18] },
  chase: { x: [-6.5, 20], y: [-6, 6], z: [-10, 10] },
  water: { x: [-45, 45], y: [-45, 10], z: [-45, 45] },
};

export const WORLD_REGIONS: readonly RegionId[] = ['group'];

export const PHONE_FRAMING = {
  surface: 'whale, calf, babysitter and a blow in one portrait frame',
  chase: 'whale from behind, lungs and ribcage readable',
  wide: 'whale as a small shape in a big dim column of water',
  head: 'whole head, nose organs readable',
  hunt: 'whale, squid and pulses',
  below: 'whale from below, the surface and the group above',
} as const;
