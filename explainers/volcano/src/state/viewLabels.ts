import type { CameraView, PartId } from '../ids';

export interface LabelSet {
  readonly wide: readonly PartId[];
  readonly small: readonly PartId[];
}

export const VIEW_LABELS: Readonly<Record<CameraView, LabelSet>> = {
  depths: {
    wide: ['upperReservoir', 'mainReservoir', 'conduit', 'mantle', 'crater', 'southFountain'],
    small: ['upperReservoir', 'mainReservoir', 'conduit'],
  },
  upper: {
    wide: ['upperReservoir', 'conduit', 'lavaFill', 'uekahuna', 'groundLift', 'southFountain'],
    small: ['upperReservoir', 'conduit', 'uekahuna'],
  },
  pipe: {
    wide: ['conduit', 'firstBubbles', 'fragmentation', 'closeUp'],
    small: ['firstBubbles', 'fragmentation', 'closeUp'],
  },
  throat: {
    wide: ['southFountain', 'northFountain', 'conduit', 'fragmentation', 'eiffel'],
    small: ['southFountain', 'fragmentation'],
  },
  fountain: {
    wide: ['southFountain', 'northFountain', 'eiffel', 'cone', 'plume'],
    small: ['southFountain', 'northFountain', 'eiffel'],
  },
  vents: {
    wide: ['southVent', 'northVent', 'cone'],
    small: ['southVent', 'northVent'],
  },
  crater: {
    wide: ['crater', 'southFountain', 'northFountain', 'cone', 'plume'],
    small: ['crater', 'southFountain'],
  },
  downwindSw: {
    wide: ['landing', 'nearZone', 'plume', 'fallout', 'uekahuna', 'pahala'],
    small: ['landing', 'nearZone', 'pahala'],
  },
  downwindNe: {
    wide: ['landing', 'nearZone', 'plume', 'fallout', 'uekahuna', 'hilo'],
    small: ['landing', 'uekahuna', 'hilo'],
  },
  helens: { wide: ['helens', 'southFountain'], small: ['helens', 'southFountain'] },
  pinatubo: { wide: ['pinatubo', 'southFountain'], small: ['pinatubo', 'southFountain'] },
};
