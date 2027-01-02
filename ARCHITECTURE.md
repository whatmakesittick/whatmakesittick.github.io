# Architecture

One website, many explainers, one repository. `src/core` is the app: the page
shell, the 3D toolkit, the store contract and translations plumbing. `vite/` is
the build that turns every explainer into a page. `src/site` is the catalogue and
the about page. An explainer is a content package under `explainers/<slug>/`,
built into a page at `/<slug>/`.

## What to read

Work on an explainer needs only a few sections of this file. Read these in full and look up the rest when a question comes up.

| Work                                              | Sections                                                                          |
| ------------------------------------------------- | --------------------------------------------------------------------------------- |
| Plan an explainer: the spec and the frozen files  | Explainer package, Contract, Scene toolkit, UI toolkit                            |
| Build the page: store, timeline, widgets, cameras | Explainer package, Contract, Scene toolkit, UI toolkit, Conventions               |
| Model the 3D scene                                | Contract, Scene toolkit, and Figure toolkit for a scene with people               |
| Write or translate the copy                       | Explainer package, UI toolkit, Translations                                       |
| Review an explainer                               | Explainer package, Contract, UI toolkit, Site check, Conventions                  |
| Fix findings of a review                          | Contract, UI toolkit, and Scene toolkit when a finding is about cameras or labels |

## Repository layout

| Path                      | Owns                                                                            |
| ------------------------- | ------------------------------------------------------------------------------- |
| `index.html`, `src/site/` | Catalogue page: cards newest first, tag filter, search, language dropdown       |
| `src/site/about/`         | About page: template, entry, styles and its own locales, built into `/about/`   |
| `404.html`                | The page GitHub Pages serves for a missing path, filled by the build            |
| `src/core/`               | Everything an explainer builds on (see below)                                   |
| `src/core/page.html`      | The explainer page template: masthead, stage, gauge, dock, prose column, footer |
| `src/core/partials/`      | Markup shared by the template, the catalogue and the embed: dock, gauge, footer |
| `src/core/styles/`        | The stylesheet in parts, imported in cascade order by `src/core/style.css`      |
| `src/core/locales/*.json` | Shell strings only: controls, footer, header chrome, keyboard, catalogue        |
| `explainers/<slug>/`      | One folder per explainer, see "Explainer package"                               |
| `vite/`                   | The `explainerPages` plugin: manifests, language pages, crawl files, catalogue  |
| `src/core/embed/`         | The embed API: one explainer mounted into another page, see "Embed"             |
| `e2e/`                    | Browser smoke test run by Playwright against the production build               |
| `mcp/`                    | The MCP app: server and chat widget built on the embeds, see `mcp/README.md`    |
| `public/`                 | Site-wide static files: favicon, icons, web manifest, link preview, hero loop   |
| `scripts/`                | `social-images.sh` renders the icons, `favicon.ico` and `scripts/cards/*.html`  |
| `.github/workflows/`      | `ci.yml` on pull requests, `deploy.yml` on `main`, `smoke.yml` by hand          |

Generated at build and dev time, never committed: `<slug>/index.html` and
`<slug>/main.ts` for every explainer, `<lang>/index.html` for the catalogue,
`about/index.html` and `<lang>/about/index.html` for the about page, and
`<lang>/<slug>/index.html` for every other language an explainer ships, produced by
the `explainerPages` Vite plugin from `src/core/page.html`, `src/site/about/page.html`,
the root `index.html` and the explainer manifest. Each generated folder gets a `.gitignore` containing `*` and
an empty `.explainer-page` marker. Prettier skips `/*/index.html`, `/*/*/index.html`
and `/*/main.ts`, and ESLint skips the generated `main.ts`, so a root folder holding
those files is always a generated page. Generation removes marked folders whose page is gone, never removes
an unmarked folder and refuses to write into one that holds files it did not write.
Language codes and `about` are reserved slugs (`src/core/pages.ts` names the site
pages), so a language folder or the about page never clashes with an explainer.

## Explainer package

```
explainers/engine/
  explainer.json      slug, tags, topic, cover, entry, chapters, locales, social, formerSlugs
  chapters.html       the prose column: <section class="chapter" data-preset="…"> blocks
  sources.json        the sources behind the copy, [{ title, publisher, url }]
  locales/en.json …   everything the explainer says, including meta.title, meta.eyebrow,
                      meta.tagline, meta.description, meta.summary and the optional
                      meta.socialAlt
  card.json           the scene of the catalogue card, read by `e2e/tools/card.ts`
  src/index.ts        export default defineExplainer({ … }), imports src/style.css
  src/style.css       styles for the explainer's own widgets and tones
  src/model/          pure simulation, unit tested
  src/state/          store extension and presets
  src/timeline.ts     the Timeline: cycle, loop, phases, speed range, formatting
  src/scene/          geometry, assembly or diorama, controller, regions, camera view table
  src/ui/             dock choices and toggles, readouts, chapter actions, widgets
  public/             cover image, card.mp4, social card and other static files, served under /<slug>/
```

`explainer.json`:

```json
{
  "slug": "engine",
  "tags": ["engines", "mechanics", "vehicles"],
  "topic": "car engine",
  "cover": "cover.webp",
  "entry": "src/index.ts",
  "chapters": "chapters.html",
  "locales": ["en", "zh", "es", "uk", "pt", "fr", "de", "ja"],
  "social": { "image": "social/og-image.png", "alt": "…" }
}
```

The slug must match the folder and must not clash with a root folder
(`assets`, `src`, `public` and the like) or with a name published from the root
`public/` (`hero`, `icons`, `social`). `tags` lists at least one tag, none twice, each
from `TAGS` in `src/core/manifest.ts`: mechanics, engines, vehicles, aircraft, flight, physics,
weather, home, tools, weapons, optics, energy, earth, biology, chemistry, space, computing and sound. The catalogue filters by `TAG_GROUPS` in the
same file, and at least one tag must belong to a group. Every group has a label under
`catalogue.tags.<id>` in all eight core locales, which a test enforces, so a new
group goes into `TAG_GROUPS` and every core locale together. `topic` is one short English noun phrase for
the thing, as people say it ("car engine", "MQ-9 Reaper drone"); the MCP tool description lists it, and
`/embed/v1/manifest.json` carries it. `cover` and `social.image` are paths inside `public/`;
the social image is 1200 × 630. The page head describes it with `meta.socialAlt` from the
page's locale when the locale has it, and with `social.alt` otherwise. The plugin validates all of this and fails the
build with the manifest's path in the message.

`formerSlugs` is optional and lists the slugs the explainer had before. To rename an
explainer, move `explainers/<old>/` to `explainers/<new>/` and, in its `explainer.json`, set
`slug` to `<new>` and add `"formerSlugs": ["<old>"]`. Nothing else names the slug, since the
code has no id of its own. Keep the list forever and
add to it on each further rename. A former slug follows the slug rules, is not the current slug
and is not reserved, and no other explainer may use it as a slug or list it too. The build does
the rest from the list (`vite/slugAliases.ts`): an alias module under `/embed/v1/`
(see "Embed"), the `aliases` in the embed manifest and the catalogue modules, and a redirect
stub for every old page in every language (`vite/redirects.ts`). A stub is a small HTML page
with `noindex`, a canonical link to the new page and a `refresh` to it, relative to the old path
so it works under any base. It has no script and stays out of the sitemap, the feeds and the
hreflang links. An explainer removed for good goes into `vite/removedSlugs.json` instead.

The explainer imports the toolkit through the `@core/*` alias, which resolves to
`src/core/*`. Explainers carry no tooling of their own; the repository's lint,
tests and build cover them. A helper that a second explainer needs moves to core
instead of being copied: `@core/math` has `clamp`, `lerp`, `smoothstep`,
`wrapInto`, `wrapAngle`, `FULL_TURN` and the degree conversions, `@core/random` has
`seededRandom`, `@core/path` has `Route`, `line`,
`arc`, `poseAlong` and `rampedShare` for a ground track of lines and arcs, and `@core/scene`
has the shared scene helpers listed under "Scene toolkit". The package keeps its own
data: dimensions, finishes, segment counts and part geometry.

## Contract

`src/core/explainer.ts` defines it. The shape that matters:

```ts
interface PlaybackState {
  phase: number; // position in the cycle, 0 ≤ phase < timeline.cycle (≤ cycle without loop)
  playing: boolean;
  speed: number; // in the explainer's speed unit, e.g. rpm
  preset: string;
  pausedByPreset: boolean;
  cameraResetToken: number;
  view: Record<string, boolean>;
}

interface PlaybackActions {
  tick(deltaSeconds: number): void;
  setPhase(phase: number): void;
  step(delta: number): void; // pauses
  jumpToPhase(id: string): void; // pauses at the phase start
  play(): void;
  pause(): void;
  togglePlaying(): void;
  setSpeed(speed: number): void; // clamped to timeline.speed
  setView(view: Partial<Record<string, boolean>>): void;
  toggleView(key: string): void;
  applyPreset(id: string): void;
  resetCamera(): void;
}

interface Timeline {
  cycle: number; // 720 for a four-stroke engine, 2700 seconds for a glider flight
  loop?: boolean; // true by default; false stops at the end instead of wrapping
  step: number; // scrubber step
  nudge: { fine: number; coarse: number }; // arrow keys, coarse with Shift
  labelKey: string; // scrubber label, "Crank angle"
  phasesLabelKey: string; // phase button group, "Jump to a stroke"
  formatPhase(phase: number): string; // "402°"
  describePhase(phase: number): string; // scrubber value text, "402°, power stroke"
  formatInputs?(): unknown[]; // other values the two texts read; a change re-renders them at the same phase
  rate(speed: number): number; // phase units per second at this speed
  phases: { id; start; end; labelKey; jumpLabelKey; tone }[]; // tone is a CSS colour; may be a getter over constant arrays
  speed: { min; max; step; labelKey; format(speed): string; describe(speed): string };
}

interface Preset {
  view?: Partial<Record<string, boolean>>;
  speed?: number;
  pauseAt?: number; // pauses there; the next preset without it resumes, unless it was already paused
  startAt?: number; // seeks there and keeps the playing state
}

interface ScenePreset extends Preset {
  camera: string; // camera view id
  highlight: string[]; // parts the highlighter keeps bright
  labels: string[]; // parts labelled in this chapter
}

interface SceneOptions {
  background?: string; // CSS colour, THEME.background by default
  fog?: { color: string; near: number; far: number };
  stage?: boolean; // grid floor and contact shadow, true by default
  camera?: {
    fov?: number; // vertical field of view in degrees, 32 by default
    near?: number; // camera planes
    far?: number;
    maxPolarAngle?: number; // orbit limit in radians
    distance?: { min?: number; max?: number }; // zoom limits in world units
  };
  highlight?: { dim?: Partial<DimStyle>; undimmed?: string[] }; // how dimmed parts look, groups that never dim
  filmed?: boolean; // the scene draws through a film of its own, see `viewport.load`
}

interface Explainer<S extends Playback = Playback> {
  timeline: Timeline;
  presets: Record<string, Preset>; // chapter data-preset values are checked against these
  parts: Record<string, { labelKey: string; side: 'left' | 'right' }>; // labels and highlight groups
  createStore(): ExplainerStore<S>; // zustand vanilla + subscribeWithSelector
  dock: {
    choices: Choice<S>[]; // segmented controls: { id, labelKey, options, select, apply }
    toggles: ViewToggle[]; // icon buttons: { view, nameKey, shortKey, hintKey, icon }
  };
  readouts: Readout<S>[]; // gauge rows: { id, labelKey, numeric, value, tone?, meter? }
  actions?: Record<string, { run(state: S, value: string): void; current?(state: S): string }>;
  scene?: SceneOptions; // sky, fog, stage and camera limits
  mountScene(shell: SceneShell, store: ExplainerStore<S>): SceneUnmount | Promise<SceneUnmount>;
  mountGauge?(gauge: HTMLElement, store: ExplainerStore<S>): () => void; // extra gauge content
  mountUi?(root: Document, store: ExplainerStore<S>): void;
}
```

The explainer has no id. Its slug is the folder name, and the build takes it from there: the
embed entry passes it to `defineEmbed`, so the code never repeats it.

`mountUi` is for the page only: it reaches into the chapters and the prose column, and the embed
never calls it. Whatever the explainer adds to the gauge, such as the engine's cycle dial, goes
through `mountGauge` instead: the page calls it on its `[data-gauge]` and the embed on the gauge it
mounts in the host's gauge slot, after the readouts, and the function it returns removes it again.

The gauge on a stage container of at most 620px:

- The readouts are hidden.
- What `mountGauge` added stays, at least `--gauge-min-width` wide. Content that takes its width from the readouts (`width: 0; min-width: 100%`) gets its size from this.
- A gauge with nothing but readouts is hidden.
- The embed hides the whole gauge.

An explainer's presets extend `ScenePreset` from `src/core/scene/presetBinder.ts`,
which the preset binder reads (see "Scene toolkit").

`Playback` is `PlaybackState & PlaybackActions`. `createExplainerStore` in
`src/core/store.ts` implements every playback action generically from the
timeline and the presets. An explainer passes its defaults, an `extend` function
for its own fields and actions, and an optional `presetState` that maps a preset
to its own fields. The engine store adds `engineType`, `layout`,
`compressionRatio`, `setEngineType`, `setLayout` and `setCompressionRatio`.

A timeline loops by default: the phase wraps around the cycle and the scrubber
stops one step short of it, which suits a mechanism turning through a rotation.
With `loop: false` the timeline is a one-shot run with an end, such as a lightning
strike or a rocket launch: the phase is clamped to `[0, cycle]`, playback pauses
at the end, play at the end starts over from 0, the scrubber reaches the end and
the last phase stays current there. A preset's `pauseAt` and `startAt` are
wrapped or clamped the same way; `startAt` moves a chapter to its moment in the
run without stopping playback. A `pauseAt` chapter owns its pause only when it
stopped playback itself: a pause made by hand, or the one reduced motion starts
the page with, stays when the reader moves on to the next chapter.

Core mounts the shell (`src/core/mount.ts`): the dock (play, scrubber with phase
bands, status, speed slider, choices, toggles, reset camera, more), the gauge
readouts and `mountGauge`, the theme toggle, language, footer, `mountUi`, chapter actions, the full screen toggle,
the keyboard (see Keyboard below), reading-line sections and the
safe area: the dock reserves the bottom of the stage and the gauge the right, or
the top strip when the scene options set `gaugeSide: 'top'` for a wide subject.
Then it builds the scene host from the
explainer's `scene` options and the page's scheme, `activeScheme()` from `src/core/theme.ts`,
and calls `mountScene` with a `SceneShell`: viewport,
scene, camera rig, label layer, highlighter, materials, textures, stage, lighting,
`onFrame(update)` and `invalidate()`. Before the first frame the host compiles
every material in the scene with `viewport.compile`, so the shaders build in
parallel while the page stays responsive; three's shader error checks run in dev
only, since their queries stall the first frame. A dim style with `opacity` below 1
makes a dimmed material transparent, and that flip needs a second shader program.
So after the first frame, in idle time, `compileFadedVariants` in `materials.ts`
turns every opaque dimmable material transparent for one more `compileAsync` and
turns it back, and a chapter change then finds both programs ready instead of
compiling mid-frame. A part that patches a built-in material's shader goes through
`chainShaderPatch` in `shaderPatch.ts`, which keeps the earlier `onBeforeCompile` hook and
extends the program cache key, and writes shader constants with `glslFloat`. Core owns the frame loop and
draws on demand: a frame runs only when something asked for one. In a frame it
ticks the store, runs the explainer's frame updates, eases the highlighter and the
camera, hides the labels whose anchor is out of sight, renders and lays out the
labels. A store change, a camera move (orbit, zoom, damping, a tween), a resize, a
label change, a highlight fade or `invalidate()` asks for the next frame, so a
playing explainer draws every frame and a paused, still one draws nothing. A frame
update returns `true` while something it draws keeps moving on its own, such as
flowing particles or a settling ease, and the loop then draws the next frame too;
an explainer that changes the scene outside a frame and outside the store calls
`invalidate()`. `onFrame` and `viewport.onResize` return a function that
removes the listener; the unmount that `mountScene` returns calls it.

A tap waits for the task it lands in, so startup must not block the page: no task
over 200 ms on a phone. `node e2e/tools/startup.ts <base url> <slug>` measures a
page at 4x CPU slowdown and fails above that. `mountScene` may return a promise,
and a scene builds as a `Steps<T>` generator (`src/core/scene/pacing.ts`) that
`yield`s between parts: `runPaced` gives the browser a turn every 20 ms, `runNow`
runs it at once in tests, and the controller binds the store when the build
resolves. A part that is slow on its own needs splitting or a worker, which must
fall back to the main thread where workers cannot start (an embed on another
origin, the MCP app sandbox); the Tesla roadster's `pixels.worker.ts` does both.

A browser without a graphics card draws WebGL on the processor, where every pixel
costs real time. `detectRenderQuality` in `src/core/scene/renderQuality.ts` asks for a
context with `failIfMajorPerformanceCaveat`, and when the browser refuses, the
viewport drops antialiasing and caps the pixel ratio at 1. Google's page renderer is
such a browser: it draws about ten frames for each second of page time, and a page
whose frames take too long fails the URL inspection test and cannot be submitted for
indexing. The Playwright tools ask for SwiftShader by flag, which Chromium does not
count as a caveat, so tests, covers and review screenshots keep the full quality.
A scene with its own costly full-screen pass reads `viewport.quality.software` and
draws that pass smaller: the black hole's lens traces a path for every pixel, so it
gets 90,000 pixels there instead of a million.

A scene that develops its own picture (bloom, a film curve) uses a `Film`:

- `viewport.load(film)` draws every frame into `film.target`, then calls `film.develop`, which puts it on the canvas.
- Set `filmed: true`, so the canvas drops its own antialiasing, and give `film.target` its samples.
- Compile with `viewport.compile`, never `renderer.compileAsync`: a program belongs to the target it was built for.
- `explainers/volcano/src/scene/film.ts` is the reference.

The round button in the stage's top-right corner shows the model full screen
(`src/core/ui/stageExpansion.ts`). Expanding sets `data-stage-expanded` on the root,
which pins the stage over the whole viewport with the dock still at its bottom and
hides the rest of the page, and `createScrollLock` in `scrollLock.ts` fixes the body
at its scroll offset, pads it by the scrollbar's width and scrolls back to the same
spot on collapse. Where the Fullscreen API exists the stage then asks for full
screen, and `fullscreenchange` collapses it when the browser leaves full screen on
its own; where it is missing or refused, as on the iPhone, the pinned layout alone
is the full screen view, so both look the same. The viewport's resize observer
refits the renderer, the lens and the labels, and the reading-line sections ignore
chapters while the stage is expanded and measure the reading line again after it
collapses, so expanding never changes the chapter. F toggles it and Escape closes
it, and Escape passes through when nothing is expanded; these keys are `stageShortcuts` in
`stageShortcuts.ts`, which the chat widget binds to the host's display mode. The rest of the keyboard is
`createKeyHandler` in `keyboard.ts`, which the embed controller also offers as `handleKey`, so the
widget's fullscreen answers the same keys as the expanded stage. The gauge sits under the button, and the
button is 44px on a touch screen.

Chapter buttons use
`data-action="<name>" data-value="<value>"`; actions with `current` keep
`aria-pressed` in sync. A chapter with the `keyboard-only` class is hidden on
touch screens.

### Keyboard

| Key                   | Where      | Action                                              |
| --------------------- | ---------- | --------------------------------------------------- |
| Space, arrows, digits | Explainers | Play, step and speed, jump to a phase               |
| L, R                  | Explainers | Labels, camera                                      |
| F, Escape             | Explainers | Full screen                                         |
| J, K                  | Explainers | Next and previous chapter                           |
| Shift+N, Shift+P      | Explainers | Next and previous explainer, in the home page order |
| `/`                   | Home page  | Search                                              |
| Arrows                | Home page  | Over the cards, from anywhere on the page           |
| `?`                   | Both       | List of the shortcuts                               |

- The keys are the same in every explainer; an explainer never adds its own. So every dock has a `labels` toggle, and
  its hint is the only one that names a key; `shortcutHints.dom.test.ts` checks it.
- Read a key with `pageKey` in `src/core/ui/keys.ts`, never from `event.key`. It maps other keyboard layouts to the
  Latin letter in the same place and skips typing fields.
- The `?` panel (`src/core/ui/shortcuts.ts`) lists the keys of the page. Its switch turns off
  every letter, digit and symbol key, as WCAG 2.1.4 asks.

## Scene toolkit

`src/core/scene` holds what any explainer needs: viewport and CSS2D label
renderer, camera rig with tweens, orbit controls and `follow(anchor)`, `frameBox`
for fitting a box into the safe area, label layer with an overlap layout that
remembers each label's side and spot and moves it only when that spot is taken
or its home is clearly free again, so labels stay put while a part moves,
highlighter, material library, textures, lighting with its `key`, `fill` and `rim`
lights, stage grid and shadow, `PointCloud` for particles, frame loop and lens.
Shared scene helpers sit beside them: `LabelVisibility` shows only the wanted
labels that are on screen and clear of higher-priority ones, with a margin so
they do not flicker at the edge; `anchorAt` in `parts.ts` adds an empty object at
a point on a part for a label to follow; `geometry/airfoil.ts` extrudes an airfoil
blade section with `bladeGeometry`; `geometry/lathe.ts` turns a spline profile
into a solid with `sampleProfile` and `latheAlongX`; `geometry/extrude.ts` raises
a plan outline in x and z between two heights with `extrudePlan`, runs a side
profile in z and y along the x axis with `extrudeProfileAlongX`, and draws the
outlines with `roundedRectShape`, `roundedRectHole`, `planShape` and `planHole`;
`geometry/box.ts` makes an axis-aligned `box` from its bounds;
`geometry/fullscreen.ts` has the one `coveringTriangle` for full-screen passes;
`geometry/packedGrid.ts` unpacks a square grid of whole numbers, such as land
heights, from base64 with `readPackedGrid`; `whenIdle` in
`warmUp.ts` runs a task in idle time, such as an assembly's warm-up, and returns
its cancel, and `compileHidden` next to it compiles each material of the hidden
parts once. `applyLights` in `lighting.ts` sets the `key`, `fill` and `rim` lights
from an explainer's own table and returns a restore function; `aimLights` does the
same from directions and one distance. An explainer's `PartContext` extends
`MeshContext` from `meshes.ts`: `finishMesh` makes a mesh from a finish, `meshOf`
from a material, and `registered` registers and tracks a material the explainer
made. `namedGroup` in `parts.ts` makes a group with a name. `DoubleBuffer` in
`doubleBuffer.ts` gives `bindings.ts` two scene states to write in turn. `Curtain`
in `curtain.ts` closes to black over the picture of one camera by a share from 0 to
1, so that a scene can change its world behind it. The
material library caches one material per emphasis group and finish, where a
finish is a plain `MeshStandardMaterialParameters` object the explainer owns;
`register` adds a material the explainer made itself, such as points, lines or a
sprite. The highlighter dims every group except the highlighted parts;
`structure` is the group for everything that is not a part, and `backdrop`
(`UNDIMMED_GROUP`) is the group that never dims, for ground and sky. Dimming works
on tone, not opacity: it mixes a material's colour toward its own grey, darkens it
and scales its glow, down to the `DimStyle` at full dim (`DIM_STYLE`: saturation
0.25, brightness 0.45, emissive 0.2). Opacity and transparency stay the
material's own, so a translucent cloud or column of air keeps its translucency. A
style with `opacity` below 1 also fades dimmed parts, for a cutaway that must show
what sits behind a dimmed wall. The library reads a material's colour, glow and
opacity once, the first time it sees it: a part that changes its own opacity
swaps between materials, and a glow the material starts without, such as a
spark, stays the part's to drive. `groupOf(material)` returns the group a material
was made or registered for.

- A stage with several worlds (`solar-eclipse`): `WorldSwitch` in `worldSwitch.ts` times the `Curtain`, `CameraGlide` in
  `cameraGlide.ts` swings the camera round its target or turns it on the spot, and `leaveLightToTheWorlds` in `coreLook.ts`
  turns off core's lights and tone mapping.
- `prefersReducedMotion` lives in `src/core/reducedMotion.ts`; do not copy it into a package.
- `Pace` in `pace.ts` turns a scene's costly passes down while frames are slow and back up when they are quick; `inSteps` sets the order of its dials.

Every explainer gets label occlusion: the shell hides a label whose anchor sits
behind solid geometry, so a label never floats over the casing that covers its
part. `LabelOcclusion` in `labelOcclusion.ts` casts a ray from the camera to the
anchor of each label the layer shows and hides the label when a solid mesh sits in
front of the anchor. The ray looks through a material that is transparent with an
opacity below 1 (a cutaway plate, a cloud, the thermal column, gas, a dimmed part
that fades), through points, lines and sprites, through the stage, through a mesh
that opts out of frustum culling because its bounds are not kept up to date, such
as a thread, and through the labelled part itself. A mesh belongs to the part whose
group its material has in the material library, the same grouping the highlighter
dims by, so the explainers mark nothing extra. A scene whose shader discards part
of a mesh, such as a section cut, passes `occlusionHitFilter` in its scene options:
the ray then drops the hits the filter rejects and looks for the next one behind. A dense plain
mesh is tested through a bounds tree that `OcclusionRays` builds once and refits whenever the
position attribute changes, so a mesh reshaped on the CPU, such as a figure's body, stays cheap
to test. `OCCLUSION_RULE` in `occlusion.ts`
keeps a label steady: a blocker must sit 3 % of the anchor's distance in front of
it to hide the label and 1.5 % to keep it hidden, and the new verdict must hold for
0.6 s to hide the label and 0.15 s to show it again, so a part that swings past or
a grazing edge does not make it blink. The pass runs at most every fourth frame
and only when the camera, a shown anchor or the highlight moved, when the shown
labels or the anchors change, or while a verdict is pending; a label that starts
showing gets its verdict before its first frame. `update` returns `true` while a
verdict is pending or the last pass saw motion, and the shell keeps asking for
frames until it settles. `OcclusionRays` builds a bounds
tree with `three-mesh-bvh` for a mesh of 64 triangles or more the first time a ray
reaches it, one tree per pass, and leaves the geometry untouched. The layer keeps
what the policy asked for in `wanted()` and shows it minus the occluded labels;
`LabelVisibility` reads `isOccluded(id)`, so an occluded label does not crowd out
a label near it.

The explainer's `scene` options shape the world around it. A mechanism keeps the
defaults: the scheme's background, grid floor with a contact shadow, an orbit that stops
level with the target. The scene host takes the scheme as an argument and reads the
background, the grid colour, the shadow strength (`STAGE_LOOK` in `stage.ts`) and the lights
(`LIGHTING` in `lighting.ts`) from it, never from the module-level `THEME`: the light scheme
keeps the key light, raises the fill and the environment light and softens the rim and the
contact shadow, so dark parts do not read as holes on the pale stage. A diorama such as a glider over terrain turns the stage
off, sets a sky colour and fog, widens the camera planes and raises
`maxPolarAngle` past a right angle so the camera can dip below the target and
look up. The zoom range comes from the bounds a controller gives
`rig.setBounds`: from 0.3 of their radius to 1.8 times the distance that fits
them. `camera.distance` sets `min` or `max` in world units instead; the sewing
machine and the glider use it.
`highlight` tunes the dimming: the glider darkens only a little, so white
clouds and gelcoat read as shaded against the sky, and the engine and the sewing
machine fade dimmed parts so their cutaways show what is behind.

| Camera call                 | Effect                                                                          |
| --------------------------- | ------------------------------------------------------------------------------- |
| `jumpTo(pose)`              | Places the camera at once                                                       |
| `tweenTo(pose)`             | Eases the camera there; any orbit or zoom by the user cancels the tween         |
| `follow(anchor)`            | Every frame moves the camera, its target and any tween by the anchor's movement |
| `follow(null)`              | Stops following; the camera stays where it is                                   |
| `setDistanceLimits(limits)` | Zoom limits for one view over the scene ones; `{}` restores them                |

Following keeps the framing fixed relative to a moving object while the user can
still orbit and zoom. A pose passed to `jumpTo` or `tweenTo` counts from the
anchor's position at the moment of the call, so frame it around the anchor's
current position. `PointCloud` is a fixed-size buffer of coloured points drawn
with `createPointMaterial`: set points with `setPoint` and `setColor`, then call
`commit` once per frame. `dispose` frees its buffers; the material stays the
caller's to dispose.

`CameraViews` in `cameraViews.ts` turns a table of views into camera moves. A
`FramedView` fits a region along a direction with a margin; the direction may be
a record of variants, one per engine layout. A `CustomView` computes its own
pose, like the glider's chase view. `follow: true` makes the camera follow the
anchor the controller gives, and `distance` sets zoom limits while the view is
current. `region(id)` returns `null` while nothing is built, and framing then
leaves the camera alone. `regions.ts` writes a region as a `RegionSpec` of `x`,
`y` and `z` extents: `regionFromSpec` turns one into a box, and `localRegions`
looks a region up by id and moves it into its root's space.

A scene binds its presets to the store with `bindPresets(shell, store, options)`
from `presetBinder.ts`. It presents the first preset at once, eases to each new
one, reframes the current view when the reader resets the camera, and on a view
change calls `onView` and updates the labels: the preset's labels while
`view.labels` is on, pinned so crowding never hides them, and none at all while it
is off.

| Option      | Role                                                                    |
| ----------- | ----------------------------------------------------------------------- |
| `presets`   | The explainer's `ScenePreset` records                                   |
| `views`     | The controller's `CameraViews`                                          |
| `labels`    | Optional label policy; by default the label layer shows the wanted ones |
| `variant`   | Optional variant of the view directions, the engine's layout            |
| `prepare`   | Optional step before framing, so a `startAt` preset frames a fresh pose |
| `onView`    | Applies the view toggles to the scene                                   |
| `highlight` | Optional parts to highlight in place of the preset's                    |

The label layer places each label from its anchor projected with the camera and
from the size of its text, which a `ResizeObserver` measures when the text first
shows and whenever it changes with the language or a font; layout never reads the
DOM, so a frame forces no style or layout work. A new size asks for a frame.

The layout keeps labels off the stage overlays. `watchKeepOut` in `keepOut.ts` measures
the expand button, the gauge and the dock in the label frame's coordinates. It does this
only when one of them or the frame resizes, or when the stage expands or collapses; the
shell passes the areas to `labels.setKeepOut`. An explainer that draws its own boxes over
the scene passes them to `labels.setObstacles`; the layer keeps the two lists apart, so
neither caller overwrites the other. `layoutLabels` in `labelLayout.ts` places the labels in priority order (from
`createLabelVisibility`, then top to bottom). On each side it finds the free spot nearest
the label's own height, up or down with ties going down, clear of the keep-out areas, the
labels already placed and the top and bottom of the view. A label keeps its own side unless
that side has no free spot or the other side's spot is nearer by more than one label height,
so leader lines stay short. A label with no free spot on either side is hidden with
`scene-label--crowded` until a later frame has room for it, so two labels never sit on top
of each other.

`createLabelVisibility(shell, priority)` wraps `LabelVisibility` as a label
policy: it follows the viewport size, updates every frame and `dispose` removes
both listeners. It reads the anchors from the label layer, whose `anchors()`
returns the ones the last `attach` used. What only one explainer binds stays in
its `bindings.ts`: the engine rebuilds on a new layout and applies the
compression ratio, subscribed before `bindPresets` so a rebuilt engine is framed;
the glider swaps its glider type.

## Figure toolkit

`src/core/figure` is a sport-agnostic human body: Meta's MHR (Apache 2.0) reproduced in the browser with plain typed
arrays and no three.js classes. `decodeFigure(data)` turns an exported data module into a `Figure`. `Figure` reproduces
the MHR forward pass: parameter transform, forward kinematics, pose correctives and linear blend skinning.

- `figure.pose(parameters)` fills `positions` and `normals` on the CPU; `restPositions` and `indices` describe the mesh.
- `jointNames`, `jointIndex(name)`, `jointPositions`, `jointMatrices` and `jointScales` give the posed skeleton;
  `solveSkeleton(parameters)` updates only the joints; `dominantJoints()` names the strongest joint of each vertex.
- `Retargeter` (`@core/figure/retarget`) turns an explainer's own joint targets into MHR parameters, with no memory of
  the previous frame.
- The data module (`*.data.ts`, made by `scripts/human-body`) is large. Load it only with a dynamic `import()` in its
  own lazy chunk, never statically, or the JavaScript budget in the site check fails.
- `src/core/figure/body` is the three.js side, shared by the explainers that show a figure; the rest of
  `src/core/figure` stays free of three.js classes. `FigureBody` takes the part rules, the extra static vertex
  attributes and the material lookup as options. `createGarmentPatcher` takes the garment list: roughness, GLSL paint
  calls, attribute names and an optional label. `hems.ts` has the signed-distance helpers and `vertexFields`; the
  dimensions and hems of each garment stay in the explainer. `labelLayout`, `labelFields` and `labelTexture` take the
  head axes, the dimensions and the text. `PartBuilder` takes the finishes and the id type. `FigureRig` takes the
  matrix from rig to figure space and a `RigPose` (arms, legs, head; a leg may add a toe axis that bends the toes at
  the ball, an arm may add a hand shape of finger parameters by name, and the pose may give the pelvis direction,
  otherwise the pelvis follows the hips-to-shoulders line). `RestFrame`, `attachToJoint` (a per-frame updater
  for an object built in the rest pose) and `outermostHit` place things on the rest body. `src/core/rig` holds the
  pure rig helpers `solveTwoBone` and the key curves.
- Chunks: modules under `src/core/figure` and `src/core/rig` get a chunk each (`figure`, `rig`) and are never part of
  `three`, `shared`, `scene` or `embed` (`ownChunkOf` in `vite/chunks.ts`), so an explainer pays for them only when it
  imports them. Import `@core/figure/body/*` only from the explainer's lazy figure module, next to the data module,
  as the freestyle swimmer does in `loadFigure.ts`.
- Core tests that load body data run once per entry of `TEST_BODIES` (`bodies.testkit.ts`): the data loader, the vertex
  count and the fixture folders. Another body is one more entry.
- The licence text is `scripts/human-body/MHR-LICENSE.txt`; `THIRD_PARTY_NOTICES.md` carries the notice for the data.
- Clothing that hugs the skin is not extra geometry: an explainer stores per-vertex signed distances to each hem,
  measured once in the rest pose, and a material patch paints the garment colour where they are positive. Colours that
  must dim with their part are registered with the material library as colour swatches of the same group.

## Earth and Moon data

`src/core/earth` holds what every page with a globe shares: the coastlines and the 2,500 largest cities of the Earth
(`earth.data.ts`, made by `scripts/earth-data`), `readCoast` and `readCities`, which unpack them, and `landMasks.ts`, which
paints them into textures. The rest of the globe stays in the explainer. The data is large, so load it only with `await import('@core/earth/earth.data')` in the scene's
controller: it then has a lazy chunk of its own. `ownChunkOf` in `vite/chunks.ts` keeps the reader out of the `shared`
and `scene` chunks, so only the pages with a globe pay for it. `THIRD_PARTY_NOTICES.md` carries the notice.

`src/core/moon` holds the colour and the relief of the whole Moon in the same way (`moon.data.ts`, made by
`scripts/moon-data`), with `readMoon`, which turns them into two pictures. Load it with `await import('@core/moon/moon.data')`.

## UI toolkit

Core is a component and primitive toolkit. An explainer composes the components in
its markup and may add its own elements and styles beside them. A component binds
to markup that already exists in `chapters.html` through data hooks and never
builds the widget's DOM, so anything an explainer puts inside or around it stays
its own. Package CSS may extend the core classes; they are a base, not a closed
design.

`src/core/styles/prose.css` already styles what chapters share: `.chip` with its
44 px touch height, `.range-widget` with a wrapping header, and `.readouts`, the
two-column value list that becomes one column on a phone. A package's `style.css`
holds only its tones, its own widgets and real exceptions, never a copy of these
rules. A numbered `.signal-path` list is optional: import
`@core/styles/signal-path.css` and set `--signal-path-tone`.

`mountRangeWidget(root, store, options)` in `src/core/ui/rangeWidget.ts` drives a
slider with a value and readouts:

```html
<div class="range-widget">
  <div class="range-widget__header">
    <label for="stitch-length" data-i18n="…">Stitch length</label>
    <output class="number" for="stitch-length">2.5 mm</output>
  </div>
  <input id="stitch-length" type="range" class="range" data-control="stitch-length" />
  <div class="range-widget__scale" aria-hidden="true">…</div>
  <dl class="range-widget__readouts">
    <div>
      <dt data-i18n="…">Stitches per cm</dt>
      <dd data-readout="stitch-density">4</dd>
    </div>
  </dl>
</div>
```

| Option              | Role                                                                       |
| ------------------- | -------------------------------------------------------------------------- |
| `control`           | The slider's `data-control` value                                          |
| `range`             | `min`, `max` and `step` of the slider                                      |
| `select`            | A tuple from the store, compared shallowly; a change re-renders the widget |
| `value`             | The slider position for the selected tuple                                 |
| `format`            | Text for the `<output for>` and the slider's `aria-valuetext`              |
| `set`               | Writes the slider position to the store on input                           |
| `readouts`          | Optional `data-readout` id to text, looked up inside the widget            |
| `after`             | Optional hook with the tuple, the state and the widget element, run last   |
| `refreshIntervalMs` | Optional; renders at most once per interval while the tuple keeps changing |

The widget re-renders on mount, when the tuple changes and when the language
changes. It needs the slider and the `.range-widget` around it; the output, the
scale and the readouts are optional. `after` covers what the component does not:
the helicopter sets `data-tendency` on its result, the engine lights the
typical-ratio band under its slider. The glider sets `--readout-min-width` on
`.range-widget` to fit three readouts in a row. On a touch screen the slider is
44px tall. A control the component does not fit is
written from the same primitives: `configureRange`, `showRangeValue`,
`rangeFraction` and `toPercent` in `range.ts`, `watch`, `watchLocalized` and
`watchShallowLocalized` in `subscribe.ts`, `requireElement`, `queryAll` and
`setText` in `dom.ts`.

Helpers that more than one explainer's widgets share:

- `CanvasSurface` in `src/core/ui/canvasSurface.ts` sizes a chart canvas to its CSS width and
  the pixel ratio, paints it only while it is near the screen and reads its font once per size
  and language; `canvasFont` and `widestText` lay out its labels.
- `fitToShownHeight` in `src/core/ui/fittedSurface.ts` is a `CanvasSurface` for a canvas whose height the stylesheet sets;
  `strokeLine` and `fillDot` in `canvasPen.ts` draw on it, and `recordDrawing` in `drawing.testkit.ts` records what was drawn.
- `disposeAll` in `src/core/ui/disposers.ts` folds a list of `Disposer` functions into one, so a
  mount can hand back a single unmount.
- `mountLiveReadouts(root, store, readouts)` in `src/core/ui/liveReadouts.ts` keeps each
  `data-readout` element in a chapter showing its text from the store, in the current language,
  and hands back one unmount.
- `steadyText(element, rehearse)` in `src/core/ui/steadyText.ts` keeps the text around a changing
  value still. It reserves room, with hidden copies in the same grid cell, for every text the value
  takes over a cycle, so a longer one never pushes the page down while someone reads.
  `mountLiveReadouts` and `mountRangeWidget` use it, and `store.rehearse(preset)` gives them the
  states of a cycle. New text in a chapter that follows the phase goes through one of these two, never
  through a bare `setText`. A readout function reads only the state it is given.
- `viewToggle(view, icon)` in `src/core/ui/viewToggles.ts` makes a dock toggle with its
  text keys, and `LABELS_ICON` in `src/core/ui/icons.ts` is the icon of the labels toggle.
- `createPhases(ids, ranges, tones)` in `src/core/ui/phases.ts` makes the phases of a timeline and
  `partInfo(ids, leftParts)` in `src/core/explainer.ts` the label key and side of each part.
- `chapterElement(root, preset)` in `src/core/ui/sections.ts` finds the chapter of a preset.
- `withAlpha` in `src/core/color.ts` turns a `#rrggbb` theme colour into an `rgb()` string with
  an alpha, for canvas fills and bands.
- `slowMotionFactor(speed, realTimeSpeed, base)` in `src/core/playback.ts` gives how many times
  slower than real life a speed stop plays, dividing by `base` (2 unless given) at every stop up to
  the explainer's real time stop.

The dock's jump chips sit under the scrubber's coloured bands. `phaseColumns` in
`src/core/ui/phases.ts` gives each phase a grid column sized by its share of the
cycle, and the dock sets it as `--phase-columns`. `--phase-min-width` on
`.phase-buttons` is `max-content`, so a chip never cuts its label: where a short
phase has no room for it, its chip is a little wider than its band. When the
chips together are wider than the scrubber, as with many phases or long labels,
`mountDock` calls `wrapPhaseButtons` (`src/core/ui/phaseWrap.ts`), which sets
`data-wrap` on the group: the chips flow onto a second row at their full width,
left aligned, so no label is cut and the dock never spills past the stage, on the
page and in the embed. A chip's accessible name is its visible label; `jumpLabelKey` becomes its `title`. When
`timeline.phases` is a getter that returns another array, the chips, the bands and the digit keys
follow it; phases with an empty `jumpLabelKey` leave the last ones in place. The dock
stays hidden until `mountDock` has added the explainer's choices and toggles, so it
never grows in front of the reader.

## Build

`vite/explainerPages.ts` reads every `explainers/*/explainer.json` in the
`config` hook, writes the generated pages (`vite/sitePages.ts`) and registers them,
with the root `index.html`, as Rollup inputs. In dev it serves each explainer's
`public/` under `/<slug>/` with `sirv`, redirects a page path without its trailing
slash and regenerates the pages when a manifest, chapters, sources, locale, template, partial
or the root `index.html` is added, changed or removed. A failed regeneration is
logged and shown in the error overlay, and the next change retries it. At build it
emits the same files into `dist/<slug>/`. It also serves
`virtual:explainer-catalogue`: newest first, one card per explainer with its slug,
tags, cover, languages and publish date. The title, eyebrow and summary of each
card live in one lazily loaded module per language,
`virtual:explainer-catalogue/<code>`, which the home page fetches only when it has
to render a language other than the prerendered one (plus English for the
fallback). The build prerenders the catalogue from the same data.

Every page is prerendered in every language it ships. English stays at `/<slug>/`
and `/`; any other language lives at `/<lang>/<slug>/` and `/<lang>/`, where the
catalogue exists in every site language and an explainer in the languages its
manifest lists. `languagePath` in `src/core/i18n/paths.ts` owns this scheme for the
build and the runtime. A page is rendered in two steps:

1. `vite/page.ts` expands the `<!-- partial:name -->` markers and fills the
   `{{token}}` values of `src/core/page.html` or the root `index.html`: `lang`, the
   translated title, description, eyebrow and tagline, the document title
   (`documentTitle`: `page.metaTitle` with the explainer's title, "How a solar panel works ·
   What makes it tick", or `catalogue.metaTitle`), the catalogue path in the
   page's language (`catalogueUrl`, `/` or `/<lang>/`), the canonical URL of the page
   itself, `og:locale` with the other languages as alternates, the Open Graph and
   Twitter tags (`og:type` is `article` on an explainer page, with its dates as
   `article:published_time` and `article:modified_time`, and `website` on the catalogue), one `<link rel="alternate" hreflang>` per language variant plus
   `x-default` for the English page, the JSON-LD, and the cover with its alt text
   (`stage.coverAlt` with the title) in a `<noscript>` inside `#scene`, so a reader or
   crawler without scripts sees the model as a still image. The footer's
   `{{languageLinks}}` lists one `<a hreflang lang>` per language the page ships, with the
   native language names from `src/core/i18n/languages.ts` and `aria-current="page"` on the
   page's own language, so the HTML links every language version without scripts.
   On a catalogue page the grid itself is prerendered too (see "Catalogue").
   On an explainer page `{{sources}}` holds the "Sources" section that `vite/sources.ts`
   renders from the explainer's `sources.json`, a numbered list of links, each with its publisher
   and the host it leads to. A missing file, a source without a title, a publisher or an
   https link, or a link listed twice, fails the build. `.github/workflows/sources.yml`
   checks every listed link each Saturday with lychee and reports the dead ones in one issue,
   "Broken source links"; on a pull request that changes the workflow or `.lycheeignore` it fails
   the check instead. A 403, 406, 429 or 503 counts as alive, since many publishers block
   scripts, and a timeout alone does not open the issue. The links that failed are checked again
   ten minutes later and only that second result counts. `.lycheeignore` lists the hosts that
   refuse the connection from GitHub's servers.
   That check shows only that a server answers. `node e2e/tools/sources.ts <out dir> [slug]...`
   opens each link in Chromium as a reader would, saves a screenshot of the page, and names the
   links that fail, show an error status, take over 10 s, hold little text or
   carry another title.
   The head's `{{languageRedirect}}` holds the inline language redirect on an English page
   (see "Translations") and nothing elsewhere. `{{analytics}}` holds the GoatCounter script
   tag built by `analyticsTag` in `vite/head.ts` from `ANALYTICS` in `vite/site.ts`; the 404
   page has none. `{{scheme}}`, on every page including the 404, holds
   the two `theme-color` tags, one per `prefers-color-scheme`, and the inline scheme script that
   `vite/schemeScript.ts` bundles from `src/core/schemeScript.ts`. Before any style loads, it sets
   `data-theme` on `<html>` to the reader's stored choice (`wmit-theme` in local storage) or else
   the system scheme, dark when neither is known, and points both `theme-color` tags at a stored
   choice. The theme toggle in the header (`mountThemeToggle` in `src/core/ui/themeToggle.ts`,
   on every page with the header) stores the other scheme and reloads the page: the scheme is
   fixed for a page's lifetime, since the explainers read their three.js colours from `THEME`
   once, when their modules load. The catalogue has no scene, so it passes `IN_PLACE` and
   switches without a reload.
2. `vite/translateHtml.ts` parses the result with `node-html-parser` and translates
   every `data-i18n` (as text), `data-i18n-html` (as markup) and `data-i18n-attr`
   element, in that order, the way `translateDom` does at runtime. A `data-i18n` element
   may carry `data-i18n-values="name:key"`, which fills the `{{name}}` placeholder with the
   translation of `key`; the `<title>` composes the explainer's title this way, so an
   in-place language switch sets the same composed title. The markers stay,
   so the runtime can still switch languages. `vite/i18n.ts` builds an i18next
   instance per page from the same resources the runtime loads, the core locale
   merged with the explainer locale and English as the fallback, and the same
   options from `src/core/i18n/config.ts`, so interpolation and placeholders behave
   identically.

The about page is a site page like the catalogue: `src/site/about/page.html` is
rendered by `renderAbout` in `vite/page.ts` into `about/` and `<lang>/about/` for every
site language, with the site's social image, a `WebPage` and `AboutPage` JSON-LD node
dated from git like an explainer (`vite/about.ts` loads the template, the locales and the
dates), a breadcrumb from the catalogue, the language redirect on the English page and
a link to the issue tracker (`ISSUES_URL` in `vite/site.ts`). Its copy lives in `src/site/about/locales/*.json` under `about.*`, one
file per site language, so it never joins the core dictionary that every page loads; a
test keeps every language on the English keys and `about.description` within the
snippet limit. `src/site/about/main.ts` mounts the shell (language dropdown, site links,
footer) with those locales, the English copy bundled and the others as chunks, which
`vite/preloads.ts` preloads on a translated about page. The shared footer links the about
page in the page's language through `{{aboutUrl}}` and `data-about-link`, which
`mountSiteLinks` keeps pointed at it the way it does the catalogue link.

The root `404.html` is filled the same way in English, like the root `index.html` in
`transformIndexHtml`, and is a Rollup input, so it is emitted as `dist/404.html`, which
GitHub Pages serves for every missing path; the dev server serves it at `/404.html`. It
has the masthead with the site link, `notFound.title` and `notFound.text`, a link to the
catalogue and the shared footer, whose language links lead to the catalogue in every
language. It carries `<meta name="robots" content="noindex">`, no canonical link and no
script but the scheme script, stays out of the sitemap, and imports the core and catalogue styles inside an
inline `<style>`, which Vite inlines, so the page needs no other request and never joins
the `shared` chunk.

Only the HTML is per language. Every language page of an explainer loads the same
`/<slug>/main.ts`, and every catalogue page loads `/src/site/main.ts`, so the
scripts, styles and images are shared. Code used by two pages is split into
three chunks. `three` is Three.js without the addons that only one explainer imports; those go
in that explainer's chunk (`isExplainerOnlyPackage`). `scene` is `src/core/scene`, `three-mesh-bvh` and
every core module that imports them, such as `mount.ts`: `dependsOn` in
`vite/chunks.ts` follows a module's static imports. `shared` is the rest of
`src/core`, `node_modules` and Vite's helpers, so it never imports `scene` or
`three`, and the catalogue loads neither. Both groups are limited to `src/core`,
`node_modules` and Vite's helpers: with several pages per explainer, "used by two
pages" no longer means "used by two explainers".

The generated `<slug>/main.ts` imports the explainer's `en.json` and passes
`mountExplainer` a loader per shipped language: `en` resolves the bundled copy,
every other language is a dynamic `import()`, so Vite emits one chunk per language
and the page chunk carries English only. Vite preloads static imports only, so at
build `vite/preloads.ts` puts a `<link rel="modulepreload">` before the module
scripts of every page in another language for each language chunk it loads on
start: the explainer's locale and the core locale, or the core locale alone on a
catalogue page. The same file adds the font preloads. The dev server goes without both.

### Crawl files and structured data

`vite/crawl.ts` builds `sitemap.xml` and `robots.txt` from the manifests: they are
emitted at build and served by the dev server, never committed. The sitemap lists
every page in every language, each with `xhtml:link` alternates for all its language
variants and `x-default`, and a `lastmod`: an explainer page's `dateModified`, and for
the catalogue the newest `dateModified` among the explainers. `robots.txt` allows
every crawler, keeps it out of the published sources in `/embed/v1/explainers/` and points at the
sitemap. `public/favicon.ico` holds the favicon at 16 and
32 pixels for browsers and crawlers that ask for it: `scripts/social-images.sh` renders
`public/favicon.svg` at both sizes and `scripts/favicon-ico.ts` packs the PNG files with
`encodeIco` from `vite/ico.ts`. Every page links it after the SVG icon.

### Feeds

`vite/feed.ts` builds one RSS 2.0 feed per site language: `feed.xml` for English and
`<code>/feed.xml` for the others. Each feed lists the explainers that ship its language,
newest first in catalogue order, with the translated title and summary, the page URL as a
permalink, the `datePublished` and the tags. The channel takes the catalogue's translated
title and tagline and is dated by the newest explainer. Every page advertises the feed of its
language with a `<link rel="alternate" type="application/rss+xml">` in the head, and the
footer links it. `vite/siteFiles.ts` joins the crawl files and the feeds into the one list the
plugin emits at build and serves in dev; none of them is committed. `vite/xml.ts` holds the
escaping and nesting both share.

`vite/structuredData.ts` writes the JSON-LD, a `@graph` on every page that starts with
the same `WebSite` node, whose `@id` is `https://whatmakesittick.github.io/#website`; every
page points at it with `isPartOf`. Its `sameAs` is the YouTube channel, `YOUTUBE_URL` in
`vite/site.ts`, which the header and the shared footer link too. An explainer page is a `WebPage` and
`TechArticle` with its translated title and description, its own URL, `inLanguage`,
the author, `datePublished` and `dateModified`, and as `image` the social image
(1200 × 630) and the cover (932 × 699). A `BreadcrumbList` leads from the catalogue in the
page's language to the explainer. `vite/dates.ts` reads them with
git: the first and the last commit that touched `explainers/<slug>/`, leaving out the card's
`card.json`, cover and clip. Without git
history, or in a shallow clone, both fall back to the build date, which is why the
workflows check out with `fetch-depth: 0`. Each catalogue page is a `CollectionPage` in
its language whose `mainEntity` is an `ItemList` of the explainers in catalogue order,
newest first, each linked to its page in the catalogue's language, or in English when the
explainer does not ship it.

### Site check

`vite/siteCheckPlugin.ts` reads `dist/` after every build and fails it when a page breaks a
rule in `vite/siteCheck.ts`: the `lang` of the page, a title with the site name, a
description within `descriptionLimit` of its language, the canonical URL, hreflang links with
`x-default` and the page itself, one JSON-LD block that parses, one `h1`, a `theme-color` tag
per scheme and the scheme script after them and before any style or module script, no external
stylesheet and no Google Fonts host, exactly one GoatCounter script, a gzipped JavaScript budget (`JS_BUDGET_GZIP`, summed
over the module scripts and preloads of the page and their static imports, with the smaller
`site` budget on the catalogue and the about page), no three.js chunk
on a site page, a font preload with `crossorigin` on every page, one speculation rules block that
prefetches and does not prerender, engine chunks named on a catalogue page only and all built,
a `modulepreload` on every
translated page, one card per explainer on the
catalogue, the noscript cover and the more-explainers links on an explainer page, a sitemap
that lists exactly the built pages, a feed link to the page language on every page, a feed per
language that lists exactly its built explainers, `robots.txt`, a `noindex` 404 page with no script but the scheme script and a
real `favicon.ico`. It reads the redirect stubs apart from the pages and checks that each one
leads to a built page, names it as canonical, is `noindex` and loads no script, and that every
alias in the embed manifest has its module, its stub and a built target, with the same aliases in
every catalogue module. When it fails, fix the page rather than the rule, and raise a budget only
with a measurement.

Before the build, `vite/slugHistory.ts` lists the explainer folders at the fork point of `HEAD`
with `origin/main` (`git merge-base`, then `git ls-tree`). A slug there that is no explainer now,
no former slug and not in `vite/removedSlugs.json` fails the build with a message that says what
to add. Without `origin/main` or the history to find the fork point, as in a shallow clone, the
check is skipped with a note. The checks and deploy workflows check out with `fetch-depth: 0`,
so they run it.

## Catalogue

The catalogue is prerendered into `[data-catalogue]`: a row of tag chips and one
flat grid of cards, newest first by `compareNewestFirst` from
`src/core/manifest.ts`, the same order the build uses for the `ItemList`.
`renderCatalogueGrid` in `src/site/catalogueMarkup.ts` writes it as a string
without touching the DOM, so the build and the runtime share one renderer:
`vite/page.ts` fills the grid of every catalogue page in its language, and at
runtime `src/site` hydrates it, binding the chips to the cards already there. The
grid carries its language in `data-language`; the runtime renders it again only
when that is not the page's language, as after an old `?lang=` link.

- Card: an `a.card` with the cover, the title and a two-line summary. Its tags are buttons
  beside the link in the `li`, never inside it. A phone shows only the cover and the title.
- Covers are 932 × 699 and say so in `width` and `height`. The first four load with
  `fetchpriority="high"`, the rest lazily.
- Clip: `card.mp4`, a silent 4 s loop, plays over the cover when a mouse rests on the card or the
  keyboard reaches it. Nothing is fetched before that. Touch, reduced motion, data saver and 2G
  get no clip. `mountCardClips` plays it for any link that holds a `[data-clip]` cover.
- `node e2e/tools/card.ts <slug>...` renders both from `card.json`, with the dev server running.
  The cover is the first picture of the clip, so never replace one without the other.
- Filter: by `TAG_GROUPS`, not by single tags. Physics and optics are in no group.
- One group at a time. The selected chip pressed again, or "All", clears it. Cards are hidden,
  not rebuilt, and every chip keeps `aria-pressed`.
- A filter chip prints its number of cards from `data-count`. The numbers follow the search,
  and a chip with none is disabled.
- Search: `src/site/search.ts`, over the card's text, `data-eyebrow` and `data-topic`. Every
  word must match, case and accents are ignored, and matches in the title, eyebrow or topic
  come first.
- The search form is static markup in the masthead row of `index.html`. Below 800 px it is a
  button that opens into the field and hides the header controls. While a query is set the
  root carries `data-searching`, and a phone hides the hero.
- URL: `?tag=<group>` and `?q=<words>`, written with `replaceState` and read on load on every
  language page. A tag of a group opens that group, an unknown one is dropped. The language
  dropdown and the language redirect keep the query.

Every page links back to the catalogue: the explainer masthead shows the site name
as a link above the eyebrow, and the shared footer has an "All explainers" link
(`footer.catalogue`) and an "About" link (`footer.about`). They carry
`data-catalogue-link` and `data-about-link`. The build fills their `href` with the
page in the page's language, and at runtime `mountSiteLinks` from
`src/core/ui/siteLinks.ts` points them at `sitePageHref` from
`src/core/i18n/paths.ts`, which adds the base path and keeps a `?lang=` query, so an
English page translated by the query opens the English catalogue or about page in
the same language.

The header controls (`src/core/partials/header-actions.html`) are the theme toggle, the
language select and the GitHub and YouTube links, on one line from 320 px up at the normal
text size. `.masthead-row` is a size container: the two links show their labels together when it is at least 38rem wide, enough
for the eyebrow beside all four controls, and only their icons below that. The width of the row
decides, not that of the window, since the column of an explainer is narrower on a desktop
than on a tablet. `e2e/masthead.spec.ts` checks the row from 320 to 1440 px.

Explainers also link to each other. After the chapters, every explainer page ends
with "More explainers" (`page.moreExplainers`): three other explainers as small
cards with the cover and the title in the page's language, each linked like a
catalogue card, to its page in that language when it ships it and to the English
page otherwise. `pickMoreExplainers` in `vite/moreExplainers.ts` ranks the others
by how many tags they share with the page, the newest first among equals. The
build fills the list into the `{{moreExplainers}}` hook of `src/core/page.html`
with the cover and link helpers of `src/site/catalogueMarkup.ts`. The runtime
only plays the clip of a card, as on the catalogue.

### Hero loop

The catalogue masthead shows a silent loop of a turbofan that comes apart. It is decoration:
hidden from assistive technology and without a link.

- The files are in `public/hero/`, one set per scheme: the video, a poster (its first frame) and a still (the engine apart). Each render has the `--page` colour of its scheme as its ground and a keyframe every 10 frames; keep both in a new render.
- `index.html` holds one `<picture>` per scheme and `src/site/hero.css` hides the one not in use. The loop stands beside the text from 760px. It may reach `--reach-above` over the row and `--reach-below` under it and sets the height of the row with the rest, so it stays clear of the header controls and the tag filter in every language.
- `src/site/heroLoop.ts` adds the video over the poster once the page is idle, pauses it out of view and swaps it when `data-theme` changes. With reduced motion, data saver or a 2G connection there is the still and no video.
- `src/site/scrub.ts` lets a mouse drive the video: the pointer's horizontal position sets the time.

## Translations

i18next with `en` as fallback. Core and explainer copy in `en` ships with the page;
every other language is a separate chunk, loaded for the detected language before
the page mounts and for a new language when the reader picks it. `initI18n` takes
the explainer's `LocaleLoaders`, one `() => Promise<Dictionary>` per language, and
loads the core locales the same way. A language's resources are the deep merge of
the core and the explainer dictionaries; an explainer key wins over a core key,
which is how the engine names its stage and dock. Each language loads once;
`setLanguage` switches after the load, and a language the explainer does not ship
falls back to its `en` copy. An explainer must ship `en.json`; any other language
it ships must have the same keys, placeholders and markup, which a test enforces
per explainer. The catalogue reads `meta.title`, `meta.eyebrow` and `meta.summary`
of every explainer from `virtual:explainer-catalogue/<code>`, and the page head uses
`meta.title` and `meta.description`, with `page.metaTitle` around the title in the
`<title>`.

The build prerenders each language (see "Build"), so the HTML a crawler fetches is
already in the page's language. Detection prefers the `/<lang>/` path prefix, then
the `?lang=` query, kept for old links and translated at runtime, then the stored
choice and the browser language. Detection never stores what it finds, so a visit
to a shared `/uk/` link does not change later visits; only the language dropdown
writes the stored choice. On an English URL without `?lang=`, when the stored
choice or the browser picks another language the page ships, the page opens that
language page with `location.replace` from an inline script at the top of its
head, before any style, font or module loads, so the reader never sees the English
page first and the back button still works. The script is
`src/core/i18n/redirectScript.ts`, bundled and minified by `vite/redirectScript.ts`
with the site's base path to under 1 kB; it reads the page's languages from its
own `data-languages` attribute and decides with `languagePageUrl` and
`languagePageToOpen` from `src/core/i18n/redirect.ts`. A test runs the bundled
script itself. A language page carries no redirect, so the English page redirects
at most once, and a crawler with an English browser and nothing stored stays on
the English page. The language dropdown opens the same page in the
chosen language with a full navigation, to `/<lang>/<slug>/` or to the English page
for `en`, so the URL, the head and the content always agree. It stores the choice
first, so picking English on an English URL is not overridden by an earlier
language; the footer's language links store the language they open in the same way
(`mountFooter`). A language the page does not ship switches in place instead. Catalogue
cards link to the explainer in the current language when it ships it, and to the
English page otherwise.

## Conventions

Kept from the engine: TypeScript strict, ESLint and Prettier over the repository,
Vitest for pure modules, happy-dom for `*.dom.test.ts` files, no comments by
default, no all-caps text, `data-i18n`, `data-i18n-html`, `data-i18n-attr` and
`data-i18n-values` for copy, test helpers that several explainers use in `page.testkit.ts` (`src/core/ui`: `click`,
`readout`, `slide`, `chips`) and `lighting.testkit.ts`, `stages.testkit.ts` (`src/core/scene`), tokens in `src/core/styles/tokens.css` mirrored by `src/core/theme.ts`. Modules shared with the Vite config
(`vite/`, `src/core/manifest.ts`) import with explicit `.ts` extensions.

Two TypeScript versions are installed. `tsc` is TypeScript 7 (`@typescript/native`). The name `typescript` points to
version 6 (`@typescript/typescript6`), because typescript-eslint needs its API. Drop the alias when typescript-eslint
supports version 7.

`src/core/style.css` imports the parts of `src/core/styles/` in cascade order: tokens, base,
primitives, layout, the full screen toggle (`stage-expand.css`, which the chat widget reuses), controls, the phone dock rules under `(max-width: 899px)`, prose, and the
touch sizes of the controls under `(pointer: coarse)`. The controls parts style only the dock and
the gauge, so the embed reuses them; a rule for the page goes into the page parts.

Fonts are self-hosted. `src/core/style.css` imports Source Serif 4 and Source Sans 3
(both variable) and IBM Plex Mono 400 and 500 from Fontsource, so Vite emits hashed woff2
files and each page downloads only the `unicode-range` subsets its text uses. Chinese and
Japanese pages keep Source Serif 4 and Source Sans 3 for Latin glyphs and use the system CJK
fonts for the rest. No page loads fonts from a third party.

Font loading:

- Every page preloads the Latin files of Source Sans 3 and Source Serif 4 (`fontFiles` in `vite/preloads.ts`), so they load with the stylesheet, not after it.
- A Ukrainian page also preloads their Cyrillic files.
- IBM Plex Mono is not preloaded.
- Language names in the select and the footer list use `--font-system`. Otherwise "Українська" pulls the Cyrillic file into every page.

Page prefetch:

- Every page carries one speculation rules block (`speculationRulesTag` in `vite/preloads.ts`).
- The browser fetches a page of the site when the reader hovers or presses its link, so the click opens it from memory.
- Links to files and links inside the same page are left out.
- The rules prefetch and never prerender. A prerender would start the scene and count a visit.
- A browser without speculation rules ignores the block.

Engine fetch from the catalogue:

- Every explainer loads the `three` and `scene` chunks, about 200 kB gzipped. The catalogue fetches them ahead, so a card opens with the engine in the cache.
- The build names the two chunks in a `<meta name="engine-chunks">` tag on catalogue pages (`engineFiles` in `vite/preloads.ts`). No other page gets the tag.
- `src/site/warmEngine.ts` adds one `<link rel="prefetch">` per chunk after the page has loaded and the browser is idle, so the engine never competes with the page.
- A browser without `prefetch` gets `modulepreload`.
- A reader on data saver or a 2G connection gets no link.
- The links use `crossorigin`, as the module scripts do.
- The chunks are not module scripts or module preloads of the page, so the rule "no three.js chunk on a site page" holds.

Small stylesheets go into the page (`vite/inlineStyles.ts`):

- A stylesheet of at most `INLINE_STYLE_LIMIT` bytes replaces its link with a `<style>` element, and its file leaves `dist/`.
- A stylesheet that a script names stays a link, as `scene.css` does. Vite would add the link again for a lazy chunk, and the styles would load twice.
- A stylesheet with a `url()` stays a link. Its paths would resolve against the page.

`npm run test:e2e` runs the Playwright smoke test in `e2e/` against `vite preview`
of `dist/`, so build first and run `npx playwright install chromium` once. Chromium
draws WebGL in software, so the test sticks to what catches a broken page. At
desktop and iPhone 13 sizes, the phone at one device pixel per point, it opens every
explainer in English, walks its chapters and stops the scrubber mid-cycle, then loads
its last language once at `/<lang>/<slug>/`; one explainer is also opened through an
old `?lang=` link, and the catalogue and the about page in English and in the last site language. It
fails on page or console errors, untranslated copy, overflow, empty readouts, labels
over the dock or broken cards. A run takes about three minutes; CI runs it only by
hand, from the Smoke test workflow, and keeps the report when it fails.

## Video

`node e2e/tools/video.ts <storyboard.json> <out.mp4> [--draft]` renders an explainer into a
narrated video; the `explainer-video` skill in `.claude/skills/` describes the storyboard and
the steps.

The tool drives the page through `window.wmitDirector`, which `src/core/scene/director.ts` sets
in the dev server only, so it runs against `npx vite`. That file declares the part of the scene
shell the tool uses: changing that part fails the type check.

## Embed

The site build also emits every explainer as an ES module, `/embed/v1/<slug>.js`, for pages
outside the site such as a chat widget. It exports `apiVersion` (1), `slug` and
`mount(container, options)`; the contract is `src/core/embed/contract.ts`. `mount` resolves to a
controller once the first frame is drawn: `info` (its `language`, title, chapters with their
paragraphs, phases, speed, toggles and choices, all in that language), `getState` and `subscribe`,
`setChapter`, `play`, `pause`, `togglePlaying`, `seek`, `setSpeed`, `setView`, `setChoice`,
`resetCamera`, `handleKey`, `setLanguage` and `dispose`, which unmounts the scene, releases the WebGL context
and removes the styles it added. `/embed/v1/manifest.json` lists the explainers with their covers,
topics and chapter titles, in English: `embedManifest` takes them from the catalogue entries that
`vite/catalogue.ts` builds for the MCP server and the chat widget, with the types, `plainText` and
`localizeEntry` in `vite/catalogueModel.ts`, which the widget bundles too.

The `language` option takes a language code or a BCP 47 tag (`de`, `pt-BR`, `zh-Hans-CN`);
`resolveLanguage` in `src/core/i18n/languages.ts` keeps its base language when the site ships it
and falls back to English otherwise. Without the option the embed is in English whatever the
browser prefers, as before. `mount` loads the dictionaries before it describes the explainer.
`controller.setLanguage(language)` resolves to the language it settled on once the dictionaries
are loaded, the controls are translated again and `info` is replaced; subscribers then get a state
whose `phaseLabel` is in the new language. Each language is the core and the explainer dictionary
merged, and a key a language lacks falls back to English (`fallbackLng`). The English dictionaries
are in the module; the others are the same dynamic chunks the pages load, fetched only when a
language is asked for. `handleKey(event)` runs the page's keyboard on the store (space,
arrows, digits for phases, L and R, never F or Escape) and
returns whether it used the key.

The `theme` option takes `'light'` or `'dark'`; without it, or with any other value, the embed
is dark, as before. `mountEmbed` sets `data-theme` on the container and the control slots, which
the scoped tokens key off, and passes the scheme to the scene host, so the stage, the lights,
the scene labels and the controls follow it; `dispose` restores the attribute the host had. An
explainer's own three.js colours come from `THEME`, which resolves once from the host page's
root when the explainer's modules load, so they follow the root's `data-theme`, not the option.

`mountEmbed` in `src/core/embed/mount.ts` does what `mountExplainer` does for a page, minus the
page: `useLanguage` from `src/core/i18n/embedded.ts` sets the core and explainer strings in the
asked language without detection, the container and the control slots get a matching `lang`
attribute, the store applies the requested chapter before the scene exists, so the camera starts
there, and the scene host mounts into the given container. A host may pass
`ui: { dock, gauge }`, two empty elements inside its `[data-stage]`: the embed fills them with the
`dock` and `gauge` partials, binds them with `mountDock`, `mountReadouts` and the explainer's `mountGauge` and drops the
language select. Their styles are the controls parts of the stylesheet, nested under `[data-embed-ui]`, with
the phone dock rules keyed to an `embed-dock` container of at most 459px instead of the viewport.
The scene styles and an explainer's `style.css` are added as `<style data-embed-styles>` elements
while a scene is mounted, with the tokens scoped onto a light scene container so its labels
follow the light scheme; a dark container keeps the host's own values for them. The embed loads the latin Source Sans 3, Source Serif 4 and IBM Plex Mono files the pages use, and their
Cyrillic files only for Ukrainian; Japanese and Chinese use system fonts, as on the pages.
On a stage container of at most 620px the embed hides the whole gauge.

A page mounts one embedded explainer at a time: the embeds share one i18next instance, and mounting
another explainer replaces the dictionaries of the previous one (`adopt` in
`src/core/i18n/embedded.ts`). The chat widget mounts one at a time.

The build adds one entry per explainer (`vite/embed.ts`), generated from its manifest and the
chapter outline of `chapters.html` (`vite/chapterOutline.ts`). The embeds share the `three`,
`scene` and `shared` chunks and each explainer's own chunk with the pages, so a reader who has
visited the site has them cached. A core module that only one page and its embed load stays out of
the shared chunks (`sharedByPages` in `vite/chunks.ts`), and the embed runtime is a chunk of its
own, so a page loads no embed code. The site check also checks an embed per explainer, its
JavaScript budget (`JS_BUDGET_GZIP.embed`) and the manifest. `mcp/` builds the MCP server and the
chat widget on these modules.

The chat widget is a module here too, `/embed/v1/widget.js`. `npm run build:widget`, the last step
of `npm run build`, bundles `mcp/widget/` into that file: the Preact UI, its
styles (added as a `<style data-wmit-widget>` element), the ext-apps bridge and the English strings;
the strings of every other language are a `widget-<lang>-<hash>.js` chunk next to it, loaded when
first asked for. The catalogue the widget shows is not in the bundle. The site build publishes it
as one plain ES module per language, `/embed/v1/catalogue/<lang>.js`, whose default export lists
each explainer's slug, title, eyebrow, summary, tags, cover and chapter titles, and the taglines
(`embedCatalogueFiles` in `vite/embedCatalogue.ts`). The widget cannot `fetch` JSON (the resource
declares no `connectDomains`), but it may `import()` a script from the asset origin. The site
check wants a module per language that lists exactly the built explainers, within
`JS_BUDGET_GZIP.catalogue`.
Chat hosts cache the `ui://` resource until the connector is reconnected, so the resource is only a
loader, `mcp/widget/loader.html` (at most 8 KB): it reads the asset base from its
`wmit-asset-base` meta tag, imports `<asset base>widget.js` and calls
`start(root, { assetBase, inbox, loaderVersion })`, so a UI change ships with the site deploy. Until
the module takes over, the loader keeps every `message` event the host window sends; the module's
transport attaches its own listener, then calls `inbox.take()`, which stops the buffer and returns
the events, and dispatches them again on `window` in their order, so a tool input or result that
arrives while the module loads is not lost. If the import or `start` fails, the loader shows the
site's name, a plain link to the explainer on the site and a retry button, and greets the host
itself so the frame gets a size.

Within `v1`, a few names are stable: `/embed/v1/widget.js`, `/embed/v1/<slug>.js` for every
explainer in the manifest and for every former slug, `manifest.json`, `catalogue/<lang>.js` for
every site language, `fonts/<file>.woff2` and `explainers/<slug>/` for current slugs. The fields
of a catalogue module only grow. Never rename or remove an export, a `MountOptions` field or a DOM
attribute a widget relies on. A breaking change goes to `/embed/v2/`, next to `v1`. The hashed
chunks the entries import, in `/assets/` and `widget-<lang>-<hash>.js`, change with each deploy.
A slug may be removed or renamed: the site check wants the manifest to list exactly the built
explainers, and a rename keeps the old name working. `aliasModules` in `vite/embed.ts` writes
`/embed/v1/<old>.js` as `export * from "./<new>.js"`, so a widget or page that still imports the
old name mounts the renamed explainer, whose `slug` export is the new one. `manifest.json` and
every catalogue module carry `aliases`, a map from each former slug to the current one. The server
and the widget resolve a slug through it before they use it, and the widget also learns a rename
when a module it loaded by an old name mounts another slug. `explainers/<old>/` is not copied: the
server resolves the alias before it reads the files, and the published `explainer.json` names the
new slug, so a copy under the old folder would not parse. Covers are not copied either: a widget
takes the cover path from the catalogue, which names the hashed file of the current build.
`stableFontFiles` in `vite/embed.ts` copies the embed fonts to `/embed/v1/fonts/<file>.woff2`
under their fontsource names (the list is `EMBED_FONTS` in `src/core/embed/fontFiles.ts`: the
latin and Cyrillic files of Source Sans 3 and Source Serif 4, and of IBM Plex Mono 400 and 500), and
`vite/embed.test.ts` checks that they are in `dist/`. The build also publishes each explainer's
`explainer.json`, `chapters.html` and
`locales/<code>.json` verbatim under `/embed/v1/explainers/<slug>/` (`embedSourceFiles` in
`vite/embed.ts`), so the MCP server reads them from the site; they are part of `v1`. Their fields
and keys only grow, so the server reads them leniently (`parsePublishedManifest` in
`vite/manifestSchema.ts` drops a tag or language code it does not know).

A deploy replaces the whole site, and GitHub Pages sends `Cache-Control: max-age=600` for every
file, so for up to ten minutes a browser can hold an entry whose hashed chunks are gone, and a
widget mounted before the deploy keeps the old chunk names. The widget recovers instead of
relying on old files. `SceneSession` in `mcp/widget/src/scene.ts` imports the entry once more with
a `?v=<time>` query (`freshQuery`) when loading or mounting it fails, and mounts a fresh entry at
the same state when `setLanguage` fails. `createPacks` takes a widget language that fails to load
from a fresh `widget.js?v=<time>`, through its `languageData` export. `createCatalogues` in
`mcp/widget/src/catalogue.ts` imports a catalogue module once more with the query when it fails,
and again when the user moves into the strip or the picker: at once after a first load that may
have come from the cache, then at most every five minutes (`CATALOGUE_REFRESH_MS`). So a widget
that stays open across a deploy shows the explainers published since. `loadFonts` lists the stable
copy in `/embed/v1/fonts/` as the second source of each face, and the widget hides a cover that
does not load. When the fresh attempt fails too, the stage shows its error with a retry and a link
to the explainer on the site.

The loader stays cached in chat hosts long after a release, and a deploy never refreshes it. Within `v1`, the entry
name `/embed/v1/widget.js` (not hashed, so a stale copy lives at most as long as the host's HTTP
cache), the `start(root, options)` export, the `assetBase`, `inbox` and `loaderVersion` options, the
inbox contract above and the `wmit-asset-base` meta tag stay backward
compatible: a new option is optional, and the module works with every loader version still
installed. `LOADER_VERSION` in `mcp/shared/loader.ts` numbers the loader. Changing the loader is a
breaking event: it reaches a user only when their host reads the resource again, which in Claude
means reconnecting the connector.
