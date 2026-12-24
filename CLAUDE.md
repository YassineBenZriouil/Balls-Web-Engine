# CLAUDE.md

Guidance for Claude Code when working in this repository.

Balls is a realistic 3D bouncing-balls box: a glass-fronted, painted box of PBR balls (plastic, rubber, chrome, brushed, glass, marble) you light like a studio, draw pads/vortices/blocks into, and fling around. Vite 8.4 + React 19.3 + strict TypeScript 6.0, three.js 0.187 (renderer), Rapier 3D 0.21 (`@dimforge/rapier3d`, physics in WASM), Tailwind CSS 4.3 (`@tailwindcss/vite`) on the YBZ Design System, `motion` 15 (only the two vendored React Bits components import it), ESLint 10, `vite-plugin-wasm` 3.6. Single-page app with no backend, hosted on Vercel at https://balls-web-engine.benzriouil.com.

## Rules

- TypeScript only: no `.js`/`.jsx`/`.mjs`/`.cjs` files outside `node_modules/` and `dist/`, configs included (`vite.config.ts`, `eslint.config.ts`). JSX files are `.tsx`, plain modules `.ts`. Strict mode plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noUnusedLocals`/`Parameters`, `verbatimModuleSyntax` (use `import type`), `erasableSyntaxOnly` (no enums/namespaces/parameter properties). Avoid `any` (use `unknown` + narrowing).
- All Markdown files use uppercase names (e.g. `CLAUDE.md`, `README.md`).
- The UI follows the **YBZ Design System**; source of truth is `/Users/ybz/Documents/Pro/YBZ-Design-System` (read its `DESIGN.md` before UI work). `src/style/ybz-tokens.css` and `src/style/ybz-theme.css` are copies of its `dist/css/tokens.css` and `dist/tailwind/theme.css`, byte-identical: never edit them, re-copy to update.
- Monochrome chrome: black, white and greys only (YBZ's `#ff3b30` error red is the one system exception: the error-toast icon (`text-error`) and, in dark, the fatal-error message (`text-error-text`, which is `#1d1d1f` in light)). Colour appears only inside the 3D scene (the user's balls, walls, lights) and on colour-value controls (the colour wells and swatches, which show the colour they set). No accent colours, gradients, glows, blur or shadows in the chrome.
- Work on `main` directly; never create branches.
- Never put the user's email address anywhere (code, docs, commits, metadata). `package.json` `author` is the name only.
- No GitHub or repo links anywhere in the app UI.

## Commands

No env vars and no `.env` file. `package.json` is `"type": "module"`. No path alias: imports are relative.

- `npm run dev` — Vite dev server (no port configured, so Vite's default 5173). Agents: use a port that isn't 3000/5173 so you don't collide with the user's servers, e.g. `npm run dev -- --port 4173 --strictPort`.
- `npm run typecheck` — `tsc -b`: checks `tsconfig.app.json` (`src/`) and `tsconfig.node.json` (`vite.config.ts`, `eslint.config.ts`); the root `tsconfig.json` only references them. No output.
- `npm run lint` — `eslint .` with the flat config `eslint.config.ts` (loaded through `jiti`): `typescript-eslint` `strictTypeChecked` + `stylisticTypeChecked` (type-aware), React Hooks (`recommended-latest`), react-refresh; `restrict-template-expressions` allows numbers.
- `npm run build` — `npm run typecheck && vite build` (build is gated on the type check) into `dist/`.
- `npm run preview` — serve the production build.

No test suite.

## Types

- `src/types/config.ts` — `Config` (the persisted user config: physics sliders `count`, `size`, `gravity`, `jiggle`, `bounce`, `friction`, `wind`, `turbulence`, `timeScale`; colours `color` (ball albedo) and `bg` (wall paint); material, lighting (`lightAzimuth`, `lightElevation`, `lightIntensity`, `kelvin`, `ambient`, `softness`, `environment`), `shadows`, `quality`; toggles; legacy `theme`), `ConfigKey`, `SliderKey`, `ToggleKey` (derived: boolean keys), `MaterialName` (`plastic | rubber | metal | brushed | glass | marble | mixed`), `BallMaterial` (without `mixed`), `EnvironmentName` (`studio | daylight | dusk | night`), `Quality` (`low | medium | high`), `Theme` (legacy `auto | light | dark`), `ResolvedTheme`, `ColorKey` (`color | bg`), `CanvasColors`, `FollowTheme`, preset types (`PresetName`, `PhysPresetName`, `LightingPreset`).
- `src/types/engine.ts` — `Stage` (the 3D stage API the simulation drives), `PhysicsParams` (SI units), `LookParams` (everything visual), `BallStyle`, world plans in box-relative fractions (`PadPlan`, `VortexPlan`, `BlockPlan`), `BallType`, `BallTypeMode`, `LayoutName`, `ToolName` (`trampoline | pocket | obstacle`), `ToolResult`, `ScreenPoint`, `Impact`, `FrameTimes`, `StageFailure`.
- `src/types/ui.ts` — `UiState` (the immutable snapshot React renders: `config`, `paused`, `tool`, `hint`, `toasts`, `theme`, `follow`, `systemReducedMotion`, `reducedMotion`, `stage: StageStatus`, `failure`), `StageStatus` (`loading | ready | failed`), `Toast`, `Hint`, `Stats`, `PaletteCommand`.
- Object shapes here are mostly `interface`s; component props are a local `interface`/inline type.

## Architecture

### Simulation controller (`src/engine/simulation.ts`)
- `createSimulation()` returns the `Simulation`: framework-free, created once in `main.tsx` and handed to React through `SimulationContext` (`src/simulation-context.ts`). `useUiState()` subscribes with `useSyncExternalStore(sim.subscribe, sim.getState)`; the snapshot is replaced, never mutated. Per-frame data stays out of React: `onStats` fires twice a second (balls, fps, 20-sample histories) and the profiler text is written straight into a DOM sink (`setProfilerSink`).
- The config is the single source of truth. Every action updates it at once and pushes it into the stage when the stage exists (`applyToStage` only re-styles/resizes/recounts on change); when the lazy stage arrives it receives the whole current state.
- Actions: `change`, `changeMany(patch, group)` + `commit(group)` (a drag is one undo step), `resetOne`, `preset`, `physPreset`, `lighting` (environment + matching key light), `randomize({ world?, rng? })`, `reset`, `togglePause`, `hop`, `slowHop`, `layout`, `setTool`, `clearWorld`, `exportPng` (`balls-scene.png`), `copyLink` (Clipboard API, `execCommand` fallback), `bumpCount`, `undo`/`redo`, `setTheme`, `toast`, `setHint`. `toggleTheme` is legacy (cycles `config.theme`).
- Undo/redo: stacks of `{ config, follow }` snapshots, at most 50. Sliders push one entry per drag (`activeKeys`), as does a two-finger pinch on the scene (size). Drawn world objects are not in history.
- Persistence: `persist()` debounces a write 250 ms after changes settle; flushed on `pagehide`, on tab hide and on teardown. Theme changes, reduced-motion changes, the initial apply and loaded share links are applied without saving.
- Lifecycle: `attach(el)` (from `Scene`) binds globals, runs `probeSupport()`, dynamically imports `./stage`, creates it, starts the rAF loop and pointer gestures (tap poke, drag fling, grab-and-throw, tools, right-click delete, pinch size, page-wide head parallax for non-touch pointers); returns the teardown. The loop stops while the tab is hidden; `dt` is capped at 33 ms. Impact sounds: at most 4 voices per frame. `destroy()` tears everything down, flushes the save and closes audio; it is called from `import.meta.hot.dispose` in `main.tsx`, never from an effect cleanup (StrictMode double-mount).
- Theme hand-off: until the UI first calls `setTheme`, the legacy `config.theme` drives the canvas and the engine writes `data-theme` on `<html>` (no CSS reads it). `setTheme` re-applies the config with followed colours swapped, not recorded or persisted.

### 3D stage (`src/engine/stage/`, lazy chunk)
- `index.ts` — `createStage(host, look)`: creates its own `<canvas>` (never reuses a force-lost context), wires `physics` + `view` behind the `Stage` API, sizes the box from the host with a `ResizeObserver` (interior height 1 m, depth 0.78 m, width follows the aspect), and owns pointer picking (screen ray to floor / mid-plane / balls / vortex cores), tool drags and previews.
- `physics.ts` — Rapier world (three.js-free): dynamic spheres, 1 m-thick wall slabs (the front one is the glass at z = 0), bounce pads, blocks, vortex fields, wind/turbulence/jiggle forces, ball types (`normal/sticky/bouncy/heavy/light`), sticky, split-and-merge, layouts, grab/throw, slow-mo hop, impact collection. 120 Hz substeps, at most 4 per frame; speed clamp 14 m/s; at most 600 balls; radius capped by a 15 % fill limit and 9 % of the smallest box dimension.
- `view.ts` — three.js renderer: `WebGLRenderer` with AgX tone mapping and VSM shadows; one `InstancedMesh` per material; shadow-casting spot key light (colour from Kelvin) plus a hemisphere bounce; analytic contact-occlusion quads; a glass pane shader (Schlick reflection) and glare; an off-axis "window" camera with eased head parallax. Quality sets pixel-ratio cap / shadow-map size / sphere segments (`low` 1×/1024/24×16, `medium` 1.5×/1536/32×22, `high` 2×/2048/48×32). Adaptive resolution steps the pixel ratio down by 0.25 (not below 1) when fps stays under 50 for 2 s. Handles `webglcontextlost`/`restored`. `toBlob` renders and encodes in one task.
- `materials.ts` — `MeshPhysicalMaterial` per ball material (instance colour multiplies it). Glass uses real transmission (dispersion on `high`); on `low` it is a thin transparent shell with no refraction pass.
- `environments.ts` — procedural image-based lighting presets (no HDR downloads) rendered and prefiltered with PMREM; the lower hemisphere takes the wall paint. `ENV_STRENGTH` per preset. Wall-colour drags rebuild it after 140 ms; preset switches rebuild at once.
- `textures.ts` — procedural textures generated on first use: marble veins, rubber grain normal map, brushed-metal roughness, glass glare.
- `color.ts` — `kelvinToRgb` (Tanner Helland fit).

### Support and audio
- `src/engine/support.ts` — `probeSupport()` checks WebAssembly and WebGL2 before anything 3D is downloaded; `failureFrom(err)` turns a startup error into a `StageFailure`. A failure shows a calm card in the scene area; the controls keep working. A crash outside the stage shows `FatalError` (via `ErrorBoundary`, or directly if `createSimulation` throws).
- `src/engine/audio.ts` — WebAudio impact thumps synthesised per hit (no assets). Silent until `unlock()` runs inside a user gesture (pointerdown/keydown when sound is on, or turning sound on).
- `src/engine/favicon.ts` — redraws the favicon as a ball in the current ball colour (data-URL PNG).

### Config (`src/config/`)
- `defaults.ts` — `DEFAULTS`, `RANGES` (slider min/max), `LABELS`, `PRESETS` (neon/pastel/ocean/fire), `PHYS_PRESETS` (moon/slime/pinball), `LIGHTING_PRESETS`, `MATERIALS`, `ENVIRONMENTS`, `QUALITIES`, `THEME_CANVAS` (monochrome follow-theme colours: dark balls `#f5f5f7` on `#2a2a2a` walls, light balls `#1d1d1f` on `#f5f5f7`), `LEGACY_CANVAS` (old defaults `#ff5b5b`/`#0f1115`), `withThemeColors`, `clamp`, `lerp`, `isSliderKey`.
- `storage.ts` — `sanitizeConfig` keeps only known keys with valid types (enums checked, hex colours checked, sliders clamped, unknown keys such as the 2D-era `trails` dropped). Follow-theme: a colour key that is absent, or equals its legacy default, follows the theme; followed keys are left out of saves and share links. Picking a colour pins it; resetting it, a reset or a preset without that colour unpins it. `loadSaved()` reads `#cfg=` first, then localStorage. `saveConfig` drops a `#cfg=` hash from the URL once the visitor changes something. `shareUrl`, onboarding flag helpers.
- `randomize.ts` — pure, seedable (`Rng`) `randomizeConfig` (watchable ranges, a ball-volume budget, palettes with a 4.5:1 ball/wall contrast floor; keeps theme, reduced motion, high contrast, sound, volume, profiler, grab-and-throw, click-to-spawn, shadows, quality; randomized colours are pinned) and `randomizeWorld` (layout plus 1–3 pads, 0–2 vortices, 0–3 blocks).

### Lazy chunks (`vite.config.ts`)
- Rolldown `codeSplitting.groups`: `react` (react, react-dom, scheduler), `three`, `rapier` (`@dimforge`). three and Rapier are imported only by `src/engine/stage/`, loaded with `import('./stage')`, so the page and the hero card come up first. `motion` is left to default splitting so it ships only with the lazy React Bits chunks (`HeroTitle`, `StatCount`).
- `vite-plugin-wasm` emits Rapier's `.wasm` as its own hashed asset (~3 MB, `assets/rapier_wasm3d_bg-*.wasm`), fetched and instantiated by a top-level await inside the lazy stage chunk.

### Storage
- localStorage keys: `balls-config` (sanitized config JSON, followed colours omitted), `balls-onboard` (`'1'` once the hero is dismissed), `balls-sections` (open state of the panel sections), `theme` (`dark | light | system`; `auto` is read as `system`). Every access is wrapped in try/catch.
- Share links: `#cfg=<encodeURIComponent(JSON)>` (the whole config minus followed colours), capped at 4096 characters. At startup a valid hash replaces localStorage as the source (`DEFAULTS` + the link's keys, so the link's own reduced motion, high contrast, quality and shadows apply). A `hashchange` while open instead keeps the visitor's theme, reduced motion, high contrast, quality and shadows (`keptSettings`) and is one undo step. Neither is persisted until the visitor changes something.

## UI

- Styles: `src/main.css` imports Tailwind, then `style/ybz-tokens.css` (`--c-*` palette, dark on `:root`, light on `:root.light`, and `--ybz-*` tokens), `style/ybz-theme.css` (YBZ Tailwind v4 `@theme`), then `style/balls.css`. Everything Balls adds lives in `balls.css` with the `balls-` prefix: `--balls-*` tokens (topbar 56px, status bar 32px, panel 320px, sheet peek 160px / half 52dvh / full, `--balls-edge`, `--balls-edge-control`, `--balls-label`, `--balls-grid-line`); the colour tokens are aliases of YBZ palette slots; `body.high-contrast` re-points the edge/label tokens and `body.reduced-motion` zeroes the `--ybz-motion-duration-*` tokens; component classes `balls-btn(-primary)`, `balls-icon-btn`, `balls-seg`, `balls-label`, `balls-range(-track|-fill)`, `balls-readout(-input)`, `balls-check(-box)`, `balls-color-well`, `balls-swatch`, `balls-sheet`, `balls-stage`, `balls-loading`, `balls-lightpad(-dot)`.
- Tailwind v4: no `tailwind.config` and no PostCSS config; the `@tailwindcss/vite` plugin plus `@theme`. YBZ role utilities (`bg-surface-chrome`, `bg-surface-card`, `text-text-primary|secondary|muted|ghost|disabled`, `border-border-subtle`, `text-headline|heading|title|value|body|caption|label`, `rounded-card|control|chip|pill`, `size-icon-sm|md`, …). Balls extensions via `@theme inline` in `balls.css`: colours `balls-edge`, `balls-edge-control`, `balls-label`, `balls-grid-line` (e.g. `border-balls-edge`, `text-balls-label`), spacing `balls-topbar`, `balls-statusbar`, `balls-panel`, `balls-peek` (e.g. `h-balls-topbar`, `w-balls-panel`, `right-balls-panel`). Phone breakpoint is `max-[760px]` / `min-[761px]`.
- Layout (`App.tsx`): top bar (`Header`: ball mark + "Balls", live Balls/FPS stats with sparklines, `ThemeControl`, Commands button), then the scene (`Scene`, the stage's container; background is the wall colour) over the desktop `StatusBar` (hint + shortcuts), and the controls on the right: `Sheet` is a 320px opaque `bg-surface-chrome` column with Hop / Pause / Reset / Randomize actions and collapsible sections (Balls, Material, Lighting, Physics, World, Scene tools, Appearance, Export and share, Accessibility). On phones (≤ 760px) it is a fixed bottom sheet with three snaps, `peek` (160px: handle, actions, hint), `half` (52dvh) and `full`: drag the strip (a flick moves one snap), tap the handle to cycle; `html[data-sheet]` pads the stage so the box stays visible above it, and the body is `inert` at peek. Toasts sit bottom centre; `Onboarding` is the first-visit hero; `Palette` is the command palette.
- Theme (`components/theme/theme.ts`): one store for `dark | light | system` in `localStorage.theme`, dark by default; applies the `light` class on `<html>`, updates `meta[name=theme-color]` (`#000000` / `#f5f5f7`), suppresses transitions for two frames (`.theme-switching`), follows the OS while `system`, syncs across tabs. `useTheme()` reads it; `App` passes the resolved theme to `sim.setTheme`. The inline script in `index.html` applies the saved theme before first paint. Dark / Light / Auto `ThemeControl` (native radios) sits in the top bar.
- Icons: `components/icons/Icon.tsx`, hand-drawn outline SVGs (24px grid, `currentColor`, stroke 1.75, round caps/joins), sized by the context (YBZ 14/16/18px). No icon library, no emoji.
- Motion: YBZ token durations only; toasts and the tooltip appear without animation. The OS `prefers-reduced-motion` (in `ybz-tokens.css`) and the app's Reduced motion setting (`body.reduced-motion`) zero the durations; reduced motion also damps jiggle to 15 %, turns off head parallax and vortex ring spin, and swaps both React Bits pieces for plain text (`components/hooks/useReducedMotion.ts`).
- Keyboard (`App.tsx`, off while typing in a text field): Space pause, H hop, R reset, X randomize everything (world included), `[`/`]` ten fewer/more balls, Ctrl/⌘+K palette, Ctrl/⌘+Z undo, Shift+Ctrl/⌘+Z or Ctrl/⌘+Y redo, Esc closes the palette/hero and drops the tool. Holding Shift makes panel sliders step 0.2; slider readouts are click-to-type; `LightPad` takes arrow keys.
- Command palette (`components/palette/`): `commands.ts` builds the list (presets, `<sliderKey> <value>` in display units, theme, toggles, lighting, material, quality, layouts, physics presets, export, share, slow-mo, randomize, undo/redo); matching is by keyword first, then label substring.

## React Bits exceptions

Two vendored React Bits components (TypeScript + Tailwind variant, commit `c58b18c`, by David Haz). Each folder has a `NOTICE.txt` with source and licence (MIT + Commons Clause: may be used in the app, not sold or redistributed on its own); keep it. The vendored files are verbatim apart from a header and type-only fixes for the strict tsconfig; adapt in the wrappers, never in the vendored file. Both wrappers are `React.lazy` chunks (they pull in `motion`), wrapped in `LazyBoundary` (`components/reactbits/LazyBoundary.tsx`) so a failed chunk falls back instead of breaking the app; colour is `currentColor`, so they follow the theme.

- **BlurText** (hero title): `components/reactbits/BlurText/BlurText.tsx`, wrapped by `components/reactbits/HeroTitle.tsx`, used by `Onboarding`. Each letter of "Balls" drops in and bounces twice like a landing ball; custom keyframes replace BlurText's blur filter (YBZ has no blur), so only position and opacity move. Fallback: an invisible same-size `<h1>` while loading, a static `<h1>` under reduced motion or on error. Hero-only exception to the 300 ms motion rule; plays once per first visit.
- **CountUp** (header stats): `components/reactbits/CountUp/CountUp.tsx`, wrapped by `components/reactbits/StatCount.tsx`, used by `Header` for the Balls and FPS numbers. Counts up from 0 on load, then tweens to each new value over 0.45 s (stats arrive every 500 ms). Fallback: the plain tabular number while loading, under reduced motion or on error. Exception to the motion rule limited to these two numbers.

## Hosting

- Vercel project `ybz-balls-web-engine`, at https://balls-web-engine.benzriouil.com. `vercel.json`: `vite` framework, `npm run build`, output `dist`, `cleanUrls`. No rewrites (single page).
- Headers on every path: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera, microphone, geolocation, payment, usb, serial, bluetooth, hid, midi, motion sensors, browsing-topics all off), `Cross-Origin-Opener-Policy: same-origin`, and a CSP: `default-src 'self'`; `script-src 'self' 'wasm-unsafe-eval' 'sha256-…'`; `style-src 'self'`; `img-src 'self' data:` (the runtime favicon); `font/connect/media/worker-src 'self'`; `object-src 'none'`; `base-uri 'self'`; `form-action 'none'`; `frame-ancestors 'none'`; `upgrade-insecure-requests`. `/assets/*` is `public, max-age=31536000, immutable` (the hashed JS, CSS and `.wasm`).
- `'wasm-unsafe-eval'` is there for Rapier: without it the browser refuses to compile the WebAssembly module.
- The CSP `sha256-…` is the hash of the inline theme script (exact text between `<script>` and `</script>`, whitespace included). If that script in `index.html` changes, rebuild and recompute it from the built `dist/index.html`, then update `vercel.json`, or production blocks the script:
  `npm run build && python3 -c "import re,hashlib,base64;s=open('dist/index.html').read();print(base64.b64encode(hashlib.sha256(re.search(r'<script>(.*?)</script>',s,re.S).group(1).encode()).digest()).decode())"`

## File map

```
index.html                 entry; inline pre-paint theme script (its hash is in vercel.json CSP)
vercel.json                build, security headers + CSP, asset cache headers
vite.config.ts             React, Tailwind and wasm plugins; react/three/rapier chunks
eslint.config.ts           type-aware flat config
tsconfig.json              references tsconfig.app.json (src) and tsconfig.node.json (configs)
public/favicon.svg
src/
  vite-env.d.ts            Vite client types
  main.tsx                 creates the Simulation, React root (StrictMode), ErrorBoundary, HMR dispose
  main.css                 imports Tailwind, YBZ tokens + theme, balls.css
  App.tsx                  layout, keyboard shortcuts, theme -> sim.setTheme, onboarding, palette
  simulation-context.ts    SimulationContext, useSimulation, useUiState
  types/                   config, engine, ui
  config/                  defaults, storage, randomize
  engine/simulation.ts     controller: store, actions, history, persistence, loop, gestures
  engine/support.ts        WebGL2 + WebAssembly probe, failure messages
  engine/audio.ts          WebAudio impact thumps
  engine/favicon.ts        ball favicon in the current colour
  engine/stage/            index, physics (Rapier), view (three.js), materials, environments, textures, color
  style/ybz-tokens.css     YBZ tokens (copied, never edited)
  style/ybz-theme.css      YBZ Tailwind v4 theme (copied, never edited)
  style/balls.css          --balls-* tokens, @theme inline extensions, base, balls-* classes
  components/header/       Header (stats), ThemeControl
  components/scene/        Scene (stage host, loading/failure card)
  components/controls/     Controls, Sheet, Slider, LightPad, ResetButton, Tooltip, tip, units
  components/palette/      Palette, commands
  components/onboarding/   Onboarding (first-visit hero)
  components/status/       StatusBar
  components/toasts/       Toasts
  components/profiler/     Profiler
  components/fatal/        ErrorBoundary, FatalError
  components/theme/        theme store + useTheme
  components/icons/        Icon (outline SVG set)
  components/hooks/        useReducedMotion
  components/reactbits/    BlurText/, CountUp/ (vendored + NOTICE.txt), HeroTitle, StatCount, LazyBoundary
```

## Known limits

- Undo/redo covers the config only. Drawn pads, vortices and blocks are not in history: undoing a `reset` or `randomize({ world: true })` restores the settings but not the drawn objects (or the ball positions), and `clearWorld` pushes no history entry at all, so it cannot be undone.
- The 3D stage needs WebGL2 and WebAssembly; without them the scene shows a failure card. For screenshots or automated checks on this Mac, launch headless Chromium with the real GPU (`--use-angle=metal --enable-gpu --ignore-gpu-blocklist`, 60 FPS). Where no GPU is available, use SwiftShader (`--use-angle=swiftshader --enable-unsafe-swiftshader`). It runs at 1–5 FPS, so physics runs slower than real time; wait 20–30 s for scenes to settle.
- Rapier's `.wasm` is ~3 MB; the box shows "Setting up the box…" until it and the three chunk load.
- Adaptive resolution only steps the pixel ratio down; it comes back only on a quality change.
- After a WebGL context loss nothing renders until the browser restores it; the restore only rebuilds the environment map.
- Opening a share link applies the sender's reduced motion, high contrast, quality and shadows on first load (only a `hashchange` keeps the visitor's own).
- The engine still persists the legacy `config.theme` and writes `data-theme` on `<html>` until the UI's first `setTheme`; nothing reads it.
- The desktop status bar always shows `Ctrl K`; the header button and the hero use `⌘` on Mac (`navigator.platform`).
- Click-to-spawn, right-click delete and split-and-merge change the live ball count without touching `config.count` (the header shows the live count; it can pass the slider's 300, hard cap 600 in `physics.ts`). The next count change resyncs to the slider.
