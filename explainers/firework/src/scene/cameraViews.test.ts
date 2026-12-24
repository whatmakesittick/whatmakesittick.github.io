import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { toRadians } from '@core/math';
import { regionFromSpec } from '@core/scene/regions';
import type { FramingSlopes } from '@core/scene/lens';
import { AREA_SHAPE_IDS, CAMERA_VIEW_IDS, PACKING_IDS } from '../ids';
import type { AreaShape, CameraView, Point } from '../ids';
import { finaleShells } from '../model/finale';
import { FUSE, climbSpeedAt, heightAt } from '../model/flight';
import { JETTY, SHELL, SHELL_ON_STAND, pairPlace, starPlace } from '../model/geometry';
import { starList } from '../model/packing';
import { finaleRegion, regionSpec } from '../model/regions';
import { areaShape } from '../model/shots';
import { starPosition } from '../model/starMotion';
import { MAX_POLAR_ANGLE, cameraViews, finaleShare, polarLimit, viewPose } from './cameraViews';

const FOV = 45;
const SLOPE = Math.tan((FOV * Math.PI) / 360);
const SLOPES: Readonly<Record<AreaShape, FramingSlopes>> = {
  tall: { vertical: SLOPE * 0.78, horizontal: SLOPE * 0.61 },
  wide: { vertical: SLOPE * 0.74, horizontal: SLOPE * 0.92 },
};
const EDGE = 1.02;
const GAUGE_SLACK = 12;
const AGES = [0.5, 1, 1.8, 2.4];
const FUSES = [FUSE.min, 3, 4, FUSE.default, 7, FUSE.max];

function framed(view: CameraView, shape: AreaShape, fuse: number, shell: Point = SHELL_ON_STAND) {
  const burstHeight = heightAt(fuse);
  const slopes = SLOPES[shape];
  const pose = viewPose(
    view,
    (id) => regionFromSpec(regionSpec(id, { shell, burstHeight, shape })),
    slopes,
  );
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 7000);
  camera.position.copy(pose.position);
  camera.lookAt(pose.target);
  camera.updateMatrixWorld();
  const fits = ([x, y, z]: Point) => {
    const local = camera.worldToLocal(new Vector3(x, y, z));
    const across = local.x / -local.z / slopes.horizontal;
    const up = local.y / -local.z / slopes.vertical;
    return local.z < 0 && Math.abs(across) <= EDGE && Math.abs(up) <= EDGE;
  };
  return { ...pose, fits };
}

function burstPlaces(fuse: number, air: 'on' | 'off' = 'on'): Point[] {
  const height = heightAt(fuse);
  return AGES.flatMap((age) =>
    starList('ball')
      .map((star) => starPosition(star, age, { shellSpeed: 0, air }))
      .map(([x, y, z]): Point => [x, y + height, z]),
  );
}

function ring([x, y, z]: Point, radius: number): Point[] {
  return [
    [x - radius, y, z],
    [x + radius, y, z],
    [x, y - radius, z],
    [x, y + radius, z],
  ];
}

describe.each(AREA_SHAPE_IDS)('firework camera views in a %s area', (shape) => {
  it('matches the shape the model names', () => {
    expect(areaShape(SLOPES[shape])).toBe(shape);
  });

  it('shows the whole shell on its stand and beside the climb', () => {
    const { fits } = framed('bench', shape, FUSE.default);
    ring(SHELL_ON_STAND, SHELL.radius).forEach((point) => expect(fits(point)).toBe(true));
    const inTheAir: Point = [0, 120, 0];
    const ride = framed('ride', shape, FUSE.default, inTheAir);
    ring(inTheAir, SHELL.radius / 1000).forEach((point) => expect(ride.fits(point)).toBe(true));
  });

  it.each(['sky', 'pair', 'starPair'] as const)('keeps the whole burst in %s', (view) => {
    const { fits, position } = framed(view, shape, FUSE.default);
    expect(position.y).toBeGreaterThan(0);
    expect(burstPlaces(FUSE.default).filter((point) => !fits(point))).toEqual([]);
  });

  it('sees the flat heart as a line from the side', () => {
    const { position } = framed('pair', shape, FUSE.default);
    expect(Math.abs(position.x / position.z)).toBeLessThan(Math.tan(toRadians(2)));
  });

  it('looks up at the burst of every fuse from above the water', () => {
    FUSES.forEach((fuse) => expect(framed('sky', shape, fuse).position.y).toBeGreaterThan(0));
  });

  it('keeps the shell and the star beside their burst', () => {
    const height = heightAt(FUSE.default);
    const beside = ([x, y, z]: Point): Point => [x, y + height, z];
    const pair = framed('pair', shape, FUSE.default);
    const star = framed('starPair', shape, FUSE.default);
    ring(beside(pairPlace(shape)), SHELL.radius).forEach((point) =>
      expect(pair.fits(point)).toBe(true),
    );
    ring(beside(starPlace(shape)), 39).forEach((point) => expect(star.fits(point)).toBe(true));
  });

  it('sees the raft and the burst of every fuse from the shore', () => {
    FUSES.forEach((fuse) => {
      const { fits, position } = framed('shore', shape, fuse);
      expect(position.y).toBe(JETTY.eyeHeight);
      expect(fits([0, 0, 0])).toBe(true);
      starList('double').forEach((star) => {
        const [x, y, z] = starPosition(star, 1, { shellSpeed: climbSpeedAt(fuse), air: 'on' });
        expect(fits([x, y + heightAt(fuse), z])).toBe(true);
      });
    });
  });

  it('holds the wide ball of a burst without air', () => {
    const { fits } = framed('skyWide', shape, FUSE.default);
    const above = burstPlaces(FUSE.default, 'off').filter(([, y]) => y > 0);
    const seen = above.filter(fits);
    expect(seen.length / above.length).toBeGreaterThan(0.95);
  });
});

describe('the camera of the finale', () => {
  const STAGES = {
    desktop: { width: 834, height: 900, right: 210, bottom: 175, gaugeEndsAt: 268 },
    laptop: { width: 740, height: 720, right: 210, bottom: 215, gaugeEndsAt: 268 },
    phone: { width: 390, height: 420, right: 0, bottom: 95, gaugeEndsAt: 0 },
  } as const;

  it.each(Object.entries(STAGES))('holds every star of every shell on a %s', (_name, stage) => {
    const free = { width: stage.width - stage.right, height: stage.height - stage.bottom };
    const slopes = {
      vertical: (SLOPE * free.height) / stage.height,
      horizontal: (SLOPE * free.width) / stage.height,
    };
    const { width, height, right, bottom } = stage;
    const region = finaleRegion(
      finaleShare({ width, height, safe: { top: 0, right, bottom, left: 0 } }),
    );
    const pose = viewPose('finale', () => regionFromSpec(region), slopes);
    const camera = new PerspectiveCamera(FOV, 1, 0.1, 7000);
    camera.position.copy(pose.position);
    camera.lookAt(pose.target);
    camera.updateMatrixWorld();
    const scale = stage.height / (2 * SLOPE);
    PACKING_IDS.forEach((last) =>
      finaleShells(last).forEach(({ packing, x, z, height, climb, turn }) =>
        starList(packing).forEach((star) => {
          const [left, up, near] = starPosition(star, star.burn, { shellSpeed: climb, air: 'on' });
          const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
          const seen = camera.worldToLocal(
            new Vector3(x + left * cos + near * sin, height + up, z + near * cos - left * sin),
          );
          const across = free.width / 2 + (seen.x / -seen.z) * scale;
          const down = free.height / 2 - (seen.y / -seen.z) * scale;
          expect(across).toBeGreaterThan(0);
          expect(across).toBeLessThan(stage.width);
          expect(down).toBeLessThan(free.height);
          expect(down).toBeGreaterThan(across > free.width ? stage.gaugeEndsAt - GAUGE_SLACK : 0);
        }),
      ),
    );
  });
});

describe('firework camera limits', () => {
  const views = cameraViews(() => regionFromSpec({ x: [-1, 1], y: [-1, 1], z: [0, 0] }));

  it('follows the shell only in the tube and beside it', () => {
    const following = CAMERA_VIEW_IDS.filter((view) => views[view].follow === 'position');
    expect(following).toEqual(['tube', 'ride']);
  });

  it('opens every view inside its own zoom limits', () => {
    AREA_SHAPE_IDS.forEach((shape) =>
      CAMERA_VIEW_IDS.forEach((view) => {
        const { position, target } = framed(view, shape, FUSE.default);
        const { min = 0, max = Infinity } = views[view].distance ?? {};
        const distance = position.distanceTo(target);
        expect(distance).toBeGreaterThan(min);
        expect(distance).toBeLessThan(max);
      }),
    );
  });

  it('lets every opening pose pass the limit that keeps the eye above the water', () => {
    AREA_SHAPE_IDS.forEach((shape) =>
      CAMERA_VIEW_IDS.forEach((view) => {
        const { position, target } = framed(view, shape, FUSE.default);
        const distance = position.distanceTo(target);
        const angle = Math.acos((position.y - target.y) / distance);
        expect(angle).toBeLessThanOrEqual(polarLimit(target.y, distance) + 1e-6);
      }),
    );
  });

  it('stops the orbit above the floor, also close to the shell at the start of the climb', () => {
    expect(polarLimit(190, 0.3)).toBe(MAX_POLAR_ANGLE);
    expect(polarLimit(0.67, 0.3)).toBeGreaterThan(Math.PI / 2);
    const distance = 400;
    const height = 122;
    expect(height + distance * Math.cos(polarLimit(height, distance))).toBeGreaterThan(0);
  });
});
