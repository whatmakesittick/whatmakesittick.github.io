import { smoothstep } from '@core/math';
import type { ScenePoint } from '../../../model/frame';
import { MODULES } from '../../../model/layout';
import { LOOKS } from '../../finishes';
import type { Look } from '../../geometry/bin';
import { onDrum } from '../../geometry/plates';
import { between, pick } from '../fittings';
import { FULL_TURN, button, inPlace, placeLength, railAlong, ring } from '../moduleKit';
import type { Kit } from '../moduleKit';
import { TONES } from '../moduleLooks';

const ADAPTER = { foot: 1.06, waist: 0.98, neck: 0.78, bend: 0.6 } as const;

function adapterRadius(share: number): number {
  const { foot, waist, neck, bend } = ADAPTER;
  if (share < bend) return foot + ((waist - foot) * share) / bend;
  return waist + ((neck - waist) * (share - bend)) / (1 - bend);
}

function dressAdapter(place: Kit, body: number): void {
  const { fine } = place.bins;
  const { random } = place;
  const at = (share: number, angle: number, lift: number): ScenePoint =>
    onDrum(adapterRadius(share) + lift, angle, share * body);
  for (let i = 0; i < ADAPTER_CABLES; i += 1) {
    const angle = ((i + random() * 0.8) / ADAPTER_CABLES) * FULL_TURN;
    const from = between(random, 0.08, 0.3);
    const to = between(random, 0.5, 0.94);
    const drift = between(random, -0.3, 0.3);
    fine.cable(
      pick(random, ADAPTER_WIRES),
      [0, 0.33, 0.66, 1].map((t) =>
        at(from + (to - from) * t, angle + drift * smoothstep(t), 0.012 + 0.02 * random()),
      ),
      between(random, 0.009, 0.018),
    );
  }
  for (let i = 0; i < ADAPTER_BOXES; i += 1) {
    const share = between(random, 0.16, 0.88);
    const angle = ((i + random()) / ADAPTER_BOXES) * FULL_TURN;
    if (i % 3 === 0)
      button(fine, TONES.fitting, adapterRadius(share), angle, share * body, 0.07, 0.04);
    else
      fine.box(
        pick(random, ADAPTER_TONES),
        at(share, angle, 0.04),
        [0.1, between(random, 0.14, 0.34), between(random, 0.12, 0.28)],
        { turn: [0, -angle, 0], soft: 0.02, shade: between(random, 0.75, 1) },
      );
  }
  for (let i = 0; i < 6; i += 1)
    railAlong(place, ADAPTER.foot - 0.01, (i / 6) * FULL_TURN, 0.35, 1.1);
}

const ADAPTER_CABLES = 13;
const ADAPTER_BOXES = 14;
const ADAPTER_WIRES: readonly Look[] = [LOOKS.cable, LOOKS.tan, LOOKS.darkMetal, LOOKS.darkMetal];

const ADAPTER_TONES: readonly Look[] = [
  LOOKS.aluminium,
  TONES.adapter,
  TONES.adapter,
  LOOKS.warmWhite,
];

export function dockingAdapter(
  kit: Kit,
  id: 'forwardAdapter' | 'zenithAdapter' | 'aftAdapter',
  withPort: boolean,
): void {
  const place = inPlace(kit, MODULES[id]);
  const length = placeLength(MODULES[id]);
  const { metal } = place.bins;
  const sides = kit.rich ? 24 : 12;
  const body = withPort ? length - 0.55 : length;
  ring(metal, TONES.ringGrey, { from: 0, to: 0.16, radius: 1.12 }, sides, true);
  metal.strut(TONES.adapter, [-0.12, 0.1, 0], [0.06, body * 0.62, 0], 1.06, {
    sides,
    endRadius: 0.98,
  });
  metal.strut(TONES.adapter, [0.05, body * 0.6, 0], [0, body, 0], 0.98, {
    sides,
    endRadius: 0.78,
    capped: true,
  });
  ring(
    metal,
    LOOKS.greyPaint,
    { from: body * 0.6 - 0.05, to: body * 0.6 + 0.05, radius: 1.03 },
    sides,
    true,
  );
  if (withPort) dockingPort(place, body, length);
  if (!kit.rich) return;
  dressAdapter(place, body);
}

function dockingPort(kit: Kit, from: number, to: number): void {
  const { metal } = kit.bins;
  const sides = kit.rich ? 28 : 14;
  ring(metal, LOOKS.greyPaint, { from, to: from + 0.2, radius: 1.15 }, sides, true);
  metal.revolve(
    LOOKS.warmWhite,
    [0, 0, 0],
    [0, 1, 0],
    [
      [from + 0.2, 1.02],
      [to, 0.98],
      [to, 0.72],
      [from + 0.22, 0.7],
    ],
    sides,
  );
  ring(metal, TONES.recess, { from: from + 0.1, to: from + 0.24, radius: 0.71 }, sides, true);
  for (let i = 0; i < 3; i += 1) {
    const angle = ((i + 0.5) / 3) * FULL_TURN;
    metal.box(LOOKS.machined, onDrum(0.72, angle, to + 0.08), [0.05, 0.3, 0.42], {
      turn: [0, -angle, 0],
    });
  }
  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * FULL_TURN;
    metal.box(
      i % 2 ? LOOKS.machined : LOOKS.warmWhite,
      onDrum(1.12, angle, from + 0.32),
      [0.16, 0.26, 0.24],
      { turn: [0, -angle, 0] },
    );
  }
}
