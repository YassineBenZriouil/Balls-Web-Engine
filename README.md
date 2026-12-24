<div align="center">

<img src="docs/media/icon.png" alt="Balls icon" width="112" height="112" />

# Balls

**A box of real-looking bouncing balls, right in your browser.**

Look through the glass front of a painted 3D box, choose what the balls are made of, light them like a studio, draw pads and blocks into the box, then grab a ball and throw it.

<p>
  <img alt="React 19 and TypeScript" src="https://img.shields.io/badge/React_19-TypeScript-111111?style=flat-square" />
  <img alt="Vite 8" src="https://img.shields.io/badge/build-Vite_8-111111?style=flat-square" />
  <img alt="three.js" src="https://img.shields.io/badge/render-three.js-111111?style=flat-square" />
  <img alt="Rapier 3D physics in WebAssembly" src="https://img.shields.io/badge/physics-Rapier_3D_(WASM)-111111?style=flat-square" />
  <img alt="No backend" src="https://img.shields.io/badge/backend-none-111111?style=flat-square" />
  <img alt="Dark and light" src="https://img.shields.io/badge/dark_%26_light-themes-111111?style=flat-square" />
  <img alt="Hosted on Vercel" src="https://img.shields.io/badge/hosted_on-Vercel-1d1d1f?style=flat-square" />
</p>

**[Website](https://balls-web-engine.benzriouil.com)** · [Highlights](#highlights) · [Features](#features) · [See it in action](#see-it-in-action) · [Keyboard shortcuts](#keyboard-shortcuts) · [Getting started](#getting-started) · [Architecture](#architecture) · [Tech stack](#tech-stack) · [Deploying](#deploying)

<br />

<img src="docs/media/demo.gif" alt="A walkthrough: white balls fall into the dark box, a HOP throws them all up, the material switches to Chrome, a ball is grabbed and thrown, the lighting switches to Dusk, and Randomize builds a new scene: pink rubber balls in a pale box with two spinning vortices and a bounce pad" width="100%" />

<sub>About 20 seconds: balls falling in, HOP, Chrome, grab and throw, Dusk lighting and Randomize. Also available as <a href="docs/media/demo.mp4">MP4</a>.</sub>

</div>

<br />

Balls is a small physics toy. The balls are physically based 3D spheres rendered with three.js, and every bounce, roll and collision is simulated by the Rapier physics engine running in WebAssembly. You watch them through a sheet of glass at the front of the box, with soft shadows, reflections of the room around it and a key light you can move. There is no account, no backend and nothing to download: everything runs in your browser, and your settings stay on your device.

<br />

## Highlights

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Made of something</h3>
      Plastic, rubber, chrome, brushed metal, glass that really refracts the box behind it, or marble with its own veins. <b>Mixed</b> gives every ball a different one.
    </td>
    <td width="50%" valign="top">
      <h3>Lit like a studio</h3>
      Four environments (Studio, Daylight, Dusk, Night) set the reflections and a matching key light. Drag the light around on a pad, warm it up or cool it down in Kelvin, and choose how soft the shadows are.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h3>Hands in the box</h3>
      Drag to shove the pile, grab a single ball and throw it, or press <b>H</b> to HOP every ball into the air. Slow-motion HOP lets you watch it happen.
    </td>
    <td valign="top">
      <h3>Build a playground</h3>
      Draw bounce pads, vortices and blocks on the floor of the box, then arrange the balls in a circle, a grid, a pyramid or a burst.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h3>One key for a new scene</h3>
      Press <b>X</b> to randomize everything: material, lighting, colours, physics and a fresh set of pads, vortices and blocks. Undo brings the last scene back.
    </td>
    <td valign="top">
      <h3>Keep it, share it</h3>
      Export the box as a PNG, or copy a link that opens the same scene for someone else. Your own settings are saved in the browser.
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <h3>Calm in dark and light</h3>
      Built on the YBZ Design System: black, white and greys around the box, so the only colour is the one inside it. Choose Dark, Light or Auto in the top bar; the box follows with white balls on dark walls or black balls on light ones. On a phone the controls live in a bottom sheet you drag up.
    </td>
  </tr>
</table>

<br />

## Features

### The box

- **A glass-fronted box** with painted walls, a pane of glass you look through, contact shadows under every ball and a gentle parallax as you move the pointer.
- **Up to 300 balls** from the slider (more with click to spawn), sized from tiny to huge; very large balls in a full box are capped so they still fit.
- **Ball colour** from swatches or a colour picker, or **Rainbow balls** for a random colour each. Left alone, the colours follow the theme.
- **Ball types** Normal, Mixed or Random (sticky, bouncy, heavy and light balls), plus **Vary mass**, **Personality** (per-ball spin and wobble) and **Split and merge** (hard hits split a ball, gentle touches merge them back).
- **Colour presets** Neon, Pastel, Ocean and Fire.

### Materials

- **Plastic, Rubber, Chrome, Brushed, Glass, Marble** and **Mixed**, all physically based. Glass uses real transmission and refracts the box behind it (except on Low quality).

### Lighting

- **Environments**: Studio, Daylight, Dusk and Night, each with reflections and a key light that belong together. Every value can be tuned afterwards.
- **Key-light pad**: drag the dot to move the light around and above the box (or use the arrow keys), with sliders for direction, height and intensity.
- **Colour temperature** from candle-warm 2000 K to cool 10000 K, **Ambient** fill light and **Shadow softness**.
- **Real-time shadows** on or off, and **Quality** Low, Medium or High. The renderer lowers its resolution by itself if the frame rate drops.

### Physics and world

- **Gravity, Bounce, Jiggle and Friction** sliders, and the **Moon**, **Slime** and **Pinball** physics presets.
- **Wind**, **Turbulence** and **Time scale** (slow motion to fast forward).
- **Sticky surfaces** and **Impact sounds**: soft thumps when balls hit hard, deeper for gentler hits, with their own volume.

### Tools

- **Bounce pad**, **Vortex** and **Block**: pick a tool, then drag in the box. Right-click an object to delete it, Esc puts the tool away, and **Clear drawn objects** empties the box.
- **Arrange**: Circle, Grid, Pyramid or Burst.
- **Grab and throw** (on by default) and **Click to spawn** (click to drop a ball, right-click a ball to delete it).
- **HOP** launches every ball; **Slow-motion HOP** does it in slow motion.

### Everything else

- **Randomize everything** (X) or **settings only** from the command palette, with watchable ranges and readable ball/wall contrast.
- **Command palette** (Ctrl/Cmd + K): every action, preset, material and environment, plus typed values such as `count 150` or `kelvin 3000`.
- **Undo and redo** for every setting; a slider drag is one step.
- **Export PNG** and **Copy share link** (the scene travels in the link's `#cfg=` hash).
- **Profiler**: live physics and render timings over the scene.
- **Accessibility**: Reduced motion (also follows your system setting), High contrast, labelled controls, keyboard shortcuts and click-to-type slider values (hold Shift for fine steps).
- **Phone layout**: the box fills the screen and the controls sit in a bottom sheet with three heights; pinch the box to resize the balls.
- **Graceful failure**: without WebGL2 or WebAssembly the box shows a short explanation and the controls keep working.

<br />

## See it in action

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/media/default-dark.png" />
        <source media="(prefers-color-scheme: light)" srcset="docs/media/default-light.png" />
        <img src="docs/media/default-dark.png" alt="The default scene: 90 white plastic balls resting on the floor of a dark grey box, with the Hop, Pause, Reset and Randomize buttons, colour presets and the Balls section in the panel on the right" width="100%" />
      </picture>
      <br /><b>The box.</b> Ninety plastic balls, the way it opens.
    </td>
    <td width="50%" align="center" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/media/material-dark.png" />
        <source media="(prefers-color-scheme: light)" srcset="docs/media/material-light.png" />
        <img src="docs/media/material-dark.png" alt="The same pile of balls in chrome, mirroring the studio and each other, with Chrome selected in the Material section and the Lighting section below it" width="100%" />
      </picture>
      <br /><b>Chrome.</b> Pick what the balls are made of.
    </td>
  </tr>
  <tr>
    <td align="center" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/media/glass-dark.png" />
        <source media="(prefers-color-scheme: light)" srcset="docs/media/glass-light.png" />
        <img src="docs/media/glass-dark.png" alt="Clear glass balls on the floor of the box, catching highlights and refracting the wall behind them, with Glass selected in the panel" width="100%" />
      </picture>
      <br /><b>Glass.</b> Real refraction of the box behind it.
    </td>
    <td align="center" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/media/lighting-dark.png" />
        <source media="(prefers-color-scheme: light)" srcset="docs/media/lighting-light.png" />
        <img src="docs/media/lighting-dark.png" alt="Dusk lighting: a low, warm 2700 K key light from the side lights one side of each ball a warm peach and leaves the other in deep blue shade, in a dark amber box, with the key-light pad and lighting sliders in the panel" width="100%" />
      </picture>
      <br /><b>Dusk.</b> A low, warm key light and long shadows.
    </td>
  </tr>
  <tr>
    <td align="center" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/media/randomize-dark.png" />
        <source media="(prefers-color-scheme: light)" srcset="docs/media/randomize-light.png" />
        <img src="docs/media/randomize-dark.png" alt="A randomized scene: a plum-coloured box with two vortices spinning near the top, two grey blocks on bounce pads and a pile of large pink balls, with the Scene tools section open in the panel" width="100%" />
      </picture>
      <br /><b>Randomize.</b> Pads, vortices, blocks and a new look in one key.
    </td>
    <td align="center" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/media/hero-dark.png" />
        <source media="(prefers-color-scheme: light)" srcset="docs/media/hero-light.png" />
        <img src="docs/media/hero-dark.png" alt="The first-visit card over the box: the title Balls, a one-line description, the list of shortcuts and a Start button" width="100%" />
      </picture>
      <br /><b>First visit.</b> A short welcome with the shortcuts.
    </td>
  </tr>
</table>

### On a phone

<table>
  <tr>
    <td align="center"><img src="docs/media/mobile-dark.png" alt="Balls on a phone, dark theme: the tall box with white balls on the floor and the bottom sheet with Hop, Pause, Reset and Randomize" width="260" /><br /><sub>Dark</sub></td>
    <td align="center"><img src="docs/media/mobile-light.png" alt="Balls on a phone, light theme: black balls in a light box above the bottom sheet" width="260" /><br /><sub>Light</sub></td>
  </tr>
</table>

<br />

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| Drag | Shove the balls, or grab one and throw it |
| <kbd>Space</kbd> | Pause and play |
| <kbd>H</kbd> | HOP: launch every ball |
| <kbd>R</kbd> | Reset the scene |
| <kbd>X</kbd> | Randomize everything, drawn objects included |
| <kbd>[</kbd> / <kbd>]</kbd> | Ten fewer / ten more balls |
| <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd> | Command palette |
| <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Z</kbd> | Undo |
| <kbd>Shift</kbd> + <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Z</kbd>, or <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Y</kbd> | Redo |
| <kbd>Esc</kbd> | Close the palette or welcome card, put the tool away |
| <kbd>Shift</kbd> (held) | Fine steps on every slider |

Shortcuts are off while you type in a text field.

<br />

## Getting started

Or just try it on the website: **[balls-web-engine.benzriouil.com](https://balls-web-engine.benzriouil.com)**.

### Prerequisites

- **Node.js** `^20.19` or `>=22.12`, and npm.
- A browser with **WebGL2** and **WebAssembly** (any current Chrome, Edge, Firefox or Safari).

That's all. No configuration, no `.env` file and no API key.

### Set up

```bash
git clone https://github.com/YassineBenZriouil/Balls-Web-Engine.git
cd Balls-Web-Engine
npm install
```

### Run

```bash
npm run dev
```

Open <http://localhost:5173>. Vite updates the page as you edit.

### Build

```bash
npm run build      # type-check (tsc -b), then build to dist/
npm run preview    # serve the production build locally
```

### Check

```bash
npm run typecheck  # strict TypeScript
npm run lint       # ESLint, type-aware (typescript-eslint strict + stylistic, React Hooks)
```

<br />

## Architecture

```
 React SPA (Vite 8, React 19, strict TypeScript)
   │
   ├── App.tsx ── top bar, scene, control panel / phone sheet, palette, welcome card, shortcuts
   │
   ├── engine/simulation.ts ── framework-free controller
   │       config (single source of truth), undo/redo, saving, share links,
   │       render loop, pointer gestures, impact sounds
   │
   └── engine/stage/ ── lazy chunk, loaded after the page is up
         ├── physics.ts       Rapier 3D world (WASM): balls, walls, glass, pads, vortices, blocks
         ├── view.ts          three.js renderer: PBR balls, key light, shadows, glass pane
         ├── materials.ts     plastic, rubber, chrome, brushed, glass, marble
         ├── environments.ts  procedural Studio / Daylight / Dusk / Night lighting
         └── textures.ts      procedural marble, rubber grain, brushed metal, glare
```

- **No backend.** Everything runs in the browser; settings are saved in `localStorage`, and a share link carries the scene in its URL hash.
- **React renders, the engine simulates.** The controller keeps an immutable UI snapshot that React subscribes to; per-frame data (ball count and FPS) reaches the header only twice a second.
- **The 3D stage loads lazily.** three.js, Rapier's JavaScript and its ~3 MB `.wasm` load after the page and the welcome card, behind a WebGL2 and WebAssembly check.
- **No asset downloads.** Lighting environments, textures and sounds are all generated in code.

### Project structure

```
index.html               HTML entry; applies the theme before first paint
vercel.json              build settings, security headers and CSP, asset caching
vite.config.ts           React, Tailwind and wasm plugins; react / three / rapier chunks
public/favicon.svg       app icon
src/
  App.tsx                layout, keyboard shortcuts, theme, welcome card, palette
  main.tsx               creates the simulation and the React root
  engine/simulation.ts   controller: state, actions, history, saving, loop, gestures
  engine/stage/          physics (Rapier), view (three.js), materials, environments, textures
  engine/                WebGL2/WASM support check, impact sounds, live favicon
  config/                defaults and presets, storage and share links, randomize
  components/            header, scene, controls and phone sheet, palette, onboarding,
                         status bar, toasts, profiler, theme, icons, error screens
  components/reactbits/  BlurText and CountUp (vendored, with NOTICE.txt) and their wrappers
  types/                 config, engine and UI types
  style/                 YBZ tokens and theme, Balls extensions
docs/media/              README images and demo
```

<br />

## Tech stack

- **[React 19](https://react.dev/)** with **[TypeScript 6](https://www.typescriptlang.org/)** (strict) on **[Vite 8](https://vite.dev/)**.
- **[three.js](https://threejs.org/)** 0.187 for rendering: physically based materials, AgX tone mapping, soft shadows.
- **[Rapier 3D](https://rapier.rs/)** 0.21 (`@dimforge/rapier3d`) for physics, compiled to WebAssembly and loaded with `vite-plugin-wasm`.
- **[Tailwind CSS 4](https://tailwindcss.com/)** on the YBZ Design System tokens.
- **[Motion](https://motion.dev/)** for the two React Bits pieces.
- **[React Bits](https://reactbits.dev/)** BlurText (the title on the welcome card) and CountUp (the header stats).
- **[ESLint 10](https://eslint.org/)** with typescript-eslint.
- **[Vercel](https://vercel.com/)** for hosting.
- **YBZ Design System** for the look: Apple-HIG-derived, black and white.

<br />

## Deploying

1. Import the repository in Vercel. `vercel.json` already sets the Vite preset, `npm run build` and the `dist` output folder.
2. Deploy. There are no environment variables to add.

`vercel.json` caches `/assets/*` (the hashed JavaScript, CSS and `.wasm`) for a year and sends security headers, including a Content Security Policy with `'wasm-unsafe-eval'` so Rapier's WebAssembly can compile. The CSP allows the small inline theme script in `index.html` by its SHA-256 hash: if you change that script, rebuild, recompute the hash from `dist/index.html` and update `vercel.json`, or the production build will block it.

```bash
npm run build && python3 -c "import re,hashlib,base64;s=open('dist/index.html').read();print(base64.b64encode(hashlib.sha256(re.search(r'<script>(.*?)</script>',s,re.S).group(1).encode()).digest()).decode())"
```

<br />

## Credits

- Physics by [Rapier](https://rapier.rs/) (Apache 2.0) and rendering by [three.js](https://threejs.org/) (MIT).
- The welcome title uses [React Bits](https://reactbits.dev/)' BlurText and the header stats use React Bits' CountUp, both by David Haz, under MIT + Commons Clause (see the `NOTICE.txt` next to each component).

<br />

## License

No open-source license has been chosen. **All rights reserved.** © Yassine Ben Zriouil. You're welcome to read the code; please ask before reusing it.

<br />

## Author

Made by **Yassine Ben Zriouil**: [yassine.benzriouil.com](https://yassine.benzriouil.com) · [GitHub @YassineBenZriouil](https://github.com/YassineBenZriouil)

<br />

---

<div align="center">
  <sub>Made with care by <a href="https://yassine.benzriouil.com">YBZ</a>.</sub>
</div>
