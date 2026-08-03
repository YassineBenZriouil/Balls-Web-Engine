# IMPRV_UX — 20 user-experience improvements for the Balls jumping engine

How it *feels* to use the engine: flow, feedback, discoverability, accessibility, and interaction efficiency.

1. **Keyboard shortcuts** — spacebar to pause/play, `H` to HOP, `R` to reset, `[` / `]` to add/remove balls. Power users never touch the mouse again.

2. **Undo / redo for settings** — snapshot the config on every change; `Ctrl+Z` / `Ctrl+Shift+Z` rolls back a slider move or a reset.

3. **Fine-grained slider control** — hold `Shift` while dragging for fine-tuning, double-click the value to type an exact number.

4. **Instant feedback** — every control change applies live to the running scene with zero page reloads; nothing ever feels laggy.

5. **Tooltips everywhere** — a short hover explainer under each slider (e.g., "Weight = how hard gravity pulls balls down").

6. **Arrow-key adjustment** — focus any slider and nudge with `←`/`→` for pixel-precise, accessible tweaking.

7. **First-run onboarding** — a small dismissible hint overlay: "Drag on the canvas to shove balls, press H to HOP."

8. **Reduced-motion mode** — a toggle that calms jiggle/trails/shadows for motion-sensitive users, without disabling the engine.

9. **High-contrast mode** — a one-click accessibility theme with stronger borders and clearer control labels.

10. **System-theme awareness** — panel follows OS dark/light preference unless the user overrides it manually.

11. **Config share links** — encode all settings into the URL hash (`#count=120&rainbow=1&jiggle=80`) so setups are bookmarkable and shareable.

12. **One-click presets** — Neon, Pastel, Ocean, Fire: instant, memorable starting points instead of 10 slider fiddles.

13. **Per-parameter reset** — a tiny "reset" dot on each control reverts just that value, not the whole scene.

14. **Smart default count** — default ball count scales with the viewport so first load always looks right, on any screen.

15. **Session persistence** — settings survive page reloads via `localStorage`, so tweaks are never lost.

16. **Touch gestures** — tap to poke, drag to fling, two-finger pinch to change ball size — full mobile support.

17. **Toast feedback** — subtle, non-blocking notifications ("Copied link to clipboard", "50 balls added") that fade on their own.

18. **Error clarity** — if a component template fails to load, show a friendly message with the exact fix instead of a silent blank page.

19. **Command palette** — `Ctrl+K` to search and set any option by name, for keyboard-only power use.

20. **Status bar with hints** — a slim bottom bar showing contextual tips based on the last action ("You just lowered friction — balls will slide more").
