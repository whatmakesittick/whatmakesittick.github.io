# Architecture

- One repository, one website, many explainers. An explainer is a content package under `explainers/<slug>/`, built into a page at `/<slug>/`.
- `src/core` is the app, `vite/` the build, `src/site` the catalogue and the about page.
- The types and the tests are the reference. This file holds the rules and the pointers that the code does not state.

## What to read

Work on an explainer needs only these sections. Look up the rest when a question comes up.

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
| `src/core/`               | Everything an explainer builds on                                               |
| `src/core/page.html`      | The explainer page template: masthead, stage, gauge, dock, prose column, footer |
| `src/core/partials/`      | Markup shared by the template, the catalogue and the embed: dock, gauge, footer |
| `src/core/styles/`        | The stylesheet in parts, imported in cascade order by `src/core/style.css`      |
| `src/core/locales/*.json` | Shell strings only: controls, footer, header chrome, keyboard, catalogue        |
| `src/core/embed/`         | The embed API: one explainer mounted into another page                          |
| `explainers/<slug>/`      | One folder per explainer                                                        |
| `vite/`                   | The `explainerPages` plugin: manifests, language pages, crawl files, catalogue  |
| `e2e/`                    | Browser smoke test run by Playwright against the production build, and tools    |
| `mcp/`                    | The MCP app: server and chat widget built on the embeds, see `mcp/README.md`    |
| `public/`                 | Site-wide static files: favicon, icons, web manifest, link preview, hero loop   |
| `scripts/`                | `social-images.sh` renders the icons, `favicon.ico` and `scripts/cards/*.html`  |
| `.github/workflows/`      | `ci.yml` on pull requests, `deploy.yml` on `main`, `smoke.yml` each Monday      |

Generated pages:

- The plugin writes them at build and dev time, and they are never committed: `<slug>/index.html`, `<slug>/main.ts`, `<lang>/index.html`, `<lang>/<slug>/index.html`, `about/index.html` and `<lang>/about/index.html`.
- Each generated folder holds a `.gitignore` with `*` and an empty `.explainer-page` marker. Generation removes marked folders whose page is gone, never removes an unmarked folder and refuses to write into one that holds files it did not write.
- Prettier and ESLint skip the generated files, so a root folder that holds them is always a generated page.

## Explainer package

```
explainers/<slug>/
  explainer.json      slug, tags, topic, cover, entry, chapters, locales, social, formerSlugs
  chapters.html       the prose column: <section class="chapter" data-preset="…"> blocks
  sources.json        the sources behind the copy, [{ title, publisher, url }]
  locales/<code>.json everything the explainer says, with meta.title, meta.eyebrow, meta.tagline,
                      meta.description, meta.summary and the optional meta.socialAlt
  card.json           the scene of the catalogue card, read by e2e/tools/card.ts
  src/index.ts        export default defineExplainer({ … }), imports src/style.css
  src/style.css       styles for the explainer's own widgets and tones
  src/model/          pure simulation, unit tested
  src/state/          store extension and presets
  src/timeline.ts     the Timeline: cycle, loop, phases, speed range, formatting
  src/scene/          geometry, assembly or diorama, controller, regions, camera view table
  src/ui/             dock choices and toggles, readouts, chapter actions, widgets
  public/             cover, card.mp4, social card and other static files, served under /<slug>/
```

Manifest (`explainer.json`). The build validates it and fails with the manifest's path:

- `slug` is the folder name. The code has no other id. It must not be a root folder (`assets`, `src`, `public`), a name published from the root `public/` (`hero`, `icons`, `social`), a language code or `about` (`src/core/pages.ts`).
- `tags`: at least one, none twice, each from `TAGS` in `src/core/manifest.ts`, and at least one inside a group of `TAG_GROUPS`.
- A new tag group goes into `TAG_GROUPS` and, as `catalogue.tags.<id>`, into all eight core locales in the same change. A test enforces it.
- `topic` is one short English noun phrase for the thing, as people say it ("car engine", "MQ-9 Reaper drone"). The MCP tool description and `/embed/v1/manifest.json` carry it.
- `cover` and `social.image` are paths inside `public/`. The cover is 932 × 699, the social image 1200 × 630.
- The page head describes the social image with `meta.socialAlt` of the page's locale, or with `social.alt` when the locale has none.

Rename or remove:

- Rename: move the folder, set `slug` and add the old slug to `formerSlugs`. Nothing else changes. Keep the list forever. A former slug follows the slug rules and belongs to one explainer only.
- From the list the build keeps the old name working: an alias module and the `aliases` for the embed (`vite/slugAliases.ts`), and a redirect stub for every old page in every language (`vite/redirects.ts`). A stub is `noindex`, has no script and stays out of the sitemap, the feeds and the hreflang links.
- An explainer removed for good goes into `vite/removedSlugs.json`.
- `vite/slugHistory.ts` fails the build when a slug from the fork point with `origin/main` is gone and is in neither list. A shallow clone skips this check.

Core helpers:

- Import core through `@core/*`, which is `src/core/*`. A package has no tooling of its own.
- A helper that a second explainer needs moves to core instead of being copied. The package keeps its own data: dimensions, finishes, segment counts, part geometry.

| Module                    | Has                                                                                                                                          |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `@core/math`              | `clamp`, `lerp`, `smoothstep`, `easeInOutCubic`, `wrapInto`, `wrapAngle`, `FULL_TURN`, `HALF_TURN`, `QUARTER_TURN`, `toRadians`, `toDegrees` |
| `@core/random`            | `seededRandom`                                                                                                                               |
| `@core/path`              | `Route`, `line`, `arc`, `poseAlong`, `rampedShare`, for a ground track                                                                       |
| `@core/format`            | `formatNumber`, `formatFixed`, `formatSignificant`, `formatCompact`, `formatSigned`                                                          |
| `@core/color`             | `withAlpha`: a `#rrggbb` theme colour as `rgb()` with an alpha, for canvas fills                                                             |
| `@core/playback`          | `slowMotionFactor`: how many times slower than real life a speed stop plays                                                                  |
| `@core/reducedMotion`     | `prefersReducedMotion`                                                                                                                       |
| `@core/scene`, `@core/ui` | See "Scene toolkit" and "UI toolkit"                                                                                                         |

## Contract

The types are the contract: `Explainer`, `Timeline`, `Preset` and `Playback` in `src/core/explainer.ts`, `SceneOptions` and `SceneShell` in `src/core/scene/shell.ts`, `ScenePreset` in `src/core/scene/presetBinder.ts`. What they do not say:

Store and timeline:

- `createExplainerStore` in `src/core/store.ts` implements every playback action from the timeline and the presets. An explainer passes its defaults, `extend` for its own fields and actions, and an optional `presetState` that maps a preset to its own fields.
- `speed` is in the explainer's own unit, such as rpm, and `rate` turns it into phase units per second.
- `step` pauses. `jumpToPhase` pauses at the start of the phase. `setSpeed` clamps to `timeline.speed`. `nudge` is the arrow keys, `coarse` with Shift.
- `formatPhase` is the short text ("402°"), `describePhase` the scrubber's value text ("402°, power stroke"). `formatInputs` lists the other values both read, and a change re-renders them at the same phase.
- `phases` may be a getter that returns another array. The chips, the bands and the digit keys follow it, and phases with an empty `jumpLabelKey` leave the last ones in place. A `tone` is a CSS colour.
- A timeline loops by default: the phase wraps below `cycle`. `loop: false` is a one-shot run: the phase is clamped to the cycle, playback pauses at the end, and play at the end starts over.
- `pauseAt` pauses there, and the next preset without it resumes. A pause made by hand or by reduced motion stays. `startAt` seeks there and keeps the playing state.
- Chapter `data-preset` values are checked against `presets`. `parts` are the labels and the highlight groups.

Page and embed:

- `mountUi` is for the page only: it reaches into the chapters. The embed never calls it.
- What an explainer adds to the gauge goes through `mountGauge`. The page and the embed both call it after the readouts, and the function it returns removes it.
- On a stage container of at most 620px the readouts are hidden, and so is a gauge with nothing else. What `mountGauge` added stays, at least `--gauge-min-width` wide. Content that takes its width from the readouts (`width: 0; min-width: 100%`) gets its size from that. The embed hides the whole gauge.
- The dock reserves the bottom of the stage and the gauge the right, or the top strip with `gaugeSide: 'top'` for a wide subject.
- Chapter buttons use `data-action="<name>" data-value="<value>"`. An action with `current` keeps `aria-pressed` in sync.
- A chapter with the `keyboard-only` class is hidden on touch screens.

Frame loop (`src/core/mount.ts` mounts the shell and owns the loop):

- Core draws on demand. A store change, a camera move, a resize, a label change, a highlight fade or `invalidate()` asks for the next frame. A paused, still explainer draws nothing.
- A frame update returns `true` only while something it draws keeps moving on its own, such as particles or a settling ease.
- An explainer that changes the scene outside a frame and outside the store calls `invalidate()`.
- `onFrame` and `viewport.onResize` return a function that removes the listener. The unmount that `mountScene` returns calls it.

Shaders:

- The host compiles every material with `viewport.compile` before the first frame, and in idle time the transparent variant of every dimmable one (`compileFadedVariants`), so a chapter change never compiles mid-frame. Three's shader error checks run in dev only.
- A part that patches a built-in material's shader goes through `chainShaderPatch` in `shaderPatch.ts` and writes shader constants with `glslFloat`.

Startup:

- No task over 200 ms on a phone, since a tap waits for the task it lands in. `node e2e/tools/startup.ts <base url> <slug>` measures a page at 4x CPU slowdown and fails above that.
- `mountScene` may return a promise. A scene builds as a `Steps<T>` generator (`src/core/scene/pacing.ts`) that yields between parts: `runPaced` gives the browser a turn every 20 ms, `runNow` runs it at once in tests. The controller binds the store when the build resolves.
- A part that is slow on its own needs splitting or a worker. A worker must fall back to the main thread, because it cannot start in an embed on another origin or in the MCP app sandbox. `pixels.worker.ts` in `tesla-flying-roadster` is the reference.

Software WebGL:

- `detectRenderQuality` in `src/core/scene/renderQuality.ts`: in a browser without a graphics card the viewport drops antialiasing and caps the pixel ratio at 1. Google's page renderer is such a browser, and a page whose frames take too long there fails the URL inspection test.
- A scene with its own costly full-screen pass reads `viewport.quality.software` and draws that pass smaller.
- The Playwright tools ask for SwiftShader by flag, which does not count as software, so tests, covers and screenshots keep the full quality.

A scene that develops its own picture (bloom, a film curve) uses a `Film`:

- `viewport.load(film)` draws every frame into `film.target`, then calls `film.develop`, which puts it on the canvas.
- Set `filmed: true`, so the canvas drops its own antialiasing, and give `film.target` its samples.
- Compile with `viewport.compile`, never `renderer.compileAsync`: a program belongs to the target it was built for.
- `explainers/volcano/src/scene/film.ts` is the reference.

Full screen stage (`src/core/ui/stageExpansion.ts`):

- Expanding pins the stage over the viewport (`data-stage-expanded`). Where the Fullscreen API is missing or refused, as on the iPhone, that alone is the full screen view, so both look the same.
- Expanding never changes the chapter or the scroll position. The gauge sits under the expand button.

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

- The keys are the same in every explainer, and an explainer never adds its own. So every dock has a `labels` toggle, and its hint is the only one that names a key. `shortcutHints.dom.test.ts` checks it.
- Read a key with `pageKey` in `src/core/ui/keys.ts`, never from `event.key`. It maps other keyboard layouts to the Latin letter in the same place and skips typing fields.
- The `?` panel (`src/core/ui/shortcuts.ts`) lists the keys of the page. Its switch turns off every letter, digit and symbol key, as WCAG 2.1.4 asks.
- F and Escape are `stageShortcuts` in `stageShortcuts.ts`, which the chat widget binds to the host's display mode. Escape passes through when nothing is expanded.
- The other keys are `createKeyHandler` in `keyboard.ts`. The embed controller offers them, without F and Escape, as `handleKey`, which returns whether it used the key.

## Scene toolkit

`SceneShell` gives a scene the viewport, the camera rig, the label layer, the highlighter, the material library, the textures, the stage and the lighting. Shared helpers in `src/core/scene`:

| Need                                          | Helper                                                                             | File                                              |
| --------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------- |
| A label anchor on a part, a named group       | `anchorAt`, `namedGroup`                                                           | `parts.ts`                                        |
| Meshes from finishes                          | `MeshContext`, which a `PartContext` extends: `finishMesh`, `meshOf`, `registered` | `meshes.ts`                                       |
| An airfoil blade section                      | `bladeGeometry`                                                                    | `geometry/airfoil.ts`                             |
| A solid from a spline profile                 | `sampleProfile`, `latheAlongX`                                                     | `geometry/lathe.ts`                               |
| A plan outline raised between two heights     | `extrudePlan`                                                                      | `geometry/extrude.ts`                             |
| A side profile run along the x axis           | `extrudeProfileAlongX`                                                             | `geometry/extrude.ts`                             |
| Outlines for both                             | `roundedRectShape`, `roundedRectHole`, `planShape`, `planHole`                     | `geometry/extrude.ts`                             |
| An axis-aligned box from its bounds           | `box`                                                                              | `geometry/box.ts`                                 |
| Several geometries as one                     | `mergeParts`: keeps the index if every part has one, drops unshared attributes     | `geometry/merge.ts`                               |
| The triangle of a full-screen pass            | `coveringTriangle`                                                                 | `geometry/fullscreen.ts`                          |
| A grid of whole numbers, packed as base64     | `readPackedGrid`                                                                   | `geometry/packedGrid.ts`                          |
| Particles                                     | `PointCloud` with `createPointMaterial`                                            | `pointCloud.ts`                                   |
| Lights from a table or from directions        | `applyLights`, `aimLights`, which return a restore function                        | `lighting.ts`                                     |
| Work in idle time, compiling hidden parts     | `whenIdle`, which returns its cancel, and `compileHidden`                          | `warmUp.ts`                                       |
| Two scene states written in turn              | `DoubleBuffer`                                                                     | `doubleBuffer.ts`                                 |
| A black curtain over one camera's picture     | `Curtain`                                                                          | `curtain.ts`                                      |
| Several worlds on one stage (`solar-eclipse`) | `WorldSwitch`, `CameraGlide`, `leaveLightToTheWorlds`                              | `worldSwitch.ts`, `cameraGlide.ts`, `coreLook.ts` |
| Costly passes that follow the frame rate      | `Pace`, with `inSteps` for the order of its dials                                  | `pace.ts`                                         |
| A box fitted into the safe area               | `frameBox`                                                                         | `frameBox.ts`                                     |

- `PointCloud`: set points with `setPoint` and `setColor`, then call `commit` once per frame. `dispose` frees its buffers, and the material stays the caller's to dispose.

Materials and highlight:

- The material library caches one material per emphasis group and finish. A finish is a plain `MeshStandardMaterialParameters` object that the explainer owns.
- `register` adds a material the explainer made itself, such as points, lines or a sprite. `groupOf(material)` returns its group.
- The highlighter dims every group except the highlighted parts. `structure` is the group for everything that is not a part. `backdrop` (`UNDIMMED_GROUP`) never dims: ground and sky.
- Dimming changes tone, not opacity (`DIM_STYLE`), so a translucent cloud stays translucent. A style with `opacity` below 1 also fades dimmed parts, for a cutaway that must show what sits behind a wall.
- The library reads a material's colour, glow and opacity once, when it first sees it. So a part that changes its own opacity swaps between materials, and a glow the material starts without stays the part's to drive.

Labels:

- The layout (`labelLayout.ts`) remembers each label's side and spot, so labels stay put while a part moves. It never reads the DOM in a frame.
- Two labels never overlap: a label with no free spot is hidden (`scene-label--crowded`) until there is room.
- The shell keeps labels off the expand button, the gauge and the dock (`watchKeepOut` in `keepOut.ts`, `labels.setKeepOut`). An explainer that draws its own boxes over the scene passes them to `labels.setObstacles`.
- Every explainer gets occlusion (`labelOcclusion.ts`): a label whose anchor sits behind solid geometry is hidden. `OCCLUSION_RULE` in `occlusion.ts` holds the margins and the delays that keep it from blinking.
- The ray looks through a transparent material with an opacity below 1, points, lines, sprites, the stage, a mesh that opts out of frustum culling, and the labelled part itself. A mesh belongs to the part of its material's group, so an explainer marks nothing extra.
- A scene whose shader discards part of a mesh, such as a section cut, passes `occlusionHitFilter` in its scene options.
- `createLabelVisibility(shell, priority)` is the label policy that shows only the wanted labels that are on screen and clear of higher-priority ones. Its `dispose` removes the listeners.

Scene options:

- The defaults suit a mechanism: the scheme's background, a grid floor with a contact shadow, an orbit that stops level with the target.
- A diorama turns `stage` off, sets a sky colour and fog, widens the camera planes and raises `maxPolarAngle` past a right angle, so the camera can look up from below the target.
- The zoom range comes from the bounds a controller gives `rig.setBounds`: from 0.3 of their radius to 1.8 times the distance that fits them. `camera.distance` sets `min` or `max` in world units instead.
- `highlight` tunes the dimming: the `dim` style and the `undimmed` groups.
- Core reads the background, the grid, the shadow (`stage.ts`) and the lights (`LIGHTING` in `lighting.ts`) from the scheme the scene host is given, never from the module-level `THEME`.

| Camera call                 | Effect                                                                          |
| --------------------------- | ------------------------------------------------------------------------------- |
| `jumpTo(pose)`              | Places the camera at once                                                       |
| `tweenTo(pose)`             | Eases the camera there; any orbit or zoom by the user cancels the tween         |
| `follow(anchor)`            | Every frame moves the camera, its target and any tween by the anchor's movement |
| `follow(null)`              | Stops following; the camera stays where it is                                   |
| `setDistanceLimits(limits)` | Zoom limits for one view over the scene ones; `{}` restores them                |

- While following, the user can still orbit and zoom. A pose passed to `jumpTo` or `tweenTo` counts from the anchor's position at the moment of the call.

Camera views and presets:

- `CameraViews` in `cameraViews.ts` turns a table of views into camera moves. A `FramedView` fits a region along a direction with a margin, and the direction may be a record of variants. A `CustomView` computes its own pose.
- `follow: true` makes the camera follow the anchor the controller gives. `distance` sets zoom limits while the view is current.
- `region(id)` returns `null` while nothing is built, and framing then leaves the camera alone. `regions.ts` writes a region as a `RegionSpec` of `x`, `y` and `z` extents.
- `bindPresets(shell, store, options)` in `presetBinder.ts` presents the first preset at once, eases to each new one and reframes the view when the reader resets the camera. Its `prepare` option runs before framing, so a `startAt` preset frames a fresh pose.
- It shows the preset's labels while `view.labels` is on, pinned so crowding never hides them, and none while it is off.
- What only one explainer binds stays in its `bindings.ts`. A binding that rebuilds the scene subscribes before `bindPresets`, so the rebuilt scene is framed.

## Figure toolkit

- `src/core/figure` is a human body for any sport: Meta's MHR (Apache 2.0) in plain typed arrays, with no three.js classes. `decodeFigure(data)` turns a data module into a `Figure`.
- `figure.pose(parameters)` fills `positions` and `normals` on the CPU. `solveSkeleton(parameters)` updates only the joints.
- `Retargeter` (`@core/figure/retarget`) turns an explainer's own joint targets into MHR parameters, with no memory of the previous frame.
- `src/core/figure/body` is the three.js side: `FigureBody`, `FigureRig`, `PartBuilder`, `createGarmentPatcher`, the hem helpers in `hems.ts`, the label helpers, `RestFrame`, `attachToJoint` and `outermostHit`. They take the explainer's part rules, finishes, garments and dimensions as options, and that data stays in the explainer.
- `src/core/rig` has the pure rig helpers: `solveTwoBone` and the key curves.
- Clothing that hugs the skin is not extra geometry. The explainer stores per-vertex signed distances to each hem, measured once in the rest pose, and a material patch paints the garment where they are positive.
- Colours that must dim with their part are registered with the material library as colour swatches of the same group.
- The data module (`*.data.ts`, made by `scripts/human-body`) is large. Load it only with a dynamic `import()`, never statically, or the JavaScript budget fails.
- `src/core/figure` and `src/core/rig` get a chunk each (`ownChunkOf` in `vite/chunks.ts`), so only the explainers that import them pay for them. Import `@core/figure/body/*` only from the explainer's lazy figure module, next to the data module, as `loadFigure.ts` in `freestyle-swim` does.
- Core tests that load body data run once per entry of `TEST_BODIES` (`bodies.testkit.ts`). Another body is one more entry.
- The licence text is `scripts/human-body/MHR-LICENSE.txt`. `THIRD_PARTY_NOTICES.md` carries the notice for the data.

## Earth and Moon data

- `src/core/earth`: the coastlines and the 2,500 largest cities (`earth.data.ts`, made by `scripts/earth-data`), `readCoast` and `readCities`, which unpack them, and `landMasks.ts`, which paints them into textures. The rest of a globe stays in the explainer.
- `src/core/moon`: the colour and the relief of the whole Moon (`moon.data.ts`, made by `scripts/moon-data`), and `readMoon`, which turns them into two pictures.
- Both are large. Load them only with `await import('@core/earth/earth.data')` or `await import('@core/moon/moon.data')` in the scene's controller, so each is a lazy chunk and only the pages that use it pay for it.
- `THIRD_PARTY_NOTICES.md` carries the notices.

## UI toolkit

- A core component binds to markup that already exists in `chapters.html`, through data hooks. It never builds the widget's DOM, so an explainer may add its own elements and styles inside or around it.
- `src/core/styles/prose.css` styles what chapters share: `.chip` with its 44 px touch height, `.range-widget` and `.readouts`, the value list in two columns, or one on a phone.
- A package's `style.css` holds only its tones, its own widgets and real exceptions. It may extend the core classes, never copy them.
- A numbered `.signal-path` list is optional: import `@core/styles/signal-path.css` and set `--signal-path-tone`.

`mountRangeWidget(root, store, options)` in `src/core/ui/rangeWidget.ts` drives a slider with a value and readouts:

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

- The widget needs the slider and the `.range-widget` around it. The output, the scale and the readouts are optional.
- It renders on mount, when the tuple changes and when the language changes. `after` covers what the component does not.
- `--readout-min-width` on `.range-widget` sets how many readouts fit in a row. On a touch screen the slider is 44px tall.
- A control that the component does not fit is written from the same primitives in `src/core/ui`.

| Helper                                                           | File in `src/core/ui`                | Use                                                             |
| ---------------------------------------------------------------- | ------------------------------------ | --------------------------------------------------------------- |
| `configureRange`, `showRangeValue`, `rangeFraction`, `toPercent` | `range.ts`                           | The parts of a slider                                           |
| `watch`, `watchLocalized`, `watchShallowLocalized`               | `subscribe.ts`                       | Follow the store, and the language                              |
| `requireElement`, `queryAll`, `setText`                          | `dom.ts`                             | Find and fill elements                                          |
| `mountLiveReadouts(root, store, readouts)`                       | `liveReadouts.ts`                    | Keeps each `data-readout` of a chapter showing its text         |
| `steadyText(element, rehearse)`                                  | `steadyText.ts`                      | Reserves room for every text a value takes over a cycle         |
| `CanvasSurface`, `canvasFont`, `widestText`                      | `canvasSurface.ts`                   | A chart canvas, painted only while it is near the screen        |
| `fitToShownHeight`                                               | `fittedSurface.ts`                   | A `CanvasSurface` whose height the stylesheet sets              |
| `strokeLine`, `fillDot`, `recordDrawing`                         | `canvasPen.ts`, `drawing.testkit.ts` | Its pen, and the recorder for tests                             |
| `disposeAll`                                                     | `disposers.ts`                       | Folds a list of `Disposer` functions into one unmount           |
| `viewToggle(view, icon)`, `LABELS_ICON`                          | `viewToggles.ts`, `icons.ts`         | A dock toggle with its text keys, the icon of the labels toggle |
| `createPhases(ids, ranges, tones)`                               | `phases.ts`                          | The phases of a timeline                                        |
| `chapterElement(root, preset)`                                   | `sections.ts`                        | The chapter of a preset                                         |
| `partInfo(ids, leftParts)`                                       | `src/core/explainer.ts`              | The label key and the side of each part                         |

- New text in a chapter that follows the phase goes through `mountLiveReadouts` or `mountRangeWidget`, never through a bare `setText`. Both use `steadyText`, so a longer text never pushes the page down while someone reads.
- `store.rehearse(preset)` gives them the states of a cycle, so a readout function reads only the state it is given.

Phase chips in the dock:

- A chip sits under its band of the scrubber and never cuts its label. When the chips are wider than the scrubber, `wrapPhaseButtons` (`phaseWrap.ts`) moves them onto a second row, so the dock never spills past the stage.
- A chip's accessible name is its visible label. `jumpLabelKey` becomes its `title`.
- The dock stays hidden until `mountDock` has added the explainer's choices and toggles, so it never grows in front of the reader.

## Build

- `vite/explainerPages.ts` reads every `explainers/*/explainer.json`, writes the generated pages (`vite/sitePages.ts`) and registers them as Rollup inputs. In dev it serves each explainer's `public/` under `/<slug>/` and regenerates the pages on a change.
- `virtual:explainer-catalogue` has one card per explainer, newest first. `virtual:explainer-catalogue/<code>` has the card texts of one language, loaded lazily.
- Every page is prerendered in every language it ships: English at `/<slug>/` and `/`, any other language at `/<lang>/<slug>/` and `/<lang>/`. `languagePath` in `src/core/i18n/paths.ts` owns this scheme for the build and the runtime.
- Only the HTML is per language. Every language page of an explainer loads the same `/<slug>/main.ts`.
- `vite/page.ts` expands the `<!-- partial:name -->` markers and fills the `{{token}}` values of the template. Then `vite/translateHtml.ts` translates every `data-i18n`, `data-i18n-html` and `data-i18n-attr` element, in that order, as `translateDom` does at runtime. The markers stay, so the runtime can still switch languages.
- `vite/i18n.ts` builds i18next from the same resources and options (`src/core/i18n/config.ts`) as the runtime, so both render the same text.
- `data-i18n-values="name:key"` fills the `{{name}}` placeholder with the translation of `key`. The `<title>` composes the explainer's title this way.
- `vite/preloads.ts` adds a `modulepreload` for the language chunks of a translated page. The dev server goes without it.
- The about page (`src/site/about/`) keeps its copy in its own locales under `about.*`, never in the core dictionary that every page loads.
- `404.html` is filled in English: `noindex`, inline styles, no analytics and no script but the scheme script.
- Site-wide settings, such as the analytics and the outside links, are in `vite/site.ts`.

Sources:

- `vite/sources.ts` renders the "Sources" section from `sources.json`. A missing file, a source without a title, a publisher or an https link, or a link listed twice fails the build.
- `.github/workflows/sources.yml` checks every link each Saturday with lychee and reports the dead ones in one issue, "Broken source links". A 403, 406, 429 or 503 counts as alive, since many publishers block scripts. `.lycheeignore` lists the hosts that refuse GitHub's servers.
- `node e2e/tools/sources.ts <out dir> [slug]...` opens each link in Chromium as a reader would, saves a screenshot and names the links that fail, are slow, hold little text or carry another title.

Scheme:

- The inline scheme script (`src/core/schemeScript.ts`, bundled by `vite/schemeScript.ts`) sets `data-theme` on `<html>` before any style loads: the stored choice (`wmit-theme`), else the system scheme, else dark.
- The scheme is fixed for a page's lifetime, since the explainers read their three.js colours from `THEME` once, when their modules load. So the theme toggle stores the other scheme and reloads the page. The catalogue has no scene, so it passes `IN_PLACE` and switches without a reload.

Chunks (`vite/chunks.ts`):

| Chunk    | Holds                                                                                          |
| -------- | ---------------------------------------------------------------------------------------------- |
| `three`  | Three.js. An addon that only one explainer imports goes into that explainer's chunk            |
| `scene`  | `src/core/scene`, `three-mesh-bvh` and every core module that imports them, such as `mount.ts` |
| `shared` | The rest of `src/core`, `node_modules` and Vite's helpers. It never imports `scene` or `three` |

- The catalogue loads neither `scene` nor `three`.

### Crawl files and structured data

- `vite/crawl.ts` builds `sitemap.xml` and `robots.txt` from the manifests, and `vite/structuredData.ts` the JSON-LD. `robots.txt` keeps crawlers out of `/embed/v1/explainers/`.
- `vite/dates.ts` reads `datePublished` and `dateModified` from git: the first and the last commit that touched `explainers/<slug>/`, leaving out `card.json`, the cover and the clip.
- Without git history both dates fall back to the build date, and the slug history check is skipped. So the workflows check out with `fetch-depth: 0`.
- `scripts/social-images.sh` renders `public/favicon.svg` at 16 and 32 pixels, and `scripts/favicon-ico.ts` packs them into `public/favicon.ico`.

### Feeds

- `vite/feed.ts` builds one RSS 2.0 feed per site language: `feed.xml` for English, `<code>/feed.xml` for the others. Each lists the explainers that ship its language, newest first.
- `vite/siteFiles.ts` joins the crawl files and the feeds into the one list the plugin emits at build and serves in dev. None is committed.

### Site check

- `vite/siteCheckPlugin.ts` reads `dist/` after every build and fails it when a page breaks a rule in `vite/siteCheck.ts`.
- When it fails, fix the page, not the rule. Raise a budget only with a measurement.
- Every page: `lang`, a title with the site name, a description within `descriptionLimit` of its language, the canonical and hreflang links, one JSON-LD block that parses, one `h1`.
- Every page: the gzipped JavaScript budget `JS_BUDGET_GZIP`, summed over the module scripts and preloads of the page and their static imports. Site pages have the smaller `site` budget and no three.js chunk.
- Every page: the scheme script before any style or module script, no external stylesheet, no Google Fonts host, exactly one GoatCounter script, a font preload, a feed link, one speculation rules block.
- An explainer page: the noscript cover and the more-explainers links.
- Also the sitemap, the feeds, `robots.txt`, the 404 page, the redirect stubs, the aliases and the embed files with their budgets.

## Catalogue

- The catalogue is prerendered into `[data-catalogue]`: a row of tag chips and one flat grid of cards, newest first by `compareNewestFirst` in `src/core/manifest.ts`.
- `renderCatalogueGrid` in `src/site/catalogueMarkup.ts` writes it as a string, so the build and the runtime share one renderer. The runtime hydrates the grid and renders it again only when `data-language` is not the page's language.
- Card: an `a.card` with the cover, the title and a two-line summary. Its tags are buttons beside the link in the `li`, never inside it. A phone shows only the cover and the title.
- A card links to the explainer in the page's language when it ships it, and to the English page otherwise.
- Covers say their size in `width` and `height`. The first four load with `fetchpriority="high"`, the rest lazily.
- Clip: `card.mp4`, a silent 4 s loop, plays over the cover when a mouse rests on the card or the keyboard reaches it (`mountCardClips`). Nothing is fetched before that. Touch, reduced motion, data saver and 2G get no clip.
- `node e2e/tools/card.ts <slug>...` renders the cover and the clip from `card.json`, with the dev server running. The cover is the first picture of the clip, so never replace one without the other.
- Filter: by `TAG_GROUPS`, not by single tags, one group at a time. Cards are hidden, not rebuilt, and every chip keeps `aria-pressed`. A chip prints its number of cards from `data-count`, which follows the search.
- Search: `src/site/search.ts`, over the card's text, `data-eyebrow` and `data-topic`. The form is static markup in the masthead row of `index.html`, and below 800 px a button that opens into the field.
- URL: `?tag=<group>` and `?q=<words>`, written with `replaceState` and read on load on every language page. The language dropdown and the language redirect keep the query.
- Links back: the site name in the explainer masthead and the footer's "All explainers" and "About" links carry `data-catalogue-link` and `data-about-link`. The build fills them for the page's language, and `mountSiteLinks` keeps a `?lang=` query on them.
- Header controls (`src/core/partials/header-actions.html`): on one line from 320 px up. `.masthead-row` is a size container, so the width of the row decides whether the two links show their labels, not that of the window. `e2e/masthead.spec.ts` checks it from 320 to 1440 px.
- "More explainers": every explainer page ends with three others as small cards. `pickMoreExplainers` in `vite/moreExplainers.ts` ranks them by shared tags, the newest first among equals.

### Hero loop

- The catalogue masthead shows a silent loop of a turbofan that comes apart. It is decoration: hidden from assistive technology and without a link.
- The files are in `public/hero/`, one set per scheme: the video, a poster (its first frame) and a still (the engine apart). Each render has the `--page` colour of its scheme as its ground and a keyframe every 10 frames. Keep both in a new render.
- `index.html` holds one `<picture>` per scheme. The loop may reach `--reach-above` over the row and `--reach-below` under it, so it stays clear of the header controls and the tag filter in every language.
- `src/site/heroLoop.ts` adds the video over the poster once the page is idle and swaps it when `data-theme` changes. Reduced motion, data saver and 2G get the still. `src/site/scrub.ts` lets a mouse drive the video.

## Translations

- i18next with `en` as the fallback. The `en` copy ships with the page. Every other language is a chunk, loaded before the page mounts.
- A language's resources are the deep merge of the core and the explainer dictionaries. An explainer key wins over a core key.
- An explainer must ship `en.json`. Any other language it ships must have the same keys, placeholders and markup, which a test enforces per explainer.
- The catalogue reads `meta.title`, `meta.eyebrow` and `meta.summary`. The page head uses `meta.title` and `meta.description`, with `page.metaTitle` around the title in the `<title>`.
- Detection order: the `/<lang>/` path prefix, the `?lang=` query of old links, the stored choice, the browser language.
- Detection never stores what it finds, so a visit to a shared `/uk/` link does not change later visits. Only the language dropdown and the footer's language links store a choice.
- On an English URL without `?lang=`, when the stored choice or the browser picks another language the page ships, an inline script at the top of the head opens that language page with `location.replace`, before any style, font or module loads.
- The script is `src/core/i18n/redirectScript.ts`, bundled by `vite/redirectScript.ts` to under 1 kB. A language page carries none, so a page redirects at most once, and a crawler with nothing stored stays on the English page.
- The language dropdown stores the choice, then opens the same page in that language with a full navigation, so the URL, the head and the content always agree. A language the page does not ship switches in place.

## Conventions

- TypeScript strict, ESLint and Prettier over the repository, Vitest for pure modules, happy-dom for `*.dom.test.ts` files.
- No comments by default, no all-caps text.
- `npm run lint` also runs knip (`knip.json`): it fails on a file, an export or a dependency that nothing uses. Remove it, and add a new kind of entry file to `knip.json`.
- Copy goes through `data-i18n`, `data-i18n-html`, `data-i18n-attr` and `data-i18n-values`.
- Test helpers that several explainers use: `page.testkit.ts` in `src/core/ui` (`click`, `readout`, `slide`, `chips`), `lighting.testkit.ts` and `stages.testkit.ts` in `src/core/scene`.
- The tokens in `src/core/styles/tokens.css` are mirrored by `src/core/theme.ts`.
- Modules shared with the Vite config (`vite/`, `src/core/manifest.ts`) import with explicit `.ts` extensions.
- `tsc` is TypeScript 7 (`@typescript/native`). The name `typescript` points to version 6 (`@typescript/typescript6`), because typescript-eslint needs its API. Drop the alias when typescript-eslint supports version 7.

Styles:

- `src/core/style.css` imports the parts in cascade order: tokens, base, primitives, layout, the full screen toggle (`stage-expand.css`, which the chat widget reuses), controls, the phone dock rules under `(max-width: 899px)`, prose, and the touch sizes under `(pointer: coarse)`.
- The controls parts style only the dock and the gauge, so the embed reuses them. A rule for the page goes into the page parts.
- `vite/inlineStyles.ts` puts a stylesheet of at most `INLINE_STYLE_LIMIT` bytes into the page as a `<style>` element. A stylesheet that a script names (`scene.css`) stays a link, or Vite would load it twice. One with a `url()` stays a link too, or its paths would resolve against the page.

Fonts:

- Self-hosted from Fontsource: Source Serif 4 and Source Sans 3 (both variable), IBM Plex Mono 400 and 500. No page loads fonts from a third party.
- Chinese and Japanese pages use the system fonts for their own glyphs.
- Every page preloads the Latin files of Source Sans 3 and Source Serif 4 (`fontFiles` in `vite/preloads.ts`). A Ukrainian page also preloads their Cyrillic files. IBM Plex Mono is not preloaded.
- Language names in the select and the footer list use `--font-system`. Otherwise "Українська" pulls the Cyrillic file into every page.

Prefetch:

- Every page carries one speculation rules block (`speculationRulesTag` in `vite/preloads.ts`): the browser fetches a page of the site when the reader hovers or presses its link. The rules never prerender, since that would start the scene and count a visit.
- Every explainer loads the `three` and `scene` chunks, about 200 kB gzipped, so the catalogue fetches them ahead. The build names them in a `<meta name="engine-chunks">` tag on catalogue pages only (`engineFiles` in `vite/preloads.ts`).
- `src/site/warmEngine.ts` adds one `<link rel="prefetch">` per chunk, with `crossorigin`, once the page is idle. Data saver and 2G get none. These are not module scripts or preloads of the page, so the rule "no three.js chunk on a site page" holds.

Smoke test:

- `npm run test:e2e` runs the Playwright test in `e2e/` against `vite preview` of `dist/`. Build first and run `npx playwright install chromium` once. No workflow runs it: its chapter walks take hours on a machine without a graphics card.
- At desktop and iPhone 13 sizes it opens every explainer and the site pages, and fails on page, console or WebGL errors, untranslated copy, overflow, empty readouts, labels over the dock or broken cards.
- `npm run test:e2e:quick` runs the tests tagged `@quick`: every explainer opens and draws its first picture, with no chapter walk. The Smoke test workflow runs it at both sizes each Monday on `main`, by hand, and on pull requests that change the browser tests.
- The production build logs no shader errors, so the tests read the browser's `WebGL: INVALID_` warnings. A shader that fails to compile shows there once it is used.

## Video

- `node e2e/tools/video.ts <storyboard.json> <out.mp4> [--draft]` renders an explainer into a narrated video. The `explainer-video` skill in `.claude/skills/` describes the storyboard and the steps.
- The tool drives the page through `window.wmitDirector`, which `src/core/scene/director.ts` sets in the dev server only, so it runs against `npx vite`.
- That file declares the part of the scene shell the tool uses. Changing that part fails the type check.

## Embed

- The site build emits every explainer as an ES module, `/embed/v1/<slug>.js`, for pages outside the site such as a chat widget. The contract is `src/core/embed/contract.ts`: `apiVersion`, `slug`, `mount(container, options)` and the controller that `mount` resolves to once the first frame is drawn.
- `mountEmbed` in `src/core/embed/mount.ts` does what `mountExplainer` does for a page, minus the page. `mcp/` builds the MCP server and the chat widget on these modules.

Options:

- `language` takes a language code or a BCP 47 tag. `resolveLanguage` keeps its base language when the site ships it and falls back to English. Without the option the embed is in English, whatever the browser prefers.
- `theme` takes `'light'` or `'dark'`, and the embed is dark without it. The stage, the lights, the labels and the controls follow it. An explainer's own colours come from `THEME`, so they follow the `data-theme` of the host page's root, not the option.
- `ui: { dock, gauge }` takes two empty elements inside the host's `[data-stage]`. The embed fills them with the site's dock and gauge, without the language select.
- `dispose` unmounts the scene, releases the WebGL context, removes the styles it added and restores the host's `data-theme`.

Limits:

- A page mounts one embedded explainer at a time. The embeds share one i18next instance, and mounting another explainer replaces the dictionaries of the previous one (`adopt` in `src/core/i18n/embedded.ts`).
- The embed's styles are the controls parts of the stylesheet, nested under `[data-embed-ui]`. The phone dock rules key to an `embed-dock` container of at most 459px instead of the viewport.
- The scene styles and an explainer's `style.css` are `<style data-embed-styles>` elements, present only while a scene is mounted.
- The embeds share the `three`, `scene` and `shared` chunks and each explainer's chunk with the pages. The embed runtime is a chunk of its own, so a page loads no embed code (`sharedByPages` in `vite/chunks.ts`).

Published files under `/embed/v1/`:

| File                  | Holds                                                                                         | Made by                                   |
| --------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `<slug>.js`           | The explainer, and an alias module for every former slug                                      | `vite/embed.ts`, `vite/chapterOutline.ts` |
| `manifest.json`       | The explainers with their covers, topics and chapter titles, in English, and the `aliases`    | `embedManifest` in `vite/embed.ts`        |
| `catalogue/<lang>.js` | What the widget shows, per language, as a module: the widget cannot `fetch` JSON              | `vite/embedCatalogue.ts`                  |
| `widget.js`           | The chat widget, bundled from `mcp/widget/` by `npm run build:widget`                         | `mcp/widget/vite.config.ts`               |
| `fonts/<file>.woff2`  | The embed fonts under their Fontsource names (`EMBED_FONTS` in `src/core/embed/fontFiles.ts`) | `stableFontFiles` in `vite/embed.ts`      |
| `explainers/<slug>/`  | `explainer.json`, `chapters.html` and the locales, verbatim, for the MCP server               | `embedSourceFiles` in `vite/embed.ts`     |

Stable within `v1`:

- The names in the table, for every explainer in the manifest, every former slug and every site language.
- Never rename or remove an export, a `MountOptions` field or a DOM attribute a widget relies on. A breaking change goes to `/embed/v2/`, next to `v1`.
- The fields of a catalogue module and of the published explainer files only grow. So the server reads them leniently (`parsePublishedManifest` in `vite/manifestSchema.ts`).
- The hashed chunks that the entries import change with each deploy.
- An explainer may be removed: the manifest lists exactly the built ones.
- A renamed explainer's folder and covers are not copied under the old name. The server and the widget resolve a slug through `aliases` first.

Loader:

- Chat hosts cache the `ui://` resource until the connector is reconnected. So the resource is only a loader, `mcp/widget/loader.html` (at most 8 KB), and a UI change ships with the site deploy.
- The loader reads the asset base from its `wmit-asset-base` meta tag, imports `widget.js` and calls `start(root, { assetBase, inbox, loaderVersion })`. If that fails, it shows a link to the explainer on the site and a retry button.
- Until the module takes over, the loader keeps every `message` event of the host. The module calls `inbox.take()` and dispatches them again in their order, so a tool input that arrives while it loads is not lost.
- These stay backward compatible within `v1`: the name `/embed/v1/widget.js`, the `start(root, options)` export, its three options, the inbox contract and the meta tag. A new option is optional, and the module works with every loader version still installed.
- `LOADER_VERSION` in `mcp/shared/loader.ts` numbers the loader. Changing the loader is a breaking event: it reaches a user only when their host reads the resource again.

Deploys:

- A deploy replaces the whole site, and GitHub Pages caches every file for ten minutes. So an open widget, or a cached entry, can name hashed chunks that are gone.
- The widget recovers instead of relying on old files: it imports the entry, a language or a catalogue module once more with a `?v=<time>` query when loading fails (`mcp/widget/src/scene.ts`, `mcp/widget/src/catalogue.ts`). The fonts fall back to the stable copies in `/embed/v1/fonts/`.
- It loads the catalogue again when the user opens the strip or the picker, at most every five minutes, so an open widget shows the explainers published since.
