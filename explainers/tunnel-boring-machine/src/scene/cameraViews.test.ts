import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { framingSlopes, lensSlope } from '@core/scene/lens';
import type { FramingSlopes } from '@core/scene/lens';
import { CAMERA_VIEW_IDS } from '../ids';
import type { CameraView } from '../ids';
import {
  BACKUP,
  CUT_RADIUS_M,
  MOMENTS,
  PHASE_RANGES,
  PORTAL,
  SHAFT,
  SHAFT_GROUND_Y,
  SHIELD,
  TAIL_SEAL,
  runAt,
} from '../model';
import { PRESETS } from '../state';
import {
  VIEW_LOOKS,
  cameraViews,
  canTween,
  frameOf,
  isShaft,
  lookPose,
  shaftAnchorZ,
  shaftPose,
  shownView,
} from './cameraViews';
import type { ShaftView } from './cameraViews';
import { clampViewCamera, farWallZ } from './clamp';
import { SHAFT_SHOWN_M } from './parts/shaft';
import { tailPose } from './tailFraming';

const FOV_SLOPE = lensSlope(40);
const GAUGE_PX = 290;
const DOCK_PX = 145;
const STAGES = {
  wide: { width: 1113, height: 1080, safe: { top: 0, right: GAUGE_PX, bottom: DOCK_PX, left: 0 } },
  desktop: { width: 834, height: 900, safe: { top: 0, right: GAUGE_PX, bottom: DOCK_PX, left: 0 } },
  short: { width: 834, height: 700, safe: { top: 0, right: GAUGE_PX, bottom: DOCK_PX, left: 0 } },
  small: { width: 741, height: 720, safe: { top: 0, right: GAUGE_PX, bottom: 185, left: 0 } },
  phone: { width: 390, height: 421, safe: { top: 0, right: 10, bottom: 95, left: 0 } },
} as const;
const SHAFT_VIEWS: readonly ShaftView[] = ['shaftLow', 'shaftTop'];
const MACHINE_VIEWS = CAMERA_VIEW_IDS.filter((view) => !isShaft(view));
const FIXED_VIEWS = MACHINE_VIEWS.filter((view) => view !== 'tailCut');
const ARRIVAL_START = PRESETS.breakthrough.startAt ?? MOMENTS.firstDust;
const FOLLOW_STEP = 1;
const RIM_POINTS = 24;
const CAMERA_ABOVE_FLOOR = { min: 0.75, max: 2.5 };
const PORTAL_SHOWN = 0.75;
const SOIL = 'sand';
const CROWN_Y = 7.5;
const GROUT_SHOWN_M = 0.3;
const RING_INNER_Y = 6.75;
const TAIL_BAND = { inside: 0.03, lowest: 0.15 } as const;
const CLIMB_PHASES = [72, 84, 90, 96];
const SHARE = 0.3;

function startOf(view: CameraView): number {
  const preset = Object.values(PRESETS).find((candidate) => candidate.camera === view);
  return preset?.startAt ?? ARRIVAL_START;
}

function contextAt(phase: number) {
  return frameOf(runAt(phase, SOIL, SHARE));
}

function rim(radius: number, z: number): Vector3[] {
  return Array.from({ length: RIM_POINTS }, (_, index) => {
    const angle = (2 * Math.PI * index) / RIM_POINTS;
    return new Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, z);
  });
}

function viewPose(view: CameraView, slopes: FramingSlopes) {
  const context = contextAt(startOf(view));
  if (isShaft(view)) return shaftPose(view, context, slopes);
  return view === 'tailCut' ? tailPose(slopes) : lookPose(VIEW_LOOKS[view], context, slopes);
}

function heldCamera(view: ShaftView, slopes: FramingSlopes): { offset: Vector3; target: Vector3 } {
  const pose = shaftPose(view, contextAt(ARRIVAL_START), slopes);
  const offset = pose.position.clone().sub(pose.target);
  offset.setLength(Math.min(offset.length(), VIEW_LOOKS[view].distance.max));
  return { offset, target: pose.target };
}

function heldPosition(view: ShaftView, slopes: FramingSlopes): Vector3 {
  const { offset, target } = heldCamera(view, slopes);
  return target.clone().add(offset);
}

function cameraAt(target: Vector3, offset: Vector3): PerspectiveCamera {
  const camera = new PerspectiveCamera();
  camera.position.copy(target).add(offset);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return camera;
}

function inPicture(camera: PerspectiveCamera, slopes: FramingSlopes, point: Vector3): boolean {
  const seen = point.clone().applyMatrix4(camera.matrixWorldInverse);
  return (
    seen.z < 0 &&
    Math.abs(seen.x / seen.z) < slopes.horizontal &&
    Math.abs(seen.y / seen.z) < slopes.vertical
  );
}

describe('tunnel boring machine camera views', () => {
  Object.entries(STAGES).forEach(([name, stage]) => {
    const slopes = framingSlopes(stage, FOV_SLOPE);

    it(`frames every machine view inside its zoom limits on the ${name} stage`, () => {
      MACHINE_VIEWS.forEach((view) => {
        const pose = viewPose(view, slopes);
        const distance = pose.position.distanceTo(pose.target);
        expect(distance, view).toBeGreaterThan(VIEW_LOOKS[view].distance.min);
        expect(distance, view).toBeLessThan(VIEW_LOOKS[view].distance.max);
      });
    });

    it(`places every framed camera where the clamp leaves it on the ${name} stage`, () => {
      CAMERA_VIEW_IDS.forEach((view) => {
        const { position } = viewPose(view, slopes);
        const point = [position.x, position.y, position.z] as const;
        const { distance } = contextAt(startOf(view));
        expect(clampViewCamera(view, point, distance), view).toEqual(point);
      });
    });

    it(`shows the brush rows and the grout going in from the tail close-up on the ${name} stage`, () => {
      const pose = tailPose(slopes);
      const camera = cameraAt(pose.target, pose.position.clone().sub(pose.target));
      const tailEnd = SHIELD.sections.tail[1];
      const points = [TAIL_SEAL.z[0], TAIL_SEAL.z[1], tailEnd - GROUT_SHOWN_M];
      points.forEach((z) =>
        expect(inPicture(camera, slopes, new Vector3(0, CROWN_Y, z)), `z ${z}`).toBe(true),
      );
      const middle = (TAIL_SEAL.z[0] + tailEnd) / 2;
      const ringFloor = new Vector3(0, RING_INNER_Y, middle).applyMatrix4(
        camera.matrixWorldInverse,
      );
      const height = ringFloor.y / -ringFloor.z / slopes.vertical;
      expect(height).toBeGreaterThan(-1 + 2 * TAIL_BAND.inside);
      expect(height).toBeLessThan(-1 + 2 * TAIL_BAND.lowest);
    });

    it(`keeps the head and the last gantry in the long section on the ${name} stage`, () => {
      CLIMB_PHASES.forEach((phase) => {
        const pose = lookPose(VIEW_LOOKS.longSection, contextAt(phase), slopes);
        const camera = cameraAt(pose.target, pose.position.clone().sub(pose.target));
        [0, BACKUP.end].forEach((z) =>
          expect(inPicture(camera, slopes, new Vector3(0, 0, z)), `${phase} z ${z}`).toBe(true),
        );
      });
    });

    it(`keeps the portal and the emerging head in the shaft views on the ${name} stage`, () => {
      SHAFT_VIEWS.forEach((view) => {
        const { offset, target } = heldCamera(view, slopes);
        const startAnchor = shaftAnchorZ(contextAt(ARRIVAL_START).distance);
        for (let phase = ARRIVAL_START; phase <= PHASE_RANGES.intoShaft[1]; phase += FOLLOW_STEP) {
          const { distance } = contextAt(phase);
          const followed = target.clone().setZ(target.z + shaftAnchorZ(distance) - startAnchor);
          const camera = cameraAt(followed, offset);
          const seen = (point: Vector3) => inPicture(camera, slopes, point);
          const head = rim(CUT_RADIUS_M, 0);
          const portal = rim(PORTAL.diameter / 2 + PORTAL.flangeWidth, distance);
          expect(head.every(seen), `${view} head at ${phase}`).toBe(true);
          const portalShare = portal.filter(seen).length / portal.length;
          expect(portalShare, `${view} portal at ${phase}`).toBeGreaterThanOrEqual(PORTAL_SHOWN);
        }
      });
    });
  });

  it('puts the low shaft camera just above the floor behind the far wall', () => {
    Object.values(STAGES).forEach((stage) => {
      const context = contextAt(ARRIVAL_START);
      const position = heldPosition('shaftLow', framingSlopes(stage, FOV_SLOPE));
      expect(position.y - SHAFT.floorY).toBeGreaterThan(CAMERA_ABOVE_FLOOR.min);
      expect(position.y - SHAFT.floorY).toBeLessThan(CAMERA_ABOVE_FLOOR.max);
      expect(position.z).toBeGreaterThan(farWallZ(context.distance) + SHAFT.wallThickness);
    });
  });

  it('puts the top shaft camera above the ground beyond the far wall', () => {
    Object.values(STAGES).forEach((stage) => {
      const context = contextAt(ARRIVAL_START);
      const position = heldPosition('shaftTop', framingSlopes(stage, FOV_SLOPE));
      expect(position.y).toBeGreaterThan(SHAFT_GROUND_Y);
      expect(position.z).toBeGreaterThan(farWallZ(context.distance));
    });
  });

  it('follows the portal until the head is through, then backs off at half its pace', () => {
    expect(shaftAnchorZ(contextAt(ARRIVAL_START).distance)).toBe(contextAt(ARRIVAL_START).distance);
    expect(shaftAnchorZ(0)).toBe(0);
    expect(shaftAnchorZ(-SHAFT.length)).toBeCloseTo(-SHAFT.length / 2, 9);
  });

  it('shows the side of the machine while the shaft is still too far to see', () => {
    const far = SHAFT_SHOWN_M + 1;
    (['shaftLow', 'shaftTop', 'behindHead'] as const).forEach((view) => {
      expect(shownView(view, far), view).toBe('sectionSide');
      expect(shownView(view, SHAFT_SHOWN_M), view).toBe(view);
    });
    expect(shownView('tailCut', far)).toBe('tailCut');
  });

  it('tweens only between two machine views or two shaft views', () => {
    expect(canTween('jacksClose', 'ringBuild')).toBe(true);
    expect(canTween('shaftLow', 'shaftTop')).toBe(true);
    expect(canTween('shaftLow', 'behindHead')).toBe(false);
    expect(canTween('tailCut', 'shaftLow')).toBe(false);
    expect(canTween(null, 'faceFront')).toBe(false);
  });

  it('makes framed views of the machine and followed custom views of the shaft', () => {
    const views = cameraViews(() => null);
    FIXED_VIEWS.forEach((view) => {
      expect(views[view], view).toMatchObject({ region: VIEW_LOOKS[view].region });
      expect(views[view].follow, view).toBeUndefined();
    });
    expect(views.tailCut).toMatchObject({ pose: tailPose, distance: VIEW_LOOKS.tailCut.distance });
    expect(views.tailCut.follow).toBeUndefined();
    SHAFT_VIEWS.forEach((view) => {
      expect(views[view].follow, view).toBe('position');
      expect(views[view].distance, view).toEqual(VIEW_LOOKS[view].distance);
    });
  });
});
