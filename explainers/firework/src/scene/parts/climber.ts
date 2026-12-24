import { AdditiveBlending, Color } from 'three';
import type { Points } from 'three';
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

const SPARKS = 170;
const SIZE_M = 5.6;
const TAIL_S = 1.3;
const HEAD = 3;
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
  const strays = Array.from({ length: SPARKS }, () => [
    random() - 0.5,
    random() - 0.5,
    0.22 + random() ** 2 * 0.78,
  ]);
  return {
    points: cloud.points,
    set(clock) {
      cloud.points.visible = clock !== null;
      if (clock === null) return;
      strays.forEach(([across, towards, bright], index) => {
        const share = index / SPARKS;
        const then = clock - share * TAIL_S;
        const loose = share * DRIFT_M;
        cloud.setPoint(
          index,
          across * loose,
          Math.max(heightAt(Math.max(then, 0)) - share * share * 2.4, 0),
          towards * loose,
        );
        const light = then < 0 ? 0 : (1 - share) ** 1.7 * (index < HEAD ? 1 : bright);
        cloud.setColor(index, gold.r, gold.g * (1 - share * 0.55), gold.b * (1 - share), light);
      });
      cloud.commit();
    },
  };
}
