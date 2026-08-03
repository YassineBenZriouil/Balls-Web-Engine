# IMPRV_FUNC — 20 functionality improvements for the Balls jumping engine

What it *does*: physics, interactions, and features that expand the engine's capability.

All 20 items implemented and verified (see `/tmp/opencode/func_phys.js` and `/tmp/opencode/func_test.js`).

1. **Per-ball mass** — `massVary` toggle gives each ball a random mass factor (0.5–1.8×) decoupled from visual size, so a small heavy ball crushes light giants. ✅
2. **Wind & turbulence** — `wind` slider (0–100 → 0–700 px/s² horizontal force) plus a `turbulence` slider driving a per-ball noise field. ✅
3. **Time scale / slow motion** — `timeScale` slider (0.1×–2×) scales the physics `dt`. ✅
4. **Trampoline zones** — "Bounce pad" tool: drag a rectangle on the canvas; landing balls get a bonus bounce (power 1.7, +250). ✅
5. **Ball types** — Normal / Mixed / Random segmented control; types include sticky, bouncy, heavy, light with per-type bounce/mass modifiers. ✅
6. **Spawn layouts** — Circle, Grid, Pyramid, Boom (explosion) buttons reposition all balls. ✅
7. **Click-to-spawn / right-click-to-remove** — toggle; click empty space drops a ball, right-click a ball deletes it. ✅
8. **Grab-and-throw** — grab any ball, drag it, release to fling with a live velocity preview line. ✅
9. **Ground swipe to fling** — drag swipe applies a global directional impulse to all balls. ✅
10. **Impact sounds** — WebAudio pitch-scaled thumps (no assets), volume slider, default off. ✅
11. **Motion trails** — optional fading trails via translucent background fill. ✅
12. **Sticky surfaces** — toggle (or per-ball sticky type) makes touching balls / floor stick together. ✅
13. **Gravity pockets** — "Vortex" tool places attractor vortices for curvy orbits. ✅
14. **Ball splitting & merging** — a hard impact (>900 px/s) splits a ball into two smaller; gentle contact merges them. ✅
15. **Obstacles** — "Block" tool adds static rectangles to bounce off. ✅
16. **Ball personality** — per-ball spin and wobble; renders with rotation when enabled. ✅
17. **Slow-motion HOP** — "Slow HOP" button triggers a 0.5 s time-dilation (0.1×) then a big launch. ✅
18. **Scene export** — "Export PNG" button downloads a screenshot of the current scene. ✅
19. **Physics presets** — Moon / Slime / Pinball switch instant engine profiles. ✅
20. **Built-in profiler** — per-frame physics vs render timing breakdown overlay. ✅
