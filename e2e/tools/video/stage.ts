import type { Point, Pose } from '../../../src/core/scene/director.ts';
import type { CaptionState } from './captions.ts';
import type { CameraState, Layout, ScriptShot } from './storyboard.ts';

interface FrameState extends CameraState {
  caption: CaptionState | null;
}

type StageLayout = Pick<Layout, 'captions'> & { readout?: string };

type ShotSetup = Pick<
  ScriptShot,
  'preset' | 'calls' | 'view' | 'highlight' | 'speed' | 'phase' | 'title'
>;

interface VideoStage {
  beginShot(setup: ShotSetup): void;
  apply(frame: FrameState): void;
  flush(frameMilliseconds: number): void;
}

declare global {
  interface Window {
    wmitVideo: VideoStage;
  }
}

export function installStage(layout: StageLayout): void {
  interface Orbit {
    radius: number;
    polar: number;
    azimuth: number;
  }
  interface FramedState {
    cameraResetToken: number;
  }
  interface FramedStore {
    setState(change: (state: FramedState) => FramedState): void;
  }
  const SETTLE_SECONDS = 10;
  const STATUS_GAP = 11;
  const OUTLINE_EM = 0.085;
  const OUTLINE_STEPS = 16;
  const FREE_DISTANCE = { min: 1e-3, max: 1e6 };
  const MIN_POLAR = 1e-3;
  const RADIANS = Math.PI / 180;
  const START_PHASE = 0;

  const director = window.wmitDirector;
  if (!director) throw new Error('the page has no director, is this the dev server?');
  const { rig, highlighter } = director.shell;
  const state = () => director.store.getState();
  const framed = director.store as typeof director.store & FramedStore;
  const frameAgain = () =>
    framed.setState(({ cameraResetToken }) => ({ cameraResetToken: cameraResetToken + 1 }));
  const pageView = { ...state().view };

  const pending = new Map<number, FrameRequestCallback>();
  let nextHandle = 1;
  window.requestAnimationFrame = (callback) => {
    pending.set(nextHandle, callback);
    return nextHandle++;
  };
  window.cancelAnimationFrame = (handle) => {
    pending.delete(handle);
  };

  const held = new WeakSet<Animation>();
  const stepAnimations = (milliseconds: number) => {
    for (const animation of document.getAnimations()) {
      if (!held.has(animation)) {
        held.add(animation);
        animation.pause();
        continue;
      }
      const time = Number(animation.currentTime ?? 0) + milliseconds;
      const end = Number(animation.effect?.getComputedTiming().endTime ?? Infinity);
      if (time >= end) animation.finish();
      else animation.currentTime = time;
    }
  };

  const outline = Array.from({ length: OUTLINE_STEPS }, (_, step) => {
    const angle = (step / OUTLINE_STEPS) * Math.PI * 2;
    const x = (Math.cos(angle) * OUTLINE_EM).toFixed(3);
    const y = (Math.sin(angle) * OUTLINE_EM).toFixed(3);
    return `${x}em ${y}em 0 #14110e`;
  }).join(', ');
  const OVERLAY_STYLE = `
    #wmit-video { position: fixed; inset: 0; z-index: 2147483647; pointer-events: none;
      color: var(--text, #efe7d8); font-family: var(--font-sans, system-ui, sans-serif); }
    #wmit-video .caption, #wmit-video .title { position: absolute;
      text-shadow: ${outline}, 0 0.05em 0 rgb(0 0 0 / 0.6), 0 0 22px rgb(0 0 0 / 0.85); }
    #wmit-video .caption { display: flex; flex-wrap: wrap; gap: 0 0.28em;
      align-content: center; justify-content: center; font-size: 40px; font-weight: 800;
      line-height: 1.12; letter-spacing: -0.01em; }
    #wmit-video .caption span { animation: wmit-video-in 130ms ease-out; }
    #wmit-video .caption .spoken { color: var(--accent, #c9a24d); }
    #wmit-video .title { top: 60px; left: 40px; right: 40px;
      text-align: center; font-family: var(--font-display, serif); font-size: 30px;
      font-weight: 650; line-height: 1.15; text-wrap: balance; opacity: 0;
      transition: opacity 320ms ease-out; }
    #wmit-video .title.shown { opacity: 1; }
    #wmit-video .status { position: absolute; left: 50%; translate: -50% 0;
      display: flex; gap: 0.6em; padding: 4px 12px; white-space: nowrap;
      border: 1px solid var(--line-strong, rgb(255 255 255 / 0.2)); border-radius: 3px;
      background: color-mix(in srgb, var(--surface, #26231f) 82%, transparent);
      font-family: var(--font-mono, monospace); font-size: 16px; font-weight: 500; }
    @keyframes wmit-video-in { from { opacity: 0; transform: translateY(8px); } }
  `;
  const element = (className: string, parent: Element) => {
    const created = document.createElement('div');
    created.className = className;
    parent.append(created);
    return created;
  };
  const style = document.createElement('style');
  style.textContent = OVERLAY_STYLE;
  const overlay = document.createElement('div');
  overlay.id = 'wmit-video';
  document.body.append(style, overlay);
  const title = element('title', overlay);
  const caption = element('caption', overlay);
  let shownCaption = '';
  const showCaption = (state: CaptionState | null) => {
    const text = state?.words.join(' ') ?? '';
    if (text !== shownCaption) {
      shownCaption = text;
      caption.replaceChildren(
        ...(state?.words ?? []).map((word) => {
          const part = document.createElement('span');
          part.textContent = word;
          return part;
        }),
      );
    }
    [...caption.children].forEach((part, index) =>
      part.classList.toggle('spoken', state !== null && index === state.active),
    );
  };
  const showTitle = (text: string | undefined) => {
    if (text) title.textContent = text;
    title.classList.toggle('shown', text !== undefined);
  };
  const statusSources = layout.readout
    ? ['[data-status="name"]', `[data-readout="${layout.readout}"] .readout-value`]
    : ['[data-status="phase"]', '[data-status="name"]'];
  const statusParts = (layout.captions ? statusSources : []).map((selector) => {
    const source = document.querySelector<HTMLElement>(selector);
    if (!source) throw new Error(`the page has no ${selector}`);
    return { source, target: document.createElement('span') };
  });
  if (layout.captions) {
    const { top, right, bottom, left } = layout.captions;
    caption.style.inset = `${top}px ${right}px ${bottom}px ${left}px`;
    const status = element('status', overlay);
    status.style.bottom = `${window.innerHeight - top + STATUS_GAP}px`;
    status.append(...statusParts.map((part) => part.target));
  }
  const showStatus = () => {
    for (const { source, target } of statusParts) {
      if (target.textContent !== source.textContent) target.textContent = source.textContent;
      target.style.color = getComputedStyle(source).color;
    }
  };

  const point = ({ x, y, z }: Point): Point => ({ x, y, z });
  const currentPose = (): Pose => ({
    position: point(rig.camera.position),
    target: point(rig.controls.target),
  });
  const orbitOf = ({ position, target }: Pose): Orbit => {
    const x = position.x - target.x;
    const y = position.y - target.y;
    const z = position.z - target.z;
    const radius = Math.hypot(x, y, z);
    return { radius, polar: Math.acos(y / radius), azimuth: Math.atan2(x, z) };
  };
  const poseOf = ({ radius, polar, azimuth }: Orbit, target: Point): Pose => {
    const flat = radius * Math.sin(polar);
    return {
      target,
      position: {
        x: target.x + flat * Math.sin(azimuth),
        y: target.y + radius * Math.cos(polar),
        z: target.z + flat * Math.cos(azimuth),
      },
    };
  };
  const mix = (from: number, to: number, t: number) => from + (to - from) * t;
  const turn = (from: number, to: number, t: number) => {
    const delta = to - from;
    return from + Math.atan2(Math.sin(delta), Math.cos(delta)) * t;
  };
  const drifted = (base: Pose, frame: FrameState): Pose => {
    const orbit = orbitOf(base);
    const target = { ...base.target, y: base.target.y + frame.rise * orbit.radius };
    return poseOf(
      {
        radius: orbit.radius / frame.zoom,
        polar: Math.max(MIN_POLAR, orbit.polar - frame.tilt * RADIANS),
        azimuth: orbit.azimuth + frame.orbit * RADIANS,
      },
      target,
    );
  };
  const blended = (from: Pose, to: Pose, t: number): Pose => {
    if (t >= 1) return to;
    const a = orbitOf(from);
    const b = orbitOf(to);
    return poseOf(
      {
        radius: mix(a.radius, b.radius, t),
        polar: mix(a.polar, b.polar, t),
        azimuth: turn(a.azimuth, b.azimuth, t),
      },
      {
        x: mix(from.target.x, to.target.x, t),
        y: mix(from.target.y, to.target.y, t),
        z: mix(from.target.z, to.target.z, t),
      },
    );
  };

  const carried = (pose: Pose, from: Pose, to: Pose): Pose => {
    const before = orbitOf(from);
    const after = orbitOf(to);
    const orbit = orbitOf(pose);
    const swing = after.azimuth - before.azimuth;
    const x = pose.target.x - from.target.x;
    const z = pose.target.z - from.target.z;
    return poseOf(
      {
        radius: (orbit.radius * after.radius) / before.radius,
        polar: Math.max(MIN_POLAR, orbit.polar + after.polar - before.polar),
        azimuth: orbit.azimuth + swing,
      },
      {
        x: to.target.x + x * Math.cos(swing) + z * Math.sin(swing),
        y: to.target.y + pose.target.y - from.target.y,
        z: to.target.z + z * Math.cos(swing) - x * Math.sin(swing),
      },
    );
  };

  let previous = currentPose();
  let base = currentPose();
  let placed = currentPose();
  state().setPhase(START_PHASE);

  window.wmitVideo = {
    beginShot(setup) {
      previous = currentPose();
      const unknownView = Object.keys(setup.view).find((key) => !(key in pageView));
      if (unknownView) throw new Error(`the explainer has no view "${unknownView}"`);
      const { preset, phase } = state();
      state().setView(pageView);
      state().applyPreset(setup.preset ?? preset);
      if (setup.preset === undefined || setup.preset === preset) state().setPhase(phase);
      const actions: Record<string, unknown> = { ...state() };
      for (const [name, ...args] of setup.calls) {
        const action = actions[name];
        if (typeof action !== 'function') throw new Error(`the store has no action "${name}"`);
        action(...args);
      }
      state().setView(setup.view);
      if (setup.phase) state().setPhase(setup.phase[0]);
      frameAgain();
      if (setup.highlight) highlighter.setHighlight(setup.highlight);
      rig.update(SETTLE_SECONDS);
      rig.setDistanceLimits(FREE_DISTANCE);
      base = currentPose();
      rig.jumpTo(previous);
      placed = currentPose();
      if (setup.phase) state().pause();
      if (setup.speed !== undefined) {
        state().setSpeed(setup.speed);
        state().play();
      }
      showTitle(setup.title);
    },
    apply(frame) {
      const followed = currentPose();
      base = carried(base, placed, followed);
      previous = carried(previous, placed, followed);
      rig.jumpTo(blended(previous, drifted(base, frame), frame.blend));
      placed = currentPose();
      if (frame.phase !== null) state().setPhase(frame.phase);
      showCaption(frame.caption);
      director.shell.invalidate();
    },
    flush(frameMilliseconds) {
      const callbacks = [...pending.values()];
      pending.clear();
      const now = performance.now();
      callbacks.forEach((callback) => callback(now));
      showStatus();
      stepAnimations(frameMilliseconds);
    },
  };
}
