import { CylinderGeometry, Vector2, LatheGeometry } from 'three';
import type { Group, Object3D } from 'three';
import { meshOf } from '@core/scene/meshes';
import { anchorAt } from '@core/scene/parts';
import { STOP_IDS } from '../../ids';
import type { AssemblyState, PartId, StopId } from '../../ids';
import { DRAWKNOBS, DRAWKNOB_SIDES, KEYBOARD, KEY_NOTES, isBlack, keyX } from '../../model/layout';
import { KEY_DIP_MM } from '../../model/note';
import { KEYS, MM } from '../constants';
import { merged, slab } from '../geometry/solids';
import {
  Batch,
  commitInstances,
  instancedOf,
  materialOf,
  namedGroup,
  setInstance,
} from './context';
import type { PartContext, SceneUnit } from './context';
import { Eased } from './ease';

const KEY_LENGTH = KEYBOARD.frontZ - KEYBOARD.pivotZ;
const CHEEK = { inner: KEYS.halfSpanM + 0.008, width: 0.035 } as const;
const JAMB = { halfWidth: 0.052, y: [0.755, 1.035] as const, z: [0.55, 0.585] as const };
const KNOB_ROWS = [0.975, 0.9, 0.825] as const;

const KNOB_PROFILE: readonly (readonly [radius: number, along: number])[] = [
  [0.0001, -0.03],
  [0.009, -0.03],
  [0.009, -0.016],
  [0.016, -0.01],
  [0.023, 0],
  [0.023, 0.006],
  [0.019, 0.01],
  [0.0001, 0.01],
];

function whiteKey() {
  const half = (KEYBOARD.whiteWidthM - KEYS.whiteGapM) / 2;
  return merged([
    slab(-half, half, -KEYS.whiteHeightM, 0, 0, KEY_LENGTH),
    slab(-half, half, -KEYS.whiteHeightM - 0.004, -0.004, KEY_LENGTH, KEY_LENGTH + 0.004),
  ]);
}

function blackKey() {
  const half = KEYS.blackWidthM / 2;
  const length = KEYS.blackFrontZ - KEYBOARD.pivotZ;
  return merged([
    slab(-half, half, KEYS.blackRiseM - KEYS.blackHeightM, KEYS.blackRiseM - 0.002, 0, length),
    slab(-half * 0.8, half * 0.8, KEYS.blackRiseM - 0.002, KEYS.blackRiseM, 0, length - 0.006),
  ]);
}

class Keys {
  readonly root = namedGroup('keys');
  private readonly notes = {
    white: KEY_NOTES.filter((n) => !isBlack(n)),
    black: KEY_NOTES.filter(isBlack),
  };
  private readonly rows;
  private readonly played;
  private readonly pivot = namedGroup('playedKey');
  private note = -1;

  constructor(context: PartContext) {
    const white = whiteKey();
    const black = blackKey();
    this.rows = {
      white: instancedOf(
        context,
        white,
        materialOf(context, 'keyboard', 'ivory'),
        this.notes.white.length,
      ),
      black: instancedOf(
        context,
        black,
        materialOf(context, 'keyboard', 'ebony'),
        this.notes.black.length,
      ),
    };
    this.played = {
      white: meshOf(context, white, materialOf(context, 'keyboard', 'playedIvory')),
      black: meshOf(context, black, materialOf(context, 'keyboard', 'playedEbony')),
    };
    this.pivot.add(this.played.white, this.played.black);
    this.root.add(this.rows.white, this.rows.black, this.pivot);
  }

  place(note: number, dip: number): void {
    if (note !== this.note) this.choose(note);
    this.pivot.rotation.x = Math.atan((dip * KEY_DIP_MM * MM) / KEY_LENGTH);
  }

  private choose(note: number): void {
    this.note = note;
    (['white', 'black'] as const).forEach((colour) => {
      this.notes[colour].forEach((each, index) => {
        const shown = each === note ? 0 : 1;
        setInstance(
          this.rows[colour],
          index,
          [keyX(each), KEYBOARD.topY, KEYBOARD.pivotZ],
          [shown, shown, shown],
        );
      });
      commitInstances(this.rows[colour]);
    });
    this.played.white.visible = !isBlack(note);
    this.played.black.visible = isBlack(note);
    this.pivot.position.set(keyX(note), KEYBOARD.topY, KEYBOARD.pivotZ);
  }
}

function keyBed(context: PartContext, root: Group): void {
  const batch = new Batch(context);
  const outer = DRAWKNOBS.x + JAMB.halfWidth;
  batch.add('keyboard', 'oak', slab(-outer, outer, KEYS.bedY - 0.025, KEYS.bedY, 0.55, 0.69));
  batch.add(
    'keyboard',
    'oak',
    slab(-outer, outer, KEYS.bedY - 0.025, KEYS.bedY + 0.018, 0.686, 0.704),
  );
  [-1, 1].forEach((side) => {
    const near = side * CHEEK.inner;
    const far = side * (CHEEK.inner + CHEEK.width);
    batch.add(
      'keyboard',
      'oakDark',
      slab(Math.min(near, far), Math.max(near, far), KEYS.bedY, KEYBOARD.topY + 0.022, 0.55, 0.69),
    );
    batch.add(
      'drawknobs',
      'oakDark',
      slab(
        side * DRAWKNOBS.x - JAMB.halfWidth,
        side * DRAWKNOBS.x + JAMB.halfWidth,
        ...JAMB.y,
        ...JAMB.z,
      ),
    );
  });
  batch.add(
    'keyboard',
    'oakDark',
    slab(-CHEEK.inner, CHEEK.inner, KEYS.bedY, KEYBOARD.topY - 0.03, 0.55, 0.57),
  );
  batch.flush(root);
}

interface Knob {
  stop: StopId;
  group: Group;
  pull: Eased;
}

function knobsOf(context: PartContext, root: Group): Knob[] {
  const profile = KNOB_PROFILE.map(([radius, along]) => new Vector2(radius, along));
  const head = context.tracker.track(new LatheGeometry(profile, 20).rotateX(Math.PI / 2));
  const face = context.tracker.track(
    new CylinderGeometry(0.013, 0.013, 0.003, 20).rotateX(Math.PI / 2),
  );
  const shank = context.tracker.track(
    new CylinderGeometry(0.0065, 0.0065, 0.1, 10).rotateX(Math.PI / 2),
  );
  return STOP_IDS.map((stop) => {
    const side = DRAWKNOB_SIDES.left.includes(stop) ? 'left' : 'right';
    const row = DRAWKNOB_SIDES[side].indexOf(stop);
    const group = namedGroup(`knob:${stop}`);
    group.position.set(side === 'left' ? -DRAWKNOBS.x : DRAWKNOBS.x, KNOB_ROWS[row], DRAWKNOBS.z);
    const wood = meshOf(context, head, materialOf(context, 'drawknobs', 'oak'));
    const disc = meshOf(context, face, materialOf(context, 'drawknobs', 'ivory'));
    disc.position.z = 0.011;
    const stem = meshOf(context, shank, materialOf(context, 'drawknobs', 'brass'));
    stem.position.z = -0.075;
    group.add(wood, disc, stem);
    root.add(group);
    return { stop, group, pull: new Eased() };
  });
}

export function buildKeyboard(context: PartContext): SceneUnit {
  const root = namedGroup('keyboard');
  const keys = new Keys(context);
  root.add(keys.root);
  keyBed(context, root);
  const knobs = knobsOf(context, root);
  const keyAnchor = anchorAt(root, 0, KEYBOARD.topY, KEYBOARD.frontZ - 0.02);
  const knobAnchor = anchorAt(knobs[0].group, 0, 0, 0.02);
  const anchors = new Map<PartId, Object3D>([
    ['keyboard', keyAnchor],
    ['drawknobs', knobAnchor],
  ]);
  const placeKnobs = () =>
    knobs.forEach(({ group, pull }) => {
      group.position.z = DRAWKNOBS.z + pull.value * DRAWKNOBS.travelM;
    });
  return {
    root,
    anchors,
    setState({ note, keyDip, stops }: AssemblyState, eased) {
      keys.place(note, keyDip);
      keyAnchor.position.x = keyX(note);
      knobs.forEach(({ stop, pull }) => pull.aim(stops.includes(stop) ? 1 : 0, eased));
      placeKnobs();
    },
    ease(deltaSeconds) {
      const moving = knobs.map(({ pull }) => pull.step(deltaSeconds)).some(Boolean);
      if (moving) placeKnobs();
      return moving;
    },
  };
}
