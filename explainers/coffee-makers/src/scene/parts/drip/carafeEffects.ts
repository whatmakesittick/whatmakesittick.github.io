import { Color, InstancedMesh, Matrix4, Quaternion, RingGeometry, Vector3 } from 'three';
import type { Group, Object3D, Points } from 'three';
import { lerp } from '@core/math';
import { THEME } from '../../../theme';
import { cycleShare, hash } from '../effects/clock';
import { Steam, vapourTexture } from '../effects/steam';
import { partMaterial } from '../context';
import type { PartContext } from '../context';
import { RING_FINISH } from './dripFinishes';
import { radiusAt } from './dripShapes';
import { CARAFE_COFFEE, CARAFE_LID } from './profiles';

const RING = { inner: 0.92, segments: 40, lift: 0.0004 } as const;
const RIPPLE = { count: 4, period: 0.7, from: 0.003, to: 0.034, fade: 0.85 } as const;
const WALL_RING = { inset: 0.0006, tone: 0.45 } as const;
const WISP = { count: 12, sizeM: 0.045, period: 2.4, reach: 0.04, alpha: 0.32, heat: 1.5 };
const MIN_COFFEE = 0.02;
const LIGHT = new Color(THEME.crema);
const DARK = new Color(THEME.coffee);
const LID_UNDER_Y = Math.min(...CARAFE_LID.map(([, y]) => y));

export interface CarafeLevels {
  readonly level: number;
  readonly flow: number;
  readonly coffee: number;
  readonly heat: number;
}

export class CarafeEffects {
  readonly objects: readonly Object3D[];
  private readonly rings: InstancedMesh;
  private readonly steam: Steam;
  private readonly x: number;
  private readonly matrix = new Matrix4();
  private readonly flat = new Quaternion();
  private readonly at = new Vector3();
  private readonly size = new Vector3();
  private readonly tone = new Color();
  private count = 0;

  constructor(context: PartContext, root: Group, x: number) {
    this.x = x;
    const shape = new RingGeometry(RING.inner, 1, RING.segments).rotateX(-Math.PI / 2);
    const material = partMaterial(context, 'dripCarafe', RING_FINISH, 'glass');
    this.rings = new InstancedMesh(context.tracker.track(shape), material, RIPPLE.count + 1);
    this.rings.frustumCulled = false;
    this.rings.setColorAt(0, LIGHT);
    this.steam = new Steam(context, 'dripCarafe', WISP.count, WISP.sizeM, vapourTexture(context));
    const points: Points = this.steam.points;
    this.objects = [this.rings, points];
    root.add(...this.objects);
  }

  setState(seconds: number, levels: CarafeLevels): void {
    this.count = 0;
    if (levels.coffee > MIN_COFFEE) this.addRings(seconds, levels);
    this.rings.count = this.count;
    this.rings.visible = this.count > 0;
    this.rings.instanceMatrix.needsUpdate = true;
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
    this.setSteam(seconds, levels);
  }

  private addRings(seconds: number, levels: CarafeLevels): void {
    const y = levels.level + RING.lift;
    const wall = radiusAt(CARAFE_COFFEE, levels.level) - WALL_RING.inset;
    this.addRing(y, wall, this.tone.copy(DARK).lerp(LIGHT, WALL_RING.tone));
    if (levels.flow <= 0) return;
    for (let index = 0; index < RIPPLE.count; index += 1) {
      const share = cycleShare(seconds, RIPPLE.period, index / RIPPLE.count);
      if (share > RIPPLE.fade) continue;
      const radius = Math.min(lerp(RIPPLE.from, RIPPLE.to, share), wall);
      this.addRing(y, radius, this.tone.copy(LIGHT).lerp(DARK, share / RIPPLE.fade));
    }
  }

  private addRing(y: number, radius: number, color: Color): void {
    this.at.set(this.x, y, 0);
    this.rings.setMatrixAt(
      this.count,
      this.matrix.compose(this.at, this.flat, this.size.setScalar(radius)),
    );
    this.rings.setColorAt(this.count, color);
    this.count += 1;
  }

  private setSteam(seconds: number, levels: CarafeLevels): void {
    this.steam.begin();
    const room = LID_UNDER_Y - levels.level;
    const hot = levels.coffee > MIN_COFFEE ? Math.min(1, levels.heat * WISP.heat) : 0;
    for (let index = 0; hot > 0 && index < WISP.count; index += 1) {
      const share = cycleShare(seconds, WISP.period, hash(index));
      const reach = WISP.reach * Math.sqrt(hash(index + WISP.count));
      const angle = Math.PI * (1 + hash(index + 2 * WISP.count));
      this.steam.add(
        this.x + reach * Math.cos(angle),
        levels.level + room * share,
        reach * Math.sin(angle),
        WISP.alpha * hot * Math.sin(Math.PI * share),
      );
    }
    this.steam.end();
  }
}
