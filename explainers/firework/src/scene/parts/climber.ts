import { AdditiveBlending, Color } from 'three';
import type { Points } from 'three';
import { FULL_TURN } from '@core/math';
import { registered } from '@core/scene/meshes';
import { PointCloud, createPointMaterial } from '@core/scene/pointCloud';
import { seededRandom } from '@core/random';
import { heightAt } from '../../model/flight';
import { NIGHT } from '../../theme';
import type { PartContext } from './context';

export interface Climber {
  readonly points: Points;
  set(clock: number | null): void;
}

const SPARKS = 120;
const SIZE_M = 4.2;
const TAIL_S = 0.95;
const HEAD = 3;
const SWAY_M = 0.75;
const DRIFT_M = 1.5;

export function buildClimber(context: PartContext): Climber {
  const material = registered(
    context,
    'trail',
    createPointMaterial(context.textures.glow, SIZE_M, AdditiveBlending),
  );
  const cloud = context.tracker.track(new PointCloud(SPARKS, material));
  const gold = new Color(NIGHT.trail);
  const random = seededRandom(13);
  const strays = Array.from({ length: SPARKS }, () => [random(), random(), random()]);
  return {
    points: cloud.points,
    set(clock) {
      cloud.points.visible = clock !== null;
      if (clock === null) return;
      strays.forEach(([across, towards, bright], index) => {
        const share = index / SPARKS;
        const then = clock - share * TAIL_S;
        const sway = Math.sin(then * FULL_TURN * 1.4) * SWAY_M;
        const loose = share * DRIFT_M;
        cloud.setPoint(
          index,
          sway * 0.6 + (across - 0.5) * loose,
          Math.max(heightAt(then), 0) - share * share * 2.4,
          (towards - 0.5) * loose,
        );
        const light =
          then < 0 ? 0 : (1 - share) ** 1.7 * (index < HEAD ? 1 : 0.08 + 0.5 * bright ** 2);
        cloud.setColor(index, gold.r, gold.g * (1 - share * 0.55), gold.b * (1 - share), light);
      });
      cloud.commit();
    },
  };
}
