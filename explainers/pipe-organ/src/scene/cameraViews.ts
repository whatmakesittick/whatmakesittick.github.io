import type { FramedView } from '@core/scene/cameraViews';
import type { CameraView, RegionId } from '../ids';

export const CAMERA_VIEWS: Readonly<Record<CameraView, FramedView<RegionId>>> = {
  organ: { region: 'organ', direction: [0.3, 0.18, 1], margin: 1.05 },
  wind: { region: 'wind', direction: [0.65, 0.3, 1], margin: 1.1 },
  action: { region: 'action', direction: [0.45, 0.2, 1], margin: 1.15 },
  mouth: { region: 'mouth', direction: [0, 0.05, 1], margin: 1.1 },
  bench: { region: 'bench', direction: [0, 0.08, 1], margin: 1.08 },
  chest: { region: 'chest', direction: [1, 0.18, 0.2], margin: 1.1 },
};

export const NOTE_VIEWS: ReadonlySet<CameraView> = new Set<CameraView>(['action', 'chest']);
