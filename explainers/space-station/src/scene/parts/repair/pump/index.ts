import { Group } from 'three';
import type { IUniform } from 'three';
import { clamp, smoothstep } from '@core/math';
import type { Steps } from '@core/scene/pacing';
import type { SceneGroup } from '../../context';
import { twin } from '../looks';
import type { RepairKit } from '../looks';
import { createBase } from './base';
import { createCover } from './cover';
import { createInside } from './inside';
import type { PumpWorks } from './inside';

export interface PumpModule {
  readonly group: Group;
  readonly glow: IUniform<number>;
  setOpen(share: number): void;
}

const LIFT = 0.55;
const JUST_OPEN = 1e-3;

function moduleSkins(group: SceneGroup) {
  const glow = { value: 1 };
  const fade = { value: 1 };
  return { body: { group, glow }, cover: { group, glow, fade } };
}

type Skins = ReturnType<typeof moduleSkins>;

function assembled(skins: Skins, base: Group, cover: Group, inside: Group): PumpModule {
  const { glow, fade } = skins.cover;
  const root = new Group();
  root.name = `pump-module-${skins.body.group}`;
  root.add(base, cover, inside);
  const setOpen = (share: number) => {
    const open = clamp(share, 0, 1);
    cover.position.setY(LIFT * smoothstep(open));
    fade.value = 1 - open;
    cover.visible = open < 1;
    inside.visible = open > JUST_OPEN;
  };
  setOpen(0);
  return { group: root, glow, setOpen };
}

export interface PumpModules {
  readonly old: PumpModule;
  readonly spare: PumpModule;
  readonly works: PumpWorks;
}

export function* createPumpModules(
  kit: RepairKit,
  first: SceneGroup,
  second: SceneGroup,
): Steps<PumpModules> {
  const skins = moduleSkins(first);
  const others = moduleSkins(second);
  const cover = yield* createCover(kit, skins.cover);
  yield;
  const { group: inside, works } = yield* createInside(kit, skins.body);
  yield;
  const base = yield* createBase(kit, skins.body);
  yield;
  return {
    old: assembled(skins, base, cover, inside),
    spare: assembled(
      others,
      twin(kit, base, others.body),
      twin(kit, cover, others.cover),
      twin(kit, inside, { ...others.body, rig: works.rig }),
    ),
    works,
  };
}
