/**
 * The 3D stage: Rapier physics + three.js view behind one small API. Loaded
 * lazily (with three and Rapier in their own chunks) by the simulation, so the
 * page and the hero card come up before the WASM and the renderer. Rapier's
 * .wasm is a separate, cacheable asset: vite-plugin-wasm fetches and
 * instantiates it while this module loads (a top-level await inside the lazy
 * chunk), so by the time createStage runs the physics is ready.
 */
import type { LookParams, ScreenPoint, Stage, ToolName, ToolResult } from '../../types/engine';
import { createPhysics, type Ray3, type Vec3, type Vortex } from './physics';
import { BOX_D, BOX_H, createView, type Preview, type View } from './view';

function onPlaneZ(ray: Ray3, z: number): Vec3 | null {
  if (Math.abs(ray.dir.z) < 1e-6) return null;
  const t = (z - ray.origin.z) / ray.dir.z;
  if (t <= 0) return null;
  return { x: ray.origin.x + ray.dir.x * t, y: ray.origin.y + ray.dir.y * t, z };
}

function onFloor(ray: Ray3): Vec3 | null {
  if (ray.dir.y >= -1e-6) return null;
  const t = -ray.origin.y / ray.dir.y;
  return { x: ray.origin.x + ray.dir.x * t, y: 0, z: ray.origin.z + ray.dir.z * t };
}

function rayPointDistance(ray: Ray3, p: Vec3): { dist: number; t: number } {
  const px = p.x - ray.origin.x;
  const py = p.y - ray.origin.y;
  const pz = p.z - ray.origin.z;
  const t = px * ray.dir.x + py * ray.dir.y + pz * ray.dir.z;
  const qx = px - ray.dir.x * t;
  const qy = py - ray.dir.y * t;
  const qz = pz - ray.dir.z * t;
  return { dist: Math.hypot(qx, qy, qz), t };
}

interface ToolDrag {
  tool: ToolName;
  start: Vec3;
  end: Vec3;
}

/**
 * Builds the stage inside `host` (it owns its own <canvas>, so a remount never
 * reuses a context that was force-lost). Throws when WebGL2 fails; a WASM failure
 * already rejected the dynamic import of this module.
 */
export function createStage(host: HTMLElement, look: LookParams): Stage {
  const canvas = document.createElement('canvas');
  canvas.className = 'absolute inset-0 block size-full touch-none';
  canvas.setAttribute('aria-label', 'A glass-fronted box of balls');
  canvas.setAttribute('role', 'img');

  const physics = createPhysics({ w: BOX_H * 1.6, h: BOX_H, d: BOX_D });
  let view: View;
  try {
    view = createView(canvas, physics, look);
  } catch (err) {
    physics.dispose();
    throw err;
  }
  host.prepend(canvas);

  function measure(): void {
    const rect = host.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    const box = view.setSize(rect.width, rect.height);
    physics.setBox(box);
  }
  measure();
  const ro = new ResizeObserver(measure);
  ro.observe(host);

  let drag: ToolDrag | null = null;
  let grabZ = 0;

  function clampBox(p: Vec3, margin = 0): Vec3 {
    const b = physics.box;
    return {
      x: Math.min(Math.max(p.x, -b.w / 2 + margin), b.w / 2 - margin),
      y: Math.min(Math.max(p.y, margin), b.h - margin),
      z: Math.min(Math.max(p.z, -b.d + margin), -margin),
    };
  }

  /** The floor point under the pointer; when the ray misses the floor, the foot of the back wall. */
  function floorPoint(p: ScreenPoint): Vec3 {
    const ray = view.ray(p.x, p.y);
    const hit = onFloor(ray) ?? onPlaneZ(ray, -physics.box.d) ?? { x: 0, y: 0, z: -physics.box.d / 2 };
    return clampBox({ x: hit.x, y: 0, z: hit.z });
  }

  function midPoint(p: ScreenPoint): Vec3 {
    const ray = view.ray(p.x, p.y);
    const hit = onPlaneZ(ray, -physics.box.d / 2) ?? { x: 0, y: physics.box.h / 2, z: -physics.box.d / 2 };
    return clampBox(hit);
  }

  function previewFor(d: ToolDrag): Preview {
    if (d.tool === 'pocket') {
      const radius = Math.max(0.1, Math.min(0.45, Math.hypot(d.end.x - d.start.x, d.end.y - d.start.y)));
      return { kind: 'vortex', x: d.start.x, y: d.start.y, z: d.start.z, w: radius, d: radius, h: 0 };
    }
    const w = Math.abs(d.end.x - d.start.x);
    const dd = Math.abs(d.end.z - d.start.z);
    const x = (d.start.x + d.end.x) / 2;
    const z = (d.start.z + d.end.z) / 2;
    if (d.tool === 'trampoline') return { kind: 'pad', x, y: 0, z, w, d: dd, h: 0.016 };
    return { kind: 'block', x, y: 0, z, w, d: dd, h: blockHeight(w, dd) };
  }

  function blockHeight(w: number, d: number): number {
    return Math.min(physics.box.h * 0.42, Math.max(0.06, Math.max(w, d) * 0.7));
  }

  function nearestVortex(ray: Ray3, maxT: number): Vortex | null {
    let best: Vortex | null = null;
    let bestT = maxT;
    for (const v of physics.world.vortices) {
      const { dist, t } = rayPointDistance(ray, v);
      if (dist < Math.max(0.04, v.radius * 0.3) && t < bestT) {
        best = v;
        bestT = t;
      }
    }
    return best;
  }

  let disposed = false;

  const stage: Stage = {
    get ballCount() {
      return physics.balls.length;
    },
    get grabbing() {
      return physics.grabbed !== null;
    },
    setParams: physics.setParams,
    setStyle: physics.setStyle,
    setSize: physics.setSize,
    setCount: physics.setCount,
    setLook(l) {
      view.setLook(l);
    },
    hop(strength) {
      physics.hop(strength);
    },
    slowHop(strength) {
      physics.slowHop(strength);
    },
    fling(dx, dy) {
      const rect = host.getBoundingClientRect();
      const k = (physics.box.h / Math.max(1, rect.height)) * 5;
      const vx = Math.max(-8, Math.min(8, dx * k));
      const vy = Math.max(-8, Math.min(8, -dy * k));
      physics.shove({ x: vx, y: vy, z: 0 });
    },
    poke(p) {
      physics.poke(view.ray(p.x, p.y));
    },
    spawnAt(p) {
      return physics.spawn(midPoint(p));
    },
    removeAt(p) {
      const ray = view.ray(p.x, p.y);
      const hit = physics.castRay(ray);
      const vortex = nearestVortex(ray, hit?.toi ?? Infinity);
      if (vortex) {
        physics.removeVortex(vortex);
        return 'object';
      }
      if (!hit) return null;
      if (hit.ball) {
        physics.removeBall(hit.ball);
        return 'ball';
      }
      if (hit.pad) {
        physics.removePad(hit.pad);
        return 'object';
      }
      if (hit.block) {
        physics.removeBlock(hit.block);
        return 'object';
      }
      return null;
    },
    grab(p) {
      const hit = physics.castRay(view.ray(p.x, p.y));
      if (!hit?.ball) return false;
      grabZ = hit.ball.p.z;
      physics.grab(hit.ball);
      return true;
    },
    moveGrab(p) {
      const hit = onPlaneZ(view.ray(p.x, p.y), grabZ);
      if (hit) physics.setGrabTarget(hit);
    },
    releaseGrab() {
      const had = physics.grabbed !== null;
      physics.releaseGrab();
      return had;
    },
    beginTool(tool, p) {
      const start = tool === 'pocket' ? midPoint(p) : floorPoint(p);
      drag = { tool, start, end: { ...start } };
      view.setPreview(previewFor(drag));
    },
    moveTool(p) {
      if (!drag) return;
      drag.end = drag.tool === 'pocket' ? midPoint(p) : floorPoint(p);
      view.setPreview(previewFor(drag));
    },
    endTool(): ToolResult {
      const d = drag;
      drag = null;
      view.setPreview(null);
      if (!d) return null;
      const pv = previewFor(d);
      const click = pv.kind !== 'vortex' && pv.w < 0.03 && pv.d < 0.03;
      if (d.tool === 'pocket') {
        const moved = Math.hypot(d.end.x - d.start.x, d.end.y - d.start.y) > 0.03;
        physics.addVortex({ x: d.start.x, y: d.start.y, z: d.start.z, radius: moved ? pv.w : 0.24, strength: 0.8 });
        return 'vortex';
      }
      if (d.tool === 'trampoline') {
        const w = click ? 0.22 : Math.max(0.05, pv.w);
        const dd = click ? 0.28 : Math.max(0.05, pv.d);
        const c = clampBox({ x: pv.x, y: 0, z: pv.z }, 0);
        physics.addPad(c.x, c.z, w, dd, 1.7);
        return 'pad';
      }
      const w = click ? 0.12 : Math.max(0.03, pv.w);
      const dd = click ? 0.12 : Math.max(0.03, pv.d);
      physics.addBlock(pv.x, pv.z, w, dd, click ? 0.12 : blockHeight(w, dd));
      return 'block';
    },
    cancelTool() {
      drag = null;
      view.setPreview(null);
    },
    addPad: physics.addPadPlan,
    addVortex: physics.addVortexPlan,
    addBlock: physics.addBlockPlan,
    clearWorld: physics.clearWorld,
    layout: physics.layout,
    setHead(x, y) {
      view.setHead(x, y);
    },
    frame(dt, paused) {
      const t0 = performance.now();
      if (!paused) physics.step(dt);
      const t1 = performance.now();
      view.render(dt);
      const t2 = performance.now();
      return { physics: t1 - t0, render: t2 - t1 };
    },
    consumeImpacts: physics.consumeImpacts,
    toBlob() {
      return view.toBlob();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      ro.disconnect();
      view.dispose();
      physics.dispose();
      canvas.remove();
    },
  };
  return stage;
}
