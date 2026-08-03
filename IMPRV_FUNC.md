# IMPRV_FUNC — 20 functionality improvements for the Balls jumping engine

What it *does*: physics, interactions, and features that expand the engine's capability.

1. **Per-ball mass** — decouple each ball's mass from its visual size, so a small heavy ball crushes light giants.

2. **Wind & turbulence** — a horizontal wind slider plus a subtle noise field that makes motion lively instead of uniform.

3. **Time scale / slow motion** — a 0.1x–2x time slider to study big bounces or crank up the chaos.

4. **Trampoline zones** — paint a rectangular region on the canvas; balls landing there get a bonus bounce.

5. **Ball types** — mix normal / sticky / super-bouncy / heavy / light balls, or randomize types per spawn.

6. **Spawn layouts** — drop balls in a circle, grid, pyramid, or explosion arrangement with one button.

7. **Click-to-spawn / right-click-to-remove** — click empty space to drop a ball, right-click a ball to delete it.

8. **Grab-and-throw** — click any ball, drag it, and fling it with a live velocity preview line.

9. **Ground swipe to fling** — swipe on the canvas to apply a global directional impulse to all balls.

10. **Impact sounds** — soft, pitch-scaled thumps via WebAudio (no assets), with a volume slider, default off.

11. **Motion trails** — optional fading trails so fast balls read beautifully and motion is easier to follow.

12. **Sticky surfaces** — a toggle that makes balls that touch each other (or a chosen wall) stick together.

13. **Gravity pockets** — place small attractor/repulsor vortices anywhere on the canvas for curvy orbits.

14. **Ball splitting & merging** — a ball hitting fast enough splits into two smaller ones; merging on contact.

15. **Obstacles** — add static rectangles or ramps to bounce off, giving the scene structure.

16. **Ball personality** — per-ball spin, wobble phase, and random "character" so no two behave identically.

17. **Slow-motion HOP** — HOP! triggers a brief time-dilation effect, then a big launch, for drama.

18. **Scene export** — a button to grab a PNG screenshot or GIF of the current bouncing scene.

19. **Physics presets** — saved engine profiles (Moon gravity, Slime jiggle, Pinball bounce) switchable instantly.

20. **Built-in profiler** — per-frame physics vs render time breakdown to spot bottlenecks at high ball counts.
