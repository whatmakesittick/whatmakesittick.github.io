import { InstancedMesh, Matrix4 } from 'three';
import type { Group } from 'three';
import type { Steps } from '@core/scene/pacing';
import { anchorAt, namedGroup } from '@core/scene/parts';
import { LAUNCHER, PAD_FOCUS } from '../../../model/scale';
import { LAYERS, LIGHTNING_PLACES } from '../../constants';
import { FINISHES } from '../../finishes';
import { STEEL } from '../../shaders/skin';
import type { PartContext, SceneUnit } from '../context';
import { Skins } from '../skin';
import { GROUND_LOOK, moundGeometry } from './ground';
import { launcherGeometry, mastGeometry, trenchGeometry, yardGeometry } from './launcher';
import { HINGE, armsGeometry, lightningGeometry, towerGeometry } from './tower';

const LOWEST_M = -4000;
const ARMS_SWING = 1.32;
const MAST_SWING = 0.5;

export interface Pad extends SceneUnit {
  readonly group: Group;
}

export function* buildPad(context: PartContext): Steps<Pad> {
  const { tracker, anchors } = context;
  const skins = new Skins(context);
  const group = namedGroup('pad');
  const steel = (geometry: Parameters<Skins['mesh']>[1]) =>
    skins.mesh('structure', geometry, FINISHES.steel, STEEL);
  const mound = skins.mesh(
    'backdrop',
    moundGeometry(),
    { ...FINISHES.ground, color: '#ffffff', transparent: true },
    GROUND_LOOK,
  );
  mound.castShadow = false;
  mound.renderOrder = LAYERS.dome + 1;
  yield;
  const tower = skins.mesh('launchTower', towerGeometry(), FINISHES.steel, STEEL);
  yield;
  const arms = skins.mesh('launchTower', armsGeometry(), FINISHES.steel, STEEL);
  arms.position.set(HINGE.x, 0, HINGE.z);
  yield;
  const deck = steel(launcherGeometry());
  const trench = steel(trenchGeometry());
  trench.castShadow = false;
  const yard = steel(yardGeometry());
  yield;
  const { hydrogenZ, oxygenZ } = LAUNCHER.mast;
  const masts = ([1, -1] as const).map((side) => {
    const mast = steel(mastGeometry(side));
    const hinge = namedGroup(side > 0 ? 'hydrogenMast' : 'oxygenMast', group);
    hinge.position.set(0, LAUNCHER.deck.top, side > 0 ? hydrogenZ : oxygenZ);
    mast.position.y = -LAUNCHER.deck.top;
    hinge.add(mast);
    return { hinge, side };
  });
  const single = steel(lightningGeometry());
  const poles = tracker.track(
    new InstancedMesh(single.geometry, single.material, LIGHTNING_PLACES.length),
  );
  const at = new Matrix4();
  LIGHTNING_PLACES.forEach(([x, z], index) =>
    poles.setMatrixAt(index, at.makeTranslation(x, 0, z)),
  );
  poles.receiveShadow = true;
  group.add(mound, tower, arms, deck, trench, yard, poles);
  anchors.set('launchTower', anchorAt(group, -5.6, 92, LAUNCHER.tower.z + 6));
  return {
    group,
    setState({ pad, map, pose, view }) {
      const near = map === null && pose.focus === PAD_FOCUS;
      group.visible = near && pad.groundY > LOWEST_M;
      group.position.set(pad.groundX, pad.groundY, 0);
      deck.visible = view !== 'engines';
      arms.rotation.y = -ARMS_SWING * pad.arms;
      masts.forEach(({ hinge, side }) => {
        hinge.rotation.x = side * MAST_SWING * pad.arms;
        hinge.visible = deck.visible && !(view === 'fitting' && side > 0);
      });
    },
  };
}
